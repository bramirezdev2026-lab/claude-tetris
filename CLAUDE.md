# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the game

No build step. Open directly or serve statically:

```bash
open index.html                 # macOS
python3 -m http.server 8000     # then visit http://localhost:8000
npx serve .
```

## Architecture

Three files, no dependencies, no bundler:

- **`index.html`** — DOM structure: `<canvas id="board">` (300×600px) for the playfield, `<canvas id="next-canvas">` (120×120px) for the next-piece preview, a sidebar panel with score/lines/level displays, an `#overlay` div for the GAME OVER state, and a separate `#pause-menu` (Reanudar / Reiniciar / Ver controles / Nivel inicial).
- **`style.css`** — Dark/retro aesthetic. The overlay uses `backdrop-filter: blur` over the board canvas; `.hidden` simply sets `display: none`.
- **`game.js`** — All game logic (~300 lines, strict mode). Key design points:

  - **Board**: `ROWS × COLS` matrix of integers. `0` = empty; `1–7` = piece color index matching `COLORS[]`.
  - **Pieces**: defined as 2D integer matrices in `PIECES[]`. `rotateCW` uses transpose + row-reverse.
  - **Wall kicks** (`tryRotate`): tries offsets `[0, -1, 1, -2, 2]` before discarding the rotation.
  - **Game loop** (`loop`): `requestAnimationFrame`-based, accumulates elapsed ms in `dropAccum`, triggers gravity when `dropAccum >= dropInterval`.
  - **Speed formula**: `dropInterval = Math.max(100, 1000 − (level − 1) × 90)` ms; `level = startLevel + floor(lines / 10)`.
  - **Pause menu** (`// ===== Pause menu =====` section): `P`/`Esc` toggle it via `togglePause`. Game input is blocked while open; keys pressed during the pause are ignored until released, and resuming resets `lastTime`/`dropAccum` and blurs focus. `startLevel` (1–15) is persisted in `localStorage['tetris-start-level']` and applied by `init()` on the next game.
  - **Ghost piece** (`ghostY`): projects current piece downward, drawn at `globalAlpha = 0.2`.
  - **Skins** (`SKINS`, `activeSkin`): `drawBlock` delegates to the active skin's `draw`; see the Skins section below.
  - **Records** (`// ===== Records =====` section): `localStorage['tetris-records']` = `{ top: [{name, score, lines, level}] (max 5, desc), bestCombo, maxLines }`, validated on load. `combo`/`maxCombo` are tracked via `trackCombo()` from `lockPiece()`; `endGame()` calls `recordsOnGameOver()`, which shows a name form in `#overlay-records` when the score enters the top 5. The sidebar `.records-panel` is the persistent view. The global keydown handler ignores events from text inputs (`isTypingTarget`).
  - **State**: all mutable state lives in module-level `let` variables (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `animId`, etc.) reset by `init()`.

## Tunable constants (top of `game.js`)

| Constant | Default | Notes |
|---|---|---|
| `COLS` / `ROWS` | 10 / 20 | Also update canvas `width`/`height` in `index.html` (`COLS×BLOCK` / `ROWS×BLOCK`) |
| `BLOCK` | 30 | Pixel size of each cell |
| `COLORS` | 7 entries | Index 0 is `null` (empty); indices 1–7 match piece types |
| `LINE_SCORES` | `[0,100,300,500,800]` | Multiplied by current level |
| `SKINS` | `retro`, `neon`, `pastel`, `pixel` | Each: `{ name, colors[], background, gridColor, draw(ctx, px, py, size, color) }`. `SKINS.retro.colors === COLORS`. `background: null` follows the CSS theme; `gridColor` may be a string or `fn(isLight)` |

## Skins

- Defined in the `// ===== Skins =====` section of `game.js`. `drawBlock(context, x, y, colorIndex, size, alpha)` is a dispatcher: it resolves the color from `activeSkin.colors`, sets `globalAlpha` inside `save()/restore()` and calls `activeSkin.draw` with pixel coordinates (so `shadowBlur` etc. never leak to other draws).
- `draw()` / `drawNext()` call `paintSkinBackground()` after `clearRect`; `drawGrid()` uses `skinGridColor()`.
- `<select id="skin-select">` in the sidebar; `applySkin(key)` switches live, persists to `localStorage['tetris-skin']` (invalid values fall back to `retro`), sets `data-skin` on `<html>` and redraws both canvases. To add a skin, add an entry to `SKINS` and an `<option>` in `index.html`.
