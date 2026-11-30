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

- **`index.html`** — DOM structure: `<canvas id="board">` (300×600px) for the playfield, `<canvas id="next-canvas">` (120×120px) for the next-piece preview, a sidebar panel with score/lines/level/combo displays, and a single `#overlay` div reused for START, PAUSE and GAME OVER states. It contains the name form `#name-form`, the records table `#records`, the pause menu `#pause-menu` (Reanudar / Reiniciar / Ver controles / Nivel inicial) and `#restart-btn`. In PAUSE only `#pause-menu` is shown; in START/GAME OVER `#records` + `#restart-btn` (and `#name-form` on a new record).
- **`style.css`** — Dark/retro aesthetic. The overlay uses `backdrop-filter: blur` over the board canvas; `.hidden` simply sets `display: none`.
- **`game.js`** — All game logic (~300 lines, strict mode). Key design points:

  - **Board**: `ROWS × COLS` matrix of integers. `0` = empty; `1–7` = piece color index matching `COLORS[]`.
  - **Pieces**: defined as 2D integer matrices in `PIECES[]`. `rotateCW` uses transpose + row-reverse.
  - **Wall kicks** (`tryRotate`): tries offsets `[0, -1, 1, -2, 2]` before discarding the rotation.
  - **Game loop** (`loop`): `requestAnimationFrame`-based, accumulates elapsed ms in `dropAccum`, triggers gravity when `dropAccum >= dropInterval`.
  - **Speed formula**: `dropInterval = Math.max(100, 1000 − (level − 1) × 90)` ms; `level = gameStartLevel + floor(lines / 10)`. `startLevel` (1–10) is chosen in the pause menu, persisted in `localStorage` (`tetris-start-level`) and applied on the next `init()`.
  - **Pause menu** (`pauseGame` / `resumeGame` / `handleMenuKey`): `P`/`Esc` open it; while `paused`, every keydown goes to `handleMenuKey` (↑↓ navigate, ←→ change level, Enter/Space activate, Esc back/resume) and is `preventDefault`ed. On resume, game keys are ignored for `RESUME_INPUT_LOCK_MS` and auto-repeat of keys held since the menu is dropped (`freshKeys`).
  - **Skins** (`SKINS`): each entry has `colors` (palette, index 0 = `null`), `grid` colors per light/dark theme, and a `drawBlock(context, px, py, size, color)` function. `applySkin(id)` swaps `skin`/`COLORS`, sets `data-skin` on `<html>` (CSS uses it, e.g. black board for Neon), persists to `localStorage['tetris-skin']`, and redraws. Skins: `retro`, `neon` (`shadowBlur` glow), `pastel` (rounded via `arcTo`), `pixel` (6×6 bevel + dither texture).
  - **Ghost piece** (`ghostY`): projects current piece downward, drawn at `globalAlpha = 0.2`.
  - **Start screen**: on load the game does not auto-start; `showStartScreen()` shows the overlay with the records table. `init()` runs on "Jugar"/Enter/Space.
  - **Combo**: `combo` counts consecutive locks that clear lines (reset on a lock with no clear); `maxCombo` is the best of the current game.
  - **Records** (`localStorage['tetris-records']`): `{ scores: [{name, score, lines, level, combo, date}] (top 5, desc), bestCombo, maxLines }`. `endGame()` updates `bestCombo`/`maxLines`, and if `rankFor(score)` qualifies shows the name form; `submitRecord()` inserts the entry and highlights its row. Last-used name is kept in `tetris-last-name`.
  - **State**: all mutable state lives in module-level `let` variables (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `animId`, etc.) reset by `init()`.

## Tunable constants (top of `game.js`)

| Constant | Default | Notes |
|---|---|---|
| `COLS` / `ROWS` | 10 / 20 | Also update canvas `width`/`height` in `index.html` (`COLS×BLOCK` / `ROWS×BLOCK`) |
| `BLOCK` | 30 | Pixel size of each cell |
| `SKINS[*].colors` | 7 entries each | Index 0 is `null` (empty); indices 1–7 match piece types. `COLORS` points at the active skin's palette |
| `LINE_SCORES` | `[0,100,300,500,800]` | Multiplied by current level |
