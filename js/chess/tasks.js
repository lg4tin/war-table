// Chess — heavy computations (computer moves, puzzle refereeing). Runs in a Web Worker
// when available, or on the main thread as a fallback.
import * as E from './engine.js';
import { chooseMove, hashOf } from './ai.js';
import { winningMoves, bestDefence } from './solver.js';

function rngOf(x) { let t = x >>> 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

export function runTask(t) {
  switch (t.kind) {
    case 'aiMove': {
      const s = E.fromFen(t.fen || E.START_FEN), prior = [];
      for (const m of t.moves) { prior.push(hashOf(s)); E.make(s, m); }
      s.stack.length = 0;
      return chooseMove(s, t.level, rngOf(t.seed), prior).move;
    }
    case 'pzMove': { // is this move still a forced mate in `left`, and how does the defence reply?
      const s = E.fromFen(t.fen);
      const ok = winningMoves(s, t.left).includes(t.move);
      E.make(s, t.move);
      const mate = E.legalMoves(s).length === 0 && E.inCheck(s);
      return { ok, mate, reply: ok && !mate ? bestDefence(s, t.left - 1) : null };
    }
    case 'pzHint': {
      const s = E.fromFen(t.fen);
      const wins = winningMoves(s, t.left);
      for (const w of wins) { E.make(s, w); const now = E.legalMoves(s).length === 0; E.unmake(s); if (now) return w; }
      return wins.length ? wins[0] : null;
    }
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
