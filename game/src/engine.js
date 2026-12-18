// Duel rules for the Lantern Court. This module owns the state and every legal
// move; it never touches the DOM. Actions return a list of events (damage,
// deaths, draws...) so the renderer can animate and the log can narrate.

import { BY_ID, OPPONENTS, STARTER_DECK, DRAFT_POOL } from './cards.js';

export const BOARD_SLOTS = 4;
export const MAX_ENERGY = 8;
export const START_ENERGY = 3;
export const HAND_LIMIT = 7;

let uidCounter = 1;
const uid = () => uidCounter++;

export function makeCreature(cardId, owner) {
  const def = BY_ID[cardId];
  return {
    uid: uid(), cardId, owner,
    atk: def.atk, hp: def.hp, maxHp: def.hp,
    kw: def.kw.slice(), ready: def.kw.includes('Swift'),
    echoed: false, justPlayed: true,
  };
}

function freshSide(name, life, deckIds, rng) {
  return {
    name, life, maxLife: life,
    deck: rng.shuffle(deckIds), hand: [], discard: [],
    board: Array(BOARD_SLOTS).fill(null),
    energy: START_ENERGY, maxEnergy: START_ENERGY,
    chainSuit: null, chainCount: 0,
  };
}

export function newCampaign(rng) {
  return {
    rng, stage: 0, deck: STARTER_DECK.slice(), score: 0, wins: 0,
    duel: null, screen: 'title', draft: null,
  };
}

export function startDuel(campaign) {
  const foeDef = OPPONENTS[campaign.stage];
  const you = freshSide('You', 24, campaign.deck, campaign.rng);
  const foe = freshSide(foeDef.name, foeDef.life, foeDef.deck, campaign.rng);
  const duel = {
    foeDef, you, foe, round: 1, turn: 'you', over: null,
    log: [`${foeDef.name} lights the first lantern.`, `"${foeDef.taunt}"`],
    intent: null, damageDealt: 0,
  };
  campaign.duel = duel;
  campaign.screen = 'duel';
  for (let i = 0; i < 4; i++) { drawCard(duel, 'you'); drawCard(duel, 'foe'); }
  planIntent(duel);
  return duel;
}

export function side(duel, who) { return who === 'you' ? duel.you : duel.foe; }
export function other(who) { return who === 'you' ? 'foe' : 'you'; }
export function defOf(creatureOrId) {
  return BY_ID[typeof creatureOrId === 'string' ? creatureOrId : creatureOrId.cardId];
}

function narrate(duel, line) {
  duel.log.push(line);
  if (duel.log.length > 40) duel.log.splice(0, duel.log.length - 40);
}

export function drawCard(duel, who, events) {
  const s = side(duel, who);
  if (s.deck.length === 0) {
    s.life -= 1;
    narrate(duel, `${s.name} reaches into an empty deck and takes 1 fatigue.`);
    if (events) events.push({ type: 'hurt', who, amt: 1 });
    checkOver(duel, events);
    return null;
  }
  const cardId = s.deck.pop();
  if (s.hand.length >= HAND_LIMIT) {
    s.discard.push(cardId);
    narrate(duel, `${s.name}'s hand is full; ${BY_ID[cardId].name} drifts away.`);
    return null;
  }
  s.hand.push(cardId);
  if (events) events.push({ type: 'draw', who });
  return cardId;
}

function healHero(duel, who, amt, events) {
  const s = side(duel, who);
  const healed = Math.min(amt, s.maxLife - s.life);
  s.life += healed;
  if (healed > 0) {
    narrate(duel, `${s.name} recovers ${healed} life.`);
    events.push({ type: 'heal', who, amt: healed });
  }
}

function damageHero(duel, who, amt, events, sourceName) {
  const s = side(duel, who);
  s.life -= amt;
  if (who === 'foe') duel.damageDealt += amt;
  narrate(duel, `${sourceName} deals ${amt} to ${s.name}.`);
  events.push({ type: 'hurt', who, amt });
  checkOver(duel, events);
}

function damageCreature(duel, creature, amt, events, venom = false) {
  creature.hp -= amt;
  events.push({ type: 'hit', uid: creature.uid, amt });
  if (venom && amt > 0 && creature.hp > 0) {
    creature.hp = 0;
    narrate(duel, `Venom fells ${defOf(creature).name}.`);
  }
  if (creature.hp <= 0) killCreature(duel, creature, events);
}

function killCreature(duel, creature, events) {
  const s = side(duel, creature.owner);
  const slot = s.board.indexOf(creature);
  if (slot < 0) return;
  s.board[slot] = null;
  const def = defOf(creature);
  events.push({ type: 'die', uid: creature.uid, who: creature.owner, slot, cardId: creature.cardId });
  if (creature.kw.includes('Echo') && !creature.echoed && s.hand.length < HAND_LIMIT) {
    s.hand.push(creature.cardId);
    narrate(duel, `${def.name} echoes back into ${s.name}'s hand.`);
    events.push({ type: 'echo', who: creature.owner });
  } else {
    s.discard.push(creature.cardId);
    narrate(duel, `${def.name} is extinguished.`);
  }
}

function checkOver(duel, events) {
  if (duel.over) return;
  if (duel.foe.life <= 0) duel.over = 'you';
  else if (duel.you.life <= 0) duel.over = 'foe';
  if (duel.over && events) events.push({ type: 'over', winner: duel.over });
}

// The opponent's next move, telegraphed: suit shape, cost and a plain-words
// plan, recomputed whenever the table changes on your turn. Reading it and
// answering it is half the game.
export function planIntent(duel) {
  const foe = duel.foe;
  const budget = Math.min(MAX_ENERGY, foe.maxEnergy + 1);
  const affordable = foe.hand.map((id) => BY_ID[id]).filter((c) => c.cost <= budget);
  const yourBiggest = duel.you.board.filter(Boolean).sort((a, b) => b.atk - a.atk)[0];
  const removal = affordable.find((c) => c.kind === 'spell' &&
    (c.fx.kind === 'damage' && c.fx.target !== 'face' || c.fx.kind === 'banish' || c.fx.kind === 'sweep'));
  const creature = affordable.filter((c) => c.kind === 'creature').sort((a, b) => b.cost - a.cost)[0];
  const burn = affordable.find((c) => c.kind === 'spell' && c.fx.kind === 'damage' && c.fx.target === 'face');
  let intent;
  if (removal && yourBiggest && yourBiggest.atk >= 3) {
    intent = { card: removal, label: `Plans to remove your ${defOf(yourBiggest).name}` };
  } else if (creature) {
    intent = { card: creature, label: `Plans to summon a ${creature.cost}-cost ${creature.suit} creature` };
  } else if (burn) {
    intent = { card: burn, label: 'Plans to burn your hero directly' };
  } else if (affordable[0]) {
    intent = { card: affordable[0], label: `Plans a ${affordable[0].suit} trick` };
  } else {
    intent = { card: null, label: 'No affordable play — a quiet turn ahead' };
  }
  duel.intent = intent;
  return intent;
}

export function legalTargets(duel, who, cardId) {
  const def = BY_ID[cardId];
  const foeSide = side(duel, other(who));
  const ownSide = side(duel, who);
  if (def.kind === 'creature') {
    return ownSide.board.map((c, i) => (c ? null : { kind: 'slot', slot: i })).filter(Boolean);
  }
  const fx = def.fx;
  if (fx.kind === 'damage' && fx.target === 'any') {
    return [
      ...foeSide.board.filter(Boolean).map((c) => ({ kind: 'creature', uid: c.uid })),
      ...ownSide.board.filter(Boolean).map((c) => ({ kind: 'creature', uid: c.uid })),
      { kind: 'face', who: other(who) },
    ];
  }
  if (fx.kind === 'damage' && fx.target === 'creature') {
    return [...foeSide.board, ...ownSide.board].filter(Boolean).map((c) => ({ kind: 'creature', uid: c.uid }));
  }
  if (fx.kind === 'damage' && fx.target === 'face') return [{ kind: 'face', who: other(who) }];
  if (fx.kind === 'banish') {
    return foeSide.board.filter((c) => c && c.atk <= fx.limit).map((c) => ({ kind: 'creature', uid: c.uid }));
  }
  if (fx.kind === 'buff') {
    return ownSide.board.filter(Boolean).map((c) => ({ kind: 'creature', uid: c.uid }));
  }
  return [{ kind: 'none' }];
}

export function findCreature(duel, uidWanted) {
  for (const who of ['you', 'foe']) {
    const found = side(duel, who).board.find((c) => c && c.uid === uidWanted);
    if (found) return found;
  }
  return null;
}

export function canPlay(duel, who, handIndex) {
  const s = side(duel, who);
  const cardId = s.hand[handIndex];
  if (!cardId || duel.over || duel.turn !== who) return false;
  const def = BY_ID[cardId];
  if (def.cost > s.energy) return false;
  if (def.kind === 'creature' && !s.board.includes(null)) return false;
  if (def.kind === 'spell' && legalTargets(duel, who, cardId).length === 0) return false;
  return true;
}

export function playCard(duel, who, handIndex, target) {
  const events = [];
  if (!canPlay(duel, who, handIndex)) return { ok: false, events };
  const s = side(duel, who);
  const cardId = s.hand[handIndex];
  const def = BY_ID[cardId];
  const chained = s.chainSuit === def.suit && s.chainCount > 0;
  s.hand.splice(handIndex, 1);
  s.energy -= def.cost;
  s.chainSuit = def.suit;
  s.chainCount += 1;

  if (def.kind === 'creature') {
    const creature = makeCreature(cardId, who);
    if (chained) {
      creature.atk += 1; creature.hp += 1; creature.maxHp += 1;
      narrate(duel, `Chain! ${def.name} arrives +1/+1.`);
      events.push({ type: 'chain', who });
    }
    const slot = target && target.kind === 'slot' && !s.board[target.slot]
      ? target.slot : s.board.indexOf(null);
    s.board[slot] = creature;
    narrate(duel, `${s.name} summons ${def.name} (${creature.atk}/${creature.hp}).`);
    events.push({ type: 'summon', who, slot, uid: creature.uid });
    if (def.onPlay) applyArrival(duel, who, def, events);
  } else {
    s.discard.push(cardId);
    const bonus = chained ? 1 : 0;
    if (chained) {
      narrate(duel, `Chain! ${def.name} burns one brighter.`);
      events.push({ type: 'chain', who });
    }
    narrate(duel, `${s.name} casts ${def.name}.`);
    events.push({ type: 'cast', who, cardId });
    applySpell(duel, who, def, target, bonus, events);
  }
  checkOver(duel, events);
  if (who === 'you') planIntent(duel);
  return { ok: true, events };
}

function applyArrival(duel, who, def, events) {
  const fx = def.onPlay;
  if (fx.kind === 'draw') for (let i = 0; i < fx.amt; i++) drawCard(duel, who, events);
  if (fx.kind === 'heal') healHero(duel, who, fx.amt, events);
  if (fx.kind === 'burnFace') damageHero(duel, other(who), fx.amt, events, def.name);
}

function applySpell(duel, who, def, target, bonus, events) {
  const fx = def.fx;
  const foeWho = other(who);
  if (fx.kind === 'damage') {
    if (target && target.kind === 'face') {
      damageHero(duel, target.who, fx.amt + bonus, events, def.name);
    } else if (target && target.kind === 'creature') {
      const victim = findCreature(duel, target.uid);
      if (victim) {
        narrate(duel, `${def.name} hits ${defOf(victim).name} for ${fx.amt + bonus}.`);
        damageCreature(duel, victim, fx.amt + bonus, events);
      }
    }
  } else if (fx.kind === 'sweep') {
    for (const c of side(duel, foeWho).board.filter(Boolean)) {
      damageCreature(duel, c, fx.amt + bonus, events);
    }
  } else if (fx.kind === 'banish') {
    const victim = target && findCreature(duel, target.uid);
    if (victim) {
      narrate(duel, `${def.name} drags ${defOf(victim).name} under.`);
      damageCreature(duel, victim, 99, events);
    }
  } else if (fx.kind === 'draw') {
    for (let i = 0; i < fx.amt; i++) drawCard(duel, who, events);
  } else if (fx.kind === 'mend') {
    healHero(duel, who, fx.amt + bonus, events);
    const draws = fx.draw || 1;
    for (let i = 0; i < draws; i++) drawCard(duel, who, events);
  } else if (fx.kind === 'buff') {
    const ally = target && findCreature(duel, target.uid);
    if (ally) {
      ally.atk += fx.amt + bonus;
      ally.hp += fx.amt + bonus;
      ally.maxHp += fx.amt + bonus;
      if (fx.swift && !ally.kw.includes('Swift')) ally.kw.push('Swift');
      if (fx.swift) ally.ready = true;
      narrate(duel, `${defOf(ally).name} swells to ${ally.atk}/${ally.hp}.`);
      events.push({ type: 'buff', uid: ally.uid });
    }
  }
}

export function attackTargets(duel, who) {
  const foeSide = side(duel, other(who));
  const guards = foeSide.board.filter((c) => c && c.kw.includes('Guard'));
  if (guards.length) return guards.map((c) => ({ kind: 'creature', uid: c.uid }));
  return [
    ...foeSide.board.filter(Boolean).map((c) => ({ kind: 'creature', uid: c.uid })),
    { kind: 'face', who: other(who) },
  ];
}

export function attack(duel, who, attackerUid, target) {
  const events = [];
  const attacker = findCreature(duel, attackerUid);
  if (!attacker || attacker.owner !== who || !attacker.ready || duel.over || duel.turn !== who) {
    return { ok: false, events };
  }
  const legal = attackTargets(duel, who);
  const ok = legal.some((t) => t.kind === target.kind &&
    (t.kind === 'face' ? t.who === target.who : t.uid === target.uid));
  if (!ok) return { ok: false, events };
  attacker.ready = false;
  events.push({ type: 'lunge', uid: attacker.uid, target });
  if (target.kind === 'face') {
    damageHero(duel, target.who, attacker.atk, events, defOf(attacker).name);
  } else {
    const defender = findCreature(duel, target.uid);
    narrate(duel, `${defOf(attacker).name} strikes ${defOf(defender).name}.`);
    const back = defender.atk;
    damageCreature(duel, defender, attacker.atk, events, attacker.kw.includes('Venom'));
    if (attacker.hp > 0 && back > 0) {
      damageCreature(duel, attacker, back, events, defender.kw.includes('Venom'));
    }
  }
  checkOver(duel, events);
  if (who === 'you') planIntent(duel);
  return { ok: true, events };
}

export function endTurn(duel) {
  const events = [];
  if (duel.over) return events;
  const next = other(duel.turn);
  duel.turn = next;
  if (next === 'you') duel.round += 1;
  const s = side(duel, next);
  s.maxEnergy = Math.min(MAX_ENERGY, s.maxEnergy + 1);
  s.energy = s.maxEnergy;
  s.chainSuit = null;
  s.chainCount = 0;
  for (const c of s.board.filter(Boolean)) {
    c.ready = true;
    c.justPlayed = false;
    if (c.kw.includes('Bloom')) {
      c.atk += 1; c.hp += 1; c.maxHp += 1;
      narrate(duel, `${defOf(c).name} blooms to ${c.atk}/${c.hp}.`);
      events.push({ type: 'buff', uid: c.uid });
      healHero(duel, next, 1, events);
    }
  }
  drawCard(duel, next, events);
  narrate(duel, next === 'you' ? `— Your turn (round ${duel.round}) —` : `— ${s.name}'s turn —`);
  events.push({ type: 'turn', who: next });
  if (next === 'you') planIntent(duel);
  checkOver(duel, events);
  return events;
}

// One sensible AI action at a time, so the table can animate between moves.
// Returns null when the AI is done and should pass.
export function aiStep(duel, who = 'foe') {
  const foe = side(duel, who);
  const opp = side(duel, other(who));
  if (duel.over || duel.turn !== who) return null;

  // 1. Removal for a real threat, or burn for lethal.
  const threats = opp.board.filter(Boolean).sort((a, b) => b.atk - a.atk);
  for (let i = 0; i < foe.hand.length; i++) {
    if (!canPlay(duel, who, i)) continue;
    const def = BY_ID[foe.hand[i]];
    if (def.kind !== 'spell') continue;
    const fx = def.fx;
    if (fx.kind === 'damage' && fx.target === 'face' && opp.life <= fx.amt + 2) {
      return { act: 'play', handIndex: i, target: { kind: 'face', who: other(who) } };
    }
    if ((fx.kind === 'damage' && fx.target !== 'face') || fx.kind === 'banish') {
      const victim = threats.find((c) =>
        fx.kind === 'banish' ? c.atk <= fx.limit && c.atk >= 2 : c.hp <= fx.amt && c.atk >= 3);
      if (victim) return { act: 'play', handIndex: i, target: { kind: 'creature', uid: victim.uid } };
    }
    if (fx.kind === 'sweep' && threats.length >= 2) {
      return { act: 'play', handIndex: i, target: { kind: 'none' } };
    }
  }
  // 2. Biggest affordable creature, preferring to continue a chain.
  let best = -1;
  let bestScore = -1;
  foe.hand.forEach((cardId, i) => {
    if (!canPlay(duel, who, i)) return;
    const def = BY_ID[cardId];
    if (def.kind !== 'creature') return;
    const score = def.cost * 2 + (foe.chainSuit === def.suit ? 3 : 0) + def.atk;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  if (best >= 0) return { act: 'play', handIndex: best, target: { kind: 'slot', slot: foe.board.indexOf(null) } };
  // 3. Value spells when nothing better: draw, heal when hurt, buff a ready attacker.
  for (let i = 0; i < foe.hand.length; i++) {
    if (!canPlay(duel, who, i)) continue;
    const def = BY_ID[foe.hand[i]];
    if (def.kind !== 'spell') continue;
    if (def.fx.kind === 'draw') return { act: 'play', handIndex: i, target: { kind: 'none' } };
    if (def.fx.kind === 'mend' && foe.life <= foe.maxLife - 4) {
      return { act: 'play', handIndex: i, target: { kind: 'none' } };
    }
    if (def.fx.kind === 'buff') {
      const ally = foe.board.filter((c) => c && c.ready).sort((a, b) => b.atk - a.atk)[0];
      if (ally) return { act: 'play', handIndex: i, target: { kind: 'creature', uid: ally.uid } };
    }
    if (def.fx.kind === 'damage' && def.fx.target === 'any' && threats[0] && threats[0].hp <= def.fx.amt) {
      return { act: 'play', handIndex: i, target: { kind: 'creature', uid: threats[0].uid } };
    }
  }
  // 4. Attack: trade up when possible, otherwise go for the hero.
  const ready = foe.board.filter((c) => c && c.ready);
  if (ready.length) {
    const attacker = ready[0];
    const legal = attackTargets(duel, who);
    const killable = legal
      .filter((t) => t.kind === 'creature')
      .map((t) => findCreature(duel, t.uid))
      .filter((c) => c.hp <= attacker.atk || attacker.kw.includes('Venom'))
      .sort((a, b) => b.atk - a.atk)[0];
    const face = legal.find((t) => t.kind === 'face');
    const lethal = opp.life <= ready.reduce((sum, c) => sum + c.atk, 0);
    if (killable && (!face || killable.atk >= 3) && !lethal) {
      return { act: 'attack', uid: attacker.uid, target: { kind: 'creature', uid: killable.uid } };
    }
    if (face) return { act: 'attack', uid: attacker.uid, target: face };
    if (legal[0]) return { act: 'attack', uid: attacker.uid, target: legal[0] };
  }
  return null;
}

export function finishDuel(campaign) {
  const duel = campaign.duel;
  if (!duel || !duel.over) return null;
  if (duel.over === 'foe') {
    campaign.screen = 'loss';
    return 'loss';
  }
  campaign.wins += 1;
  campaign.score += 100 * (campaign.stage + 1) + duel.damageDealt * 2 + duel.you.life * 3;
  if (campaign.stage >= OPPONENTS.length - 1) {
    campaign.screen = 'win';
    return 'win';
  }
  campaign.draft = campaign.rng.shuffle(DRAFT_POOL).slice(0, 3);
  campaign.screen = 'draft';
  return 'draft';
}

export function takeDraft(campaign, cardId) {
  campaign.deck.push(cardId);
  campaign.stage += 1;
  campaign.draft = null;
  return startDuel(campaign);
}
