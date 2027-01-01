// Heavy computations (AI moves, puzzle adjudication). Runs inside a Web Worker
// when available, or directly on the main thread as a fallback.
import { mulberry32 } from './engine.js';
import { chooseMove } from './ai.js';
import { playSouth, playNorth, winningMoves, BudgetExceeded } from './solver.js';

export function runTask(t) {
  switch (t.kind) {
    case 'aiMove':
      return chooseMove(t.view, t.me, t.level, mulberry32(t.seed)).move;
    case 'puzzleSouth': {
      const o = playSouth(t.goal, t.state, t.worlds, t.move, t.n);
      return { state: o.state, worlds: o.worlds, ev: o.ev, stillWinning: o.stillWinning };
    }
    case 'puzzleNorth': {
      const o = playNorth(t.goal, t.state, t.worlds, t.n);
      return { state: o.state, worlds: o.worlds, ev: o.ev, move: o.move, refutes: o.refutes };
    }
    case 'puzzleHint':
      try { return winningMoves(t.goal, t.state, t.worlds, t.n); } catch (e) { if (e instanceof BudgetExceeded) return []; throw e; }
    default:
      throw new Error('unknown task ' + t.kind);
  }
}

// Worker entry point.
if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (e) => {
    const { id, task } = e.data;
    try { self.postMessage({ id, result: runTask(task) }); } catch (err) { self.postMessage({ id, error: String(err) }); }
  };
}

// Main-thread client.
let worker = null, seq = 0;
const waiting = new Map();
export function compute(task) {
  if (worker === null) {
    try {
      worker = new Worker(new URL('./tasks.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        const w = waiting.get(e.data.id);
        if (!w) return;
        waiting.delete(e.data.id);
        if (e.data.error) w.reject(new Error(e.data.error)); else w.resolve(e.data.result);
      };
      worker.onerror = () => {
        // Module workers unsupported or failed to load: fall back for good.
        worker = false;
        for (const [, w] of waiting) w.retry();
        waiting.clear();
      };
    } catch { worker = false; }
  }
  if (worker === false) return new Promise((resolve) => setTimeout(() => resolve(runTask(task)), 20));
  return new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject, retry: () => resolve(runTask(task)) });
    worker.postMessage({ id, task });
  });
}
