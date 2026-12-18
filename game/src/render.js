// Painting the table. render() rebuilds the board and hands from engine state
// plus the current selection; overlays (title, help, draft, win, loss) are
// built here too so main.js only wires input and timing.

import { BY_ID, SUITS, KEYWORDS } from './cards.js';
import { canPlay, defOf } from './engine.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function cardElement(cardId, opts = {}) {
  const def = BY_ID[cardId];
  const suit = SUITS[def.suit];
  const el = document.createElement('div');
  el.className = `card ${def.kind === 'spell' ? 'spell' : ''} ${opts.cls || ''}`;
  el.style.setProperty('--suit', suit.colour);
  el.style.setProperty('--deep', suit.deep);
  const atk = opts.atk !== undefined ? opts.atk : def.atk;
  const hp = opts.hp !== undefined ? opts.hp : def.hp;
  const kw = opts.kw || def.kw;
  const wounded = opts.maxHp !== undefined && hp < opts.maxHp;
  el.innerHTML = `
    <span class="cost">${def.cost}</span>
    <span class="shape" title="${suit.label}">${suit.shape}</span>
    <div class="art"><span class="glyph">${suit.shape}</span></div>
    <div class="name">${esc(def.name)}</div>
    <div class="kwline">${kw.join(' · ') || (def.kind === 'spell' ? 'Spell' : '&nbsp;')}</div>
    <div class="text">${esc(def.text)}</div>
    <div class="stats">
      ${def.kind === 'creature'
        ? `<span class="stat atk" title="Attack">${atk}</span>
           <span class="suit-name">${suit.label}</span>
           <span class="stat hp ${wounded ? 'wounded' : ''}" title="Health">${hp}</span>`
        : `<span></span><span class="suit-name">${suit.label} spell</span><span></span>`}
    </div>
    ${opts.keyHint ? `<span class="key-hint">${opts.keyHint}</span>` : ''}`;
  el.title = `${def.name} — ${suit.label}, cost ${def.cost}. ${def.text}`;
  return el;
}

function boardRow(el, duel, who, ui) {
  el.innerHTML = '';
  const s = who === 'you' ? duel.you : duel.foe;
  s.board.forEach((creature, slot) => {
    if (!creature) {
      const empty = document.createElement('div');
      empty.className = 'slot';
      empty.textContent = '✦';
      empty.dataset.slotWho = who;
      empty.dataset.slot = String(slot);
      if (ui.targets.some((t) => t.kind === 'slot' && t.slot === slot && who === 'you')) {
        empty.classList.add('targetable');
      }
      if (ui.kbFocus === `slot:${who}:${slot}`) empty.classList.add('kb-focus');
      el.appendChild(empty);
      return;
    }
    const def = defOf(creature);
    const classes = ['board-card'];
    if (who === 'you' && creature.ready && duel.turn === 'you' && !duel.over) classes.push('ready');
    if (!creature.ready) classes.push('exhausted');
    if (ui.selectedAttacker === creature.uid) classes.push('selected');
    if (ui.targets.some((t) => t.kind === 'creature' && t.uid === creature.uid)) {
      classes.push(who === 'foe' ? 'targetable' : 'ally-targetable');
    }
    if (ui.freshUid === creature.uid) classes.push('summoned');
    if (ui.lungeUid === creature.uid) classes.push('lunging');
    if (ui.hitUids && ui.hitUids.has(creature.uid)) classes.push('hit-flash');
    const card = cardElement(creature.cardId, {
      cls: classes.join(' '), atk: creature.atk, hp: creature.hp,
      maxHp: creature.maxHp, kw: creature.kw,
    });
    card.dataset.creatureUid = String(creature.uid);
    card.dataset.creatureWho = who;
    if (ui.kbFocus === `creature:${creature.uid}`) card.classList.add('kb-focus');
    card.style.setProperty('--lunge-y', who === 'you' ? '-38px' : '38px');
    el.appendChild(card);
    void def;
  });
}

export function render(campaign, ui) {
  const duel = campaign.duel;
  $('campaign-line').textContent =
    `Duel ${Math.min(campaign.stage + 1, 3)} of 3 · Wins ${campaign.wins} · Score ${campaign.score}`;
  if (!duel) return;

  $('foe-name').textContent = duel.foeDef.name;
  $('foe-title').textContent = duel.foeDef.title;
  $('foe-life').textContent = Math.max(0, duel.foe.life);
  $('you-life').textContent = Math.max(0, duel.you.life);
  $('foe-piles').textContent = `Deck ${duel.foe.deck.length} · Discard ${duel.foe.discard.length} · Hand ${duel.foe.hand.length}`;
  $('you-piles').textContent = `Deck ${duel.you.deck.length} · Discard ${duel.you.discard.length} · Hand ${duel.you.hand.length}`;

  const intent = duel.intent;
  const shape = $('intent-shape');
  if (intent && intent.card) {
    shape.textContent = SUITS[intent.card.suit].shape;
    shape.style.color = SUITS[intent.card.suit].colour;
    $('intent-text').textContent = `${intent.label} (cost ${intent.card.cost}).`;
  } else {
    shape.textContent = '○';
    shape.style.color = '#9fbccc';
    $('intent-text').textContent = intent ? intent.label + '.' : '—';
  }
  $('foe-panel').classList.toggle('targetable',
    ui.targets.some((t) => t.kind === 'face' && t.who === 'foe'));
  $('foe-panel').classList.toggle('kb-focus', ui.kbFocus === 'face:foe');

  const logEl = $('log');
  logEl.innerHTML = duel.log.slice(-7).map((line) => `<li>${esc(line)}</li>`).join('');

  $('round-line').textContent = `Round ${duel.round}`;
  const energy = duel.turn === 'you' ? duel.you : duel.foe;
  $('energy-line').innerHTML =
    Array.from({ length: energy.maxEnergy }, (_, i) =>
      `<span class="pip ${i < energy.energy ? 'full' : ''}"></span>`).join('') +
    `<span>${energy.energy}/${energy.maxEnergy}</span>`;
  const chain = duel.you.chainCount > 0 && duel.turn === 'you'
    ? `Chain ${SUITS[duel.you.chainSuit].shape} ×${duel.you.chainCount} — next ${duel.you.chainSuit} card is boosted`
    : '';
  $('chain-line').textContent = chain;
  $('turn-line').textContent = duel.over
    ? (duel.over === 'you' ? 'Victory!' : 'Defeat')
    : duel.turn === 'you' ? '◆ Your turn' : `${duel.foeDef.name} is thinking…`;

  // Opponent hand: card backs, tilted like a held fan.
  const foeHand = $('foe-hand');
  foeHand.innerHTML = '';
  duel.foe.hand.forEach((_, i) => {
    const back = document.createElement('div');
    back.className = 'card-back';
    const mid = (duel.foe.hand.length - 1) / 2;
    back.style.setProperty('--tilt', `${(i - mid) * 4}deg`);
    back.textContent = '✦';
    foeHand.appendChild(back);
  });

  boardRow($('foe-board'), duel, 'foe', ui);
  boardRow($('you-board'), duel, 'you', ui);

  const hand = $('you-hand');
  hand.innerHTML = '';
  duel.you.hand.forEach((cardId, i) => {
    const playable = duel.turn === 'you' && !duel.over && canPlay(duel, 'you', i);
    const classes = ['hand-card', playable ? 'playable' : 'unplayable'];
    if (ui.selectedHand === i) classes.push('selected');
    if (ui.dealtHand) classes.push('dealt');
    const card = cardElement(cardId, { cls: classes.join(' '), keyHint: String(i + 1) });
    const mid = (duel.you.hand.length - 1) / 2;
    card.style.setProperty('--tilt', `${(i - mid) * 2.4}deg`);
    card.style.setProperty('--lift', `${Math.abs(i - mid) * 5}px`);
    card.dataset.handIndex = String(i);
    if (ui.kbFocus === `hand:${i}`) card.classList.add('kb-focus');
    hand.appendChild(card);
  });

  $('end-turn').disabled = duel.turn !== 'you' || !!duel.over || ui.busy;
  $('status').textContent = duel.log[duel.log.length - 1] || '';
}

export function showOverlay(html) {
  const overlay = $('overlay');
  overlay.innerHTML = html;
  overlay.classList.add('show');
  return overlay;
}
export function hideOverlay() {
  const overlay = $('overlay');
  overlay.classList.remove('show');
  overlay.innerHTML = '';
}

export function titleHtml() {
  const chips = Object.values(SUITS).map((s) =>
    `<span class="suit-chip" style="border-color:${s.colour};color:#f3e9d2"><b style="color:${s.colour}">${s.shape}</b> ${s.label}</span>`).join('');
  return `<div class="panel">
    <p class="kicker">A river duel in cards</p>
    <h2>Lantern Court</h2>
    <p class="lede">Three duellists hold the crossings of the Ninth River. Summon creatures,
    chain cards of one suit for a bonus, read the telegraphed intent above your rival's
    portrait — and answer it before it lands. Win, draft a new card, duel again.</p>
    <div class="suits-row">${chips}</div>
    <button class="big-btn" id="ov-start" type="button">Light the lanterns — begin duel 1</button>
    <button class="ghost-btn" id="ov-help" type="button">How to play (H)</button>
    <p class="keys"><b>Mouse</b> click a card, then a glowing target · <b>1–7</b> pick a card ·
    <b>←→</b> aim · <b>Enter</b> confirm · <b>Space</b> end turn · <b>H</b> help · <b>M</b> mute · <b>P</b> pause</p>
  </div>`;
}

export function helpHtml() {
  const kw = Object.entries(KEYWORDS).map(([k, v]) => `<div><b>${k}</b> — ${v}</div>`).join('');
  return `<div class="panel">
    <p class="kicker">How to play</p>
    <h2 class="small">Rules of the court</h2>
    <div class="help-grid">
      <div><b>Goal</b> — reduce the rival hero to 0 life before yours falls. Win all 3 duels.</div>
      <div><b>Energy</b> — refills each turn and grows by 1 (3 → 8). Cards cost the gold number.</div>
      <div><b>Summon</b> — click a creature, then an empty slot. It can attack next turn (Swift: now).</div>
      <div><b>Attack</b> — click a ready (glowing) creature, then an enemy creature or the rival portrait. Guards must be attacked first.</div>
      <div><b>Chain</b> — play two cards of the same suit in a row: the second arrives +1/+1 (creatures) or +1 effect (spells).</div>
      <div><b>Intent</b> — the dashed box telegraphs the rival's next plan: suit, cost, target. Counter it.</div>
      ${kw}
      <div><b>Draft</b> — after each win, add 1 of 3 cards to your deck for the next duel.</div>
      <div><b>Keys</b> — 1–7 card · ←/→/Tab aim · Enter confirm · Space end turn · Esc cancel · H/M/P.</div>
    </div>
    <button class="big-btn" id="ov-close" type="button">Back to the table</button>
  </div>`;
}

export function draftHtml(campaign) {
  return `<div class="panel">
    <p class="kicker">Duel won — the river offers a gift</p>
    <h2 class="small">Draft one card</h2>
    <p class="lede">It joins your deck for the next duel. Score so far: ${campaign.score}.</p>
    <div class="draft-row" id="draft-row"></div>
    <p class="keys">Click a card, or press <b>1</b>, <b>2</b> or <b>3</b>.</p>
  </div>`;
}

export function endHtml(campaign, won) {
  const duel = campaign.duel;
  if (won) {
    return `<div class="panel">
      <p class="kicker">Champion of the Ninth River</p>
      <h2>🏮 You Win!</h2>
      <p class="lede">The Ninth Lantern bows, and every lamp along the river lights at once.
      All three crossings are yours.</p>
      <p class="score-line">Final score ${campaign.score} · Duels won ${campaign.wins}/3</p>
      <button class="big-btn" id="ov-again" type="button">Play again</button>
    </div>`;
  }
  return `<div class="panel">
    <p class="kicker">The lantern gutters…</p>
    <h2>Defeat</h2>
    <p class="lede">${duel ? duel.foeDef.name : 'Your rival'} holds the crossing this time.
    Watch the telegraphed intent, chain your suits, and trade before you race.</p>
    <p class="score-line">Score ${campaign.score} · Duels won ${campaign.wins}/3</p>
    <button class="big-btn" id="ov-again" type="button">Try again</button>
  </div>`;
}

export function pauseHtml() {
  return `<div class="panel">
    <p class="kicker">Paused</p>
    <h2 class="small">The river holds its breath</h2>
    <p class="lede">Your duel waits exactly as you left it.</p>
    <button class="big-btn" id="ov-resume" type="button">Resume (P)</button>
    <button class="ghost-btn" id="ov-restart" type="button">Restart campaign</button>
  </div>`;
}
