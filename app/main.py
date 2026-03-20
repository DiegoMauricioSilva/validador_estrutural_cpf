from fastapi import FastAPI, UploadFile, File, Form
from fastapi.responses import HTMLResponse, StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from typing import Any, Dict, List
import csv
import io
from pathlib import Path
from .cpf import sanitize_cpf, is_structurally_valid_cpf, mask_cpf

app = FastAPI(title="Validador Estrutural de CPF (Offline)", version="1.0.0")

# ============================================================
# Static fora do pacote "app/" (pasta ./static na raiz do projeto)
# ============================================================
BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Limite simples para lote
BATCH_MAX_ITEMS = 1000

def _result_message(struct_valid: bool) -> str:
    return "CPF válido estruturalmente." if struct_valid else "CPF inválido estruturalmente."

def _process_one(cpf_raw: str) -> Dict[str, Any]:
    cpf_digits = sanitize_cpf(cpf_raw)
    struct_valid = is_structurally_valid_cpf(cpf_digits)
    return {
        "cpf": cpf_digits,
        "cpf_masked": mask_cpf(cpf_digits),
        "struct_valid": struct_valid,
        "message": _result_message(struct_valid),
    }



@app.get("/health")
async def health():
    return {"ok": True}
@app.get("/", response_class=HTMLResponse)
async def index():
    index_file = STATIC_DIR / "index.html"
    return index_file.read_text(encoding="utf-8")

@app.post("/api/single")
async def api_single(payload: Dict[str, Any]):
    cpf = payload.get("cpf", "")
    return _process_one(cpf)

def _extract_cpfs_from_csv_bytes(data: bytes) -> List[str]:
    # tenta utf-8; se falhar, latin-1
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        text = data.decode("latin-1", errors="replace")

    # tenta detectar separador: ; ou ,
    sample = text[:4096]
    sep = ";" if sample.count(";") >= sample.count(",") else ","

    f = io.StringIO(text)
    reader = csv.reader(f, delimiter=sep)
    rows = list(reader)
    if not rows:
        return []

    header = [h.strip().lower() for h in rows[0]]
    cpf_index = header.index("cpf") if "cpf" in header else None
    data_rows = rows[1:] if cpf_index is not None else rows

    cpfs: List[str] = []
    for r in data_rows:
        if not r:
            continue
        if cpf_index is not None and cpf_index < len(r):
            cpfs.append(r[cpf_index])
        else:
            cpfs.append(r[0])
    return cpfs

def _extract_cpfs_from_textarea(text: str) -> List[str]:
    # separadores aceitos: linha, vírgula, ponto e vírgula, tab
    raw = (text or "").replace(";", "\n").replace(",", "\n").replace("\t", "\n")
    items = [x.strip() for x in raw.splitlines()]
    return [x for x in items if x]

def _run_batch(cpfs: List[str]) -> List[Dict[str, Any]]:
    if len(cpfs) > BATCH_MAX_ITEMS:
        raise ValueError(f"Lote excede o máximo permitido ({BATCH_MAX_ITEMS}).")
    return [_process_one(c) for c in cpfs]

def _results_to_csv_bytes(results: List[Dict[str, Any]]) -> bytes:
    """CSV em português, com BOM UTF-8 (excel-friendly) e delimitador ';'."""
    out = io.StringIO(newline="")
    writer = csv.writer(out, delimiter=";", quoting=csv.QUOTE_MINIMAL)
    writer.writerow([
        "CPF",
        "CPF Formatado",
        "Válido Estruturalmente",
        "Mensagem",
    ])
    for r in results:
        valid = r.get("struct_valid")
        writer.writerow([
            r.get("cpf") or "",
            r.get("cpf_masked") or "",
            "SIM" if valid is True else "NÃO",
            (r.get("message") or "").replace("\r", " ").replace("\n", " "),
        ])
    return out.getvalue().encode("utf-8-sig")

@app.post("/api/batch")
async def api_batch(payload: Dict[str, Any]):
    cpfs = payload.get("cpfs", [])
    if not isinstance(cpfs, list):
        return JSONResponse(status_code=400, content={"error": "Campo 'cpfs' deve ser uma lista."})
    try:
        results = _run_batch(cpfs)
        return {"count": len(results), "results": results}
    except ValueError as e:
        return JSONResponse(status_code=400, content={"error": str(e)})

@app.post("/api/batch/csv")
async def api_batch_csv(
    file: UploadFile = File(None),
    text_cpfs: str = Form(None)
):
    """Retorna um CSV (download) com o resultado do lote."""
    cpfs: List[str] = []
    if file is not None:
        data = await file.read()
        cpfs = _extract_cpfs_from_csv_bytes(data)
    elif text_cpfs:
        cpfs = _extract_cpfs_from_textarea(text_cpfs)

    if not cpfs:
        return JSONResponse(status_code=400, content={"error": "Nenhum CPF encontrado no arquivo/texto."})

    try:
        results = _run_batch(cpfs)
    except ValueError as e:
        return JSONResponse(status_code=400, content={"error": str(e)})

    csv_bytes = _results_to_csv_bytes(results)
    filename = "resultado_validacao_cpf.csv"
    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8",
        }
    )
