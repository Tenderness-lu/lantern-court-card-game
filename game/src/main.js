// Lantern Court controller: input (mouse + full keyboard), the AI's paced
// turn, floating-number effects, overlays, and ?shot= staging for screenshots.

import { BY_ID } from './cards.js';
import {
  newCampaign, startDuel, playCard, attack, endTurn, aiStep, finishDuel,
  takeDraft, legalTargets, attackTargets, canPlay, makeCreature, planIntent,
} from './engine.js';
import {
  render, cardElement, showOverlay, hideOverlay,
  titleHtml, helpHtml, draftHtml, endHtml, pauseHtml,
} from './render.js';
import { makeRng, seedFromUrl } from './rng.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const seed = seedFromUrl();
let campaign = newCampaign(makeRng(seed));
const ui = {
  selectedHand: null, selectedAttacker: null, targets: [], confirmCast: false,
  kbFocus: null, busy: false, paused: false, overlay: 'title',
  freshUid: null, lungeUid: null, hitUids: new Set(), dealtHand: false,
};

function setHint(text) { $('hint').textContent = text; }
function draw() { render(campaign, ui); }

/* ---------- effects ---------- */
function captureRects() {
  const rects = new Map();
  document.querySelectorAll('[data-creature-uid]').forEach((el) => {
    rects.set(`uid:${el.dataset.creatureUid}`, el.getBoundingClientRect());
  });
  rects.set('face:foe', $('foe-panel').getBoundingClientRect());
  rects.set('face:you', $('you-panel').getBoundingClientRect());
  return rects;
}

function floatAt(rect, text, cls) {
  if (!rect) return;
  const stageRect = $('stage').getBoundingClientRect();
  const scale = stageRect.width / 1280;
  const el = document.createElement('div');
  el.className = `float-num ${cls || ''}`;
  el.textContent = text;
  el.style.left = `${(rect.left + rect.width / 2 - stageRect.left) / scale}px`;
  el.style.top = `${(rect.top + rect.height / 2 - stageRect.top) / scale}px`;
  $('fx-layer').appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function ghostAt(rect) {
  if (!rect) return;
  const stageRect = $('stage').getBoundingClientRect();
  const scale = stageRect.width / 1280;
  const el = document.createElement('div');
  el.className = 'ghost-card';
  el.style.left = `${(rect.left - stageRect.left) / scale}px`;
  el.style.top = `${(rect.top - stageRect.top) / scale}px`;
  el.style.width = `${rect.width / scale}px`;
  el.style.height = `${rect.height / scale}px`;
  $('fx-layer').appendChild(el);
  setTimeout(() => el.remove(), 750);
}

function applyEvents(events, beforeRects) {
  ui.hitUids = new Set(events.filter((e) => e.type === 'hit').map((e) => e.uid));
  const summon = events.find((e) => e.type === 'summon');
  ui.freshUid = summon ? summon.uid : null;
  const lunge = events.find((e) => e.type === 'lunge');
  ui.lungeUid = lunge ? lunge.uid : null;
  draw();
  const after = captureRects();
  for (const e of events) {
    if (e.type === 'hit') floatAt(after.get(`uid:${e.uid}`) || beforeRects.get(`uid:${e.uid}`), `-${e.amt}`);
    if (e.type === 'hurt') { floatAt(after.get(`face:${e.who}`), `-${e.amt}`); sfx.hurt(); }
    if (e.type === 'heal') { floatAt(after.get(`face:${e.who}`), `+${e.amt}`, 'heal'); sfx.heal(); }
    if (e.type === 'die') { ghostAt(beforeRects.get(`uid:${e.uid}`)); sfx.die(); }
    if (e.type === 'summon') sfx.play();
    if (e.type === 'cast') sfx.spell();
    if (e.type === 'lunge') sfx.attack();
    if (e.type === 'chain') { floatAt(after.get(`face:${e.who}`), 'CHAIN!', 'chain'); sfx.chain(); }
    if (e.type === 'buff') sfx.heal();
    if (e.type === 'turn' && e.who === 'you') sfx.turn();
  }
  setTimeout(() => { ui.hitUids = new Set(); ui.freshUid = null; ui.lungeUid = null; draw(); }, 560);
}

/* ---------- selection & actions ---------- */
function clearSelection() {
  ui.selectedHand = null;
  ui.selectedAttacker = null;
  ui.targets = [];
  ui.confirmCast = false;
  ui.kbFocus = null;
}

function selectHand(index) {
  const duel = campaign.duel;
  if (!duel || duel.turn !== 'you' || duel.over || ui.busy) return;
  if (ui.selectedHand === index) {
    if (ui.confirmCast) { doPlay(index, { kind: 'none' }); return; }
    clearSelection(); setHint('Pick a card, then a glowing target.'); draw(); return;
  }
  if (!canPlay(duel, 'you', index)) {
    sfx.error();
    const def = BY_ID[duel.you.hand[index]];
    setHint(def && def.cost > duel.you.energy
      ? `${def.name} costs ${def.cost} — you have ${duel.you.energy} energy.`
      : 'That card cannot be played right now.');
    return;
  }
  sfx.pick();
  clearSelection();
  ui.selectedHand = index;
  const cardId = duel.you.hand[index];
  const def = BY_ID[cardId];
  ui.targets = legalTargets(duel, 'you', cardId);
  if (ui.targets.length === 1 && ui.targets[0].kind === 'none') {
    ui.confirmCast = true;
    ui.targets = [];
    setHint(`${def.name}: click it again or press Enter to cast. Esc cancels.`);
  } else if (def.kind === 'creature') {
    setHint(`${def.name}: choose a glowing slot.`);
  } else {
    setHint(`${def.name}: choose a glowing target.`);
  }
  ui.kbFocus = firstTargetFocus();
  draw();
}

function selectAttacker(uidWanted) {
  const duel = campaign.duel;
  const creature = duel.you.board.find((c) => c && c.uid === uidWanted);
  if (!creature || !creature.ready || duel.turn !== 'you' || duel.over || ui.busy) return;
  if (ui.selectedAttacker === uidWanted) {
    clearSelection(); setHint('Pick a card, then a glowing target.'); draw(); return;
  }
  sfx.pick();
  clearSelection();
  ui.selectedAttacker = uidWanted;
  ui.targets = attackTargets(duel, 'you');
  const guard = duel.foe.board.some((c) => c && c.kw.includes('Guard'));
  setHint(guard ? 'A Guard blocks the way — it must be attacked first.'
    : `${BY_ID[creature.cardId].name} is ready: choose a target.`);
  ui.kbFocus = firstTargetFocus();
  draw();
}

function firstTargetFocus() {
  const t = ui.targets[0];
  if (!t) return null;
  if (t.kind === 'slot') return `slot:you:${t.slot}`;
  if (t.kind === 'creature') return `creature:${t.uid}`;
  if (t.kind === 'face') return `face:${t.who}`;
  return null;
}

function doPlay(handIndex, target) {
  const before = captureRects();
  const { ok, events } = playCard(campaign.duel, 'you', handIndex, target);
  if (!ok) { sfx.error(); return; }
  clearSelection();
  setHint('Pick a card, attack with a glowing creature, or end your turn.');
  applyEvents(events, before);
  afterAction();
}

function doAttack(uidWanted, target) {
  const before = captureRects();
  const { ok, events } = attack(campaign.duel, 'you', uidWanted, target);
  if (!ok) { sfx.error(); setHint('That target is not legal right now.'); return; }
  clearSelection();
  setHint('Pick a card, attack with a glowing creature, or end your turn.');
  applyEvents(events, before);
  afterAction();
}

function afterAction() {
  if (campaign.duel && campaign.duel.over) {
    ui.busy = true;
    setTimeout(showDuelEnd, 1000);
  }
}

function showDuelEnd() {
  const result = finishDuel(campaign);
  ui.busy = false;
  draw();
  if (result === 'draft') {
    ui.overlay = 'draft';
    showOverlay(draftHtml(campaign));
    const row = $('draft-row');
    campaign.draft.forEach((cardId, i) => {
      const card = cardElement(cardId, { keyHint: String(i + 1) });
      card.dataset.draftIndex = String(i);
      row.appendChild(card);
    });
    sfx.win();
  } else if (result === 'win' || result === 'loss') {
    ui.overlay = result;
    showOverlay(endHtml(campaign, result === 'win'));
    if (result === 'win') sfx.win(); else sfx.lose();
    $('ov-again').addEventListener('click', restartCampaign);
  }
}

function pickDraft(index) {
  const cardId = campaign.draft && campaign.draft[index];
  if (!cardId) return;
  sfx.play();
  takeDraft(campaign, cardId);
  ui.overlay = null;
  hideOverlay();
  clearSelection();
  ui.dealtHand = true;
  setHint(`Duel ${campaign.stage + 1}: ${campaign.duel.foeDef.name}. Your move.`);
  draw();
  setTimeout(() => { ui.dealtHand = false; draw(); }, 450);
}

function endPlayerTurn() {
  const duel = campaign.duel;
  if (!duel || duel.turn !== 'you' || duel.over || ui.busy || ui.overlay) return;
  clearSelection();
  ui.busy = true;
  const before = captureRects();
  applyEvents(endTurn(duel), before);
  setHint(`${duel.foeDef.name} takes the turn…`);
  if (duel.over) { setTimeout(showDuelEnd, 1000); return; }
  setTimeout(aiTurn, 800);
}

function aiTurn() {
  const duel = campaign.duel;
  if (!duel || duel.over) { ui.busy = false; afterAction(); return; }
  if (ui.paused) { setTimeout(aiTurn, 400); return; }
  const step = aiStep(duel);
  if (!step) {
    const before = captureRects();
    applyEvents(endTurn(duel), before);
    ui.busy = false;
    ui.dealtHand = true;
    setHint('Your turn. Read the intent, then answer it.');
    draw();
    setTimeout(() => { ui.dealtHand = false; draw(); }, 450);
    afterAction();
    return;
  }
  const before = captureRects();
  const { events } = step.act === 'play'
    ? playCard(duel, 'foe', step.handIndex, step.target)
    : attack(duel, 'foe', step.uid, step.target);
  applyEvents(events, before);
  if (duel.over) { setTimeout(showDuelEnd, 1000); return; }
  setTimeout(aiTurn, 780);
}

function restartCampaign() {
  campaign = newCampaign(makeRng(seedFromUrl()));
  startDuel(campaign);
  ui.overlay = null;
  ui.busy = false;
  ui.paused = false;
  hideOverlay();
  clearSelection();
  ui.dealtHand = true;
  setHint('Duel 1: Pell the Ferryman. Your move — click a card.');
  draw();
  setTimeout(() => { ui.dealtHand = false; draw(); }, 450);
}

/* ---------- overlays ---------- */
function openTitle() {
  ui.overlay = 'title';
  showOverlay(titleHtml());
  $('ov-start').addEventListener('click', () => { sfx.unlock(); restartCampaign(); });
  $('ov-help').addEventListener('click', () => openHelp('title'));
}
function openHelp(backTo) {
  ui.overlay = 'help';
  showOverlay(helpHtml());
  $('ov-close').addEventListener('click', () => {
    if (backTo === 'title') openTitle();
    else { ui.overlay = null; hideOverlay(); draw(); }
  });
}
function openPause() {
  if (ui.overlay && ui.overlay !== 'pause') return;
  ui.paused = true;
  ui.overlay = 'pause';
  showOverlay(pauseHtml());
  $('ov-resume').addEventListener('click', closePause);
  $('ov-restart').addEventListener('click', restartCampaign);
}
function closePause() {
  ui.paused = false;
  ui.overlay = null;
  hideOverlay();
  draw();
}

/* ---------- mouse ---------- */
$('stage').addEventListener('click', (event) => {
  sfx.unlock();
  const draftCard = event.target.closest('[data-draft-index]');
  if (draftCard && ui.overlay === 'draft') { pickDraft(Number(draftCard.dataset.draftIndex)); return; }
  if (ui.overlay || ui.busy) return;
  const duel = campaign.duel;
  if (!duel || duel.over) return;

  const handCard = event.target.closest('[data-hand-index]');
  if (handCard) { selectHand(Number(handCard.dataset.handIndex)); return; }

  const slot = event.target.closest('[data-slot]');
  if (slot && ui.selectedHand !== null && slot.dataset.slotWho === 'you') {
    doPlay(ui.selectedHand, { kind: 'slot', slot: Number(slot.dataset.slot) });
    return;
  }
  const creatureEl = event.target.closest('[data-creature-uid]');
  if (creatureEl) {
    const uidWanted = Number(creatureEl.dataset.creatureUid);
    if (ui.targets.some((t) => t.kind === 'creature' && t.uid === uidWanted)) {
      if (ui.selectedHand !== null) doPlay(ui.selectedHand, { kind: 'creature', uid: uidWanted });
      else if (ui.selectedAttacker !== null) doAttack(ui.selectedAttacker, { kind: 'creature', uid: uidWanted });
      return;
    }
    if (creatureEl.dataset.creatureWho === 'you') { selectAttacker(uidWanted); return; }
    return;
  }
  if (event.target.closest('#foe-panel') &&
      ui.targets.some((t) => t.kind === 'face' && t.who === 'foe')) {
    if (ui.selectedHand !== null) doPlay(ui.selectedHand, { kind: 'face', who: 'foe' });
    else if (ui.selectedAttacker !== null) doAttack(ui.selectedAttacker, { kind: 'face', who: 'foe' });
  }
});
$('stage').addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (!ui.overlay) { clearSelection(); setHint('Pick a card, then a glowing target.'); draw(); }
});
$('end-turn').addEventListener('click', endPlayerTurn);
$('help-btn').addEventListener('click', () => { if (!ui.overlay) openHelp('duel'); });
$('mute-btn').addEventListener('click', toggleMute);
$('pause-btn').addEventListener('click', () => { if (!ui.overlay) openPause(); });

function toggleMute() {
  const muted = sfx.toggleMute();
  $('mute-btn').textContent = muted ? 'Muted (M)' : 'Sound on (M)';
  setHint(muted ? 'Sound off.' : 'Sound on.');
}

/* ---------- keyboard ---------- */
function focusables() {
  const duel = campaign.duel;
  if (!duel) return [];
  if (ui.targets.length) {
    return ui.targets.map((t) => t.kind === 'slot' ? `slot:you:${t.slot}`
      : t.kind === 'creature' ? `creature:${t.uid}` : `face:${t.who}`);
  }
  const list = [];
  duel.you.hand.forEach((_, i) => { if (canPlay(duel, 'you', i)) list.push(`hand:${i}`); });
  duel.you.board.forEach((c) => { if (c && c.ready) list.push(`creature:${c.uid}`); });
  list.push('end');
  return list;
}

function activateFocus() {
  const duel = campaign.duel;
  if (ui.confirmCast && ui.selectedHand !== null) { doPlay(ui.selectedHand, { kind: 'none' }); return; }
  const focus = ui.kbFocus;
  if (!focus) return;
  if (focus === 'end') { endPlayerTurn(); return; }
  if (focus.startsWith('hand:')) { selectHand(Number(focus.slice(5))); return; }
  if (focus.startsWith('slot:')) {
    if (ui.selectedHand !== null) doPlay(ui.selectedHand, { kind: 'slot', slot: Number(focus.split(':')[2]) });
    return;
  }
  if (focus.startsWith('creature:')) {
    const uidWanted = Number(focus.slice(9));
    if (ui.targets.some((t) => t.kind === 'creature' && t.uid === uidWanted)) {
      if (ui.selectedHand !== null) doPlay(ui.selectedHand, { kind: 'creature', uid: uidWanted });
      else if (ui.selectedAttacker !== null) doAttack(ui.selectedAttacker, { kind: 'creature', uid: uidWanted });
    } else {
      selectAttacker(uidWanted);
    }
    return;
  }
  if (focus === 'face:foe') {
    if (ui.selectedHand !== null) doPlay(ui.selectedHand, { kind: 'face', who: 'foe' });
    else if (ui.selectedAttacker !== null) doAttack(ui.selectedAttacker, { kind: 'face', who: 'foe' });
  }
  void duel;
}

document.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === ' ' || key === 'Tab') event.preventDefault();
  sfx.unlock();
  if (key === 'm' || key === 'M') { toggleMute(); return; }
  if (ui.overlay === 'draft' && ['1', '2', '3'].includes(key)) { pickDraft(Number(key) - 1); return; }
  if (key === 'h' || key === 'H') {
    if (ui.overlay === 'help') { ui.overlay = null; hideOverlay(); draw(); }
    else if (!ui.overlay) openHelp('duel');
    else if (ui.overlay === 'title') openHelp('title');
    return;
  }
  if (key === 'p' || key === 'P' || (key === 'Escape' && ui.overlay === 'pause')) {
    if (ui.overlay === 'pause') closePause();
    else if (!ui.overlay) openPause();
    return;
  }
  if (ui.overlay) {
    if (key === 'Enter' && ui.overlay === 'title') restartCampaign();
    if (key === 'Enter' && (ui.overlay === 'win' || ui.overlay === 'loss')) restartCampaign();
    return;
  }
  if (ui.busy) return;
  if (key >= '1' && key <= '7') { selectHand(Number(key) - 1); return; }
  if (key === 'Escape') { clearSelection(); setHint('Pick a card, then a glowing target.'); draw(); return; }
  if (key === ' ') { endPlayerTurn(); return; }
  if (key === 'Enter') { activateFocus(); return; }
  if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'Tab') {
    const list = focusables();
    if (!list.length) return;
    const at = list.indexOf(ui.kbFocus);
    ui.kbFocus = list[(at + 1) % list.length];
    draw();
    return;
  }
  if (key === 'ArrowLeft' || key === 'ArrowUp') {
    const list = focusables();
    if (!list.length) return;
    const at = list.indexOf(ui.kbFocus);
    ui.kbFocus = list[(at - 1 + list.length) % list.length];
    draw();
  }
});

/* ---------- staging for screenshots & tests ---------- */
function stageMidBattle() {
  campaign.stage = 1;
  campaign.wins = 1;
  campaign.score = 248;
  const duel = startDuel(campaign);
  const place = (who, slot, cardId, tweak) => {
    const creature = makeCreature(cardId, who);
    creature.justPlayed = false;
    if (tweak) tweak(creature);
    (who === 'you' ? duel.you : duel.foe).board[slot] = creature;
    return creature;
  };
  duel.round = 5;
  duel.you.life = 17;
  duel.foe.life = 19;
  duel.you.maxEnergy = 6; duel.you.energy = 4;
  duel.foe.maxEnergy = 6; duel.foe.energy = 6;
  duel.you.chainSuit = 'ember'; duel.you.chainCount = 1;
  place('you', 0, 'lantern-brute', (c) => { c.ready = true; });
  place('you', 1, 'seedling-squire', (c) => { c.atk = 2; c.hp = 4; c.maxHp = 5; c.ready = true; });
  place('you', 2, 'moon-moth', (c) => { c.ready = false; });
  place('foe', 0, 'thorn-matron', (c) => { c.ready = false; });
  place('foe', 1, 'moss-giant', (c) => { c.atk = 5; c.hp = 6; c.maxHp = 7; c.ready = false; });
  place('foe', 3, 'willow-dancer', (c) => { c.atk = 3; c.hp = 3; c.maxHp = 3; c.ready = false; });
  duel.you.hand = ['spark-volley', 'ash-duelist', 'ferry-oracle', 'falling-star', 'spring-rain'];
  duel.foe.hand = ['briar-trap', 'moss-giant', 'wild-growth', 'seedling-squire'];
  duel.you.deck = duel.you.deck.slice(0, 11);
  duel.foe.deck = duel.foe.deck.slice(0, 9);
  duel.log = [
    'Mother Bramble summons Thorn Matron (3/4).',
    'You summon Lantern Brute (4/3).',
    'Chain! Ember answers Ember.',
    '— Your turn (round 5) —',
  ];
  planIntent(duel);
  ui.overlay = null;
  hideOverlay();
  clearSelection();
  setHint('Chain is lit: an Ember card now arrives boosted. Guard blocks the hero.');
  draw();
  return duel;
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  $('stage').style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

const shot = params.get('shot');
if (shot === 'cover') {
  stageMidBattle();
} else if (shot === 'win') {
  const duel = stageMidBattle();
  duel.foe.life = 0;
  duel.over = 'you';
  campaign.stage = 2;
  campaign.wins = 3;
  campaign.score = 864;
  ui.overlay = 'win';
  draw();
  showOverlay(endHtml(campaign, true));
  $('ov-again').addEventListener('click', restartCampaign);
} else if (shot === 'loss') {
  const duel = stageMidBattle();
  duel.you.life = 0;
  duel.over = 'foe';
  ui.overlay = 'loss';
  draw();
  showOverlay(endHtml(campaign, false));
  $('ov-again').addEventListener('click', restartCampaign);
} else {
  startDuel(campaign);
  draw();
  openTitle();
}

// Hooks for headless verification; harmless in normal play.
window.__lantern = {
  get campaign() { return campaign; },
  ui, selectHand, selectAttacker, endPlayerTurn, restartCampaign, stageMidBattle,
  play: doPlay, attack: doAttack,
};
