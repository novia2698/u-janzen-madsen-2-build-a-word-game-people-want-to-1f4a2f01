// Wordloop view: every screen state is drawn from the game state, so the
// screenshots (?shot=) and the live game share exactly one render path.
import { GAME_SECONDS, comboMultiplier, countAvailable, isLoopWord } from './state.js';

const $ = (id) => document.getElementById(id);

export function bindElements() {
  return {
    score: $('score'),
    combo: $('combo'),
    streak: $('streak'),
    best: $('best'),
    clock: $('clock'),
    timerfill: $('timerfill'),
    chain: $('chain'),
    chaincount: $('chaincount'),
    chainhint: $('chainhint'),
    reqletter: $('reqletter'),
    avail: $('avail'),
    bonus: $('bonus'),
    form: $('wordform'),
    input: $('wordinput'),
    feedback: $('feedback'),
    lastscore: $('lastscore'),
    hintbtn: $('hintbtn'),
    swapbtn: $('swapbtn'),
    newbtn: $('newbtn'),
    overlay: $('overlay'),
    titlecard: $('titlecard'),
    overcard: $('overcard'),
    startbtn: $('startbtn'),
    againbtn: $('againbtn'),
    finalscore: $('finalscore'),
    finalwords: $('finalwords'),
    finallongest: $('finallongest'),
    finalcombo: $('finalcombo'),
    finalloops: $('finalloops'),
    finalstreaks: $('finalstreaks'),
    overline: $('overline'),
    verdict: $('verdict'),
  };
}

/**
 * The chain ribbon: each word shows its last letter bolded — the loop's link.
 * A LOOP word (starts and ends on the same letter) gets a gold tile and a
 * LOOP tag, so the twist is visible in the chain itself.
 */
export function renderChain(el, game) {
  const count = el.chaincount;
  count.textContent = `${game.chain.length} word${game.chain.length === 1 ? '' : 's'}`;
  const box = el.chain;
  box.textContent = '';
  if (game.chain.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'empty';
    empty.textContent = 'Your chain appears here — word by word, last letter to first.';
    box.appendChild(empty);
    return;
  }
  game.chain.forEach((word, index) => {
    const tile = document.createElement('span');
    tile.className = 'word'
      + (index === game.chain.length - 1 ? ' latest' : '')
      + (isLoopWord(word) ? ' loop' : '');
    const head = document.createTextNode(word.slice(0, -1).toUpperCase());
    const tail = document.createElement('b');
    tail.textContent = word.slice(-1).toUpperCase();
    tile.appendChild(head);
    tile.appendChild(tail);
    if (isLoopWord(word)) {
      const tag = document.createElement('i');
      tag.textContent = 'LOOP';
      tile.appendChild(tag);
    }
    if (index < game.chain.length - 1) {
      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = '→';
      tile.appendChild(arrow);
    }
    box.appendChild(tile);
  });
}

export function renderMeters(el, game, best) {
  el.score.textContent = String(game.score);
  el.combo.textContent = `x${comboMultiplier(game).toFixed(2).replace(/\.?0+$/, '')}`;
  el.streak.textContent = `${game.chain.length} chain`;
  el.best.textContent = String(Math.max(best, game.score));
  const seconds = Math.ceil(game.timeLeftMs / 1000);
  el.clock.textContent = String(seconds);
  el.clock.classList.toggle('low', seconds <= 10 && game.screen === 'play');
  const fraction = Math.max(0, game.timeLeftMs / (GAME_SECONDS * 1000));
  el.timerfill.style.width = `${(fraction * 100).toFixed(1)}%`;
  el.timerfill.classList.toggle('low', seconds <= 10 && game.screen === 'play');
}

export function renderRequired(el, game) {
  el.reqletter.textContent = game.required === null ? '?' : game.required.toUpperCase();
  const avail = countAvailable(game);
  el.avail.textContent = avail === null
    ? ''
    : avail === 0
      ? `No unused word starts with ${game.required.toUpperCase()} — use your SWAP!`
      : `${avail} word${avail === 1 ? '' : 's'} start with ${game.required.toUpperCase()}`;
  el.bonus.textContent = `Bonus letter: ${game.bonus.toUpperCase()} (x2)`;
  el.swapbtn.textContent = `SWAP LETTER ×${game.swapsLeft}`;
  el.swapbtn.disabled = game.swapsLeft <= 0 || game.screen !== 'play';
  el.hintbtn.disabled = game.screen !== 'play' || game.required === null;
  el.input.disabled = game.screen !== 'play';
}

export function showFeedback(el, message, kind) {
  el.feedback.textContent = message;
  el.feedback.className = `feedback ${kind}`;
}

export function showGain(el, points) {
  el.lastscore.textContent = points > 0 ? `Last word: +${points}` : '';
}

export function showTitle(el) {
  el.overlay.classList.remove('hidden');
  el.titlecard.classList.remove('hidden');
  el.overcard.classList.add('hidden');
}

export function showGameOver(el, game, verdict) {
  el.finalscore.textContent = String(game.score);
  el.finalwords.textContent = String(game.chain.length);
  el.finallongest.textContent = game.longest === '' ? '—' : game.longest.toUpperCase();
  el.finalcombo.textContent = `x${(1 + Math.min(game.bestCombo, 8) * 0.25).toFixed(2).replace(/\.?0+$/, '')}`;
  el.finalloops.textContent = String(game.loopsClosed);
  el.finalstreaks.textContent = String(game.streaksHit);
  el.overline.textContent = game.chain.length === 0
    ? 'The loop never opened.'
    : `You chained ${game.chain.length} word${game.chain.length === 1 ? '' : 's'} in 90 seconds.`;
  el.verdict.textContent = verdict;
  el.overlay.classList.remove('hidden');
  el.titlecard.classList.add('hidden');
  el.overcard.classList.remove('hidden');
}

export function hideOverlay(el) {
  el.overlay.classList.add('hidden');
}

/** Draw everything from the current state. `verdict` is the game-over line. */
export function renderAll(el, game, best, verdict = '') {
  renderMeters(el, game, best);
  renderChain(el, game);
  renderRequired(el, game);
  if (game.screen === 'title') showTitle(el);
  else if (game.screen === 'over') showGameOver(el, game, verdict);
  else hideOverlay(el);
}
