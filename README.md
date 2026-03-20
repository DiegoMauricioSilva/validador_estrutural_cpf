# cpf-validador-estrutural-offline

Validador **estrutural** de CPF (100% local, sem consulta externa), com UI web e modo lote (processar na tela e baixar CSV).

## O que este projeto faz
- Sanitiza e formata CPF (máscara 000.000.000-00)
- Valida **estrutura** do CPF (11 dígitos, não repetido, dígitos verificadores corretos)
- Processa **lotes** por upload de CSV ou colagem de lista
- Gera CSV de resultado (UTF-8 com BOM para abrir corretamente no Excel)

> Observação: Este projeto **não verifica existência** do CPF em bases governamentais. Ele apenas valida a estrutura matemática.

## Estrutura do projeto

```
cpf-validador-estrutural-offline/
├─ app/
│  ├─ __init__.py
│  ├─ main.py
│  └─ cpf.py
├─ static/
│  ├─ index.html
│  ├─ app.js
│  └─ styles.css
├─ requirements.txt
├─ render.yaml
├─ runtime.txt
└─ README.md
```

## Requisitos
- Python 3.10+ (recomendado 3.11)

## Instalação

```bash
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# Windows (cmd):
.\.venv\Scriptsctivate.bat
# Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt
```

## Executar localmente

Na raiz do projeto:

```bash
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Acesse:
- http://127.0.0.1:8000/

## CSV de entrada (lote)
- Aceita CSV com coluna `cpf` **ou** CPF na primeira coluna
- Delimitador `;` ou `,` (detecção automática)

## CSV de saída
- Delimitador `;`
- Cabeçalho em português
- Codificação UTF-8 com BOM (excel-friendly)

## Deploy no Render (via GitHub)

1. Suba este repositório no GitHub.
2. No Render: **New** → **Web Service** → conecte o repositório.
3. Configure:
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`

> Dica: Este repo já inclui um `render.yaml` com as configs padrão. Se você usar “Blueprint” no Render, ele detecta automaticamente.
