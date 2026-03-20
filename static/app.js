const $ = (sel) => document.querySelector(sel);

// ==========================
// Tema claro/escuro persistente
// ==========================
const themeToggle = $("#themeToggle");
try {
  const storedTheme = localStorage.getItem("theme");
  if (storedTheme === "light") {
    document.documentElement.classList.add("light");
    if (themeToggle) themeToggle.textContent = "☀️";
  } else if (storedTheme === "dark") {
    document.documentElement.classList.remove("light");
    if (themeToggle) themeToggle.textContent = "🌙";
  } else {
    const prefersLight =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    document.documentElement.classList.toggle("light", prefersLight);
    localStorage.setItem("theme", prefersLight ? "light" : "dark");
    if (themeToggle) themeToggle.textContent = prefersLight ? "☀️" : "🌙";
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const isLight = document.documentElement.classList.toggle("light");
      localStorage.setItem("theme", isLight ? "light" : "dark");
      themeToggle.textContent = isLight ? "☀️" : "🌙";
    });
  }
} catch (e) {
  console.warn("Tema: persistência indisponível", e);
}

// ==========================
// Tabs
// ==========================
function setActiveTab(tabName) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));

  document.querySelector(`.tab[data-tab="${tabName}"]`).classList.add("active");
  document.querySelector(`#tab-${tabName}`).classList.add("active");
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
});

// ==========================
// Status helpers
// ==========================
function showStatus(el, type, msg) {
  el.classList.remove("hidden", "ok", "warn", "err");
  el.classList.add(type);
  el.textContent = msg;
}
function hideStatus(el) {
  el.classList.add("hidden");
  el.classList.remove("ok", "warn", "err");
  el.textContent = "";
}

// ==========================
// Utils
// ==========================
function prettyJSON(obj) {
  return JSON.stringify(obj, null, 2);
}
function badge(type, text) {
  return `${text}`;
}
async function postJSON(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

// ==========================
// Single
// ==========================
function renderSingleResult(data) {
  // (se o elemento debug estiver comentado no HTML, evita erro)
  const dbg = document.querySelector("#singleDebug");
  if (dbg) dbg.textContent = prettyJSON(data);

  const statusEl = $("#singleStatus");
  if (!data.struct_valid) {
    showStatus(statusEl, "err", "CPF inválido estruturalmente.");
  } else {
    showStatus(statusEl, "ok", "CPF válido estruturalmente.");
  }
}

$("#btnConsultar").addEventListener("click", async () => {
  hideStatus($("#singleStatus"));

  const dbg = document.querySelector("#singleDebug");
  if (dbg) dbg.textContent = "{}";

  const cpf = $("#cpfInput").value.trim();
  if (!cpf) {
    showStatus($("#singleStatus"), "warn", "Informe um CPF.");
    return;
  }

  try {
    const data = await postJSON("/api/single", { cpf });
    renderSingleResult(data);
  } catch (e) {
    showStatus($("#singleStatus"), "err", `Erro: ${e.message}`);
  }
});

$("#btnLimpar").addEventListener("click", () => {
  $("#cpfInput").value = "";
  hideStatus($("#singleStatus"));

  const dbg = document.querySelector("#singleDebug");
  if (dbg) dbg.textContent = "{}";
});

// ==========================
// Batch
// ==========================
function renderBatch(data) {
  const dbg = document.querySelector("#batchDebug");
  if (dbg) dbg.textContent = prettyJSON(data);

  const statusEl = $("#batchStatus");
  const tbody = $("#batchTable tbody");
  tbody.innerHTML = "";

  const results = data?.results || [];
  showStatus(statusEl, "ok", `Processado: ${results.length} item(ns).`);

  for (const r of results) {
    const validBadge = r.struct_valid ? badge("ok", "SIM") : badge("err", "NÃO");
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${r.cpf_masked || r.cpf || ""}</td>
      <td>${validBadge}</td>
      <td>${r.message || ""}</td>
    `;
    tbody.appendChild(tr);
  }
}

async function runBatchFromText(text) {
  const items = (text || "")
    .replaceAll(";", "\n")
    .replaceAll(",", "\n")
    .replaceAll("\t", "\n")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

  if (items.length === 0) {
    showStatus($("#batchStatus"), "warn", "Nenhum CPF informado.");
    return;
  }

  hideStatus($("#batchStatus"));

  const dbg = document.querySelector("#batchDebug");
  if (dbg) dbg.textContent = "{}";

  try {
    const data = await postJSON("/api/batch", { cpfs: items });
    renderBatch(data);
  } catch (e) {
    showStatus($("#batchStatus"), "err", `Erro: ${e.message}`);
  }
}

$("#btnBatchProcessText").addEventListener("click", async () => {
  await runBatchFromText($("#batchText").value);
});

$("#btnBatchProcess").addEventListener("click", async () => {
  const file = $("#batchFile").files?.[0];
  if (!file) {
    showStatus($("#batchStatus"), "warn", "Selecione um arquivo CSV.");
    return;
  }

  hideStatus($("#batchStatus"));

  const dbg = document.querySelector("#batchDebug");
  if (dbg) dbg.textContent = "{}";

  try {
    const content = await file.text();
    const sep = content.split(";").length > content.split(",").length ? ";" : ",";
    const lines = content.split(/\r?\n/).filter(Boolean);

    if (lines.length === 0) {
      showStatus($("#batchStatus"), "warn", "CSV vazio.");
      return;
    }

    const header = lines[0].split(sep).map((h) => h.trim().toLowerCase());
    let cpfIndex = header.indexOf("cpf");
    let start = 0;

    if (cpfIndex >= 0) start = 1;
    if (cpfIndex < 0) cpfIndex = 0;

    const cpfs = [];
    for (let i = start; i < lines.length; i++) {
      const cols = lines[i].split(sep);
      const value = cpfIndex < cols.length ? cols[cpfIndex] : cols[0] || "";
      if (value && value.trim()) cpfs.push(value.trim());
    }

    const data = await postJSON("/api/batch", { cpfs });
    renderBatch(data);
  } catch (e) {
    showStatus($("#batchStatus"), "err", `Erro: ${e.message}`);
  }
});

// ==========================
// Download CSV (CORRIGIDO)
// ==========================
async function downloadBatchCsvFromFile() {
  const file = $("#batchFile").files?.[0];

  // ✅ Mensagem sugestiva: nenhum arquivo anexo
  if (!file) {
    showStatus(
      $("#batchStatus"),
      "warn",
      "Nenhum arquivo anexo. Selecione um CSV para processar e baixar."
    );
    return false;
  }

  const fd = new FormData();
  fd.append("file", file);

  const res = await fetch("/api/batch/csv", { method: "POST", body: fd });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `HTTP ${res.status}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "resultado_validacao_cpf.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return true;
}

async function downloadBatchCsvFromText() {
  const text = $("#batchText").value || "";

  // ✅ Mensagem sugestiva: nenhum CPF informado
  if (!text.trim()) {
    showStatus(
      $("#batchStatus"),
      "warn",
      "Nenhum CPF informado. Cole ou digite ao menos um CPF para processar e baixar."
    );
    return false;
  }

  const fd = new FormData();
  fd.append("text_cpfs", text);

  const res = await fetch("/api/batch/csv", { method: "POST", body: fd });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `HTTP ${res.status}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "resultado_validacao_cpf.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return true;
}

// ✅ Só mostra sucesso se baixou de verdade
$("#btnBatchDownloadCsv").addEventListener("click", async () => {
  try {
    hideStatus($("#batchStatus"));
    const downloaded = await downloadBatchCsvFromFile();
    if (downloaded) {
      showStatus($("#batchStatus"), "ok", "CSV gerado e baixado com sucesso.");
    }
  } catch (e) {
    showStatus($("#batchStatus"), "err", `Erro: ${e.message}`);
  }
});

$("#btnBatchDownloadCsvText").addEventListener("click", async () => {
  try {
    hideStatus($("#batchStatus"));
    const downloaded = await downloadBatchCsvFromText();
    if (downloaded) {
      showStatus($("#batchStatus"), "ok", "CSV gerado e baixado com sucesso.");
    }
  } catch (e) {
    showStatus($("#batchStatus"), "err", `Erro: ${e.message}`);
  }
});
