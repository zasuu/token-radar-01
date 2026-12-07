# token-radar-01 — Token Launch Radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zasuu/token-radar-01/rank.svg)](https://make.fun/c/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zasuu/token-radar-01/reward.svg)](https://make.fun/c/token-radar-01)

Bounty: [token-radar-01 on make.fun](https://make.fun/c/token-radar-01)

A make.fun bounty entry for **token-radar-01** ("Build the best token launch radar").

The radar reads a sealed snapshot of every protocol DefiLlama tracks, works out which ones still
record no token, and ranks them by what their launch would be worth — each with the concrete steps
to farm it. The program writes a static web dashboard that shows the board, a detail view for every
protocol, and filters by category, chain and radar tier.

## Run it

Needs Node.js 22.18 or later (the TypeScript runs as-is; nothing is installed).

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Outputs land in `out/`:

| File | What it is |
| --- | --- |
| `board.json` | The ranked board: 175 rows, the whole 40-protocol watchlist covered, 135 early rows below the floor |
| `data.js` | The same board as a script the dashboard reads — no fetch, no network |
| `dashboard/` | The static page (`index.html`, `app.css`, `app.js`), under 64 KB of source in all |
| `screenshots/` | The board, a protocol detail view, and a filtered view, rendered from the page itself |
| `dossier.json` | The judge's summary, written by `vendor/makefun-board.ts` |

The run is deterministic: two runs over the same snapshot write the same bytes.

## The model (wet-radar-2)

One function of the snapshot's own figures scores every row — no protocol name is read anywhere:

```
implied = round( tvl_usd × category_multiple × momentum × breadth × maturity × (1 − risk_haircut) )
```

- **Category multiple** — what a launched token in the protocol's line of work tends to be worth
  against the TVL behind it (derivatives and DEXs high, stablecoin and yield plumbing low).
- **Momentum** — the seven-day TVL change, clamped to −50%…+150% so one wild week cannot mint a
  ranking; an unreported change is neutral.
- **Breadth** — +4% per extra chain beyond the first, up to six: TVL spread across networks is
  harder to fake.
- **Maturity** — how long the protocol has run with no token, saturating at four years.
- **Risk haircut** — two flags take a stated cut off the value: a book on a single chain (10%)
  and a seven-day move past +100% or below −50% (15%). The two multiply, so the most a row can
  lose is 23.5%. The board carries a Risk column and the detail view shows the haircut beside
  the value it cut.

The watchlist is a floor, never a ceiling: every watchlist protocol is on the board, and the early
rows below the $50M floor are picked by implied value, not raw TVL, so a smaller protocol with
momentum and reach can outrank a larger stagnant one. Early candidates that are liquid-staking,
restaking or bridge products, or wrapped or staked assets, are left out — they are another
protocol's token in a new wrapper, not a launch waiting to happen. The watchlist itself is never
cut by that rule: three of its rows match the same words and stay on the board. Empty or `-`
token fields count as no token, the same as null. The funnel runs 758 protocols → 40 watchlist
rows + 135 early rows (51 wrapped, staked or bridged products left out of the early pool) → 175
rows on the board, with 30 live-token protocols set aside. Protocols whose token already trades are set
aside in the dashboard's Live view with the market's own cap — a modelled value is never dressed up
as a market fact. A record says a protocol *records* no token; it never proves it has none.

Each row's farm plan is derived from the protocol's own record (category, chains, TVL, age):
a category-specific core action with a capital tier, a weekly qualifying action, a hold window,
a second-chain step where the protocol runs on more than one chain, and claim-safety and logging
steps — every step with what it costs and how long it takes.

## Layout

- `main.ts` — the program: snapshot in, board + dashboard data + dossier out
- `lib/model.ts` — the wet-radar-2 model, the board builder, the farm-plan generator
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte as shipped
- `dashboard/` — the page: sortable, filterable, searchable, with a per-protocol detail view
- `screenshots/` — three renders of the page at 1440×800

## License

MIT — see `LICENSE`.
