import test from "node:test";
import assert from "node:assert/strict";
import { analyze, diff } from "../src/analyze.mjs";

const RAO = 1e9;

const mk = (over = {}) => ({
  netuid: 1,
  name: "TestNet",
  symbol: "α",
  tempo: 100,
  lastStep: 0,
  blocksSinceLastStep: 50,
  registeredAt: 1000,
  emissionRao: String(1 * RAO),
  emissionInRao: String(0),
  taoInRao: String(2 * RAO),
  alphaInRao: String(100 * RAO),
  alphaOutRao: String(50 * RAO),
  volumeRao: String(1000 * RAO),
  movingPriceBits: Math.round(0.02 * 2 ** 32),
  hasIdentity: true,
  ...over,
});

const snap = (subnets, block = 1000 + 100000) => ({
  block,
  endpoint: "test",
  fetchedAt: new Date().toISOString(),
  subnets,
});

test("emission share is relative to the whole network", () => {
  const a = analyze(snap([mk(), mk({ netuid: 2, emissionRao: String(3 * RAO) })]));
  assert.equal(a.rows.length, 2);
  const shares = a.rows.map((r) => r.emissionShare).sort();
  assert.ok(Math.abs(shares[0] - 0.25) < 1e-9);
  assert.ok(Math.abs(shares[1] - 0.75) < 1e-9);
  assert.equal(a.totals.emissionAlphaPerBlock, 4);
});

test("pool price is TAO in over alpha in, drift compares it to the moving price", () => {
  const a = analyze(snap([mk()]));
  const r = a.rows[0];
  assert.ok(Math.abs(r.poolPrice - 0.02) < 1e-9);
  assert.ok(Math.abs(r.drift) < 0.001, "pool price and emission price agree, so drift is near zero");
});

test("a stalled subnet is flagged and root is not", () => {
  const a = analyze(snap([mk({ blocksSinceLastStep: 500 }), mk({ netuid: 0, blocksSinceLastStep: 90000 })]));
  assert.ok(a.flags.some((f) => f.kind === "stalled" && f.netuid === 1));
  assert.ok(!a.flags.some((f) => f.kind === "stalled" && f.netuid === 0));
});

test("a subnet earning with no volume is flagged idle", () => {
  const a = analyze(snap([mk({ volumeRao: "0" })]));
  assert.ok(a.flags.some((f) => f.kind === "idle"));
});

test("a large pool-price move shows up as drift", () => {
  const a = analyze(snap([mk({ taoInRao: String(4 * RAO) })]));
  const r = a.rows[0];
  assert.ok(r.drift > 0.9);
  assert.ok(a.flags.some((f) => f.kind === "drift"));
});

test("diff reports a big emission-share move and tolerates a missing previous snapshot", () => {
  const before = analyze(snap([mk(), mk({ netuid: 2 })]));
  const after = analyze(snap([mk({ emissionRao: String(9 * RAO) }), mk({ netuid: 2 })]));
  const d = diff(before, after);
  assert.equal(d.available, true);
  assert.ok(d.changes.some((c) => c.kind === "emission" && c.netuid === 1));
  assert.equal(diff(null, after).available, false);
});
