'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90CAF9', // J - blue
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

// ===== Skins =====
// Each skin: { name, colors[] (0 = null, 1–7 per piece), background (null = CSS theme),
// gridColor (string or fn(isLight)), draw(ctx, px, py, size, color) }.
// draw() receives pixel coordinates; drawBlock() handles globalAlpha and save/restore.

const SKIN_STORAGE_KEY = 'tetris-skin';
const DEFAULT_SKIN = 'retro';

const shadeCache = new Map();
// Mix a #rrggbb color towards white (amt > 0) or black (amt < 0). amt in [-1, 1].
function shade(hex, amt) {
  const key = hex + amt;
  let out = shadeCache.get(key);
  if (out) return out;
  const n = parseInt(hex.slice(1), 16);
  const target = amt > 0 ? 255 : 0;
  const a = Math.abs(amt);
  const mix = v => Math.round(v + (target - v) * a);
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  out = `rgb(${r},${g},${b})`;
  shadeCache.set(key, out);
  return out;
}

function roundRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

const SKINS = {
  retro: {
    name: 'Retro',
    colors: COLORS,
    background: null,
    gridColor: isLight => (isLight ? '#c8c8dc' : '#22222e'),
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },

  neon: {
    name: 'Neón',
    colors: [null, '#00f0ff', '#fff200', '#e040fb', '#39ff14', '#ff1744', '#2979ff', '#ff9100'],
    background: '#000000',
    gridColor: '#101820',
    draw(context, px, py, size, color) {
      const inset = 3;
      context.shadowColor = color;
      context.shadowBlur = size * 0.5;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + inset, py + inset, size - inset * 2, size - inset * 2);
      context.fillStyle = shade(color, -0.55);
      context.fillRect(px + inset + 1, py + inset + 1, size - inset * 2 - 2, size - inset * 2 - 2);
      context.shadowBlur = 0;
      // bright core
      const core = Math.round(size * 0.3);
      context.fillStyle = shade(color, 0.35);
      context.fillRect(px + core, py + core, size - core * 2, size - core * 2);
    },
  },

  pastel: {
    name: 'Pastel',
    colors: [null, '#a0e7e5', '#fdfd96', '#d7b8f3', '#b5ead7', '#ffb3ba', '#aec6ef', '#ffdfba'],
    background: null,
    gridColor: isLight => (isLight ? '#d6d0e6' : '#26243a'),
    draw(context, px, py, size, color) {
      const inset = 2;
      const w = size - inset * 2;
      const r = size * 0.25;
      roundRectPath(context, px + inset, py + inset, w, w, r);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = shade(color, -0.18);
      context.lineWidth = 1;
      context.stroke();
      // soft top highlight
      roundRectPath(context, px + inset + 3, py + inset + 2, w - 6, w * 0.3, r * 0.6);
      context.fillStyle = 'rgba(255,255,255,0.4)';
      context.fill();
    },
  },

  pixel: {
    name: 'Pixel art',
    colors: [null, '#00bcd4', '#ffeb3b', '#9c27b0', '#4caf50', '#f44336', '#64b5f6', '#ff9800'],
    background: null,
    gridColor: isLight => (isLight ? '#bcbcd4' : '#1c1c28'),
    draw(context, px, py, size, color) {
      const p = Math.max(2, Math.round(size / 10)); // texture "pixel" size
      const x0 = px + 1, y0 = py + 1, s = size - 2;
      // 1px dark border
      context.fillStyle = shade(color, -0.6);
      context.fillRect(x0, y0, s, s);
      const ix = x0 + 1, iy = y0 + 1, is = s - 2;
      context.fillStyle = color;
      context.fillRect(ix, iy, is, is);
      // bevel: light top/left, dark bottom/right
      context.fillStyle = shade(color, 0.4);
      context.fillRect(ix, iy, is, p);
      context.fillRect(ix, iy, p, is);
      context.fillStyle = shade(color, -0.3);
      context.fillRect(ix, iy + is - p, is, p);
      context.fillRect(ix + is - p, iy, p, is);
      // checker dither in the interior
      context.fillStyle = shade(color, -0.12);
      let row = 0;
      for (let yy = iy + p * 2; yy + p <= iy + is - p * 2; yy += p, row++) {
        for (let xx = ix + p * 2 + (row % 2) * p; xx + p <= ix + is - p * 2; xx += p * 2) {
          context.fillRect(xx, yy, p, p);
        }
      }
      // shine pixel
      context.fillStyle = shade(color, 0.75);
      context.fillRect(ix + p, iy + p, p, p);
    },
  },
};

function loadSkinKey() {
  let stored = null;
  try { stored = localStorage.getItem(SKIN_STORAGE_KEY); } catch (_) { /* storage unavailable */ }
  return stored && Object.prototype.hasOwnProperty.call(SKINS, stored) ? stored : DEFAULT_SKIN;
}

let skinKey = loadSkinKey();
let activeSkin = SKINS[skinKey];

function skinGridColor() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const g = activeSkin.gridColor;
  return typeof g === 'function' ? g(isLight) : g;
}

// Fill the canvas background when the skin defines one (otherwise the CSS theme shows through).
function paintSkinBackground(context, cnv) {
  if (!activeSkin.background) return;
  context.fillStyle = activeSkin.background;
  context.fillRect(0, 0, cnv.width, cnv.height);
}
// ===== /Skins =====

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');

// ===== Pause menu (state) =====
const START_LEVEL_KEY = 'tetris-start-level';
const MAX_START_LEVEL = 15;
const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'KeyX', 'Space']);
// Keys pressed while the menu was open are ignored until released (avoids auto-repeat moves on resume)
const heldDuringPause = new Set();
let startLevel = loadStartLevel();

function loadStartLevel() {
  let n = NaN;
  try { n = parseInt(localStorage.getItem(START_LEVEL_KEY), 10); } catch (_) {}
  return Number.isInteger(n) && n >= 1 && n <= MAX_START_LEVEL ? n : 1;
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  const linesBefore = lines;
  clearLines();
  trackCombo(lines - linesBefore);
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = activeSkin.colors[colorIndex];
  context.save();
  context.globalAlpha = alpha ?? 1;
  activeSkin.draw(context, x * size, y * size, size, color);
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = skinGridColor();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  paintSkinBackground(ctx, canvas);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  paintSkinBackground(nextCtx, nextCanvas);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  recordsOnGameOver();
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    hidePauseMenu();
    // Resume guard: don't count paused time towards gravity
    lastTime = performance.now();
    dropAccum = 0;
    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
  } else {
    cancelAnimationFrame(animId);
    showPauseMenu();
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  resetRecordsState();
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  hidePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (isTypingTarget(e.target)) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    e.preventDefault();
    if (!e.repeat) togglePause();
    return;
  }
  if (paused) { heldDuringPause.add(e.code); return; }
  if (heldDuringPause.has(e.code)) { if (GAME_KEYS.has(e.code)) e.preventDefault(); return; }
  if (gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

// ===== Pause menu =====
const pauseMenu = document.getElementById('pause-menu');
const pmResume = document.getElementById('pm-resume');
const pmRestart = document.getElementById('pm-restart');
const pmControlsBtn = document.getElementById('pm-controls-btn');
const pmControls = document.getElementById('pm-controls');
const pmStartLevel = document.getElementById('pm-start-level');

for (let i = 1; i <= MAX_START_LEVEL; i++) {
  const opt = document.createElement('option');
  opt.value = String(i);
  opt.textContent = String(i);
  pmStartLevel.appendChild(opt);
}
pmStartLevel.value = String(startLevel);

function showPauseMenu() {
  pmControls.classList.add('hidden');
  pmControlsBtn.setAttribute('aria-expanded', 'false');
  pmStartLevel.value = String(startLevel);
  pauseMenu.classList.remove('hidden');
  pmResume.focus();
}

function hidePauseMenu() {
  pauseMenu.classList.add('hidden');
  // Drop focus so Space/Enter can't re-trigger a menu button or the select during play
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
}

pmResume.addEventListener('click', () => { if (paused) togglePause(); });
pmRestart.addEventListener('click', init);
pmControlsBtn.addEventListener('click', () => {
  const open = pmControls.classList.toggle('hidden') === false;
  pmControlsBtn.setAttribute('aria-expanded', String(open));
});
pmStartLevel.addEventListener('change', () => {
  const n = parseInt(pmStartLevel.value, 10);
  if (!Number.isInteger(n) || n < 1 || n > MAX_START_LEVEL) return;
  startLevel = n;
  try { localStorage.setItem(START_LEVEL_KEY, String(n)); } catch (_) {}
});
document.addEventListener('keyup', e => heldDuringPause.delete(e.code));
window.addEventListener('blur', () => heldDuringPause.clear());

// Theme toggle
const themeToggle = document.getElementById('theme-toggle');
const savedTheme = localStorage.getItem('tetris-theme') || 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
themeToggle.checked = savedTheme === 'light';

themeToggle.addEventListener('change', () => {
  const theme = themeToggle.checked ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('tetris-theme', theme);
});

// ===== Skins: selector =====
const skinSelect = document.getElementById('skin-select');
skinSelect.value = skinKey;
document.documentElement.setAttribute('data-skin', skinKey);

function applySkin(key) {
  if (!Object.prototype.hasOwnProperty.call(SKINS, key)) key = DEFAULT_SKIN;
  skinKey = key;
  activeSkin = SKINS[key];
  skinSelect.value = key;
  document.documentElement.setAttribute('data-skin', key);
  try { localStorage.setItem(SKIN_STORAGE_KEY, key); } catch (_) { /* storage unavailable */ }
  // Redraw immediately so the change shows even while paused or after game over.
  if (current) draw();
  if (next) drawNext();
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // give keyboard focus back to the game
});
// Keep game keys (arrows, Space, P) from reaching the game while the select is focused.
skinSelect.addEventListener('keydown', e => e.stopPropagation());
// ===== /Skins: selector =====

// ===== Records =====
// localStorage['tetris-records'] = { top: [{name, score, lines, level}] (max 5, desc), bestCombo, maxLines }
const RECORDS_KEY = 'tetris-records';
const RECORDS_MAX = 5;
const RECORD_NAME_MAX = 12;
const RECORD_NAME_DEFAULT = 'AAA';

const overlayRecords = document.getElementById('overlay-records');
const recordForm = document.getElementById('record-form');
const recordNameInput = document.getElementById('record-name');
const recordSaveBtn = document.getElementById('record-save-btn');
const recordsOverlayList = document.getElementById('records-overlay');
const recordsOverlayStats = document.getElementById('records-overlay-stats');
const recordsSidebarList = document.getElementById('records-sidebar');
const recordsSidebarStats = document.getElementById('records-sidebar-stats');
const recordsResetBtn = document.getElementById('records-reset-btn');

// combo: consecutive locks that each cleared >= 1 line; maxCombo: best of the current game
let combo = 0, maxCombo = 0, pendingRecord = false, highlightIdx = -1;

function isTypingTarget(el) {
  return !!el && typeof el.matches === 'function' && el.matches('input[type="text"], textarea');
}

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

function toCount(v) {
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || typeof data !== 'object' || !Array.isArray(data.top)) return emptyRecords();
    const top = data.top
      .filter(r => r && typeof r === 'object' && typeof r.name === 'string' && Number.isFinite(r.score))
      .map(r => ({
        name: r.name.slice(0, RECORD_NAME_MAX),
        score: toCount(r.score),
        lines: toCount(r.lines),
        level: Math.max(1, toCount(r.level)),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, RECORDS_MAX);
    return { top, bestCombo: toCount(data.bestCombo), maxLines: toCount(data.maxLines) };
  } catch {
    return emptyRecords();
  }
}

function saveRecords(records) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // storage unavailable (private mode, quota): records just won't persist
  }
}

function qualifiesForTop(records, s) {
  if (s <= 0) return false;
  return records.top.length < RECORDS_MAX || s > records.top[records.top.length - 1].score;
}

function trackCombo(cleared) {
  if (cleared > 0) {
    combo++;
    if (combo > maxCombo) maxCombo = combo;
  } else {
    combo = 0;
  }
}

function resetRecordsState() {
  combo = 0;
  maxCombo = 0;
  pendingRecord = false;
  highlightIdx = -1;
  overlayRecords.classList.add('hidden');
  recordForm.classList.add('hidden');
}

function renderRecordsList(listEl, statsEl, records, compact) {
  listEl.replaceChildren();
  if (!records.top.length) {
    const li = document.createElement('li');
    li.className = 'records-empty';
    li.textContent = 'Sin records';
    listEl.appendChild(li);
  }
  const classes = ['rank', 'name', 'score', 'lines', 'lvl'];
  records.top.forEach((r, i) => {
    const li = document.createElement('li');
    if (i === highlightIdx) li.classList.add('highlight');
    const cells = [`${i + 1}.`, r.name, r.score.toLocaleString()];
    if (!compact) cells.push(`${r.lines} L`, `Nv ${r.level}`);
    cells.forEach((text, j) => {
      const span = document.createElement('span');
      span.className = classes[j];
      span.textContent = text;
      li.appendChild(span);
    });
    listEl.appendChild(li);
  });
  statsEl.textContent = `Mejor combo: ${records.bestCombo} · Máx. líneas: ${records.maxLines}`;
}

function refreshRecordsViews() {
  const records = loadRecords();
  renderRecordsList(recordsSidebarList, recordsSidebarStats, records, true);
  renderRecordsList(recordsOverlayList, recordsOverlayStats, records, false);
}

function recordsOnGameOver() {
  const records = loadRecords();
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords(records);
  highlightIdx = -1;
  pendingRecord = qualifiesForTop(records, score);
  recordForm.classList.toggle('hidden', !pendingRecord);
  overlayRecords.classList.remove('hidden');
  refreshRecordsViews();
  if (pendingRecord) {
    recordNameInput.value = RECORD_NAME_DEFAULT;
    recordNameInput.focus();
    recordNameInput.select();
  }
}

function submitRecord() {
  if (!pendingRecord) return;
  pendingRecord = false;
  const name = recordNameInput.value.trim().slice(0, RECORD_NAME_MAX) || RECORD_NAME_DEFAULT;
  const records = loadRecords();
  const entry = { name, score, lines, level };
  records.top.push(entry);
  records.top.sort((a, b) => b.score - a.score);
  records.top = records.top.slice(0, RECORDS_MAX);
  highlightIdx = records.top.indexOf(entry);
  saveRecords(records);
  recordNameInput.blur();
  recordForm.classList.add('hidden');
  refreshRecordsViews();
}

recordSaveBtn.addEventListener('click', submitRecord);
recordNameInput.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    e.preventDefault();
    submitRecord();
  }
});

recordsResetBtn.addEventListener('click', () => {
  recordsResetBtn.blur(); // keep Enter/Space from re-triggering it during play
  if (!confirm('¿Borrar todos los records?')) return;
  try {
    localStorage.removeItem(RECORDS_KEY);
  } catch {
    // storage unavailable: nothing to clear
  }
  highlightIdx = -1;
  refreshRecordsViews();
});

refreshRecordsViews();

init();
