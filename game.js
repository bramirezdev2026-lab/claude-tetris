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
const startLevelEl = document.getElementById('start-level-value');
const levelDownBtn = document.getElementById('level-down');
const levelUpBtn = document.getElementById('level-up');

const MIN_START_LEVEL = 1;
const MAX_START_LEVEL = 10;
const RESUME_INPUT_LOCK_MS = 150;

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let gameStartLevel = 1;
let startLevel = clampLevel(parseInt(localStorage.getItem('tetris-start-level'), 10) || 1);
let menuView = 'main';
let menuIndex = 0;
let inputLockUntil = 0;
const freshKeys = new Set(); // teclas pulsadas de nuevo tras reanudar (para ignorar auto-repeat previo)

function clampLevel(n) {
  return Math.min(MAX_START_LEVEL, Math.max(MIN_START_LEVEL, n));
}

function speedFor(lvl) {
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
    score += (LINE_SCORES[cleared] || 0) * level;
    level = gameStartLevel + Math.floor(lines / 10);
    dropInterval = speedFor(level);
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
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  ctx.strokeStyle = isLight ? '#c8c8dc' : '#22222e';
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
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function hideOverlay() {
  overlay.classList.add('hidden');
  pauseMenu.classList.add('hidden');
  restartBtn.classList.remove('hidden');
  if (document.activeElement && document.activeElement !== document.body) {
    document.activeElement.blur();
  }
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  pauseMenu.classList.add('hidden');
  restartBtn.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

// ---- Menú de pausa ----

function pauseGame() {
  if (gameOver || paused) return;
  paused = true;
  cancelAnimationFrame(animId);
  draw();
  overlayTitle.textContent = 'PAUSA';
  overlayScore.textContent = '';
  restartBtn.classList.add('hidden');
  pauseMenu.classList.remove('hidden');
  overlay.classList.remove('hidden');
  showMenuView('main');
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  hideOverlay();
  // Bloqueo breve + ignorar auto-repeat de teclas mantenidas desde el menú
  inputLockUntil = performance.now() + RESUME_INPUT_LOCK_MS;
  freshKeys.clear();
  lastTime = performance.now();
  animId = requestAnimationFrame(loop);
}

function menuItems() {
  const view = menuView === 'main' ? pauseMain : pauseControls;
  return [...view.querySelectorAll('.menu-btn')];
}

function selectMenuItem(i) {
  const items = menuItems();
  menuIndex = (i + items.length) % items.length;
  items[menuIndex].focus();
}

function showMenuView(view, focusAction) {
  menuView = view;
  pauseMain.classList.toggle('hidden', view !== 'main');
  pauseControls.classList.toggle('hidden', view !== 'controls');
  const idx = focusAction ? menuItems().findIndex(el => el.dataset.action === focusAction) : 0;
  selectMenuItem(Math.max(0, idx));
}

function setStartLevel(n) {
  startLevel = clampLevel(n);
  localStorage.setItem('tetris-start-level', startLevel);
  renderStartLevel();
}

function renderStartLevel() {
  startLevelEl.textContent = startLevel;
  levelDownBtn.disabled = startLevel <= MIN_START_LEVEL;
  levelUpBtn.disabled = startLevel >= MAX_START_LEVEL;
}

function runMenuAction(action) {
  switch (action) {
    case 'resume':
      resumeGame();
      break;
    case 'restart':
      init();
      break;
    case 'controls':
      showMenuView('controls');
      break;
    case 'back':
      // Al volver, dejar seleccionado "Ver controles"
      showMenuView('main', 'controls');
      break;
    case 'level':
      // Enter sobre el selector: avanza cíclicamente
      setStartLevel(startLevel >= MAX_START_LEVEL ? MIN_START_LEVEL : startLevel + 1);
      break;
  }
}

function handleMenuKey(e) {
  // Mientras el menú está abierto, ninguna tecla llega al juego ni al navegador
  e.preventDefault();
  const items = menuItems();
  const currentItem = items[menuIndex];
  switch (e.code) {
    case 'KeyP':
      if (!e.repeat) resumeGame();
      break;
    case 'Escape':
      if (e.repeat) break;
      if (menuView === 'controls') runMenuAction('back');
      else resumeGame();
      break;
    case 'Backspace':
      if (menuView === 'controls') runMenuAction('back');
      break;
    case 'ArrowUp':
      selectMenuItem(menuIndex - 1);
      break;
    case 'ArrowDown':
    case 'Tab':
      selectMenuItem(menuIndex + (e.shiftKey && e.code === 'Tab' ? -1 : 1));
      break;
    case 'ArrowLeft':
      if (currentItem?.dataset.action === 'level') setStartLevel(startLevel - 1);
      break;
    case 'ArrowRight':
      if (currentItem?.dataset.action === 'level') setStartLevel(startLevel + 1);
      break;
    case 'Enter':
    case 'NumpadEnter':
    case 'Space':
      if (!e.repeat && currentItem) runMenuAction(currentItem.dataset.action);
      break;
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
      if (gameOver) { draw(); return; }
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  gameStartLevel = startLevel;
  level = gameStartLevel;
  paused = false;
  gameOver = false;
  dropInterval = speedFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  inputLockUntil = 0;
  next = randomPiece();
  spawn();
  updateHUD();
  hideOverlay();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'KeyX', 'Space']);

document.addEventListener('keydown', e => {
  if (paused) { handleMenuKey(e); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!gameOver && !e.repeat) { e.preventDefault(); pauseGame(); }
    return;
  }
  if (gameOver) return;
  if (GAME_KEYS.has(e.code)) {
    e.preventDefault();
    // Tras reanudar: ignorar teclas durante un instante y el auto-repeat de teclas ya mantenidas
    if (performance.now() < inputLockUntil) return;
    if (e.repeat && !freshKeys.has(e.code)) return;
    if (!e.repeat) freshKeys.add(e.code);
  }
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

// Ratón en el menú de pausa
pauseMenu.addEventListener('click', e => {
  if (e.target.closest('.level-arrow')) return; // gestionado abajo
  const item = e.target.closest('[data-action]');
  if (item && item.dataset.action !== 'level') runMenuAction(item.dataset.action);
});
pauseMenu.addEventListener('focusin', e => {
  const idx = menuItems().indexOf(e.target.closest('.menu-btn'));
  if (idx >= 0) menuIndex = idx;
});
pauseMenu.addEventListener('mouseover', e => {
  const item = e.target.closest('.menu-btn');
  if (item && document.activeElement !== item) item.focus();
});
levelDownBtn.addEventListener('click', () => setStartLevel(startLevel - 1));
levelUpBtn.addEventListener('click', () => setStartLevel(startLevel + 1));
renderStartLevel();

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

init();
