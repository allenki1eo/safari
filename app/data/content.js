/* All narrative + tuning content lives here so the story can grow without touching the engine. */

export const RUNNERS = [
  {
    id: 'zuri', name: 'Zuri', title: 'The Young Ranger', cost: 0, emoji: '🧒🏾', country: 'tz',
    perk: { id: 'combo', icon: '🔥', name: 'Combo keeper', desc: 'Seed combos last longer before they break.' },
    bio: 'Raised at the edge of the plains, Zuri can name every bird by its song.',
    skin: 0x6b4226, shirt: 0xc9a46a, pants: 0x5b4a32, shoes: 0x3b2a1c, hair: 0x1a120c,
    accent: 0xd7263d, head: 'wrap', scarf: 0xd7263d, scarfPattern: 0x1b2a6b, backpack: 0x8a5a2b, sleeves: true, wristband: 0xf4d35e,
  },
  {
    id: 'juma', name: 'Juma', title: 'Striker of Arusha', cost: 600, emoji: '⚽', country: 'tz',
    perk: { id: 'allies', icon: '🐾', name: "Striker's stamina", desc: 'Animal allies stay 25% longer.' },
    bio: 'Fastest feet in the village league. Has never once lost a race to a goat.',
    skin: 0x5a3620, shirt: 0xf4d35e, pants: 0x1b4f9c, shoes: 0xffffff, hair: 0x120c08,
    accent: 0x1b998b, head: 'cap', socks: 0x1b998b, shorts: true, wristband: 0x1b998b,
  },
  {
    id: 'bahati', name: 'Bahati', title: 'The Mwanza Courier', cost: 1000, emoji: '🌊', country: 'tz',
    perk: { id: 'current', icon: '🧲', name: 'Lake current', desc: 'Each close call draws seeds from every lane for 3 seconds.' },
    bio: 'Bahati races the ferry along the shore of Lake Victoria. Today she has a parcel for the captain.',
    skin: 0x5a3620, shirt: 0x007e89, pants: 0x112f48, shoes: 0xff7846, hair: 0x120c08,
    accent: 0xff7846, head: 'braids', backpack: 0xff7846, wristband: 0xffda73, shorts: true,
  },
  {
    id: 'neema', name: 'Neema', title: 'Keeper of Beads', cost: 1500, emoji: '📿', country: 'tz',
    perk: { id: 'shield', icon: '🛡️', name: 'Lucky beads', desc: 'Every run starts with a free shield.' },
    bio: 'Her beadwork tells the story of the migration. She means to finish it.',
    skin: 0x4a2c18, shirt: 0x6a2c91, pants: 0x4a2c18, shoes: 0x7a4a22, hair: 0x120c08,
    accent: 0xd7263d, head: 'beads', necklace: true, dress: 0x6a2c91, scarf: 0xe94f37, scarfPattern: 0xf4d35e, shorts: true,
  },
  {
    id: 'keza', name: 'Keza', title: 'Dancer of a Thousand Hills', cost: 2000, emoji: '💃🏾', country: 'rw',
    perk: { id: 'jump', icon: '🦘', name: 'Intore leap', desc: 'Every jump goes higher, like a Rwandan Intore dancer.' },
    bio: 'From the hills above Kigali. She learned to leap from the Intore dancers — and never stopped.',
    skin: 0x5a3620, shirt: 0xf2ece0, pants: 0x1a1a1a, shoes: 0x7a4a22, hair: 0x120c08,
    accent: 0xb5452f, head: 'beads', necklace: true, dress: 0xb5452f, scarf: 0x1a1a1a, scarfPattern: 0xf2ece0, shorts: true,
  },
  {
    id: 'baraka', name: 'Baraka', title: 'The Explorer', cost: 3000, emoji: '🧭', country: 'tz',
    perk: { id: 'magnet', icon: '🧲', name: "Explorer's nose", desc: 'Seeds close by fly into your bag.' },
    bio: 'Maps every kopje, names every baobab. Carries far too many snacks.',
    skin: 0x7a4a2a, shirt: 0xe8dcc0, pants: 0x6b5a3a, shoes: 0x4a3420, hair: 0x2a1a10,
    accent: 0xb38b4d, head: 'hat', backpack: 0x3f6b3a, sleeves: true, scarf: 0x1b998b,
  },
  {
    id: 'ilunga', name: 'Ilunga', title: 'The Sapeur of Kinshasa', cost: 4500, emoji: '🎩', country: 'cd',
    perk: { id: 'boosts', icon: '🎩', name: 'Sapeur style', desc: 'Powerup gems last 30% longer.' },
    bio: 'Never runs without his best suit. Says a sapeur can outrun anyone — as long as the hat stays on.',
    skin: 0x4a2c18, shirt: 0xe84393, pants: 0xe84393, shoes: 0x1a1a1a, hair: 0x120c08,
    accent: 0xf4d35e, head: 'hat', sleeves: true, scarf: 0xf4d35e,
  },
  {
    id: 'amani', name: 'Amani', title: 'Night Runner', cost: 6000, emoji: '🌙', country: 'tz',
    perk: { id: 'seeds', icon: '🌰', name: 'Night harvest', desc: '+25% seeds on every run.' },
    bio: 'Runs by starlight. The fireflies follow her home.',
    skin: 0x3e2414, shirt: 0x1b2a6b, pants: 0x101828, shoes: 0x4de1ff, hair: 0x0a0806,
    accent: 0x4de1ff, head: 'braids', scarf: 0x4de1ff, scarfPattern: 0xffffff, wristband: 0x4de1ff, necklace: true,
  },
  {
    id: 'nakato', name: 'Nakato', title: 'Lucky Twin of Kampala', cost: 8000, emoji: '🍀', country: 'ug',
    perk: { id: 'box', icon: '🎁', name: 'Twin luck', desc: 'Zawadi prize boxes turn up a third more often.' },
    bio: 'A twin, and twice as lucky. She finds Zawadi boxes where nobody else thinks to look.',
    skin: 0x5a3620, shirt: 0xfcdc04, pants: 0x1a1a1a, shoes: 0x7a4a22, hair: 0x120c08,
    accent: 0xd90000, head: 'wrap', dress: 0xfcdc04, scarf: 0xd90000, scarfPattern: 0x1a1a1a, shorts: true,
  },
  {
    id: 'chebet', name: 'Chebet', title: 'Marathoner of Iten', cost: 10000, emoji: '🏅', country: 'ke',
    perk: { id: 'dash', icon: '⚡', name: 'Flying start', desc: 'Every run opens with a Duma dash.' },
    bio: 'Trains at 2,400 metres with the champions of Iten. Fisi has never once seen her start.',
    skin: 0x3e2414, shirt: 0xbb0000, pants: 0x111111, shoes: 0x1eb53a, hair: 0x0a0806,
    accent: 0x1eb53a, head: 'fade', wristband: 0x1eb53a, necklace: true, shorts: true,
  },
  {
    id: 'kito', name: 'Kito', title: 'Little Legend', cost: 12000, emoji: '👑', country: 'tz',
    perk: { id: 'revive', icon: '💫', name: 'Little legend', desc: 'One free revive every run.' },
    bio: 'The youngest runner ever to outpace Fisi. Nobody knows how. Kito won\'t say.',
    skin: 0x6b4226, shirt: 0xff7a2f, pants: 0x2b1a0e, shoes: 0xf4d35e, hair: 0x120c08,
    accent: 0xf4d35e, head: 'mohawk', scarf: 0xf4d35e, scarfPattern: 0xd7263d, wristband: 0xd7263d, shorts: true,
  },
];

/** Wearable clothes. One choice for the device, worn by whichever runner is selected. */
export const OUTFITS = [
  { id: 'kit', name: 'Kit', line: 'A running singlet, split shorts and racing flats.' },
  { id: 'jersey', name: 'Jersey', line: 'A striped football shirt, socks and boots.' },
  { id: 'kanga', name: 'Kanga', line: 'A kitenge wrap and a bordered kanga at the waist.' },
  { id: 'vest', name: 'Vest', line: 'A collared shirt under a pocketed ranger vest.' },
  { id: 'journey', name: 'Cloak', line: 'A tunic and a shuka for the long road.' },
];

/**
 * Kariakoo Derby Special: a limited event for the big Dar es Salaam derby. Players pick a side and get that
 * side's kit to keep; every run adds its distance to the side's total on a live tug of war.
 * Only colours are used — no club names, crests or badges — so it reads as a fan event, not as
 * official club merchandise. Times are UTC (Dar es Salaam is UTC+3).
 */
export const DERBY = {
  id: 'derby-2026-10',
  title: 'Kariakoo Derby Special',
  opens: Date.parse('2026-10-09T00:00:00Z'),
  closes: Date.parse('2026-10-12T21:00:00Z'), // midnight in Dar after Sunday
  shows: Date.parse('2026-10-12T21:00:00Z'), // off the home screen once it closes (the kits stay)
  sides: {
    green: { id: 'green', name: 'Green & Gold', short: 'Green', emoji: '💚', color: '#1f9d4a', accent: '#f6c933', shirt: 0x178a3e, stripe: 0xf6c933, pants: 0x161616 },
    red: { id: 'red', name: 'Red & White', short: 'Red', emoji: '❤️', color: '#d7263d', accent: '#ffffff', shirt: 0xc8102e, stripe: 0xffffff, pants: 0xffffff },
  },
};
export const DERBY_SIDES = Object.keys(DERBY.sides);
export const derbyLive = (at = Date.now()) => at >= DERBY.opens && at < DERBY.closes;
export const derbyShown = (at = Date.now()) => at >= DERBY.opens && at < DERBY.shows;

// the two derby kits are limited outfits: only someone who picked that side can wear one
for (const side of Object.values(DERBY.sides)) {
  OUTFITS.push({ id: `derby-${side.id}`, name: side.short, line: `Limited Kariakoo Derby kit · ${side.name}.`, limited: side.id });
}

export const LEGENDS = [
  { id: 'dawn', name: 'Alfajiri', level: 3, line: 'Sunrise gold and indigo racing stripes.', cut: 'jersey', shirt: 0x241856, accent: 0xffbe32, pants: 0x17132d },
  { id: 'reef', name: 'Bahari', level: 4, line: 'Turquoise kanga with coral borders and a wave print.', cut: 'kanga', shirt: 0x006a75, accent: 0xff9166, pants: 0x083c52 },
  { id: 'summit', name: 'Kilele', level: 6, line: 'A glacier-blue shuka with silver trim.', cut: 'journey', shirt: 0x144873, accent: 0xc7f9ff, pants: 0x092641 },
  { id: 'eclipse', name: 'Kupatwa', level: 8, line: 'Midnight racing kit with gold sunbursts and luminous soles.', cut: 'jersey', shirt: 0x301345, accent: 0xffc949, pants: 0x170c2c },
];

export const outfitId = (id) => (OUTFITS.some((o) => o.id === id) || LEGENDS.some(o => o.id === id) ? id : OUTFITS[0].id);

/** Outfits this player may wear: the everyday ones, plus their side's derby kit. */
export const wearable = (side, highest = 1) => [
  ...OUTFITS.filter(o => !o.limited || o.limited === side),
  ...LEGENDS.filter(o => highest >= o.level),
];

/** A derby kit is the football jersey in the side's colours: the runner to dress, and the cut. */
export function dressFor(def, outfit) {
  const legend = LEGENDS.find(o => o.id === outfit);
  if (legend) {
    const { shirt, accent, pants, cut } = legend;
    return [{ ...def, shirt, accent, pants, dress: undefined, shoes: accent, scarf: shirt, scarfPattern: accent, socks: accent, legendary: legend.id }, cut];
  }
  const side = OUTFITS.find((o) => o.id === outfit)?.limited;
  const kit = side && DERBY.sides[side];
  if (!kit) return [def, outfit];
  return [{ ...def, shirt: kit.shirt, accent: kit.stripe, pants: kit.pants, dress: undefined, socks: kit.stripe }, 'jersey'];
}

export const ALLIES = {
  tembo: {
    id: 'tembo', name: 'Tembo', species: 'Elephant', emoji: '🐘', ring: '#ffb347', color: '#ffb347',
    power: 'Stampede Ride', desc: 'Ride Tembo and smash straight through anything in your path.',
    base: 8, perLevel: 1.5,
    lines: ['Climb aboard, little one!', 'Nothing stands before Tembo!', 'Hold my ears — and hold on tight!'],
  },
  tai: {
    id: 'tai', name: 'Tai', species: 'Martial Eagle', emoji: '🦅', ring: '#7fd1ff', color: '#7fd1ff',
    power: 'Sky Lift', desc: 'Tai carries you over the savanna along a river of golden seeds.',
    base: 6, perLevel: 1.2,
    lines: ['To the clouds!', 'The plains look small from up here!', 'Mind my feathers!'],
  },
  duma: {
    id: 'duma', name: 'Duma', species: 'Cheetah', emoji: '🐆', ring: '#ffd34d', color: '#ffd34d',
    power: 'Lightning Dash', desc: 'Match Duma stride for stride — blistering speed, untouchable.',
    base: 5, perLevel: 1.0,
    lines: ['Try to keep up!', 'Zero to ninety, baby!', 'Faster! FASTER!'],
  },
  twiga: {
    id: 'twiga', name: 'Twiga', species: 'Giraffe', emoji: '🦒', ring: '#9be15d', color: '#9be15d',
    power: 'Sky-High Spring', desc: 'Twiga lends you her long legs. Jumps soar twice as high.',
    base: 10, perLevel: 2,
    lines: ['Reach for the acacia tops!', 'Up, up and away, dear!', 'Long legs, big leaps!'],
  },
  hondo: {
    id: 'hondo', name: 'Hondo', species: 'Hornbill', emoji: '🐦', ring: '#ff6b6b', color: '#ff6b6b',
    power: 'Seed Magnet', desc: 'Hondo swoops for every seed nearby and drops them in your bag.',
    base: 10, perLevel: 2,
    lines: ['Shiny! Mine! Er… yours!', 'Hondo sees ALL the seeds!', 'Leave the collecting to me!'],
  },
  simba: {
    id: 'simba', name: 'Mfalme', species: 'Lion', emoji: '🦁', ring: '#ff9f1c', color: '#ff9f1c',
    power: 'Royal Roar', desc: 'The lion king\'s roar doubles every point you earn.',
    base: 10, perLevel: 2,
    lines: ['ROOOAAARRR!', 'The plains bow to us!', 'Run, cub — the pride is with you!'],
  },
};
export const ALLY_IDS = Object.keys(ALLIES);
export const UPGRADE_COSTS = [250, 600, 1200, 2500, 5000];

/* -------------------------------------------------------------------------- */
export const INTRO = [
  {
    art: 'dawn', speaker: 'The Serengeti', emoji: '🌅',
    text: 'Every year, two million hooves follow an ancient melody across the plains — the Song of the Savanna.',
  },
  {
    art: 'heart', speaker: 'The Heart Seed', emoji: '✨',
    text: 'The song lives in the Heart Seed, a golden seed that has bloomed beneath the great baobab for a thousand years.',
  },
  {
    art: 'fisi', speaker: 'Fisi, King of Hyenas', emoji: '😈',
    text: '“Hehehe! With the Heart Seed, every herd will march where FISI says!” Last night, Fisi and his Rustmaw gang stole it.',
  },
  {
    art: 'scatter', speaker: 'The Plains', emoji: '🌾',
    text: 'As their trucks roared away, golden seeds spilled across the land. Without the song, the herds are lost.',
  },
  {
    art: 'elder', speaker: 'Bibi Tembo', emoji: '🐘',
    text: '“You, child. Fisi is fleeing across Tanzania — maybe all the way to Kenya and Uganda. The animals will help those who help them. Run — and don\'t stop!”',
  },
];

export const TUTORIAL = [
  // each tip shows well before the scripted obstacle it teaches (patterns.js tutorialPlan):
  // boulder ~87 m, logs ~123 m, branches ~157 m, totem ~191 m. A tip stays up until the player
  // makes the move it teaches (`act`); `g` is the gesture the coach card animates.
  { at: 20, text: 'Swipe ← → to switch lanes', icon: '↔️', act: 'lane', g: 'lr' },
  { at: 92, text: 'Swipe ↑ to jump logs', icon: '⬆️', act: 'up', g: 'up' },
  { at: 127, text: 'Swipe ↓ to slide under branches', icon: '⬇️', act: 'down', g: 'down' },
  { at: 161, text: 'Grab glowing totems to call an animal ally!', icon: '🐾', act: null, g: 'totem' },
];

/* -------------------------------------------------------------------------- */
// Missions come in sets of three. Completing a set raises your permanent multiplier.
export const MISSION_POOL = [
  { id: 'seeds', text: 'Collect {n} seeds in one run', stat: 'seeds', n: [80, 200, 400, 700, 1000] },
  { id: 'dist', text: 'Run {n}m in one run', stat: 'distance', n: [500, 1200, 2500, 4000, 6000] },
  { id: 'jumps', text: 'Jump {n} times in one run', stat: 'jumps', n: [15, 30, 50, 80, 120] },
  { id: 'slides', text: 'Slide {n} times in one run', stat: 'slides', n: [10, 20, 35, 55, 80] },
  { id: 'allies', text: 'Call {n} animal allies in one run', stat: 'allies', n: [1, 2, 4, 6, 9] },
  { id: 'score', text: 'Score {n} points in one run', stat: 'score', n: [3000, 10000, 25000, 60000, 120000] },
  { id: 'roofs', text: 'Run across {n} Rustmaw trucks', stat: 'roofs', n: [2, 5, 10, 18, 30] },
  { id: 'smash', text: 'Smash {n} obstacles riding Tembo', stat: 'smash', n: [3, 8, 15, 25, 40] },
  { id: 'nearmiss', text: 'Pull off {n} close calls', stat: 'nearMiss', n: [3, 8, 15, 25, 40] },
  { id: 'regions', text: 'Cross into {n} new regions in one run', stat: 'regions', n: [1, 2, 3, 4, 6] },
  { id: 'combo', text: 'Reach a ×{n} seed combo', stat: 'bestCombo', n: [15, 30, 50, 80, 120] },
  { id: 'boxes', text: 'Open {n} Zawadi prize boxes in one run', stat: 'boxes', n: [1, 2, 3, 5, 8] },
  { id: 'words', text: 'Finish the word hunt {n}× in one run', stat: 'words', n: [1, 1, 1, 2, 2] },
];

/**
 * The word hunt: golden letters turn up on the trail, one word at a time. Each day deals the
 * words in a fresh order (daily.js huntWord); spell one and the next begins. Places, parks
 * and Swahili, each with a line for the prize card.
 */
export const HUNT_WORDS = [
  { word: 'SERENGETI', line: 'From the Maa for “endless plains”: home of the Great Migration' },
  { word: 'NGORONGORO', line: 'A collapsed volcano, now a crater brimming with wildlife' },
  { word: 'TANZANIA', line: 'Tanganyika + Zanzibar, joined in 1964' },
  { word: 'RUAHA', line: 'Wild, remote and named for the Great Ruaha River' },
  { word: 'KILIMANJARO', line: 'Africa’s highest mountain: 5,895 m of snow above the savanna' },
  { word: 'ZANZIBAR', line: 'The Spice Island: cloves, carved doors and turquoise sea' },
  { word: 'TARANGIRE', line: 'Ancient baobabs and some of Africa’s biggest elephant herds' },
  { word: 'MANYARA', line: 'A lake of flamingos, and lions that climb trees' },
  { word: 'MIKUMI', line: 'Open plains by the Uluguru Mountains, a little Serengeti' },
  { word: 'GOMBE', line: 'The forest where Jane Goodall lived among chimpanzees' },
  { word: 'KATAVI', line: 'Remote rivers packed shoulder to shoulder with hippos' },
  { word: 'SAADANI', line: 'Where the bush runs right down to the beach' },
  { word: 'NYERERE', line: 'Africa’s largest park, named for the nation’s founding father' },
  { word: 'KIMBIA', line: 'Swahili for “run!”' },
  { word: 'PUNDAMILIA', line: 'Swahili for zebra: the “striped donkey”' },
  { word: 'TWIGA', line: 'Swahili for giraffe' },
  { word: 'TEMBO', line: 'Swahili for elephant' },
  { word: 'SIMBA', line: 'Swahili for lion' },
];
/** Seeds paid per letter of a finished word, plus a shield charm. */
export const HUNT_PER_LETTER = 150;
/** After a word is spelled the hunt rests this long before the next word's letters appear. */
export const HUNT_COOLDOWN = 10 * 60 * 1000;

/**
 * Trail powerups: glowing gems that turn up in the prize-box slots (and now and then inside a
 * box). `dur` 0 means instant.
 */
export const BOOSTS = {
  // `tag` labels the HUD chip; `intro` is said once, the first time a player finds it
  gold: {
    id: 'gold', name: 'Dhahabu', emoji: '🌟', color: '#ffc940', dur: 12, tag: '×3', line: 'Golden seeds: every seed is worth 3',
    intro: 'Dhahabu means gold. For 12 seconds every seed you grab is worth three!',
  },
  score: {
    id: 'score', name: 'Pointi ×2', emoji: '⚡', color: '#7ad7ff', dur: 15, tag: '×2', line: 'Every step scores double',
    intro: 'Double points for 15 seconds. Keep running and watch your score fly!',
  },
  slow: {
    id: 'slow', name: 'Pole Pole', emoji: '🐢', color: '#7bd389', dur: 8, tag: 'slow', line: 'The chase slows right down',
    intro: 'Pole pole — slowly, slowly. The trail eases off for 8 seconds so you can breathe.',
  },
  wind: {
    id: 'wind', name: 'Kimbunga', emoji: '🌪️', color: '#c9b8ff', dur: 0, tag: '', line: 'A whirlwind sweeps the trail ahead',
    intro: 'A kimbunga is a whirlwind! It blows every obstacle just ahead clean off the trail.',
  },
  magnet: {
    id: 'magnet', name: 'Sumaku', emoji: '🧲', color: '#ff6b81', dur: 10, tag: '', line: 'Seeds from every lane fly to you',
    intro: 'Sumaku means magnet. For 10 seconds, seeds from every lane fly straight into your bag!',
  },
  leap: {
    id: 'leap', name: 'Unyoya', emoji: '🪶', color: '#ffa94d', dur: 12, tag: 'jump', line: 'Light as a feather: every jump soars',
    intro: 'Unyoya is a feather. For 12 seconds you jump higher and float further — sail over anything!',
  },
  kinga: {
    id: 'kinga', name: 'Kinga', emoji: '✨', color: '#ffd34d', dur: 7, tag: '', line: 'A golden glow carries you through anything',
    intro: 'Kinga means protection. For 7 seconds a golden glow carries you straight through every obstacle!',
  },
};
export const BOOST_IDS = Object.keys(BOOSTS);

export const SHOUTS = ['Hakuna shida!', 'Safi sana!', 'Pole pole? Never!', 'Kimbia!', 'Poa!', 'Hatari!', 'Mambo poa!'];

/**
 * Seeds for the top ten of each Dar es Salaam day, week and month (index 0 = 1st place).
 * Sized against the shop: a week's win buys Amani, a month's win buys Kito.
 */
const podium = (gold, silver, bronze, rest) => [gold, silver, bronze, ...Array(7).fill(rest)];
/**
 * Invite links: the inviter earns `reward` seeds for each friend who joins through their link and
 * finishes a run of `qualifyM` metres (up to `cap` friends); the friend gets `welcome` seeds too.
 */
export const REFERRAL = { reward: 500, welcome: 250, qualifyM: 500, cap: 20 };

/**
 * The shop: hearts and seed packs bought with mobile money through a Snippe payment link
 * (server/payments.js). A heart revives a runner after a crash. Prices are Tanzanian shillings
 * (Snippe's minimum is 500). Bought seeds never go into a friend-challenge bet.
 */
export const SHOP_PACKS = [
  { id: 'h3', kind: 'hearts', hearts: 3, seeds: 0, price: 1500 },
  { id: 'h7', kind: 'hearts', hearts: 7, seeds: 0, price: 3000, tag: 'Popular' },
  { id: 'h12', kind: 'hearts', hearts: 12, seeds: 0, price: 5000, tag: 'Best value' },
  { id: 's5', kind: 'seeds', hearts: 0, seeds: 5000, price: 1500 },
  { id: 's12', kind: 'seeds', hearts: 0, seeds: 12000, price: 3000, tag: 'Popular' },
  { id: 's25', kind: 'seeds', hearts: 0, seeds: 25000, price: 5000, tag: 'Best value' },
];
/** Revives in one run: two with seeds, a third only with a heart. */
export const MAX_REVIVES = 3;
/** Seeds for the first and second revive of a run: dear enough that a heart is the easy way back. */
export const REVIVE_COSTS = [500, 1500];
/**
 * Hearts won on the trail, kept on the device apart from bought ones (which live on the server):
 * a rare Zawadi box prize, and one a day for the first run that reaches `dailyM` metres. A player
 * holds at most `cap` of them; bought hearts have no cap.
 */
export const EARNED_HEARTS = { cap: 3, dailyM: 1000 };

export const PRIZES = {
  day: podium(1000, 600, 400, 100),
  week: podium(6000, 3000, 1500, 400),
  month: podium(12000, 6000, 3000, 1000),
};
