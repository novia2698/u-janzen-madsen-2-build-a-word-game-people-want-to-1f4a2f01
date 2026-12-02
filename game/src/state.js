// Wordloop rules: chain words by last letter against a 90-second clock.
// Scoring: a word earns length x 10, times the combo multiplier, doubled when
// it holds the round's bonus letter. Answering within 8 seconds of the last
// word keeps the combo growing; waiting longer resets it to x1.0.
import { isWord, randomStartWord, randomWordStartingWith } from './words.js';

export const GAME_SECONDS = 90;
export const COMBO_WINDOW_MS = 8000;
export const HINT_COST = 15;
export const BONUS_LETTERS = 'aeiourstnl';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh game state. `random` supplies every draw, so a seeded run replays. */
export function createGame(random) {
  const bonus = BONUS_LETTERS[Math.floor(random() * BONUS_LETTERS.length)];
  return {
    screen: 'title',
    chain: [],
    used: new Set(),
    required: null,
    bonus,
    score: 0,
    combo: 0,
    bestCombo: 0,
    timeLeftMs: GAME_SECONDS * 1000,
    lastAnswerAt: null,
    swapsLeft: 1,
    hintsUsed: 0,
    longest: '',
    lastGain: 0,
    over: false,
  };
}

export function comboMultiplier(game) {
  return 1 + Math.min(game.combo, 8) * 0.25;
}

/** Points a word earns right now, before it is chained. */
export function scoreFor(game, word) {
  let points = word.length * 10;
  points = Math.round(points * comboMultiplier(game));
  if (word.includes(game.bonus)) points *= 2;
  return points;
}

function lastLetter(word) {
  return word[word.length - 1];
}

/**
 * Try to chain `raw`. Returns { ok, message, kind, points }.
 * kind is 'good' | 'bad' | 'info' for the feedback line.
 */
export function submitWord(game, raw, nowMs) {
  const word = raw.trim().toLowerCase();
  if (game.over || game.screen !== 'play') {
    return { ok: false, message: 'Press START first — the loop is not running yet.', kind: 'info', points: 0 };
  }
  if (word.length < 3) {
    return { ok: false, message: 'Too short — words need at least 3 letters.', kind: 'bad', points: 0 };
  }
  if (!isWord(word)) {
    return { ok: false, message: `"${word.toUpperCase()}" is not in the dictionary. Try another.`, kind: 'bad', points: 0 };
  }
  if (game.used.has(word)) {
    return { ok: false, message: `"${word.toUpperCase()}" is already in your chain.`, kind: 'bad', points: 0 };
  }
  if (game.required !== null && word[0] !== game.required) {
    return { ok: false, message: `Must start with "${game.required.toUpperCase()}" — the last letter of "${game.chain[game.chain.length - 1].toUpperCase()}".`, kind: 'bad', points: 0 };
  }
  const quick = game.lastAnswerAt !== null && nowMs - game.lastAnswerAt <= COMBO_WINDOW_MS;
  game.combo = quick || game.chain.length === 0 ? game.combo + 1 : 1;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const points = scoreFor(game, word);
  game.score += points;
  game.lastGain = points;
  game.chain.push(word);
  game.used.add(word);
  if (word.length > game.longest.length) game.longest = word;
  game.required = lastLetter(word);
  game.lastAnswerAt = nowMs;
  const bonusHit = word.includes(game.bonus);
  const message = bonusHit
    ? `+${points} — "${word.toUpperCase()}" holds the bonus letter "${game.bonus.toUpperCase()}", doubled! Next: "${game.required.toUpperCase()}".`
    : `+${points} — "${word.toUpperCase()}" chained. Next word starts with "${game.required.toUpperCase()}".`;
  return { ok: true, message, kind: 'good', points };
}

/** Spend 15 points for a valid next word. Returns the hint or a reason why none. */
export function useHint(game, random) {
  if (game.over || game.screen !== 'play') return { ok: false, message: 'Start the game first.', kind: 'info', word: null };
  if (game.required === null) return { ok: false, message: 'Play any word to open the chain first.', kind: 'info', word: null };
  const word = randomWordStartingWith(game.required, game.used, random);
  if (word === null) return { ok: false, message: `No unused word starts with "${game.required.toUpperCase()}" — use your SWAP.`, kind: 'bad', word: null };
  game.score = Math.max(0, game.score - HINT_COST);
  game.hintsUsed += 1;
  return { ok: true, message: `Hint: try "${word.toUpperCase()}" (−${HINT_COST} points). It still counts if you play it.`, kind: 'info', word };
}

/** Spend the one SWAP: draw a new required letter and reset the combo. */
export function useSwap(game, random) {
  if (game.over || game.screen !== 'play') return { ok: false, message: 'Start the game first.', kind: 'info' };
  if (game.swapsLeft <= 0) return { ok: false, message: 'Your one SWAP is spent.', kind: 'bad' };
  if (game.required === null) return { ok: false, message: 'Play any word to open the chain first.', kind: 'info' };
  game.swapsLeft -= 1;
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((letter) => letter !== game.required);
  game.required = letters[Math.floor(random() * letters.length)];
  game.combo = 0;
  return { ok: true, message: `SWAP used — the loop now needs a word starting with "${game.required.toUpperCase()}". Combo reset.`, kind: 'info' };
}

/** Advance the clock. Returns true the moment time runs out. */
export function tick(game, deltaMs) {
  if (game.screen !== 'play' || game.over) return false;
  game.timeLeftMs -= deltaMs;
  if (game.timeLeftMs <= 0) {
    game.timeLeftMs = 0;
    game.over = true;
    game.screen = 'over';
    return true;
  }
  return false;
}

/** The opening word for a new game, so the first chain always has somewhere to go. */
export function openingWord(random) {
  return randomStartWord(random);
}

/** One-line verdict for the game-over card, by final score. */
export function verdictFor(game) {
  if (game.score >= 1500) return 'A blazing loop — you bent the dictionary to your will.';
  if (game.score >= 900) return 'A strong chain — the loop barely kept up with you.';
  if (game.score >= 450) return 'A solid loop. Faster answers would have fed the combo.';
  if (game.chain.length > 0) return 'The loop closed early. Long words and quick answers pay best.';
  return 'No chain at all — press PLAY AGAIN and open with any word you like.';
}

/** Best score kept in this browser only; returns the stored best. */
export function loadBest() {
  try {
    return Number(localStorage.getItem('wordloop.best') ?? 0) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(score) {
  try {
    const best = Math.max(loadBest(), score);
    localStorage.setItem('wordloop.best', String(best));
    return best;
  } catch {
    return score;
  }
}
