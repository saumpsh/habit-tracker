'use strict';

const STORAGE_KEY = 'habit-tap-v1';
const EMOJIS = ['💧', '💪', '📖', '🧘', '🏃', '🥗', '😴', '🦷', '💊', '✍️', '🎸', '🌱'];
const COLORS = ['#6c5ce7', '#0984e3', '#00b894', '#e17055', '#e84393', '#f0a500'];
const RADIUS = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const LONG_PRESS_MS = 500;

const $ = (sel) => document.querySelector(sel);
const haptic = (pattern) => navigator.vibrate?.(pattern); // no-op on iOS
const uid = () => Math.random().toString(36).slice(2, 9);

// ---------- Dates ----------
function dayKey(d = new Date()) {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// ---------- State ----------
// { habits: [{id, name, emoji, goal, color}], log: { 'YYYY-MM-DD': { habitId: count } } }
let state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.habits)) return saved;
  } catch { /* fall through to defaults */ }
  return {
    habits: [
      { id: uid(), name: 'Drink water', emoji: '💧', goal: 8, color: COLORS[1] },
      { id: uid(), name: 'Pushup sets', emoji: '💪', goal: 3, color: COLORS[3] },
      { id: uid(), name: 'Read', emoji: '📖', goal: 1, color: COLORS[2] },
    ],
    log: {},
  };
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function getCount(id, day = dayKey()) {
  return state.log[day]?.[id] || 0;
}
function setCount(id, value) {
  const day = dayKey();
  (state.log[day] ??= {})[id] = Math.max(0, value);
  save();
}
function streak(habit) {
  let d = new Date();
  let n = 0;
  if (getCount(habit.id) < habit.goal) d = addDays(d, -1); // today not done yet
  while (getCount(habit.id, dayKey(d)) >= habit.goal) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

// ---------- Rendering ----------
function render() {
  $('#date').textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long', month: 'short', day: 'numeric',
  });
  const list = $('#list');
  list.replaceChildren();
  if (!state.habits.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'No habits yet. Tap + to add one.';
    list.append(p);
  }
  state.habits.forEach((h) => list.append(buildCard(h)));
  updateSummary();
}

function updateSummary() {
  const done = state.habits.filter((h) => getCount(h.id) >= h.goal).length;
  $('#summary').textContent = `${done}/${state.habits.length} done`;
}

function buildCard(habit) {
  const el = document.createElement('article');
  el.className = 'card';
  el.style.setProperty('--c', habit.color);
  // Static markup only; user-provided text is set via textContent below.
  el.innerHTML = `
    <div class="ring">
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle class="track" cx="28" cy="28" r="${RADIUS}"/>
        <circle class="bar" cx="28" cy="28" r="${RADIUS}" stroke-dasharray="${CIRCUMFERENCE}"/>
      </svg>
      <span class="emoji"></span>
    </div>
    <div class="info">
      <div class="name"></div>
      <div class="meta"></div>
      <div class="week"></div>
    </div>
    <div class="count"></div>
    <button class="minus" aria-label="Decrease">−</button>`;
  el.querySelector('.emoji').textContent = habit.emoji;
  el.querySelector('.name').textContent = habit.name;

  const week = el.querySelector('.week');
  for (let i = 6; i >= 0; i--) {
    const dot = document.createElement('i');
    if (getCount(habit.id, dayKey(addDays(new Date(), -i))) >= habit.goal) dot.classList.add('hit');
    if (i === 0) dot.classList.add('today');
    week.append(dot);
  }

  updateCard(el, habit);
  bindPress(el, habit);
  return el;
}

function updateCard(el, habit) {
  const c = getCount(habit.id);
  const done = c >= habit.goal;
  const s = streak(habit);
  el.querySelector('.bar').style.strokeDashoffset = CIRCUMFERENCE * (1 - Math.min(c / habit.goal, 1));
  el.querySelector('.count').textContent = c;
  el.querySelector('.meta').textContent = `${c} / ${habit.goal}` + (s ? ` · 🔥 ${s} day${s > 1 ? 's' : ''}` : '');
  el.querySelector('.week i:last-child').classList.toggle('hit', done);
  el.classList.toggle('done', done);
}

function restartAnimation(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // force reflow so the animation replays
  el.classList.add(cls);
}

function bump(el, habit, delta) {
  const before = getCount(habit.id);
  setCount(habit.id, before + delta);
  const after = getCount(habit.id);
  if (after === before) return;

  updateCard(el, habit);
  updateSummary();
  restartAnimation(el.querySelector('.count'), 'pop');

  if (delta > 0 && before < habit.goal && after >= habit.goal) {
    haptic([20, 40, 20, 40, 60]);
    restartAnimation(el, 'celebrate');
    toast(`${habit.emoji} ${habit.name} — goal reached!`);
  } else {
    haptic(delta > 0 ? 12 : 6);
  }
}

// Tap = +1, long-press = edit, drag/scroll = cancel.
function bindPress(el, habit) {
  let timer;
  let active = false;
  let longFired = false;
  let startX = 0;
  let startY = 0;

  const cancel = () => {
    active = false;
    clearTimeout(timer);
    el.classList.remove('pressed');
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.minus')) return;
    active = true;
    longFired = false;
    startX = e.clientX;
    startY = e.clientY;
    el.classList.add('pressed');
    timer = setTimeout(() => {
      longFired = true;
      cancel();
      haptic(30);
      openSheet(habit);
    }, LONG_PRESS_MS);
  });
  el.addEventListener('pointermove', (e) => {
    if (active && Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancel();
  });
  el.addEventListener('pointerup', () => {
    if (!active) return;
    cancel();
    if (!longFired) bump(el, habit, 1);
  });
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.querySelector('.minus').addEventListener('click', (e) => {
    e.stopPropagation();
    bump(el, habit, -1);
  });
}

// ---------- Bottom sheet (add / edit) ----------
let editing = null;
let draft = {};

function openSheet(habit) {
  editing = habit || null;
  draft = habit ? { ...habit } : { name: '', emoji: EMOJIS[0], goal: 1, color: COLORS[0] };
  $('#sheetTitle').textContent = habit ? 'Edit habit' : 'New habit';
  $('#fName').value = draft.name;
  $('#fGoal').textContent = draft.goal;
  $('#deleteBtn').hidden = !habit;
  renderPickers();
  $('#sheet').classList.add('open');
  $('#scrim').classList.add('open');
}

function closeSheet() {
  $('#fName').blur();
  $('#sheet').classList.remove('open');
  $('#scrim').classList.remove('open');
}

function renderPickers() {
  const emojiBox = $('#emojiChips');
  emojiBox.replaceChildren();
  EMOJIS.forEach((emoji) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (emoji === draft.emoji ? ' sel' : '');
    b.textContent = emoji;
    b.onclick = () => { draft.emoji = emoji; haptic(8); renderPickers(); };
    emojiBox.append(b);
  });

  const colorBox = $('#colorChips');
  colorBox.replaceChildren();
  COLORS.forEach((color) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip color' + (color === draft.color ? ' sel' : '');
    b.style.background = color;
    b.setAttribute('aria-label', `Color ${color}`);
    b.onclick = () => { draft.color = color; haptic(8); renderPickers(); };
    colorBox.append(b);
  });
}

document.querySelectorAll('[data-step]').forEach((b) => {
  b.addEventListener('click', () => {
    draft.goal = Math.min(99, Math.max(1, draft.goal + Number(b.dataset.step)));
    $('#fGoal').textContent = draft.goal;
    haptic(8);
  });
});

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  draft.name = $('#fName').value.trim();
  if (!draft.name) return;
  if (editing) Object.assign(editing, draft);
  else state.habits.push({ ...draft, id: uid() });
  save();
  closeSheet();
  render();
});

$('#deleteBtn').addEventListener('click', () => {
  const index = state.habits.indexOf(editing);
  if (index < 0) return;
  const [removed] = state.habits.splice(index, 1);
  save();
  closeSheet();
  render();
  toast(`Deleted ${removed.name}`, 'Undo', () => {
    state.habits.splice(index, 0, removed);
    save();
    render();
  });
});

$('#addBtn').addEventListener('click', () => openSheet());
$('#scrim').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// ---------- Toast ----------
let toastTimer;
function toast(message, actionLabel, onAction) {
  const el = $('#toast');
  const btn = $('#toastAction');
  const hide = () => el.classList.remove('show');
  $('#toastMsg').textContent = message;
  btn.textContent = actionLabel || '';
  btn.onclick = () => { onAction?.(); hide(); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, 3500);
}

// ---------- Day rollover ----------
let shownDay = dayKey();
function refreshIfNewDay() {
  if (dayKey() !== shownDay) {
    shownDay = dayKey();
    render();
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
setInterval(refreshIfNewDay, 60_000);

// ---------- Boot ----------
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}
