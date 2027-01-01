# War Table

A small collection of original single-player strategy games, built as an offline-capable web app for a phone in portrait.

**Cordon** is the first game: hidden strengths, supply lines and five towns on a 37-hex board. Rules are in [RULES.md](RULES.md) and inside the app.

**Pretext** is the second: every piece is visible on a 7×7 board, but each side has three secret scoring sites and one accusation. Rules are in [PRETEXT.md](PRETEXT.md) and inside the app.

**Tenace** is the third: a trick-taking card game fought over a 13-province map, where the terrain of each province is trump there. Rules are in [TENACE.md](TENACE.md) and inside the app.

Each game has:

- Five computer levels (none of them can see your hidden information)
- Solver-verified puzzles (37 for Cordon, 38 for Pretext, 36 for Tenace)
- An interactive tutorial
- Saved progress, settings and game in progress, on the device

## Run locally

```bash
npm run serve
```

Then open http://localhost:4173. There is no build step and there are no dependencies.

## Checks

```bash
npm test
```

```bash
npm run puzzles
```

```bash
npm run puzzles:pretext
```

```bash
npm run puzzles:tenace
```

`npm run sim -- --a 4 --b 4 --games 200` plays Cordon AI-vs-AI games and prints balance statistics; `npm run sim:pretext` and `npm run sim:tenace` do the same for the other two.

## Layout

Pretext and Tenace mirror the Cordon files under `js/pretext/` and `js/tenace/`.

- `js/cordon/engine.js` — pure rules engine
- `js/cordon/ai.js` — computer opponent
- `js/cordon/solver.js` — exact puzzle solver
- `js/cordon/ui.js`, `view.js`, `board.js`, `tutorial.js`, `rules.js` — interface
- `sw.js`, `manifest.webmanifest` — offline support and Home Screen install
- `tools/` — simulation, puzzle mining, selection and verification
