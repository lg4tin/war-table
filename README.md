# War Table

A small collection of original single-player strategy games, built as an offline-capable web app for a phone in portrait.

**Cordon** is the first game: hidden strengths, supply lines and five towns on a 37-hex board. Rules are in [RULES.md](RULES.md) and inside the app.

- Play the computer at five levels (none of them can see your hidden strengths)
- 37 solver-verified puzzles
- Interactive tutorial
- Saves progress, settings and the game in progress on the device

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

`npm run sim -- --a 4 --b 4 --games 200` plays AI-vs-AI games and prints balance statistics.

## Layout

- `js/cordon/engine.js` — pure rules engine
- `js/cordon/ai.js` — computer opponent
- `js/cordon/solver.js` — exact puzzle solver
- `js/cordon/ui.js`, `view.js`, `board.js`, `tutorial.js`, `rules.js` — interface
- `sw.js`, `manifest.webmanifest` — offline support and Home Screen install
- `tools/` — simulation, puzzle mining, selection and verification
