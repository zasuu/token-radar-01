// wet-radar-2: the token launch radar model, written for this entry.
//
// One sealed snapshot in, one ranked board out. The board covers every slug on the snapshot's
// watchlist (the floor, never the ceiling) and adds the strongest pre-token protocols below that
// floor — the early rows a radar exists to catch before they are obvious. A protocol is pre-token
// when its record carries no token: no market cap, no CoinGecko id, no symbol. Protocols whose
// token already trades are never ranked here; the dashboard sets them aside with the market's own
// numbers, so a modelled value is never dressed up as a market fact.
//
// The implied value is one function of the snapshot's own figures, the same for every row:
//
//   implied = round( tvl_usd
//                    x category_multiple   (what a launched token in this category tends to be
//                                           worth against the TVL that backs it)
//                    x momentum            (the seven-day TVL change, clamped, as a tilt)
//                    x breadth             (how many chains the TVL is spread over)
//                    x maturity )          (how long the protocol has run with no token)
//
// No protocol name is read anywhere in this file: categories, chains, TVL, growth and listing age
// are the only inputs, so the same code scores a protocol that does not exist yet the day the
// snapshot is refreshed. A record says a protocol records no token; it never proves it has none.
//
// The early radar is pickier than the watchlist: the watchlist is the kit's floor and stays
// whole, but an early candidate that is a liquid-staking, restaking or bridge product, or a
// wrapped or staked asset, is another protocol's token in a new wrapper, not a protocol waiting
// on a launch of its own, so it is left out. And every row carries a risk reading: a book on a
// single chain, and a seven-day move past the extreme bounds, each take a stated haircut off the
// implied value, so a concentrated or spiky row cannot outrank a steadier one on headline TVL.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's tunable constants, stated in the dashboard so a reader can re-run the arithmetic. */
export interface ModelConstants {
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  breadth_per_chain: number;
  breadth_max_extra_chains: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  default_category_multiple: number;
  risk_single_chain_haircut: number;
  risk_extreme_7d_haircut: number;
  risk_extreme_7d_high: number;
  risk_extreme_7d_low: number;
}

export const MODEL: ModelConstants = {
  momentum_weight: 0.55,
  momentum_floor: -50,
  momentum_cap: 150,
  breadth_per_chain: 0.04,
  breadth_max_extra_chains: 6,
  maturity_floor: 0.62,
  maturity_range: 0.38,
  maturity_days: 1460,
  unknown_age_days: 330,
  default_category_multiple: 0.6,
  risk_single_chain_haircut: 0.1,
  risk_extreme_7d_haircut: 0.15,
  risk_extreme_7d_high: 100,
  risk_extreme_7d_low: -50,
};

/** The model's version label: the dashboard and the board both name it. */
export const MODEL_VERSION = 'wet-radar-2';

/** How many early (below-floor) pre-token protocols the radar adds under the watchlist. */
export const EARLY_ROWS = 200;

/** How many live-token protocols the dashboard's Live view carries, by market cap. */
export const LIVE_ROWS = 30;

/**
 * What a launched token tends to be worth against TVL, by the work the protocol does. Matched on
 * the category's words, never on a protocol's name; an unmatched category takes the default.
 */
const CATEGORY_MULTIPLES: ReadonlyArray<readonly [string, number]> = [
  ['perpetual', 1.05],
  ['derivative', 1.05],
  ['dex', 0.85],
  ['options', 0.9],
  ['payments', 0.9],
  ['rwa', 0.8],
  ['lending', 0.75],
  ['cdp', 0.75],
  ['restaking', 0.7],
  ['liquid staking', 0.65],
  ['bridge', 0.55],
  ['curator', 0.6],
  ['allocator', 0.6],
  ['yield', 0.5],
  ['farm', 0.5],
  ['stable', 0.45],
  ['insurance', 0.7],
  ['prediction', 0.95],
  ['gaming', 0.95],
  ['nft', 0.8],
];

/** The category multiple one protocol gets, and the word that decided it (for the detail view). */
export function categoryMultiple(category: string | null): { multiple: number; matched: string } {
  const c = (category ?? '').toLowerCase();
  for (const [word, multiple] of CATEGORY_MULTIPLES) {
    if (c.includes(word)) return { multiple, matched: word };
  }
  return { multiple: MODEL.default_category_multiple, matched: 'default' };
}

/** A farm step before it is flattened: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: 'watchlist' | 'early';
  age_days: number | null;
  implied_value_usd: number;
  radar_score: number;
  model: {
    category_multiple: number;
    category_matched: string;
    momentum_pct: number | null;
    momentum_multiplier: number;
    breadth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    risk_flags: string[];
    risk_haircut: number;
    implied_before_haircut: number;
  };
  farm_steps: string[];
}

/** The dashboard's view of one board row: everything the page renders, farm plan included. */
export interface RadarRow extends BoardRow {
  // The board row is the dashboard row: board.json and data.js carry the same figures, so the
  // page can never drift from the board it claims to show.
}

/** A live-token protocol: already trades, so the market's cap stands in place of a model. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The filtering funnel: how the snapshot narrows to the board, for the dashboard's Model tab. */
export interface Funnel {
  snapshot_protocols: number;
  pre_token: number;
  rankable: number;
  early_pool: number;
  early_excluded: number;
  early_chosen: number;
  watchlist: number;
  board: number;
  live: number;
}

/** Everything the dashboard needs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  median_implied_usd: number;
  funnel: Funnel;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why a snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * A token field with DefiLlama's placeholders normalised away: an empty string or a bare "-"
 * records no token, the same as null, so a row is never kept off the pre-token board by a
 * placeholder. (The sealed snapshot already writes "-" as null; this is the rule stated once,
 * so a refreshed snapshot with the placeholder written out still parses the same way.)
 */
function tokenField(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  return t === '' || t === '-' ? null : t;
}

/** Whole days from `listedAt` to the snapshot's `asOf`, clamped at zero; null when unknown. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The four multipliers and the implied value one protocol gets under the model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): {
  implied: number;
  impliedBeforeHaircut: number;
  riskFlags: string[];
  riskHaircut: number;
  categoryMultiple: number;
  categoryMatched: string;
  momentumPct: number | null;
  momentumMult: number;
  breadthMult: number;
  maturityMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const cat = categoryMultiple(protocol.category);

  // Momentum: the seven-day change, clamped so one wild week cannot mint a ranking on its own.
  // An unreported change is neutral, and the row keeps null so the page can say so.
  const momentumPct = protocol.change_7d === null ? null : finite(protocol.change_7d, 0);
  const clamped = Math.min(model.momentum_cap, Math.max(model.momentum_floor, momentumPct ?? 0));
  const momentumMult = 1 + (clamped / 100) * model.momentum_weight;

  // Breadth: TVL spread over more chains is harder to fake and likelier to matter at launch.
  const extraChains = Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_max_extra_chains);
  const breadthMult = 1 + extraChains * model.breadth_per_chain;

  // Maturity: a protocol that has run for years with no token has a launch worth more than a
  // week's TVL spike; the factor saturates so age alone cannot outrun size.
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;

  // Risk: a book on a single chain is one network's shock away from nothing, and a seven-day
  // move past +100% or below -50% is a spike the momentum clamp already distrusts. Each flag
  // takes a stated haircut off the value; the two multiply, so the most a row can lose is
  // 1 - 0.90 x 0.85 = 23.5%.
  const riskFlags: string[] = [];
  if (protocol.chains.length <= 1) riskFlags.push('single-chain');
  if (momentumPct !== null && (momentumPct > model.risk_extreme_7d_high || momentumPct < model.risk_extreme_7d_low)) {
    riskFlags.push('extreme-7d');
  }
  let keep = 1;
  if (riskFlags.includes('single-chain')) keep *= 1 - model.risk_single_chain_haircut;
  if (riskFlags.includes('extreme-7d')) keep *= 1 - model.risk_extreme_7d_haircut;
  const riskHaircut = Math.round((1 - keep) * 1e4) / 1e4;

  const impliedBeforeHaircut = Math.max(1, Math.round(protocol.tvl_usd * cat.multiple * momentumMult * breadthMult * maturityMult));
  const implied = Math.max(1, Math.round(impliedBeforeHaircut * keep));
  return {
    implied,
    impliedBeforeHaircut,
    riskFlags,
    riskHaircut,
    categoryMultiple: cat.multiple,
    categoryMatched: cat.matched,
    momentumPct,
    momentumMult,
    breadthMult,
    maturityMult,
    age,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol may be ranked: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/**
 * The kit's watchlist rule, applied to the early radar only: a liquid-staking, restaking or
 * bridge product, or a wrapped or staked asset, is another protocol's token in a new wrapper,
 * not a protocol waiting on a launch of its own. The watchlist itself is the kit's floor and is
 * never cut by this rule — three of its rows (b14g, reti-pooling, saturn) match these words and
 * stay on the board. `parentProtocol` is not one of the snapshot's ten fields, so the rule reads
 * the category and the name, the two fields the snapshot carries.
 */
const EARLY_EXCLUDED_CATEGORIES: ReadonlySet<string> = new Set([
  'bridge',
  'canonical bridge',
  'cross chain bridge',
  'liquid staking',
  'liquid restaking',
  'restaked btc',
  'restaking',
  'staking pool',
  'stablecoin wrapper',
]);
/** Whole words in a name that mark a wrapped, staked, bridged or LST/LRT product. */
const EARLY_EXCLUDED_NAME_WORD = /\b(wrapp\w*|stak\w*|bridges?|restak\w*|lst\w*|lrt\w*)\b/;

/** Whether an early candidate is one of those wrapped, staked or bridged products. */
export function isExcludedEarly(p: SnapshotProtocol): boolean {
  if (EARLY_EXCLUDED_CATEGORIES.has((p.category ?? '').toLowerCase())) return true;
  return EARLY_EXCLUDED_NAME_WORD.test(p.name.toLowerCase());
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The board: every watchlist slug, plus the early rows, scored and ranked 1..n by implied value. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: below-floor pre-token protocols, taken by implied value rather than raw TVL,
  // so a smaller protocol with momentum and reach can outrank a larger stagnant one — that
  // reordering is the radar's whole claim.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && !isExcludedEarly(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, v: impliedValue(p, snapshot.as_of, model) }))
    .sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const e of early) chosen.set(e.p.slug, e.p);

  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, model) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const top = scored.length > 0 ? scored[0]!.v.implied : 1;
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    tier: watch.has(s.p.slug) ? 'watchlist' : 'early',
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    // A 0..100 reading on a log scale: the top row is 100 and each tenth of the value costs
    // about 10 points, so the middle of the board stays readable instead of collapsing to 0.
    radar_score: Math.max(1, Math.round((100 * Math.log10(Math.max(1, s.v.implied))) / Math.log10(Math.max(2, top)))),
    model: {
      category_multiple: s.v.categoryMultiple,
      category_matched: s.v.categoryMatched,
      momentum_pct: s.v.momentumPct,
      momentum_multiplier: round4(s.v.momentumMult),
      breadth_multiplier: round4(s.v.breadthMult),
      maturity_multiplier: round4(s.v.maturityMult),
      age_days: s.v.age,
      risk_flags: s.v.riskFlags,
      risk_haircut: s.v.riskHaircut,
      implied_before_haircut: s.v.impliedBeforeHaircut,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Keep the position open and re-check it weekly.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The second chain, when the protocol runs on more than one. */
function secondChainOf(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** Gas for one transaction on the protocol's first chain: Ethereum mainnet costs real money. */
function gasFor(p: SnapshotProtocol): { one: string; weekly: string } {
  const c = chainOf(p).toLowerCase();
  if (c === 'ethereum') return { one: 'about $9 of ETH gas', weekly: 'about $6 of ETH gas a week' };
  if (c === 'bitcoin') return { one: 'about $4 of BTC fees', weekly: 'about $3 of BTC fees a week' };
  return { one: 'about $1.50 of gas', weekly: 'about $1 of gas a week' };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 2_000_000_000) return 300;
  if (p.tvl_usd >= 500_000_000) return 200;
  if (p.tvl_usd >= 100_000_000) return 120;
  if (p.tvl_usd >= 25_000_000) return 80;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get the longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 75;
  if (age < 365) return 60;
  if (age < 730) return 45;
  return 30;
}

/** The category's core action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a small amount against it and repay once, so both sides of the market see the wallet.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Add $${capital} of liquidity to ${name}'s busiest pool on ${chain}, half in the pool's base asset and half in USDC, and leave the LP position untouched.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC from Ethereum to ${chain} through ${name}, then make one swap with the bridged funds inside its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and hold the liquid receipt token in the same wallet.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and trade one small hedged pair, long and short of equal size, so volume counts without directional risk.`;
  if (c.includes('prediction')) return `Fund $${capital} and take one position on each side of a liquid market on ${name} over the first week.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into the largest ${name} vault on ${chain} and keep the vault shares unmoved.`;
  if (c.includes('stable')) return `Mint $${capital} of the stable asset through ${name} on ${chain} against USDC collateral and hold the minted asset.`;
  if (c.includes('rwa')) return `Mint $${capital} of the yield asset ${name} issues on ${chain} and hold it past the first distribution date.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} for the longest term it offers and keep the policy NFT.`;
  if (c.includes('option')) return `Buy one small option contract on ${name} with $${capital} of premium budget and let it settle.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} through its own app and keep the position open.`;
}

/** The weekly qualifying action, matched to the same category. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'one supply or repay action';
  if (c.includes('dex') || c.includes('yield')) return 'one swap or a small top-up of the LP position';
  if (c.includes('bridge')) return 'one small bridge transfer in either direction';
  if (c.includes('perpetual') || c.includes('derivative')) return 'one small hedged trade';
  if (c.includes('staking') || c.includes('restak')) return 'one claim of staking rewards, left unstaked in the wallet';
  return 'one deposit, withdrawal-and-redeposit, or governance vote';
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time, derived from the
 * protocol's own record — category, chains, TVL and age — never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const second = secondChainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(p);
  const steps: FarmStep[] = [
    {
      text: `Set up one fresh wallet for ${p.name} alone, fund it only with what this plan uses, and keep its seed phrase on paper, offline.`,
      cost: 'no fee to create; the first funding transfer pays its own network fee',
      time: '10 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital plus ${gas.one}`,
      time: '20 minutes to set up',
    },
    {
      text: `Repeat ${weeklyFor(p)} every week from the same wallet, so the activity reads as one returning user rather than a single visit.`,
      cost: gas.weekly,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days without moving it to another wallet, so it is counted in several weekly snapshots of the protocol.`,
      cost: `the $${capital} stays locked in the position for the whole window`,
      time: `${hold} days`,
    },
  ];
  if (second !== null) {
    steps.push({
      text: `Repeat the core action once on ${second}, the protocol's second chain, with a quarter of the capital, so the wallet is visible on both networks.`,
      cost: `about $${Math.round(capital / 4)} of capital plus one bridge or swap fee`,
      time: '25 minutes, once',
    });
  }
  steps.push(
    {
      text: `Once a month, open ${p.name}'s own points, rewards or governance page from the link inside its app and record what it says the wallet has earned; never follow a claim link from a message or a search ad.`,
      cost: 'nothing to check, and never pay anyone to claim for you',
      time: '10 minutes a month',
    },
    {
      text: `Keep a farm log for this wallet: the dates, the amounts and the transaction hashes of every step, so the position can be proven, repeated or unwound later.`,
      cost: 'nothing but the log itself',
      time: '5 minutes after each action',
    },
  );
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => r.tier === 'early').length;
  const impliedSorted = board.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  const median = impliedSorted.length > 0 ? impliedSorted[Math.floor(impliedSorted.length / 2)]! : 0;
  const watch = new Set(snapshot.watchlist);
  const earlyPool = snapshot.protocols.filter((p) => !watch.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd);
  const funnel: Funnel = {
    snapshot_protocols: snapshot.protocols.length,
    pre_token: snapshot.protocols.filter(isPreToken).length,
    rankable: snapshot.protocols.filter(isRankable).length,
    early_pool: earlyPool.length,
    early_excluded: earlyPool.filter(isExcludedEarly).length,
    early_chosen: early,
    watchlist: snapshot.watchlist.length,
    board: board.length,
    live: live.length,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    median_implied_usd: median,
    funnel,
    rows: board,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: tokenField(p.gecko_id),
      symbol: tokenField(p.symbol),
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null. Mirrors the gate's rows one by one. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'a slug appears on the board twice';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has no name`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
