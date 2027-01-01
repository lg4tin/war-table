// Chess — the puzzle set. Each is a position with a forced mate and one correct first move.
import * as E from './engine.js';
import { PUZZLE_DATA } from './puzzle-data.js';

export const PUZZLES = PUZZLE_DATA;
export const puzzleState = (p) => E.fromFen(p.fen);
const WORDS = ['', 'one move', 'two moves', 'three moves'];
export const goalText = (p) => `${p.fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to play and mate in ${WORDS[p.n]}.`;
