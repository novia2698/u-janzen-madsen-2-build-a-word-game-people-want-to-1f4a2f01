// Wordloop rules, round 2: chain words by last letter against a 90-second
// clock. Scoring now rewards the letters, not just the length: every letter
// carries a Scrabble-style value, so a word that spends rare letters pays
// more than a plain one. Two twists make the loop a game of decisions:
// a LOOP word — one that starts and ends on the same letter, like LEVEL or
// RADAR — closes the loop for +50 points and +5 seconds on the clock, and
// every 5th word in a row is a streak milestone worth +25. Answering within
// 8 seconds of the last word keeps the combo growing; waiting longer resets
// it to x1.0.
import { isWord, randomStartWord, randomWordStartingWith, wordsStartingWith } from './words.js';

export const GAME_SECONDS = 90;
export const COMBO_WINDOW_MS = 8000;
export const HINT_COST = 15;
export const BONUS_LETTERS = 'aeiourstnl';
export const LOOP_BONUS = 50;
export const LOOP_TIME_BONUS_MS = 5000;
export const STREAK_EVERY = 5;
export const STREAK_BONUS = 25;

/** Scrabble-style value of one letter: rare letters pay for the risk of ending on them. */
export const LETTER_VALUES = {
  a: 1, e: 1, i: 1, o: 1, u: 1, l: 1, n: 1, s: 1, t: 1, r: 1,
  d: 2, g: 2,
  b: 3, c: 3, m: 3, p: 3,
  f: 4, h: 4, v: 4, w: 4, y: 4,
  k: 5,
  j: 8, x: 8,
  q: 10, z: 10,
};

export function letterValue(letter) {
  return LETTER_VALUES[letter] ?? 1;
}

/** A word that starts and ends on the same letter closes the loop. */
export function isLoopWord(word) {
  return word.length >= 3 && word[0] === word[word.length - 1];
}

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
    loopsClosed: 0,
    streaksHit: 0,
    lastLoop: false,
    lastStreak: false,
    over: false,
  };
}

export function comboMultiplier(game) {
  return 1 + Math.min(game.combo, 8) * 0.25;
}

/** Points a word earns right now, before it is chained. */
export function scoreFor(game, word) {
  const letterPoints = [...word].reduce((sum, letter) => sum + letterValue(letter), 0);
  let points = word.length * 10 + letterPoints;
  points = Math.round(points * comboMultiplier(game));
  if (word.includes(game.bonus)) points *= 2;
  if (isLoopWord(word)) points += LOOP_BONUS;
  return points;
}

function lastLetter(word) {
  return word[word.length - 1];
}

/** How many unused dictionary words could follow the required letter. */
export function countAvailable(game) {
  if (game.required === null) return null;
  return wordsStartingWith(game.required).filter((word) => !game.used.has(word)).length;
}

/**
 * Try to chain `raw`. Returns { ok, message, kind, points, loop, streak }.
 * kind is 'good' | 'bad' | 'info' for the feedback line.
 */
export function submitWord(game, raw, nowMs) {
  const word = raw.trim().toLowerCase();
  if (game.over || game.screen !== 'play') {
    return { ok: false, message: 'Press START first — the loop is not running yet.', kind: 'info', points: 0, loop: false, streak: false };
  }
  if (word.length < 3) {
    return { ok: false, message: 'Too short — words need at least 3 letters.', kind: 'bad', points: 0, loop: false, streak: false };
  }
  if (!isWord(word)) {
    return { ok: false, message: `"${word.toUpperCase()}" is not in the dictionary. Try another.`, kind: 'bad', points: 0, loop: false, streak: false };
  }
  if (game.used.has(word)) {
    return { ok: false, message: `"${word.toUpperCase()}" is already in your chain.`, kind: 'bad', points: 0, loop: false, streak: false };
  }
  if (game.required !== null && word[0] !== game.required) {
    return { ok: false, message: `Must start with "${game.required.toUpperCase()}" — the last letter of "${game.chain[game.chain.length - 1].toUpperCase()}".`, kind: 'bad', points: 0, loop: false, streak: false };
  }
  const quick = game.lastAnswerAt !== null && nowMs - game.lastAnswerAt <= COMBO_WINDOW_MS;
  game.combo = quick || game.chain.length === 0 ? game.combo + 1 : 1;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const points = scoreFor(game, word);
  const loop = isLoopWord(word);
  game.score += points;
  game.lastGain = points;
  game.chain.push(word);
  game.used.add(word);
  if (word.length > game.longest.length) game.longest = word;
  game.required = lastLetter(word);
  game.lastAnswerAt = nowMs;
  let streak = false;
  if (game.chain.length % STREAK_EVERY === 0) {
    game.score += STREAK_BONUS;
    game.streaksHit += 1;
    streak = true;
  }
  if (loop) {
    game.loopsClosed += 1;
    game.timeLeftMs = Math.min(GAME_SECONDS * 1000, game.timeLeftMs + LOOP_TIME_BONUS_MS);
  }
  game.lastLoop = loop;
  game.lastStreak = streak;
  const bonusHit = word.includes(game.bonus);
  const parts = [`+${points} — "${word.toUpperCase()}" chained.`];
  if (bonusHit) parts.push(`It holds the bonus letter "${game.bonus.toUpperCase()}", doubled!`);
  if (loop) parts.push(`LOOP! It starts and ends on "${word[0].toUpperCase()}" — +${LOOP_BONUS} points, +5 seconds.`);
  if (streak) parts.push(`${game.chain.length}-word streak — +${STREAK_BONUS} bonus.`);
  parts.push(`Next word starts with "${game.required.toUpperCase()}".`);
  return { ok: true, message: parts.join(' '), kind: 'good', points, loop, streak };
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
  if (game.score >= 2500) return 'A blazing loop — you bent the dictionary to your will.';
  if (game.score >= 1500) return 'A strong chain — the loop barely kept up with you.';
  if (game.score >= 700) return 'A solid loop. Faster answers would have fed the combo.';
  if (game.chain.length > 0) return 'The loop closed early. Long words, rare letters and LOOP words pay best.';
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
