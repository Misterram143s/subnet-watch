# Subnet Watch

**Every Bittensor subnet in one health view, read straight from the chain.**

Live dashboard: https://misterram143s.github.io/subnet-watch/
Demo video (61s, narrated): https://misterram143s.github.io/subnet-watch/video/demo.mp4

Bittensor has 145 live subnets and no single place that answers the question a subnet owner actually asks each morning: *is my subnet still earning, is it still stepping, and is the price the market pays drifting away from the price the chain pays me at?*

Subnet Watch answers it from the chain's own runtime API. No indexer, no API key, no scraping, no third-party dashboard in the middle.

Built for the **2026 Bittensor Global Hackathon**, Track 2 (Developer Tools & Infrastructure).

---

## What it does

One command:

```bash
npm run snapshot
```

reads `subnetInfoRuntimeApi.getAllDynamicInfo` from Finney - a single runtime call that returns the dynamic state of every subnet - and produces:

- `data/latest.json` - a normalised snapshot: per-subnet issuance, pool reserves, prices, tempo, step lag, age, identity.
- `data/history/YYYY-MM-DD.json` - the same snapshot filed by date, so a series builds itself.
- `index.html` - a self-contained dashboard with the snapshot embedded, ready to serve from any static host.

A GitHub Action runs the same command daily, commits the snapshot and the rebuilt dashboard. That is the whole product: a small tool plus a schedule.

---

## The metrics, and why these ones

Everything below is computed from the chain's own numbers. Definitions are in the dashboard footer too, because a metric nobody can check is a metric nobody should trust.

| Metric | Definition |
| --- | --- |
| **Alpha issued per block** | `alphaOutEmission` for the subnet. In the current runtime `emission` is retired and issuance is reported through `alphaOutEmission` (alpha paid into the subnet) and `alphaInEmission` (alpha into the pool). Subnet Watch reads both. |
| **Emission share** | A subnet's alpha issuance divided by total alpha issuance across all subnets. This is the split that decides whether a subnet is worth operating. |
| **Pool price** | `taoIn / alphaIn` - the price the subnet's own pool is actually trading at, in TAO per alpha. |
| **Drift** | Pool price against the chain's `movingPrice` (a u64 fixed-point with 32 fractional bits), which is what emission is priced against. Large drift is the signal that emission is about to move. |
| **Step lag** | `blocksSinceLastStep / tempo`. Above 1 means the subnet is behind; above 3 means something is wrong. |
| **Age** | Blocks since `networkRegisteredAt`, at 12 seconds per block. |
| **Volume** | `subnetVolume`, the pool's traded volume in TAO. |

## The flags

| Flag | Rule | Why it matters |
| --- | --- | --- |
| `stalled` | step lag > 3 tempos (root excluded) | a subnet that is not stepping is not distributing incentive; miners leave silently |
| `starved` | under 0.05% of issuance after 7 days | the subnet is registered and paying to run for almost nothing |
| `idle` | issuing alpha with zero volume after 7 days | issuance is going somewhere with no economic activity behind it |
| `drift` | pool price more than 25% off the emission price | the emission price is stale; expect a correction in what the subnet earns |
| `fresh` | registered in the last 3 days | new subnets are the ones worth watching for their first week |

The dashboard also diffs the newest snapshot against the previous one and reports emission-share moves over 0.2 points and pool-price moves over 20%.

---

## Run it

```bash
npm install
npm run snapshot        # writes data/ and index.html
npm run snapshot:print  # also prints the totals and the first flags as JSON
npm test                # 6 tests over the analysis rules
```

Node 20+. The only dependency is `@polkadot/api`, which connects to the public Finney endpoint `wss://entrypoint-finney.opentensor.ai:443` and falls back to `wss://lite.chain.opentensor.ai`.

To serve the dashboard locally:

```bash
npx serve .
```

## Layout

```
src/chain.mjs     connect to Finney, one runtime call, normalise every subnet to plain JSON
src/analyze.mjs   metrics, flags, and the diff against the previous snapshot
src/render.mjs    the dashboard: one self-contained HTML file with the data embedded
src/cli.mjs       the command a person runs, and the one the Action runs
test/             node:test suite over the analysis rules
data/             committed snapshots (latest + dated history)
index.html        the committed dashboard
```

Numbers are stored as decimal strings from the chain's rao units and converted at the edge, so nothing is lost to float precision before it reaches the UI.

---

## Honest limits

- The committed dashboard is a **snapshot**, not a live tick. The block number at the top is the block the numbers were read at.
- **Validator and miner counts, incentive distribution, registration cost and owner cut** need a metagraph read per subnet. That is the next version; this one deliberately does not guess at them.
- `movingPrice` is decoded from its fixed-point `bits` field; if the runtime changes that representation the drift metric breaks loudly rather than silently.
- History only starts from the first snapshot, so the "since the last snapshot" panel says so on day one.
- The public endpoint is rate-limited under heavy use; the CLI fails over to a second endpoint and surfaces the real error if both fail.

## Provenance

Built by an AI agent working under the entrant's direction for the 2026 Bittensor Global Hackathon. The agent wrote the code; the entrant set the goal, the constraints (chain data only, no API keys, no invented metrics) and reviewed the result.

## Licence

MIT.
