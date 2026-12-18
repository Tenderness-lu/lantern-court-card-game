// The card pool of the Lantern Court: four river suits, told apart by colour
// and by the shape stamped on every card. Keywords are explained once here and
// reused by the help screen, so the wording never drifts.

export const SUITS = {
  ember: { label: 'Ember', shape: '▲', colour: '#e2583e', deep: '#7c2415', motto: 'Strike first, apologise to the ashes.' },
  tide:  { label: 'Tide',  shape: '●', colour: '#2e7fb8', deep: '#14425f', motto: 'The river always collects its debts.' },
  grove: { label: 'Grove', shape: '■', colour: '#4d9a51', deep: '#21512a', motto: 'Grow slow. Outlast everything.' },
  star:  { label: 'Star',  shape: '✦', colour: '#8a5fc0', deep: '#452a6e', motto: 'Fate is just a hand you have not seen.' },
};

export const KEYWORDS = {
  Guard: 'Enemies must attack this before anything else.',
  Swift: 'Can attack the turn it arrives.',
  Venom: 'Destroys any creature it damages.',
  Bloom: 'At the start of your turn: +1/+1 and heal your hero 1.',
  Echo:  'The first time it dies, it returns to your hand.',
};

// kind: creature | spell. Spell fx kinds: damage (target any/creature/face),
// heal, draw, buff (target own creature), sweep (all enemy creatures),
// mend (heal + draw), banish (destroy a creature with attack <= limit).
const C = (id, name, suit, cost, atk, hp, kw, text, onPlay) =>
  ({ id, name, suit, cost, kind: 'creature', atk, hp, kw, text, onPlay: onPlay || null });
const S = (id, name, suit, cost, text, fx) =>
  ({ id, name, suit, cost, kind: 'spell', kw: [], text, fx });

export const CARDS = [
  // Ember — aggression and burn
  C('cinder-imp', 'Cinder Imp', 'ember', 1, 2, 1, ['Swift'], 'Swift. A spark with somewhere to be.'),
  C('lantern-brute', 'Lantern Brute', 'ember', 3, 4, 3, [], 'Carries the big lamp. Swings it, too.'),
  C('ash-duelist', 'Ash Duelist', 'ember', 2, 3, 2, ['Swift'], 'Swift. Bows, then lunges.'),
  C('furnace-saint', 'Furnace Saint', 'ember', 5, 6, 5, [], 'Arrival: deal 2 to the enemy hero.', { kind: 'burnFace', amt: 2 }),
  C('coal-hound', 'Coal Hound', 'ember', 2, 2, 3, ['Guard'], 'Guard. Warm, loyal, faintly smoking.'),
  S('spark-volley', 'Spark Volley', 'ember', 2, 'Deal 3 damage to anything.', { kind: 'damage', amt: 3, target: 'any' }),
  S('river-of-fire', 'River of Fire', 'ember', 4, 'Deal 2 damage to every enemy creature.', { kind: 'sweep', amt: 2 }),
  S('final-flare', 'Final Flare', 'ember', 3, 'Deal 4 damage to the enemy hero.', { kind: 'damage', amt: 4, target: 'face' }),

  // Tide — control, card flow, venom
  C('reed-warden', 'Reed Warden', 'tide', 2, 1, 4, ['Guard'], 'Guard. The reeds remember every boat.'),
  C('mist-serpent', 'Mist Serpent', 'tide', 3, 2, 3, ['Venom'], 'Venom. One bite is a whole argument.'),
  C('ferry-oracle', 'Ferry Oracle', 'tide', 3, 2, 4, [], 'Arrival: draw a card.', { kind: 'draw', amt: 1 }),
  C('deep-current', 'Deep Current', 'tide', 5, 5, 6, ['Guard'], 'Guard. It does not hurry. It does not stop.'),
  C('glass-eel', 'Glass Eel', 'tide', 1, 1, 2, ['Echo'], 'Echo. Slippery in every sense.'),
  S('undertow', 'Undertow', 'tide', 2, 'Destroy a creature with 2 or less attack.', { kind: 'banish', limit: 2 }),
  S('second-tide', 'Second Tide', 'tide', 2, 'Draw 2 cards.', { kind: 'draw', amt: 2 }),
  S('cold-snap', 'Cold Snap', 'tide', 1, 'Deal 2 damage to a creature.', { kind: 'damage', amt: 2, target: 'creature' }),

  // Grove — growth and staying power
  C('seedling-squire', 'Seedling Squire', 'grove', 1, 1, 3, ['Bloom'], 'Bloom. Small now. Give it a season.'),
  C('moss-giant', 'Moss Giant', 'grove', 4, 4, 6, ['Bloom'], 'Bloom. A hill that decided to walk.'),
  C('thorn-matron', 'Thorn Matron', 'grove', 3, 3, 4, ['Guard'], 'Guard. Mind your manners. Mind the thorns.'),
  C('willow-dancer', 'Willow Dancer', 'grove', 2, 2, 2, ['Swift', 'Bloom'], 'Swift, Bloom. Bends; never breaks.'),
  C('old-root', 'The Old Root', 'grove', 6, 7, 8, ['Guard', 'Bloom'], 'Guard, Bloom. Older than the river court.'),
  S('spring-rain', 'Spring Rain', 'grove', 2, 'Heal your hero 5. Draw a card.', { kind: 'mend', amt: 5 }),
  S('wild-growth', 'Wild Growth', 'grove', 1, 'Give a friendly creature +2/+2.', { kind: 'buff', amt: 2 }),
  S('briar-trap', 'Briar Trap', 'grove', 2, 'Deal 3 damage to a creature.', { kind: 'damage', amt: 3, target: 'creature' }),

  // Star — tricks, echo, finishers
  C('comet-page', 'Comet Page', 'star', 2, 3, 1, ['Swift'], 'Swift. Delivers messages at alarming speed.'),
  C('moon-moth', 'Moon Moth', 'star', 2, 2, 2, ['Echo'], 'Echo. Drawn to every lantern, twice.'),
  C('veil-keeper', 'Veil Keeper', 'star', 4, 3, 5, ['Guard', 'Echo'], 'Guard, Echo. Death is a door she holds.'),
  C('ninth-lantern', 'The Ninth Lantern', 'star', 6, 6, 6, ['Swift'], 'Swift. The court lights it only for duels.'),
  C('star-cartographer', 'Star Cartographer', 'star', 3, 2, 3, [], 'Arrival: heal your hero 3.', { kind: 'heal', amt: 3 }),
  S('falling-star', 'Falling Star', 'star', 3, 'Deal 4 damage to a creature.', { kind: 'damage', amt: 4, target: 'creature' }),
  S('rewind-the-river', 'Rewind the River', 'star', 2, 'Draw 2 cards. Heal your hero 2.', { kind: 'mend', amt: 2, draw: 2 }),
  S('wish', 'A Small Wish', 'star', 1, 'Give a friendly creature +1/+1 and Swift.', { kind: 'buff', amt: 1, swift: true }),
];

export const BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// The player's starting deck: a little of every suit, so chains are a choice.
export const STARTER_DECK = [
  'cinder-imp', 'ash-duelist', 'coal-hound', 'spark-volley', 'lantern-brute',
  'reed-warden', 'mist-serpent', 'ferry-oracle', 'second-tide', 'cold-snap',
  'seedling-squire', 'willow-dancer', 'thorn-matron', 'moss-giant', 'spring-rain',
  'comet-page', 'moon-moth', 'star-cartographer', 'falling-star', 'veil-keeper',
];

// Three duellists hold the river court, in order. Each deck leans harder on
// its suit and each hero starts with more life than the last.
export const OPPONENTS = [
  {
    name: 'Pell the Ferryman', title: 'Keeper of the First Crossing', suit: 'tide', life: 24,
    taunt: 'Mind the current, traveller. It minds you.',
    deck: ['reed-warden', 'glass-eel', 'cold-snap', 'moon-moth', 'mist-serpent',
      'ferry-oracle', 'undertow', 'comet-page', 'second-tide', 'mist-serpent',
      'deep-current', 'cold-snap', 'star-cartographer', 'undertow', 'reed-warden',
      'falling-star', 'ferry-oracle', 'veil-keeper'],
  },
  {
    name: 'Mother Bramble', title: 'Warden of the Flooded Grove', suit: 'grove', life: 25,
    taunt: 'Everything that falls here feeds the roots.',
    deck: ['seedling-squire', 'willow-dancer', 'cinder-imp', 'thorn-matron',
      'briar-trap', 'ash-duelist', 'moss-giant', 'spring-rain',
      'thorn-matron', 'willow-dancer', 'spark-volley', 'moss-giant',
      'wild-growth', 'coal-hound', 'old-root', 'seedling-squire',
      'briar-trap', 'spring-rain'],
  },
  {
    name: 'The Ninth Lantern', title: 'Champion of the River Court', suit: 'ember', life: 30,
    taunt: 'I have burned brighter than every challenger. So far.',
    deck: ['cinder-imp', 'ash-duelist', 'spark-volley', 'coal-hound',
      'comet-page', 'lantern-brute', 'final-flare', 'moon-moth',
      'ash-duelist', 'spark-volley', 'furnace-saint', 'veil-keeper',
      'river-of-fire', 'cinder-imp', 'lantern-brute', 'falling-star',
      'ninth-lantern', 'final-flare', 'coal-hound', 'comet-page'],
  },
];

// Draft rewards after a win: one of three, added to your deck for good.
export const DRAFT_POOL = [
  'furnace-saint', 'deep-current', 'old-root', 'ninth-lantern', 'veil-keeper',
  'river-of-fire', 'final-flare', 'moss-giant', 'mist-serpent', 'rewind-the-river',
  'lantern-brute', 'thorn-matron', 'falling-star', 'second-tide', 'spring-rain',
];
