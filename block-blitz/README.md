# 🧱 Block Blitz

A polished, single-file **8×8 block puzzle** in the style of Block Blast / 1010!.
Drag pieces onto the grid, fill complete rows and columns to clear them, and
chain clears together for combo multipliers. No build step, no dependencies,
no network — one HTML file that runs entirely offline.

## ▶️ Play it

**Download [`index.html`](index.html) and double-click it.** That's the whole
install. It opens in Chrome, Firefox, Safari or Edge and runs offline forever.

To grab just this game from the repo:

```bash
curl -O https://raw.githubusercontent.com/wezza14/game/claude/block-blast-replica-35pu4z/block-blitz/index.html
open index.html          # macOS   (use `start` on Windows, `xdg-open` on Linux)
```

## 🎮 How to play

1. Three pieces wait in the tray. **Drag** one onto the 8×8 grid.
2. A piece can only drop where every one of its cells lands on empty squares.
   A translucent preview shows exactly where it will land.
3. Fill an entire **row or column** and it clears, freeing up space.
4. The tray refills only once **all three** pieces are gone — so plan the whole
   set, not just the piece in your hand.
5. **Pieces never rotate.** Placement is the whole puzzle.
6. It's over when none of the pieces left in the tray fit anywhere.

## 🏆 Scoring

| Event | Points |
|---|---|
| Each cell of a placed piece | **1** |
| Clearing lines | **10 × lines² × combo** |

Clearing 2 lines at once is worth 4× a single line, 3 lines is 9×. Clear lines
on **consecutive** placements and the combo multiplier climbs (x2, x3, x4 …,
capped at x10). Place a piece without clearing anything and the combo resets to
zero — so the big scores come from keeping a clearing streak alive.

## ✨ Features

- **Tactile drag & drop** — the piece lifts clear of your finger, grows to full
  board scale, and snaps to a live landing preview. Lines about to clear glow.
- **Juice** — blocks pop in, cleared cells shatter into coloured particles, the
  screen shakes on big clears, and floating "+120 / COMBO x3" text rewards you.
- **Fair piece generation** — each refill is re-rolled until at least one of the
  three pieces actually fits the current board, so you never lose to a coin flip.
- **Synthesised sound** via WebAudio — no audio files, and the arpeggio pitches
  up as your combo climbs. Toggle with the speaker button or <kbd>M</kbd>.
- **Auto-save** — close the tab mid-game and your board, tray and score are
  exactly where you left them. High score persists across runs.
- **Responsive** — portrait phone, tablet and desktop stack the tray under the
  board; wide/landscape screens move it alongside so the board stays big.

## ⌨️ Controls

| Input | Action |
|---|---|
| Drag (mouse / touch / pen) | Pick up and place a piece |
| <kbd>R</kbd> | New game |
| <kbd>M</kbd> | Mute / unmute |

## 🔧 Technical notes

Vanilla JavaScript and a single `<canvas>` — no framework, no assets, no fonts
to fetch. Everything is drawn procedurally: the candy-block look is a rounded
rect with a dark base, a vertical gradient body and a gloss highlight.

- The board is an `Int8Array(64)`; `-1` is empty, otherwise a palette index.
- Rendering is DPR-aware, so it stays crisp on retina displays.
- Game state is saved to `localStorage` under `blockblitz.save.v1`.
- `window.__bb()` returns a read-only snapshot of layout and game state; the
  automated browser tests drive real drags and assert against it.

## ✅ Tested

Driven end-to-end in headless Chromium with Playwright: full games played to
game-over via real mouse drags, with the scoring and combo formulas verified
against an independent implementation on **every single move**, plus save/resume,
new-game reset, landscape dragging, and layout fit from 320×568 up to 1440×900.
