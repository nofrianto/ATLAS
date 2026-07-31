/**
 * Papan Kanban Sederhana
 * Aplikasi ini berjalan 100% di browser (client-side).
 * Tidak ada koneksi ke server/database — semua data disimpan
 * di localStorage milik browser pengguna.
 */

const STORAGE_KEY = "kanban-board-state-v1";

/** @typedef {{id:string,title:string,description:string,priority:'low'|'medium'|'high',dueDate:string|null,createdAt:number}} Card */
/** @typedef {{id:string,title:string,cardIds:string[]}} Column */
/** @typedef {{columns:Column[],cards:Record<string,Card>}} BoardState */

const defaultState = () => {
  const now = Date.now();
  const cards = {
    "card-1": {
      id: "card-1",
      title: "Selamat datang di Papan Kanban! 👋",
      description: "Klik kartu ini untuk mengedit, atau seret (drag) ke kolom lain.",
      priority: "medium",
      dueDate: null,
      createdAt: now,
    },
    "card-2": {
      id: "card-2",
      title: "Tambahkan tugas baru",
      description: "Gunakan tombol '+ Tambah Kartu' di bawah setiap kolom.",
      priority: "low",
      dueDate: null,
      createdAt: now,
    },
    "card-3": {
      id: "card-3",
      title: "Data tersimpan otomatis",
      description: "Semua perubahan langsung disimpan ke localStorage browser kamu, tanpa database.",
      priority: "high",
      dueDate: null,
      createdAt: now,
    },
  };

  return {
    columns: [
      { id: "col-1", title: "Belum Dikerjakan", cardIds: ["card-1", "card-2"] },
      { id: "col-2", title: "Sedang Dikerjakan", cardIds: ["card-3"] },
      { id: "col-3", title: "Selesai", cardIds: [] },
    ],
    cards,
  };
};

/** @type {BoardState} */
let state = loadState();
let editingCardId = null;
let editingColumnIdForNewCard = null;
let draggedCardId = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (!parsed.columns || !parsed.cards) return defaultState();
    return parsed;
  } catch (err) {
    console.warn("Gagal memuat data tersimpan, memakai data default.", err);
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Rendering ----------

const boardEl = document.getElementById("board");
const searchInput = document.getElementById("searchInput");

function render() {
  const query = searchInput.value.trim().toLowerCase();
  boardEl.innerHTML = "";

  state.columns.forEach((column) => {
    boardEl.appendChild(renderColumn(column, query));
  });
}

function renderColumn(column, query) {
  const columnEl = document.createElement("section");
  columnEl.className = "column";
  columnEl.dataset.columnId = column.id;

  const header = document.createElement("div");
  header.className = "column__header";

  const titleInput = document.createElement("input");
  titleInput.className = "column__title";
  titleInput.value = column.title;
  titleInput.setAttribute("aria-label", "Nama kolom");
  titleInput.addEventListener("change", () => {
    column.title = titleInput.value.trim() || column.title;
    saveState();
    render();
  });

  const countBadge = document.createElement("span");
  countBadge.className = "column__count";
  countBadge.textContent = String(column.cardIds.length);

  const menuBtn = document.createElement("button");
  menuBtn.className = "icon-btn column__menu-btn";
  menuBtn.textContent = "🗑️";
  menuBtn.title = "Hapus kolom";
  menuBtn.addEventListener("click", () => deleteColumn(column.id));

  header.appendChild(titleInput);
  header.appendChild(countBadge);
  header.appendChild(menuBtn);

  const body = document.createElement("div");
  body.className = "column__body";
  body.addEventListener("dragover", (e) => {
    e.preventDefault();
    columnEl.classList.add("drag-over");
  });
  body.addEventListener("dragleave", () => columnEl.classList.remove("drag-over"));
  body.addEventListener("drop", (e) => {
    e.preventDefault();
    columnEl.classList.remove("drag-over");
    if (draggedCardId) {
      moveCard(draggedCardId, column.id);
      draggedCardId = null;
    }
  });

  const visibleCardIds = column.cardIds.filter((cardId) => {
    const card = state.cards[cardId];
    if (!card) return false;
    if (!query) return true;
    return (
      card.title.toLowerCase().includes(query) ||
      (card.description || "").toLowerCase().includes(query)
    );
  });

  if (visibleCardIds.length === 0) {
    const hint = document.createElement("div");
    hint.className = "empty-hint";
    hint.textContent = query ? "Tidak ada kartu yang cocok" : "Belum ada kartu di sini";
    body.appendChild(hint);
  } else {
    visibleCardIds.forEach((cardId) => {
      body.appendChild(renderCard(state.cards[cardId]));
    });
  }

  const addBtn = document.createElement("button");
  addBtn.className = "column__add-card";
  addBtn.textContent = "+ Tambah Kartu";
  addBtn.addEventListener("click", () => openCardModal({ columnId: column.id }));

  columnEl.appendChild(header);
  columnEl.appendChild(body);
  columnEl.appendChild(addBtn);

  return columnEl;
}

const PRIORITY_LABEL = { low: "Rendah", medium: "Sedang", high: "Tinggi" };

function renderCard(card) {
  const cardEl = document.createElement("article");
  cardEl.className = "card";
  cardEl.draggable = true;
  cardEl.dataset.cardId = card.id;

  cardEl.addEventListener("dragstart", () => {
    draggedCardId = card.id;
    cardEl.classList.add("dragging");
  });
  cardEl.addEventListener("dragend", () => cardEl.classList.remove("dragging"));
  cardEl.addEventListener("click", () => openCardModal({ cardId: card.id }));

  const top = document.createElement("div");
  top.className = "card__top";

  const title = document.createElement("div");
  title.className = "card__title";
  title.textContent = card.title;
  top.appendChild(title);
  cardEl.appendChild(top);

  if (card.description) {
    const desc = document.createElement("div");
    desc.className = "card__desc";
    desc.textContent = card.description;
    cardEl.appendChild(desc);
  }

  const footer = document.createElement("div");
  footer.className = "card__footer";

  const badge = document.createElement("span");
  badge.className = `badge badge--${card.priority}`;
  badge.textContent = PRIORITY_LABEL[card.priority] || "Sedang";
  footer.appendChild(badge);

  if (card.dueDate) {
    const due = document.createElement("span");
    const isOverdue = new Date(card.dueDate) < new Date(new Date().toDateString());
    due.className = `due-date${isOverdue ? " overdue" : ""}`;
    due.textContent = `📅 ${formatDate(card.dueDate)}`;
    footer.appendChild(due);
  }

  cardEl.appendChild(footer);
  return cardEl;
}

function formatDate(isoDate) {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

// ---------- Board mutations ----------

function moveCard(cardId, targetColumnId, beforeCardId = null) {
  state.columns.forEach((col) => {
    col.cardIds = col.cardIds.filter((id) => id !== cardId);
  });
  const targetColumn = state.columns.find((c) => c.id === targetColumnId);
  if (!targetColumn) return;
  if (beforeCardId) {
    const idx = targetColumn.cardIds.indexOf(beforeCardId);
    targetColumn.cardIds.splice(idx === -1 ? targetColumn.cardIds.length : idx, 0, cardId);
  } else {
    targetColumn.cardIds.push(cardId);
  }
  saveState();
  render();
}

function deleteColumn(columnId) {
  const column = state.columns.find((c) => c.id === columnId);
  if (!column) return;
  const confirmMsg = column.cardIds.length
    ? `Hapus kolom "${column.title}" beserta ${column.cardIds.length} kartu di dalamnya?`
    : `Hapus kolom "${column.title}"?`;
  if (!confirm(confirmMsg)) return;

  column.cardIds.forEach((cardId) => delete state.cards[cardId]);
  state.columns = state.columns.filter((c) => c.id !== columnId);
  saveState();
  render();
  showToast("Kolom dihapus");
}

function addColumn() {
  const title = prompt("Nama kolom baru:", "Kolom Baru");
  if (title === null) return;
  const trimmed = title.trim();
  if (!trimmed) return;
  state.columns.push({ id: uid("col"), title: trimmed, cardIds: [] });
  saveState();
  render();
  showToast("Kolom ditambahkan");
}

function resetBoard() {
  if (!confirm("Reset seluruh papan ke data awal? Semua kartu dan kolom saat ini akan hilang.")) return;
  state = defaultState();
  saveState();
  render();
  showToast("Papan direset");
}

// ---------- Modal (tambah/edit kartu) ----------

const modalEl = document.getElementById("cardModal");
const modalTitleEl = document.getElementById("modalTitle");
const cardForm = document.getElementById("cardForm");
const cardTitleInput = document.getElementById("cardTitleInput");
const cardDescInput = document.getElementById("cardDescInput");
const cardPriorityInput = document.getElementById("cardPriorityInput");
const cardDueInput = document.getElementById("cardDueInput");
const deleteCardBtn = document.getElementById("deleteCardBtn");

function openCardModal({ cardId = null, columnId = null }) {
  editingCardId = cardId;
  editingColumnIdForNewCard = columnId;

  if (cardId) {
    const card = state.cards[cardId];
    modalTitleEl.textContent = "Edit Kartu";
    cardTitleInput.value = card.title;
    cardDescInput.value = card.description || "";
    cardPriorityInput.value = card.priority;
    cardDueInput.value = card.dueDate || "";
    deleteCardBtn.classList.remove("hidden");
  } else {
    modalTitleEl.textContent = "Kartu Baru";
    cardForm.reset();
    cardPriorityInput.value = "medium";
    deleteCardBtn.classList.add("hidden");
  }

  modalEl.classList.remove("hidden");
  setTimeout(() => cardTitleInput.focus(), 0);
}

function closeCardModal() {
  modalEl.classList.add("hidden");
  editingCardId = null;
  editingColumnIdForNewCard = null;
  cardForm.reset();
}

cardForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = cardTitleInput.value.trim();
  if (!title) return;

  const payload = {
    title,
    description: cardDescInput.value.trim(),
    priority: cardPriorityInput.value,
    dueDate: cardDueInput.value || null,
  };

  if (editingCardId) {
    Object.assign(state.cards[editingCardId], payload);
    showToast("Kartu diperbarui");
  } else {
    const newId = uid("card");
    state.cards[newId] = { id: newId, createdAt: Date.now(), ...payload };
    const column = state.columns.find((c) => c.id === editingColumnIdForNewCard) || state.columns[0];
    column.cardIds.push(newId);
    showToast("Kartu ditambahkan");
  }

  saveState();
  closeCardModal();
  render();
});

deleteCardBtn.addEventListener("click", () => {
  if (!editingCardId) return;
  if (!confirm("Hapus kartu ini?")) return;
  state.columns.forEach((col) => {
    col.cardIds = col.cardIds.filter((id) => id !== editingCardId);
  });
  delete state.cards[editingCardId];
  saveState();
  closeCardModal();
  render();
  showToast("Kartu dihapus");
});

document.getElementById("closeModalBtn").addEventListener("click", closeCardModal);
document.getElementById("cancelModalBtn").addEventListener("click", closeCardModal);
modalEl.addEventListener("click", (e) => {
  if (e.target === modalEl) closeCardModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modalEl.classList.contains("hidden")) closeCardModal();
});

// ---------- Toast ----------

let toastTimeout = null;
function showToast(message) {
  const toastEl = document.getElementById("toast");
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.add("hidden"), 2200);
}

// ---------- Wire up global controls ----------

document.getElementById("addColumnBtn").addEventListener("click", addColumn);
document.getElementById("resetBoardBtn").addEventListener("click", resetBoard);
searchInput.addEventListener("input", render);

render();
