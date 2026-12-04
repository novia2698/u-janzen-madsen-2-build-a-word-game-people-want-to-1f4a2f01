// Wordloop bootstrap: wires the buttons, runs the clock, and stages the three
// screenshot scenes (?shot=start|play|end) from the same rules a player meets.
import {
  createGame, mulberry32, submitWord, useHint, useSwap, tick,
  verdictFor, loadBest, saveBest,
} from './state.js';
import { bindElements, renderAll, renderMeters, showFeedback, showGain } from './ui.js';

const el = bindElements();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const random = mulberry32(seed);

let game = createGame(random);
let best = loadBest();
let timer = null;

function startClock() {
  stopClock();
  let last = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    const delta = now - last;
    last = now;
    if (tick(game, delta)) {
      stopClock();
      best = saveBest(game.score);
      renderAll(el, game, best, verdictFor(game));
      el.input.blur();
    } else {
      // The clock moves, nothing else does: redraw only the meters.
      renderMeters(el, game, best);
    }
  }, 100);
}

function stopClock() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function startGame() {
  stopClock();
  game = createGame(random);
  game.screen = 'play';
  best = loadBest();
  renderAll(el, game, best);
  showFeedback(el, 'Type any word to open the chain — then keep it going.', 'info');
  showGain(el, 0);
  el.input.value = '';
  el.input.focus();
  startClock();
}

el.startbtn.addEventListener('click', startGame);
el.againbtn.addEventListener('click', startGame);
el.newbtn.addEventListener('click', startGame);

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (game.screen !== 'play') return;
  const result = submitWord(game, el.input.value, Date.now());
  showFeedback(el, result.message, result.kind);
  if (result.ok) {
    showGain(el, result.points);
    el.input.value = '';
  }
  renderAll(el, game, best);
  el.input.focus();
});

el.hintbtn.addEventListener('click', () => {
  const hint = useHint(game, random);
  showFeedback(el, hint.message, hint.kind);
  renderAll(el, game, best);
  el.input.focus();
});

el.swapbtn.addEventListener('click', () => {
  const swapped = useSwap(game, random);
  showFeedback(el, swapped.message, swapped.kind);
  renderAll(el, game, best);
  el.input.focus();
});

el.input.addEventListener('input', () => {
  el.input.value = el.input.value.replace(/[^a-zA-Z]/g, '');
});

// ---- Screenshot scenes: the same rules, played forward from a fixed seed. ----

const PLAY_CHAIN = ['planet', 'tiger', 'rose', 'eagle', 'earth', 'house', 'elephant', 'tree', 'egg', 'goat', 'tool', 'level'];
const END_EXTRA = ['lion', 'nest', 'table', 'elbow', 'water', 'river', 'rock', 'kite', 'enter', 'rain', 'nose', 'eat', 'tulip', 'poppy', 'yard', 'deed'];

/** Play `words` through the real rules at 3-second intervals (combo stays hot). */
function playScripted(words, game, startMs) {
  let now = startMs;
  let last = null;
  for (const word of words) {
    now += 3000;
    const result = submitWord(game, word, now);
    if (!result.ok) throw new Error(`scripted word rejected: ${word} — ${result.message}`);
    last = result;
  }
  return last;
}

/** Set the page to the named scene; returns false when the name is not a scene. */
export function stageShot(name) {
  if (name !== 'play' && name !== 'end') return false;
  game = createGame(random);
  game.screen = 'play';
  const last = playScripted(name === 'end' ? [...PLAY_CHAIN, ...END_EXTRA] : PLAY_CHAIN, game, 1_000_000);
  if (name === 'play') {
    game.timeLeftMs = 47_000;
    showFeedback(el, last.message, 'good');
    showGain(el, last.points);
  } else {
    game.timeLeftMs = 0;
    game.over = true;
    game.screen = 'over';
    best = saveBest(game.score);
    renderAll(el, game, best, verdictFor(game));
    return true;
  }
  renderAll(el, game, best);
  return true;
}

// ---- Boot: a staged scene for screenshots, else the title screen. ----
if (!stageShot(params.get('shot') ?? '')) {
  renderAll(el, game, best);
}
