const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DB_NAME = "there";
const STORE = "entries";

const app = document.getElementById("app");
const cameraInput = document.getElementById("camera-input");
const galleryInput = document.getElementById("gallery-input");

let db;
let entries = [];
let query = "";
let sort = "date-newest";
let view = { name: "list" };
let draft = emptyDraft();
let photoUrl = null;

function emptyDraft() {
  return { id: null, name: "", location: "", notes: "", photo: null, savedAt: null };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatSavedAt(ms) {
  const d = new Date(ms);
  return `${pad2(d.getDate())}${MONTHS[d.getMonth()]}${pad2(d.getFullYear() % 100)}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function loadEntries() {
  const tx = db.transaction(STORE, "readonly");
  const store = tx.objectStore(STORE);
  const req = store.getAll();
  const rows = await new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  await txDone(tx);
  entries = rows;
}

async function saveEntry(entry) {
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  if (entry.id == null) {
    const copy = { ...entry };
    delete copy.id;
    store.add(copy);
  } else {
    store.put(entry);
  }
  await txDone(tx);
  await loadEntries();
}

async function deleteEntry(id) {
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
  await loadEntries();
}

function matchesQuery(entry) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [entry.name, entry.location, entry.notes].some((value) =>
    String(value || "").toLowerCase().includes(q)
  );
}

function sortedEntries() {
  const list = entries.filter(matchesQuery).slice();
  list.sort((a, b) => {
    if (sort === "name-az") return String(a.name || "").localeCompare(String(b.name || ""));
    if (sort === "name-za") return String(b.name || "").localeCompare(String(a.name || ""));
    if (sort === "date-oldest") return a.savedAt - b.savedAt;
    return b.savedAt - a.savedAt;
  });
  return list;
}

function revokePhotoUrl() {
  if (photoUrl) {
    URL.revokeObjectURL(photoUrl);
    photoUrl = null;
  }
}

function photoSrc(blob) {
  revokePhotoUrl();
  if (!blob) return "";
  photoUrl = URL.createObjectURL(blob);
  return photoUrl;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderList() {
  const items = sortedEntries();
  app.innerHTML = `
    <h1>THERE</h1>
    <section>
      <div class="toolbar">
        <label for="search">Search</label>
        <input id="search" type="search" value="${escapeHtml(query)}">
        <label for="sort">Sort</label>
        <select id="sort">
          <option value="name-az"${sort === "name-az" ? " selected" : ""}>Name A-Z</option>
          <option value="name-za"${sort === "name-za" ? " selected" : ""}>Name Z-A</option>
          <option value="date-newest"${sort === "date-newest" ? " selected" : ""}>Date newest first</option>
          <option value="date-oldest"${sort === "date-oldest" ? " selected" : ""}>Date oldest first</option>
        </select>
      </div>
      <ul class="list">
        ${items.map((entry) => `
          <li><button type="button" data-open="${entry.id}">${escapeHtml(entry.name)}</button></li>
        `).join("")}
      </ul>
    </section>
    <div class="actions">
      <button type="button" class="gold" id="add">Add</button>
    </div>
  `;
  document.getElementById("search").addEventListener("input", (event) => {
    query = event.target.value;
    renderList();
    const search = document.getElementById("search");
    search.focus();
    search.setSelectionRange(query.length, query.length);
  });
  document.getElementById("sort").addEventListener("change", (event) => {
    sort = event.target.value;
    renderList();
  });
  document.getElementById("add").addEventListener("click", () => {
    draft = emptyDraft();
    view = { name: "edit" };
    render();
  });
  app.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", () => {
      view = { name: "detail", id: Number(button.getAttribute("data-open")) };
      render();
    });
  });
}

function currentEntry() {
  return entries.find((entry) => entry.id === view.id) || null;
}

function renderDetail() {
  const entry = currentEntry();
  if (!entry) {
    view = { name: "list" };
    renderList();
    return;
  }
  const src = photoSrc(entry.photo);
  app.innerHTML = `
    <h1>THERE</h1>
    <section>
      <label>Item name</label>
      <p class="field-value">${escapeHtml(entry.name)}</p>
      <label>Location description</label>
      <p class="field-value">${escapeHtml(entry.location)}</p>
      <label>Photo</label>
      ${src ? `<img class="photo" alt="" src="${src}">` : `<p class="field-value"></p>`}
      <label>Notes</label>
      <p class="field-value">${escapeHtml(entry.notes)}</p>
      <p class="saved-at">${formatSavedAt(entry.savedAt)}</p>
    </section>
    <div class="actions">
      <button type="button" id="edit">Edit</button>
      <button type="button" id="delete">Delete</button>
      <button type="button" id="back">Back</button>
    </div>
  `;
  document.getElementById("edit").addEventListener("click", () => {
    draft = {
      id: entry.id,
      name: entry.name || "",
      location: entry.location || "",
      notes: entry.notes || "",
      photo: entry.photo || null,
      savedAt: entry.savedAt
    };
    view = { name: "edit" };
    render();
  });
  document.getElementById("delete").addEventListener("click", async () => {
    await deleteEntry(entry.id);
    view = { name: "list" };
    render();
  });
  document.getElementById("back").addEventListener("click", () => {
    view = { name: "list" };
    render();
  });
}

function renderEdit() {
  const src = photoSrc(draft.photo);
  app.innerHTML = `
    <h1>THERE</h1>
    <section>
      <label for="name">Item name</label>
      <input id="name" type="text" value="${escapeHtml(draft.name)}">
      <label for="location">Location description</label>
      <input id="location" type="text" value="${escapeHtml(draft.location)}">
      <label>Photo</label>
      <div class="row">
        <button type="button" id="camera">Camera</button>
        <button type="button" id="gallery">Gallery</button>
      </div>
      ${src ? `<img class="photo" alt="" src="${src}">` : ""}
      <label for="notes">Notes</label>
      <textarea id="notes">${escapeHtml(draft.notes)}</textarea>
      ${draft.savedAt ? `<p class="saved-at">${formatSavedAt(draft.savedAt)}</p>` : ""}
    </section>
    <div class="actions">
      <button type="button" class="gold" id="save">Save</button>
      <button type="button" id="back">Back</button>
    </div>
  `;
  const nameInput = document.getElementById("name");
  const locationInput = document.getElementById("location");
  const notesInput = document.getElementById("notes");
  const sync = () => {
    draft.name = nameInput.value;
    draft.location = locationInput.value;
    draft.notes = notesInput.value;
  };
  nameInput.addEventListener("input", sync);
  locationInput.addEventListener("input", sync);
  notesInput.addEventListener("input", sync);
  document.getElementById("camera").addEventListener("click", () => {
    sync();
    cameraInput.value = "";
    cameraInput.click();
  });
  document.getElementById("gallery").addEventListener("click", () => {
    sync();
    galleryInput.value = "";
    galleryInput.click();
  });
  document.getElementById("save").addEventListener("click", async () => {
    sync();
    const record = {
      name: draft.name,
      location: draft.location,
      notes: draft.notes,
      photo: draft.photo,
      savedAt: Date.now()
    };
    if (draft.id != null) record.id = draft.id;
    await saveEntry(record);
    view = { name: "list" };
    render();
  });
  document.getElementById("back").addEventListener("click", () => {
    if (draft.id != null) {
      view = { name: "detail", id: draft.id };
    } else {
      view = { name: "list" };
    }
    render();
  });
}

function onPhotoChosen(file) {
  if (!file) return;
  draft.photo = file;
  renderEdit();
}

function render() {
  if (view.name === "detail") renderDetail();
  else if (view.name === "edit") renderEdit();
  else renderList();
}

cameraInput.addEventListener("change", () => onPhotoChosen(cameraInput.files && cameraInput.files[0]));
galleryInput.addEventListener("change", () => onPhotoChosen(galleryInput.files && galleryInput.files[0]));

async function start() {
  if (navigator.storage && navigator.storage.persist) {
    try { await navigator.storage.persist(); } catch (_) {}
  }
  db = await openDb();
  await loadEntries();
  render();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js");
  }
}

start();
