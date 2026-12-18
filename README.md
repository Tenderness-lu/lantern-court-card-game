# Lantern Court — a river duel in cards

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Tenderness-lu/lantern-court-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Tenderness-lu/lantern-court-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![license](https://img.shields.io/badge/license-MIT-2e7fb8)](LICENSE)

Three duellists hold the crossings of the Ninth River. **Lantern Court** is a
complete, original card battler you play in the browser: summon creatures,
chain cards of one suit, read your rival's telegraphed intent — and answer it
before it lands.

## How it plays

- **Four suits**, told apart by colour *and* shape: Ember ▲, Tide ●, Grove ■,
  Star ✦ — 32 original cards across creatures and spells.
- **Keywords**: Guard (must be attacked first), Swift (attacks at once),
  Venom (destroys what it damages), Bloom (grows and heals each turn),
  Echo (returns to hand once).
- **Energy** refills each turn and grows 3 → 8; both heroes start at 24 life
  (rivals get tougher: 24 → 25 → 30).
- **Chain bonus**: play two cards of the same suit in a row and the second
  arrives +1/+1 (creatures) or +1 effect (spells).
- **Telegraphed intent**: the rival's next plan — suit, cost, target — is
  shown above their portrait, so every turn is a decision, not a guess.
- **Campaign**: beat a duellist, draft 1 of 3 cards into your deck, duel the
  next. The AI removes threats, trades up, and goes for lethal.
- **Controls**: mouse (click card → glowing target) and full keyboard
  (1–7 pick, ←/→ aim, Enter confirm, Space end turn, H help, M mute,
  P pause). Synthesised WebAudio sound, seeded RNG via `?seed=`.

## Run it

```sh
node serve.ts        # then open http://localhost:4173/
```

Or just open `game/index.html` — the game is fully offline, no network, no
external assets. Screenshot staging lives at `?shot=cover|win|loss`.

## Hand-in

`node main.ts` copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR`
(or `/output`) and writes `dossier.json` via the vendored kit library in
`vendor/makefun-game.ts`.

## Layout

- `game/src/cards.js` — the card pool, suits, keywords, rival decks
- `game/src/engine.js` — duel rules, chains, intent, AI (no DOM)
- `game/src/render.js` — table, cards, overlays
- `game/src/main.js` — input, AI pacing, effects, staging
- `game/src/audio.js` — synthesised sound effects
- `game/src/rng.js` — seeded randomness
