// Pretext — heavy computations (computer moves, puzzle refereeing). Runs in a
// Web Worker when available, or on the main thread as a fallback.
import { mulberry32, cloneState } from './engine.js';
import { chooseMove, evaluate } from './ai.js';
import { playSouth, playNorth, winningMoves, BudgetExceeded } from './solver.js';

export function runTask(t) {
  switch (t.kind) {
    case 'aiMove':
      return chooseMove(t.view, t.me, t.level, mulberry32(t.seed)).move;
    case 'pzSouth':
      return playSouth(t.goal, t.node, t.move, t.n);
    case 'pzNorth': {
      const w = t.node.worlds[0];
      const score = (s) => { const c = cloneState(s); c.hand[1] = w; return evaluate(c, 1); };
      return playNorth(t.goal, t.node, t.n, score);
    }
    case 'pzHint':
      try { return winningMoves(t.goal, t.node, t.n); } catch (e) { if (e instanceof BudgetExceeded) return []; throw e; }
    default:
      throw new Error('unknown task ' + t.kind);
  }
}

if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (e) => {
    const { id, task } = e.data;
    try { self.postMessage({ id, result: runTask(task) }); } catch (err) { self.postMessage({ id, error: String(err) }); }
  };
}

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
        worker = false;
        for (const [, w] of waiting) w.retry();
        waiting.clear();
      };
    } catch { worker = false; }
  }
  if (worker === false) return new Promise((resolve) => setTimeout(() => resolve(runTask(task)), 20));
  return new Promise((resolve) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject: () => resolve(runTask(task)), retry: () => resolve(runTask(task)) });
    worker.postMessage({ id, task });
  });
}
