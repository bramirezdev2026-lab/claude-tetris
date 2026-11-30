'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// ---- Skins ----
// Cada skin define su paleta (índice 0 = vacío), fondo del canvas (null = usa el tema CSS),
// color de la cuadrícula y la función que pinta una celda en píxeles.

function roundRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

const SKINS = {
  retro: {
    name: 'Retro',
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#90CAF9', '#ffb74d'],
    bg: null,
    grid: light => light ? '#c8c8dc' : '#22222e',
    drawCell(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },

  neon: {
    name: 'Neon',
    colors: [null, '#00f0ff', '#fff200', '#ff00ff', '#39ff14', '#ff073a', '#4d4dff', '#ff8c00'],
    bg: '#000000',
    grid: () => '#0d0d16',
    drawCell(context, px, py, size, color) {
      context.save();
      context.shadowColor = color;
      context.shadowBlur = 14;
      context.fillStyle = 'rgba(0,0,0,0.85)';
      context.fillRect(px + 3, py + 3, size - 6, size - 6);
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + 3, py + 3, size - 6, size - 6);
      context.shadowBlur = 6;
      context.fillStyle = color;
      context.globalAlpha *= 0.35;
      context.fillRect(px + 7, py + 7, size - 14, size - 14);
      context.restore();
    },
  },

  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6ef', '#fdf1a6', '#d9c2f0', '#bfe8c4', '#f7b9b9', '#c2d9f7', '#fcd5a8'],
    bg: null,
    grid: light => light ? '#dadaea' : '#262634',
    drawCell(context, px, py, size, color) {
      const r = size * 0.25;
      roundRectPath(context, px + 2, py + 2, size - 4, size - 4, r);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = shade(color, -0.12);
      context.lineWidth = 1.5;
      context.stroke();
      // brillo suave
      roundRectPath(context, px + 6, py + 5, size - 16, size * 0.22, r * 0.5);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fill();
    },
  },

  pixel: {
    name: 'Pixel art',
    colors: [null, '#3cbcfc', '#f8b800', '#9878f8', '#58d854', '#f83800', '#0058f8', '#fc7460'],
    bg: null,
    grid: light => light ? '#c8c8dc' : '#1e1e28',
    drawCell(context, px, py, size, color) {
      const p = Math.max(2, Math.floor(size / 10)); // tamaño de "pixel"
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      // bordes biselados
      context.fillStyle = shade(color, 0.25);
      context.fillRect(px, py, size, p);
      context.fillRect(px, py, p, size);
      context.fillStyle = shade(color, -0.3);
      context.fillRect(px, py + size - p, size, p);
      context.fillRect(px + size - p, py, p, size);
      // textura de tramado (dither) en el interior
      context.fillStyle = 'rgba(0,0,0,0.15)';
      for (let yy = p * 2; yy < size - p * 2; yy += p)
        for (let xx = p * 2; xx < size - p * 2; xx += p)
          if (((xx + yy) / p) % 2 === 0) context.fillRect(px + xx, py + yy, p, p);
      // destello
      context.fillStyle = 'rgba(255,255,255,0.8)';
      context.fillRect(px + p, py + p, p * 2, p);
      context.fillRect(px + p, py + p, p, p * 2);
      context.strokeStyle = 'rgba(0,0,0,0.6)';
      context.lineWidth = 1;
      context.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
    },
  },
};

let skin = SKINS[localStorage.getItem('tetris-skin')] || SKINS.retro;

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
const MAX_START_LEVEL = 10;
const RESUME_INPUT_LOCK_MS = 150; // ignora teclas justo después de reanudar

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
const pauseMenu = document.getElementById('pause-menu');
const pauseMain = document.getElementById('pause-main');
const pauseControls = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const showControlsBtn = document.getElementById('show-controls-btn');
const controlsBackBtn = document.getElementById('controls-back-btn');
const startLevelSelect = document.getElementById('start-level-select');

const newRecordMsg = document.getElementById('new-record-msg');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const recordsSection = document.getElementById('records');
const recordsBody = document.getElementById('records-body');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetRecordsBtn = document.getElementById('reset-records-btn');

const RECORDS_KEY = 'tetris-records';
const LAST_NAME_KEY = 'tetris-last-name';
const MAX_RECORDS = 5;

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let gameStartLevel;          // nivel con el que empezó la partida actual
let inputLockUntil = 0;      // timestamp hasta el que se ignoran inputs tras reanudar
let ignoreRepeats = false;   // ignora auto-repeat de teclas mantenidas desde el menú

let started = false;  // false hasta que se pulsa "Jugar" en la pantalla de inicio
let combo, maxCombo;  // combo = piezas consecutivas que limpian líneas
let pendingRecord = false; // la partida terminada entra en el top y aún no se ha guardado

function loadStartLevel() {
  const n = parseInt(localStorage.getItem('tetris-start-level'), 10);
  return n >= 1 && n <= MAX_START_LEVEL ? n : 1;
}

let startLevel = loadStartLevel(); // nivel elegido para la próxima partida

function computeDropInterval(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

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
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    score += (LINE_SCORES[cleared] || 0) * level;
    level = gameStartLevel + Math.floor(lines / 10);
    dropInterval = computeDropInterval(level);
    updateHUD();
  } else {
    combo = 0;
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
  clearLines();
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
  scoreEl.classList.toggle('record', started && !gameOver && qualifies(score));
}

// ---- Récords ----

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (data && Array.isArray(data.scores)) {
      return {
        scores: data.scores.slice(0, MAX_RECORDS),
        bestCombo: data.bestCombo || 0,
        maxLines: data.maxLines || 0,
      };
    }
  } catch { /* datos corruptos: se ignoran */ }
  return { scores: [], bestCombo: 0, maxLines: 0 };
}

let records = loadRecords();

function saveRecords() {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
}

function qualifies(pts) {
  return pts > 0 && (records.scores.length < MAX_RECORDS || pts > records.scores[MAX_RECORDS - 1].score);
}

// Posición (0-based) que ocuparía una puntuación en la tabla.
function rankFor(pts) {
  const i = records.scores.findIndex(r => pts > r.score);
  return i === -1 ? records.scores.length : i;
}

function addRecord(name) {
  const entry = { name, score, lines, combo: maxCombo, level, date: Date.now() };
  const pos = rankFor(score);
  records.scores.splice(pos, 0, entry);
  records.scores.length = Math.min(records.scores.length, MAX_RECORDS);
  saveRecords();
  return pos;
}

function renderRecords(highlight = -1) {
  recordsBody.replaceChildren();
  for (let i = 0; i < MAX_RECORDS; i++) {
    const r = records.scores[i];
    const tr = document.createElement('tr');
    if (i === highlight) tr.className = 'highlight';
    const cells = r
      ? [i + 1, r.name, r.score.toLocaleString(), r.lines, r.combo]
      : [i + 1, '---', '-', '-', '-'];
    for (const v of cells) {
      const td = document.createElement('td');
      td.textContent = v; // textContent: el nombre nunca se interpreta como HTML
      tr.appendChild(td);
    }
    recordsBody.appendChild(tr);
  }
  bestComboEl.textContent = records.bestCombo;
  maxLinesEl.textContent = records.maxLines;
}

function savePendingRecord() {
  if (!pendingRecord) return -1;
  const name = nameInput.value.trim() || 'ANÓNIMO';
  localStorage.setItem(LAST_NAME_KEY, name);
  pendingRecord = false;
  return addRecord(name);
}

function showOverlay({ title, subtitle = '', showRecords = true, buttonText }) {
  overlayTitle.textContent = title;
  overlayScore.textContent = subtitle;
  recordsSection.classList.toggle('hidden', !showRecords);
  resetRecordsBtn.classList.toggle('hidden', !showRecords);
  restartBtn.textContent = buttonText;
  overlay.classList.remove('hidden');
}

function showStartScreen() {
  board = createBoard();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  newRecordMsg.classList.add('hidden');
  nameForm.classList.add('hidden');
  renderRecords();
  showOverlay({ title: 'TETRIS', subtitle: 'Pulsa Jugar o Enter', buttonText: 'Jugar' });
}

function isLightTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light';
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.globalAlpha = alpha ?? 1;
  skin.drawCell(context, x * size, y * size, size, skin.colors[colorIndex]);
  context.globalAlpha = 1;
}

function clearCanvas(context, c) {
  context.clearRect(0, 0, c.width, c.height);
  if (skin.bg) {
    context.fillStyle = skin.bg;
    context.fillRect(0, 0, c.width, c.height);
  }
}

function drawGrid() {
  ctx.strokeStyle = skin.grid(isLightTheme());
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
  clearCanvas(ctx, canvas);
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
  clearCanvas(nextCtx, nextCanvas);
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
  updateHUD();

  // Estadísticas globales: se actualizan aunque la puntuación no entre en el top.
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords();

  pendingRecord = qualifies(score);
  newRecordMsg.classList.toggle('hidden', !pendingRecord);
  nameForm.classList.toggle('hidden', !pendingRecord);
  renderRecords();
  showOverlay({
    title: 'GAME OVER',
    subtitle: `Puntuación: ${score.toLocaleString()} · Combo máx: ${maxCombo}`,
    buttonText: 'Reiniciar',
  });

  if (pendingRecord) {
    newRecordMsg.textContent = `¡NUEVO RÉCORD! Puesto #${rankFor(score) + 1}`;
    nameInput.value = localStorage.getItem(LAST_NAME_KEY) || '';
    nameInput.focus();
    nameInput.select();
  }
}

function showPauseView(view) {
  const showControls = view === 'controls';
  pauseMain.classList.toggle('hidden', showControls);
  pauseControls.classList.toggle('hidden', !showControls);
  (showControls ? controlsBackBtn : resumeBtn).focus();
}

function openPauseMenu() {
  if (gameOver || paused) return;
  paused = true;
  cancelAnimationFrame(animId);
  startLevelSelect.value = String(startLevel);
  pauseMenu.classList.remove('hidden');
  showPauseView('main');
}

function closePauseMenu() {
  if (!paused) return;
  paused = false;
  pauseMenu.classList.add('hidden');
  // Evita que un botón con foco reciba Space/Enter durante el juego
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  inputLockUntil = performance.now() + RESUME_INPUT_LOCK_MS;
  ignoreRepeats = true;
  lastTime = performance.now();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function togglePause() {
  if (paused) closePauseMenu();
  else openPauseMenu();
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
  savePendingRecord(); // si se reinicia sin pulsar Guardar, el récord no se pierde
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  started = true;
  combo = 0;
  maxCombo = 0;
  board = createBoard();
  score = 0;
  lines = 0;
  gameStartLevel = startLevel;
  level = gameStartLevel;
  paused = false;
  gameOver = false;
  dropInterval = computeDropInterval(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  pauseMenu.classList.add('hidden');
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'KeyX', 'Space']);

document.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if (tag === 'INPUT') return; // escribiendo el nombre del récord
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat || !started || gameOver) return;
    e.preventDefault();
    // Esc dentro de "Ver controles" vuelve al menú principal
    if (e.code === 'Escape' && paused && !pauseControls.classList.contains('hidden')) {
      showPauseView('main');
      return;
    }
    togglePause();
    return;
  }
  if (tag === 'BUTTON' || tag === 'SELECT') return; // navegando un menú con el teclado
  if (!started || gameOver) {
    if (e.code === 'Enter') init();
    return;
  }
  // Con el menú abierto, las teclas sólo navegan el menú (no mueven piezas)
  if (paused) return;
  if (!GAME_KEYS.has(e.code)) return;
  e.preventDefault();
  // Bloqueo breve tras reanudar + ignorar teclas mantenidas desde el menú
  if (performance.now() < inputLockUntil) return;
  if (e.repeat && ignoreRepeats) return;
  ignoreRepeats = false;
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
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

// Menú de pausa
for (let i = 1; i <= MAX_START_LEVEL; i++) {
  const opt = document.createElement('option');
  opt.value = String(i);
  opt.textContent = String(i);
  startLevelSelect.appendChild(opt);
}
startLevelSelect.value = String(startLevel);

resumeBtn.addEventListener('click', closePauseMenu);
pauseRestartBtn.addEventListener('click', init);
showControlsBtn.addEventListener('click', () => showPauseView('controls'));
controlsBackBtn.addEventListener('click', () => showPauseView('main'));
startLevelSelect.addEventListener('change', () => {
  startLevel = parseInt(startLevelSelect.value, 10);
  localStorage.setItem('tetris-start-level', String(startLevel));
});

nameForm.addEventListener('submit', e => {
  e.preventDefault();
  const pos = savePendingRecord();
  nameForm.classList.add('hidden');
  newRecordMsg.textContent = `¡Guardado en el puesto #${pos + 1}!`;
  renderRecords(pos);
  restartBtn.focus();
});

resetRecordsBtn.addEventListener('click', () => {
  if (!confirm('¿Borrar todos los récords?')) return;
  records = { scores: [], bestCombo: 0, maxLines: 0 };
  saveRecords();
  if (pendingRecord) newRecordMsg.textContent = '¡NUEVO RÉCORD! Puesto #1';
  renderRecords();
});

// Theme toggle
const themeToggle = document.getElementById('theme-toggle');
const savedTheme = localStorage.getItem('tetris-theme') || 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
themeToggle.checked = savedTheme === 'light';

themeToggle.addEventListener('change', () => {
  const theme = themeToggle.checked ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('tetris-theme', theme);
  redraw();
});

// Skin selector
const skinSelect = document.getElementById('skin-select');

function redraw() {
  if (!current) return;
  draw();
  drawNext();
}

function applySkin(key) {
  skin = SKINS[key] || SKINS.retro;
  const k = Object.keys(SKINS).find(n => SKINS[n] === skin);
  document.documentElement.setAttribute('data-skin', k);
  skinSelect.value = k;
  localStorage.setItem('tetris-skin', k);
  redraw();
}

for (const [key, s] of Object.entries(SKINS)) {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = s.name;
  skinSelect.appendChild(opt);
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // evita que las flechas del juego cambien el skin
});

applySkin(localStorage.getItem('tetris-skin'));

showStartScreen();
