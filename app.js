const STORAGE_KEY = "daily_reports_v1";

const $ = (id) => document.getElementById(id);

const form = $("reportForm");
const dateEl = $("date");
const progressEl = $("progress");
const progressLabel = $("progressLabel");
const taskEl = $("task");
const blockerEl = $("blocker");
const nextEl = $("next");

const listEl = $("list");
const emptyEl = $("empty");
const countLabel = $("countLabel");

const searchEl = $("search");
const filterDateEl = $("filterDate");
const btnClearFilter = $("btnClearFilter");

const btnReset = $("btnReset");
const btnCancelEdit = $("btnCancelEdit");
const btnClearAll = $("btnClearAll");
const btnExport = $("btnExport");
const fileImport = $("fileImport");

const formTitle = $("formTitle");
const pillMode = $("pillMode");
const btnSubmit = $("btnSubmit");

const itemTpl = $("itemTpl");

let reports = loadReports();
let editingId = null;

// ---- init ----
setTodayDefault();
syncProgressLabel();
render();

// ---- events ----
progressEl.addEventListener("input", syncProgressLabel);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const payload = getFormData();

  if (!payload.task.trim()) {
    alert("Task đang làm không được để trống nha.");
    return;
  }

  if (editingId) {
    reports = reports.map(r => r.id === editingId ? { ...r, ...payload, updatedAt: Date.now() } : r);
    toast("Đã cập nhật report ✅");
  } else {
    reports.unshift({
      id: crypto.randomUUID(),
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    toast("Đã lưu report ✅");
  }

  saveReports(reports);
  exitEditMode();
  resetFormSoft(); // giữ ngày + progress
  render();
});

btnReset.addEventListener("click", () => {
  resetFormHard();
  exitEditMode();
});

btnCancelEdit.addEventListener("click", () => {
  exitEditMode();
  resetFormHard();
});

searchEl.addEventListener("input", render);
filterDateEl.addEventListener("input", render);

btnClearFilter.addEventListener("click", () => {
  searchEl.value = "";
  filterDateEl.value = "";
  render();
});

btnClearAll.addEventListener("click", () => {
  if (!confirm("Xoá tất cả reports luôn hả? (Không hoàn tác được)")) return;
  reports = [];
  saveReports(reports);
  exitEditMode();
  resetFormHard();
  render();
});

btnExport.addEventListener("click", () => {
  const data = JSON.stringify({ version: 1, exportedAt: Date.now(), reports }, null, 2);
  downloadTextFile("daily-reports.json", data);
});

fileImport.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const json = JSON.parse(text);

    const incoming = Array.isArray(json?.reports) ? json.reports : null;
    if (!incoming) throw new Error("File không đúng format.");

    // merge theo id (ưu tiên bản import)
    const map = new Map(reports.map(r => [r.id, r]));
    for (const r of incoming) {
      if (!r?.id) continue;
      map.set(r.id, r);
    }
    reports = Array.from(map.values()).sort((a,b) => (b.createdAt||0) - (a.createdAt||0));

    saveReports(reports);
    toast("Import xong ✅");
    render();
  } catch (err) {
    alert("Import fail: " + (err?.message || err));
  } finally {
    e.target.value = "";
  }
});

// ---- render ----
function render() {
  const q = (searchEl.value || "").trim().toLowerCase();
  const fd = filterDateEl.value || "";

  let view = [...reports];

  if (fd) view = view.filter(r => r.date === fd);

  if (q) {
    view = view.filter(r => {
      const blob = `${r.task} ${r.blocker || ""} ${r.next || ""}`.toLowerCase();
      return blob.includes(q);
    });
  }

  countLabel.textContent = `${view.length} report${view.length > 1 ? "s" : ""}`;

  listEl.innerHTML = "";
  if (view.length === 0) {
    emptyEl.classList.remove("hidden");
    return;
  }
  emptyEl.classList.add("hidden");

  for (const r of view) {
    const node = itemTpl.content.cloneNode(true);

    node.querySelector(".item-date").textContent = formatDateVN(r.date);
    node.querySelector(".progress-fill").style.width = `${clamp(r.progress, 0, 100)}%`;
    node.querySelector(".progress-text").textContent = `${clamp(r.progress,0,100)}%`;

    node.querySelector(".item-task").textContent = safeText(r.task);
    node.querySelector(".item-blocker").textContent = safeText(r.blocker || "Không có / ổn áp");
    node.querySelector(".item-next").textContent = safeText(r.next || "Chưa ghi");

    const article = node.querySelector("article.item");
    article.dataset.id = r.id;

    article.querySelector('[data-act="edit"]').addEventListener("click", () => startEdit(r.id));
    article.querySelector('[data-act="delete"]').addEventListener("click", () => removeReport(r.id));

    listEl.appendChild(node);
  }
}

// ---- actions ----
function startEdit(id) {
  const r = reports.find(x => x.id === id);
  if (!r) return;

  editingId = id;
  formTitle.textContent = "Đang sửa report";
  pillMode.textContent = "EDIT";
  pillMode.style.background = "rgba(34,211,238,0.12)";
  pillMode.style.borderColor = "rgba(34,211,238,0.28)";
  btnSubmit.textContent = "Cập nhật";
  btnCancelEdit.classList.remove("hidden");

  dateEl.value = r.date;
  progressEl.value = r.progress ?? 0;
  syncProgressLabel();
  taskEl.value = r.task || "";
  blockerEl.value = r.blocker || "";
  nextEl.value = r.next || "";

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function exitEditMode() {
  editingId = null;
  formTitle.textContent = "Tạo report mới";
  pillMode.textContent = "NEW";
  pillMode.style.background = "rgba(59,130,246,0.14)";
  pillMode.style.borderColor = "rgba(96,165,250,0.35)";
  btnSubmit.textContent = "Lưu report";
  btnCancelEdit.classList.add("hidden");
}

function removeReport(id) {
  const r = reports.find(x => x.id === id);
  if (!r) return;

  if (!confirm(`Xoá report ngày ${formatDateVN(r.date)}?`)) return;

  reports = reports.filter(x => x.id !== id);
  saveReports(reports);
  toast("Đã xoá 🗑️");
  render();
}

// ---- helpers ----
function setTodayDefault(){
  const today = new Date();
  dateEl.value = toISODate(today);
}

function syncProgressLabel(){
  progressLabel.textContent = `${progressEl.value}%`;
}

function getFormData(){
  return {
    date: dateEl.value,
    progress: Number(progressEl.value),
    task: taskEl.value.trim(),
    blocker: blockerEl.value.trim(),
    next: nextEl.value.trim(),
  };
}

function resetFormHard(){
  setTodayDefault();
  progressEl.value = 50;
  syncProgressLabel();
  taskEl.value = "";
  blockerEl.value = "";
  nextEl.value = "";
}

function resetFormSoft(){
  // giữ ngày + progress, chỉ clear nội dung để nhập report khác nhanh
  taskEl.value = "";
  blockerEl.value = "";
  nextEl.value = "";
}

function loadReports(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  }catch{
    return [];
  }
}

function saveReports(arr){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
}

function toISODate(d){
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const day = String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}

function formatDateVN(iso){
  // iso: yyyy-mm-dd
  if (!iso) return "—";
  const [y,m,d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function clamp(n,min,max){ return Math.max(min, Math.min(max, Number(n))); }
function safeText(s){ return (s ?? "").toString(); }

function downloadTextFile(filename, content){
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function toast(msg){
  // mini toast xịn xò
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.position = "fixed";
  t.style.right = "18px";
  t.style.bottom = "18px";
  t.style.padding = "10px 12px";
  t.style.borderRadius = "14px";
  t.style.border = "1px solid rgba(96,165,250,0.35)";
  t.style.background = "rgba(7,11,24,0.85)";
  t.style.backdropFilter = "blur(10px)";
  t.style.boxShadow = "0 18px 40px rgba(0,0,0,0.45)";
  t.style.zIndex = "9999";
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1700);
}
