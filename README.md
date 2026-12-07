# token-radar-01 — Token Launch Radar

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
| `board.json` | The ranked board: 226 rows, the whole 40-protocol watchlist covered, 186 early rows below the floor |
| `data.js` | The same board as a script the dashboard reads — no fetch, no network |
| `dashboard/` | The static page (`index.html`, `app.css`, `app.js`), under 64 KB of source in all |
| `screenshots/` | The board, a protocol detail view, and a filtered view, rendered from the page itself |
| `dossier.json` | The judge's summary, written by `vendor/makefun-board.ts` |

The run is deterministic: two runs over the same snapshot write the same bytes.

## The model (wet-radar-2)

One function of the snapshot's own figures scores every row — no protocol name is read anywhere:

```
implied = round( tvl_usd × category_multiple × momentum × breadth × maturity )
```

- **Category multiple** — what a launched token in the protocol's line of work tends to be worth
  against the TVL behind it (derivatives and DEXs high, stablecoin and yield plumbing low).
- **Momentum** — the seven-day TVL change, clamped to −50%…+150% so one wild week cannot mint a
  ranking; an unreported change is neutral.
- **Breadth** — +4% per extra chain beyond the first, up to six: TVL spread across networks is
  harder to fake.
- **Maturity** — how long the protocol has run with no token, saturating at four years.

The watchlist is a floor, never a ceiling: every watchlist protocol is on the board, and the early
rows below the $50M floor are picked by implied value, not raw TVL, so a smaller protocol with
momentum and reach can outrank a larger stagnant one. Protocols whose token already trades are set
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
