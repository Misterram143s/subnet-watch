const RAO = 1e9; // 1 TAO = 1e9 rao
const BLOCK_SECONDS = 12;
const FIXED_ONE = 2 ** 32; // subtensor moving price is a u64 fixed-point with 32 fractional bits

const num = (v) => Number(BigInt(v || "0")) / RAO;

/**
 * Turn a raw chain snapshot into the numbers a subnet owner actually watches:
 * emission share, the price the market is paying versus the price the chain is
 * pricing emission at, whether the subnet is stepping, and how old it is.
 */
export function analyze(snapshot) {
  const totalEmission = snapshot.subnets.reduce((a, s) => a + BigInt(s.emissionRao), 0n);
  const block = snapshot.block;

  const rows = snapshot.subnets.map((s) => {
    const emission = BigInt(s.emissionRao);
    const emissionIn = BigInt(s.emissionInRao || "0");
    const alphaIn = num(s.alphaInRao);
    const taoIn = num(s.taoInRao);
    const alphaOut = num(s.alphaOutRao);
    const volume = num(s.volumeRao);

    // Pool price in TAO per alpha. The chain prices emission off movingPrice instead.
    const poolPrice = alphaIn > 0 ? taoIn / alphaIn : null;
    const movingPrice = s.movingPriceBits / FIXED_ONE;
    const drift = poolPrice !== null && movingPrice > 0 ? poolPrice / movingPrice - 1 : null;
    const ageDays = s.registeredAt > 0 ? ((block - s.registeredAt) * BLOCK_SECONDS) / 86400 : null;
    const stepLag = s.tempo > 0 ? s.blocksSinceLastStep / s.tempo : null;

    return {
      ...s,
      emissionAlpha: Number(emission) / RAO,
      emissionTao: Number(emission) / RAO,
      emissionInAlpha: Number(emissionIn) / RAO,
      emissionShare: totalEmission > 0n ? Number(emission) / Number(totalEmission) : 0,
      alphaIn,
      alphaOut,
      taoIn,
      volume,
      poolPrice,
      movingPrice,
      drift,
      ageDays,
      stepLag,
      ownerCut: null,
    };
  });

  const flags = [];
  for (const r of rows) {
    if (r.netuid !== 0 && r.stepLag !== null && r.stepLag > 3) {
      flags.push({ netuid: r.netuid, name: r.name, kind: "stalled", detail: `${r.stepLag.toFixed(1)} tempos since the last step (tempo ${r.tempo})` });
    }
    if (r.ageDays !== null && r.ageDays > 7 && r.emissionShare < 0.0005) {
      flags.push({ netuid: r.netuid, name: r.name, kind: "starved", detail: `emission share ${(r.emissionShare * 100).toFixed(3)}% after ${r.ageDays.toFixed(0)} days` });
    }
    if (r.drift !== null && Math.abs(r.drift) > 0.25) {
      flags.push({ netuid: r.netuid, name: r.name, kind: "drift", detail: `pool price is ${(r.drift * 100).toFixed(0)}% off the emission price` });
    }
    if (r.ageDays !== null && r.ageDays > 7 && r.volume === 0 && r.emissionTao > 0) {
      flags.push({ netuid: r.netuid, name: r.name, kind: "idle", detail: `earning ${r.emissionTao.toFixed(4)} TAO per block with zero volume` });
    }
    if (r.ageDays !== null && r.ageDays < 3) {
      flags.push({ netuid: r.netuid, name: r.name, kind: "fresh", detail: `registered ${r.ageDays.toFixed(1)} days ago` });
    }
  }

  const byEmission = [...rows].sort((a, b) => b.emissionShare - a.emissionShare);
  const byVolume = [...rows].sort((a, b) => b.volume - a.volume);

  return {
    generatedAt: new Date().toISOString(),
    block: snapshot.block,
    endpoint: snapshot.endpoint,
    fetchedAt: snapshot.fetchedAt,
    totals: {
      subnets: rows.length,
      emissionAlphaPerBlock: Number(totalEmission) / RAO,
      withIdentity: rows.filter((r) => r.hasIdentity).length,
      volumeTao: rows.reduce((a, r) => a + r.volume, 0),
      stalled: flags.filter((f) => f.kind === "stalled").length,
      starved: flags.filter((f) => f.kind === "starved").length,
      idle: flags.filter((f) => f.kind === "idle").length,
      drift: flags.filter((f) => f.kind === "drift").length,
    },
    rows: byEmission,
    topVolume: byVolume.slice(0, 10).map((r) => ({ netuid: r.netuid, name: r.name, volume: r.volume })),
    flags: flags.sort((a, b) => a.kind.localeCompare(b.kind) || a.netuid - b.netuid),
  };
}

/** Compare two analyses so the dashboard can show what moved since the last snapshot. */
export function diff(prev, next) {
  if (!prev || !prev.rows) return { available: false };
  const before = new Map(prev.rows.map((r) => [r.netuid, r]));
  const changes = [];
  for (const r of next.rows) {
    const p = before.get(r.netuid);
    if (!p) {
      changes.push({ netuid: r.netuid, name: r.name, kind: "new", detail: "subnet appeared since the last snapshot" });
      continue;
    }
    const shareDelta = r.emissionShare - p.emissionShare;
    if (Math.abs(shareDelta) > 0.002) {
      changes.push({
        netuid: r.netuid,
        name: r.name,
        kind: "emission",
        detail: `emission share ${(p.emissionShare * 100).toFixed(2)}% to ${(r.emissionShare * 100).toFixed(2)}%`,
      });
    }
    if (p.poolPrice && r.poolPrice) {
      const d = r.poolPrice / p.poolPrice - 1;
      if (Math.abs(d) > 0.2) {
        changes.push({ netuid: r.netuid, name: r.name, kind: "price", detail: `pool price ${(d * 100).toFixed(0)}% since the last snapshot` });
      }
    }
  }
  return { available: true, from: prev.generatedAt, changes: changes.slice(0, 40) };
}
