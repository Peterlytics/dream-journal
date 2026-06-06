import {
  getAllEntries,
  getEntry,
  saveEntry,
  deleteEntry,
  createId,
  toDateKey,
  formatDisplayDate,
  formatShortDate,
  formatTime,
  compressImage,
  computeStreak,
  moodGradient,
  entriesByDate,
} from "./storage.js";

import {
  createLoaderField,
  createAmbientField,
  createComposeField,
  wait,
} from "./letters.js";

const EMOJIS = ["🌙", "☁", "✨", "🌸", "🌊", "🍃", "💫", "🦋", "🌿", "🕊", "💭", "🫧", "🌅", "🔮", "🤍", "🌈"];
const PRESET_TAGS = [
  "grateful", "anxious", "peaceful", "excited", "lonely",
  "hopeful", "tired", "inspired", "nostalgic", "content",
  "overwhelmed", "loved", "curious", "restless", "calm",
];

const state = {
  entries: [],
  byDate: {},
  view: "home",
  navStack: [],
  contextDate: toDateKey(),
  editId: null,
  calendarYear: new Date().getFullYear(),
  calendarMonth: new Date().getMonth(),
  selectedTags: new Set(),
  feelingsPhotos: [],
  travelPhotos: [],
  lastSavedDate: null,
  composeFields: {},
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

let ambientField;
let loaderField;

async function init() {
  const loaderCanvas = $("#loaderCanvas");
  loaderField = createLoaderField(loaderCanvas);
  loaderField.start();

  await Promise.all([loadEntries(), wait(2200)]);

  loaderField.stop();
  $("#loader").classList.add("fade-out");
  $("#app").classList.remove("hidden");

  const ambientCanvas = $("#ambientCanvas");
  ambientField = createAmbientField(ambientCanvas);
  ambientField.start();

  setupEmojiPicker();
  setupTags();
  setupForms();
  setupNavigation();
  setupCalendarNav();
  renderAll();

  setTimeout(() => $("#loader").remove(), 900);
}

async function loadEntries() {
  state.entries = await getAllEntries();
  state.byDate = entriesByDate(state.entries);
}

function renderAll() {
  renderStreak();
  renderCalendar();
  renderRecent();
}

function renderStreak() {
  $("#streakCount").textContent = computeStreak(state.entries);
}

function renderCalendar() {
  const { calendarYear, calendarMonth } = state;
  const monthLabel = new Date(calendarYear, calendarMonth).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  $("#calendarMonth").textContent = monthLabel;

  const grid = $("#calendarGrid");
  grid.innerHTML = "";

  const first = new Date(calendarYear, calendarMonth, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const todayKey = toDateKey();

  for (let i = 0; i < startDay; i++) {
    const empty = document.createElement("div");
    empty.className = "cal-day empty";
    grid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(calendarYear, calendarMonth, d);
    const key = toDateKey(date);
    const dayEntries = state.byDate[key] || [];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day";
    btn.dataset.date = key;
    btn.setAttribute("role", "gridcell");

    if (key === todayKey) btn.classList.add("today");

    if (dayEntries.length > 0) {
      btn.classList.add("journaled");
      if (state.lastSavedDate === key) btn.classList.add("new-fill");

      const feelings = dayEntries.filter((e) => e.type === "feelings");
      const avgMood = feelings.length
        ? feelings.reduce((s, e) => s + (e.moodLevel || 5), 0) / feelings.length
        : 5;
      const [fillA, fillB] = moodGradient(Math.round(avgMood));
      btn.style.setProperty("--fill-a", fillA);
      btn.style.setProperty("--fill-b", fillB);

      const dots = document.createElement("span");
      dots.className = "day-dots";
      const types = new Set(dayEntries.map((e) => e.type));
      if (types.has("feelings")) {
        const dot = document.createElement("span");
        dot.className = "day-dot";
        dot.style.background = "var(--feelings)";
        dots.appendChild(dot);
      }
      if (types.has("travel")) {
        const dot = document.createElement("span");
        dot.className = "day-dot";
        dot.style.background = "var(--travel)";
        dots.appendChild(dot);
      }
      btn.appendChild(dots);
    }

    const num = document.createElement("span");
    num.className = "day-num";
    num.textContent = d;
    btn.appendChild(num);

    btn.addEventListener("click", () => openDay(key));
    grid.appendChild(btn);
  }

  if (state.lastSavedDate) {
    setTimeout(() => { state.lastSavedDate = null; }, 1000);
  }
}

function renderRecent() {
  const list = $("#recentList");
  const empty = $("#emptyRecent");
  const sorted = [...state.entries].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
  const recent = sorted.slice(0, 5);

  list.innerHTML = "";
  if (recent.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  recent.forEach((entry, i) => {
    list.appendChild(buildEntryCard(entry, i * 0.06));
  });
}

function buildEntryCard(entry, delay = 0) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = `entry-card type-${entry.type}`;
  card.style.animationDelay = `${delay}s`;

  if (entry.type === "feelings") {
    const emoji = document.createElement("span");
    emoji.className = "entry-emoji";
    emoji.textContent = entry.emoji || "🌙";
    card.appendChild(emoji);
  } else if (entry.photos?.[0]) {
    const img = document.createElement("img");
    img.className = "entry-thumb";
    img.src = entry.photos[0];
    img.alt = "";
    card.appendChild(img);
  } else {
    const icon = document.createElement("span");
    icon.className = "entry-emoji";
    icon.textContent = "✧";
    card.appendChild(icon);
  }

  const meta = document.createElement("div");
  meta.className = "entry-meta";
  const title = document.createElement("div");
  title.className = "entry-meta-title";
  title.textContent =
    entry.type === "feelings"
      ? entry.text?.slice(0, 40) || "A quiet feeling"
      : entry.tripName || entry.location || "A journey";
  const sub = document.createElement("div");
  sub.className = "entry-meta-sub";
  sub.textContent =
    entry.type === "feelings"
      ? `${formatShortDate(entry.date)} · mood ${entry.moodLevel}/10`
      : entry.location || formatShortDate(entry.date);
  meta.appendChild(title);
  meta.appendChild(sub);
  card.appendChild(meta);

  const time = document.createElement("span");
  time.className = "entry-time";
  time.textContent = formatTime(entry.createdAt);
  card.appendChild(time);

  card.addEventListener("click", () => openRead(entry.id));
  return card;
}

function openDay(key) {
  state.contextDate = key;
  state.navStack.push("home");
  showView("day");

  $("#dayTitle").textContent = formatDisplayDate(key);
  const entries = state.byDate[key] || [];
  $("#daySub").textContent =
    entries.length === 0
      ? "No entries yet"
      : `${entries.length} entr${entries.length === 1 ? "y" : "ies"}`;

  const list = $("#dayEntryList");
  const empty = $("#emptyDay");
  list.innerHTML = "";

  if (entries.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  entries.forEach((entry, i) => {
    list.appendChild(buildEntryCard(entry, i * 0.05));
  });
}

function openRead(id) {
  state.editId = id;
  state.navStack.push(state.view);
  showView("read");
  renderRead(id);
}

async function renderRead(id) {
  const entry = await getEntry(id);
  if (!entry) return;

  $("#readTitle").textContent =
    entry.type === "feelings" ? "Feeling" : entry.tripName || "Journey";

  const article = $("#readContent");
  article.innerHTML = "";

  if (entry.type === "feelings") {
    article.innerHTML = `
      <div class="read-emoji">${entry.emoji || "🌙"}</div>
      <div class="read-mood-bar"><div class="read-mood-fill" style="width:0" data-mood="${entry.moodLevel}"></div></div>
      ${entry.tags?.length ? `<div class="read-tags">${entry.tags.map((t) => `<span class="read-tag">${t}</span>`).join("")}</div>` : ""}
      <div class="read-body">${escapeHtml(entry.text || "")}</div>
      ${renderPhotoGrid(entry.photos)}
    `;
    requestAnimationFrame(() => {
      const fill = article.querySelector(".read-mood-fill");
      if (fill) fill.style.width = `${(entry.moodLevel / 10) * 100}%`;
    });
  } else {
    article.innerHTML = `
      ${entry.location ? `<div class="read-location">${escapeHtml(entry.location)}</div>` : ""}
      ${entry.startDate || entry.endDate ? `<div class="read-dates">${formatTripDates(entry)}</div>` : ""}
      <div class="read-body">${escapeHtml(entry.text || "")}</div>
      ${renderPhotoGrid(entry.photos)}
    `;
  }

  $("#editEntry").onclick = () => openEdit(entry);
}

function renderPhotoGrid(photos) {
  if (!photos?.length) return "";
  return `<div class="read-photos">${photos.map((p) => `<img src="${p}" alt="" />`).join("")}</div>`;
}

function formatTripDates(entry) {
  const fmt = (d) =>
    d ? new Date(d + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  if (entry.startDate && entry.endDate) return `${fmt(entry.startDate)} — ${fmt(entry.endDate)}`;
  return fmt(entry.startDate || entry.endDate);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openEdit(entry) {
  state.editId = entry.id;
  state.contextDate = entry.date;
  if (entry.type === "feelings") {
    populateFeelingsForm(entry);
    showView("feelings");
  } else {
    populateTravelForm(entry);
    showView("travel");
  }
}

function showView(name) {
  state.view = name;
  $$(".view").forEach((v) => v.classList.remove("active"));
  $(`#view${capitalize(name)}`)?.classList.add("active");

  if (name === "feelings") ensureComposeField("feelingsFloatCanvas");
  if (name === "travel") ensureComposeField("travelFloatCanvas");
  if (name === "home") renderAll();
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function ensureComposeField(canvasId) {
  if (state.composeFields[canvasId]) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const field = createComposeField(canvas);
  field.start();
  state.composeFields[canvasId] = field;
}

function setupNavigation() {
  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (!nav) return;
    const target = nav.dataset.nav;

    if (target === "home") {
      state.navStack = [];
      showView("home");
    } else if (target === "back") {
      const prev = state.navStack.pop() || "home";
      showView(prev);
    } else if (target === "feelings-new") {
      state.navStack.push(state.view);
      resetFeelingsForm();
      showView("feelings");
    } else if (target === "travel-new") {
      state.navStack.push(state.view);
      resetTravelForm();
      showView("travel");
    }
  });
}

function setupCalendarNav() {
  $("#prevMonth").addEventListener("click", () => {
    state.calendarMonth -= 1;
    if (state.calendarMonth < 0) {
      state.calendarMonth = 11;
      state.calendarYear -= 1;
    }
    renderCalendar();
  });
  $("#nextMonth").addEventListener("click", () => {
    state.calendarMonth += 1;
    if (state.calendarMonth > 11) {
      state.calendarMonth = 0;
      state.calendarYear += 1;
    }
    renderCalendar();
  });
}

function setupEmojiPicker() {
  const picker = $("#emojiPicker");
  EMOJIS.forEach((emoji, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `emoji-btn${i === 0 ? " selected" : ""}`;
    btn.textContent = emoji;
    btn.addEventListener("click", () => {
      $$(".emoji-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      $("#feelingsEmoji").value = emoji;
    });
    picker.appendChild(btn);
  });
}

function setupTags() {
  const cloud = $("#tagCloud");
  PRESET_TAGS.forEach((tag) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "tag-chip";
    chip.textContent = tag;
    chip.addEventListener("click", () => toggleTag(tag, chip));
    cloud.appendChild(chip);
  });

  $("#addTagBtn").addEventListener("click", addCustomTag);
  $("#customTag").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addCustomTag();
    }
  });
}

function toggleTag(tag, chip) {
  if (state.selectedTags.has(tag)) {
    state.selectedTags.delete(tag);
    chip.classList.remove("active");
  } else {
    state.selectedTags.add(tag);
    chip.classList.add("active");
  }
  renderSelectedTags();
}

function addCustomTag() {
  const input = $("#customTag");
  const tag = input.value.trim().toLowerCase();
  if (!tag || state.selectedTags.has(tag)) return;
  state.selectedTags.add(tag);
  input.value = "";

  const cloud = $("#tagCloud");
  let chip = [...cloud.querySelectorAll(".tag-chip")].find((c) => c.textContent === tag);
  if (!chip) {
    chip = document.createElement("button");
    chip.type = "button";
    chip.className = "tag-chip active";
    chip.textContent = tag;
    chip.addEventListener("click", () => toggleTag(tag, chip));
    cloud.appendChild(chip);
  } else {
    chip.classList.add("active");
  }
  renderSelectedTags();
}

function renderSelectedTags() {
  const container = $("#selectedTags");
  container.innerHTML = "";
  state.selectedTags.forEach((tag) => {
    const span = document.createElement("span");
    span.className = "selected-tag";
    span.innerHTML = `${tag} <button type="button" aria-label="Remove tag">×</button>`;
    span.querySelector("button").addEventListener("click", () => {
      state.selectedTags.delete(tag);
      const chip = [...$("#tagCloud").querySelectorAll(".tag-chip")].find(
        (c) => c.textContent === tag
      );
      chip?.classList.remove("active");
      renderSelectedTags();
    });
    container.appendChild(span);
  });
}

function setupForms() {
  const slider = $("#moodSlider");
  slider.addEventListener("input", () => {
    $("#moodValue").textContent = slider.value;
  });

  $("#feelingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitFeelings();
  });

  $("#travelForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitTravel();
  });

  $("#feelingsPhotoInput").addEventListener("change", (e) =>
    handlePhotos(e, "feelings")
  );
  $("#travelPhotoInput").addEventListener("change", (e) =>
    handlePhotos(e, "travel")
  );

  $("#deleteFeelings").addEventListener("click", () => deleteCurrent("feelings"));
  $("#deleteTravel").addEventListener("click", () => deleteCurrent("travel"));
}

async function handlePhotos(e, type) {
  const files = [...e.target.files];
  e.target.value = "";
  const arr = type === "feelings" ? state.feelingsPhotos : state.travelPhotos;
  for (const file of files) {
    const data = await compressImage(file);
    arr.push(data);
  }
  renderPhotoGridUI(type);
}

function renderPhotoGridUI(type) {
  const grid = type === "feelings" ? $("#feelingsPhotos") : $("#travelPhotos");
  const arr = type === "feelings" ? state.feelingsPhotos : state.travelPhotos;
  grid.innerHTML = "";
  arr.forEach((src, i) => {
    const item = document.createElement("div");
    item.className = "photo-item";
    item.innerHTML = `<img src="${src}" alt="" /><button type="button" class="photo-remove" aria-label="Remove">×</button>`;
    item.querySelector(".photo-remove").addEventListener("click", () => {
      arr.splice(i, 1);
      renderPhotoGridUI(type);
    });
    grid.appendChild(item);
  });
}

function resetFeelingsForm() {
  state.editId = null;
  state.selectedTags.clear();
  $("#feelingsId").value = "";
  $("#feelingsDate").value = state.contextDate;
  $("#feelingsText").value = "";
  $("#moodSlider").value = 5;
  $("#moodValue").textContent = "5";
  $("#feelingsEmoji").value = "🌙";
  $$(".emoji-btn").forEach((b, i) => b.classList.toggle("selected", i === 0));
  $$(".tag-chip").forEach((c) => c.classList.remove("active"));
  state.feelingsPhotos = [];
  renderPhotoGridUI("feelings");
  renderSelectedTags();
  $("#deleteFeelings").classList.add("hidden");
}

function populateFeelingsForm(entry) {
  state.editId = entry.id;
  state.selectedTags = new Set(entry.tags || []);
  $("#feelingsId").value = entry.id;
  $("#feelingsDate").value = entry.date;
  $("#feelingsText").value = entry.text || "";
  $("#moodSlider").value = entry.moodLevel || 5;
  $("#moodValue").textContent = entry.moodLevel || 5;
  $("#feelingsEmoji").value = entry.emoji || "🌙";
  $$(".emoji-btn").forEach((b) => {
    b.classList.toggle("selected", b.textContent === entry.emoji);
  });
  $$(".tag-chip").forEach((c) => {
    c.classList.toggle("active", state.selectedTags.has(c.textContent));
  });
  state.feelingsPhotos = [...(entry.photos || [])];
  renderPhotoGridUI("feelings");
  renderSelectedTags();
  $("#deleteFeelings").classList.remove("hidden");
}

function resetTravelForm() {
  state.editId = null;
  $("#travelId").value = "";
  $("#travelDate").value = state.contextDate;
  $("#tripName").value = "";
  $("#location").value = "";
  $("#startDate").value = "";
  $("#endDate").value = "";
  $("#travelText").value = "";
  state.travelPhotos = [];
  renderPhotoGridUI("travel");
  $("#deleteTravel").classList.add("hidden");
}

function populateTravelForm(entry) {
  state.editId = entry.id;
  $("#travelId").value = entry.id;
  $("#travelDate").value = entry.date;
  $("#tripName").value = entry.tripName || "";
  $("#location").value = entry.location || "";
  $("#startDate").value = entry.startDate || "";
  $("#endDate").value = entry.endDate || "";
  $("#travelText").value = entry.text || "";
  state.travelPhotos = [...(entry.photos || [])];
  renderPhotoGridUI("travel");
  $("#deleteTravel").classList.remove("hidden");
}

async function submitFeelings() {
  const id = $("#feelingsId").value || createId();
  const now = new Date().toISOString();
  const existing = state.editId ? await getEntry(state.editId) : null;

  const entry = {
    id,
    type: "feelings",
    date: $("#feelingsDate").value || state.contextDate,
    emoji: $("#feelingsEmoji").value,
    moodLevel: Number($("#moodSlider").value),
    tags: [...state.selectedTags],
    text: $("#feelingsText").value.trim(),
    photos: state.feelingsPhotos,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  await saveEntry(entry);
  state.lastSavedDate = entry.date;
  state.contextDate = entry.date;
  await loadEntries();
  state.navStack = ["home"];
  showView("home");
}

async function submitTravel() {
  const id = $("#travelId").value || createId();
  const now = new Date().toISOString();
  const existing = state.editId ? await getEntry(state.editId) : null;

  const entry = {
    id,
    type: "travel",
    date: $("#travelDate").value || state.contextDate,
    tripName: $("#tripName").value.trim(),
    location: $("#location").value.trim(),
    startDate: $("#startDate").value,
    endDate: $("#endDate").value,
    text: $("#travelText").value.trim(),
    photos: state.travelPhotos,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  await saveEntry(entry);
  state.lastSavedDate = entry.date;
  state.contextDate = entry.date;
  await loadEntries();
  state.navStack = ["home"];
  showView("home");
}

async function deleteCurrent(type) {
  if (!state.editId) return;
  const label = type === "feelings" ? "this feeling" : "this journey";
  if (!confirm(`Delete ${label}?`)) return;
  await deleteEntry(state.editId);
  await loadEntries();
  state.navStack = ["home"];
  showView("home");
}

init();
