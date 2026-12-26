const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const pct = (v) => `${(v * 100).toFixed(2)}%`;
const tao = (v) => (v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(4));
const price = (v) => (v === null ? "-" : v < 0.0001 ? v.toExponential(2) : v.toFixed(6));

export function render(data, diff) {
  const rows = data.rows;
  const top = rows.slice(0, 12);
  const maxShare = Math.max(...top.map((r) => r.emissionShare), 0.0001);

  const barList = top
    .map(
      (r) => `<div class="barrow"><span class="barlabel">SN${r.netuid} ${esc(r.name)}</span>
      <span class="bar"><i style="width:${Math.max((r.emissionShare / maxShare) * 100, 1.5).toFixed(1)}%"></i></span>
      <span class="barval">${pct(r.emissionShare)}</span></div>`
    )
    .join("");

  const flagGroups = ["stalled", "starved", "idle", "drift", "fresh"];
  const flagBlocks = flagGroups
    .map((kind) => {
      const items = data.flags.filter((f) => f.kind === kind);
      if (!items.length) return "";
      return `<div class="flaggroup"><h4>${kind} <span class="count">${items.length}</span></h4><ul>${items
        .slice(0, 12)
        .map((f) => `<li><b>SN${f.netuid} ${esc(f.name)}</b> ${esc(f.detail)}</li>`)
        .join("")}</ul></div>`;
    })
    .join("");

  const tableRows = rows
    .map(
      (r) => `<tr data-netuid="${r.netuid}">
      <td class="sn">SN${r.netuid}</td>
      <td class="name">${esc(r.name)}</td>
      <td class="r" data-v="${r.emissionShare}">${pct(r.emissionShare)}</td>
      <td class="r" data-v="${r.emissionAlpha}">${r.emissionAlpha.toFixed(3)}</td>
      <td class="r" data-v="${r.poolPrice || 0}">${price(r.poolPrice)}</td>
      <td class="r ${r.drift !== null && Math.abs(r.drift) > 0.25 ? "warn" : ""}" data-v="${r.drift || 0}">${r.drift === null ? "-" : `${(r.drift * 100).toFixed(0)}%`}</td>
      <td class="r" data-v="${r.volume}">${tao(r.volume)}</td>
      <td class="r" data-v="${r.tempo}">${r.tempo}</td>
      <td class="r ${r.stepLag > 3 ? "warn" : ""}" data-v="${r.stepLag || 0}">${r.stepLag === null ? "-" : r.stepLag.toFixed(1)}</td>
      <td class="r" data-v="${r.ageDays || 0}">${r.ageDays === null ? "-" : r.ageDays.toFixed(0)}d</td>
    </tr>`
    )
    .join("");

  const changesBlock =
    diff && diff.available && diff.changes.length
      ? `<section class="card"><h2>Since the last snapshot</h2><p class="hint">Compared with the snapshot taken ${esc(diff.from)}.</p><ul class="changes">${diff.changes
          .map((c) => `<li><b>SN${c.netuid} ${esc(c.name)}</b> <span class="kind">${esc(c.kind)}</span> ${esc(c.detail)}</li>`)
          .join("")}</ul></section>`
      : `<section class="card"><h2>Since the last snapshot</h2><p class="hint">${
          diff && diff.available ? "Nothing crossed the change thresholds yet." : "This is the first snapshot, so there is nothing to compare against."
        }</p></section>`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Subnet Watch - live Bittensor subnet health</title>
<meta name="description" content="A daily, chain-sourced health snapshot of every Bittensor subnet: emission share, pool price versus the chain's emission price, step lag, volume and age, with anomaly flags." />
<style>
:root{--bg:#0a0b10;--panel:#11141c;--line:#212734;--text:#e7ecf5;--dim:#95a0b5;--acc:#8ef0c0;--warn:#ffc46b;--bad:#ff8a8a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
header{border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(10,11,16,.9);backdrop-filter:blur(8px);z-index:4}
header .wrap{display:flex;gap:14px;align-items:baseline;padding:14px 20px;flex-wrap:wrap}
.brand{font-weight:700;font-size:19px;letter-spacing:-.02em}.brand span{color:var(--acc)}
.meta{color:var(--dim);font-size:13px}
h1{font-size:34px;line-height:1.12;letter-spacing:-.03em;margin:34px 0 10px}
.sub{color:var(--dim);max-width:760px;margin:0 0 22px}
.stats{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:18px 0 6px}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px}
.stat b{display:block;font-size:21px;letter-spacing:-.02em}.stat span{color:var(--dim);font-size:12px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px;margin:20px 0}
.card h2{margin:0 0 6px;font-size:19px}.hint{color:var(--dim);font-size:13.5px;margin:0 0 14px}
.barrow{display:grid;grid-template-columns:220px 1fr 72px;gap:10px;align-items:center;margin:7px 0;font-size:13.5px}
.barlabel{color:#cdd6e6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar{background:#1a2030;border-radius:6px;height:12px;overflow:hidden}
.bar i{display:block;height:100%;background:linear-gradient(90deg,#4fd1a5,#8ef0c0)}
.barval{text-align:right;color:var(--dim)}
.flaggroup{margin:14px 0}
.flaggroup h4{margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.09em;color:var(--dim)}
.flaggroup .count{color:var(--text);background:#1c2331;border-radius:99px;padding:1px 7px;font-size:11px;margin-left:6px}
.flaggroup ul{margin:0;padding-left:18px;font-size:13.5px;color:#c9d3e4}.flaggroup li{margin:4px 0}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th{position:sticky;top:56px;background:#0e121a;text-align:left;color:var(--dim);font-weight:500;font-size:11.5px;text-transform:uppercase;letter-spacing:.07em;padding:9px 8px;border-bottom:1px solid var(--line);cursor:pointer;user-select:none}
td{padding:8px;border-bottom:1px solid #171d27}
td.r,th.r{text-align:right}td.sn{color:var(--acc);font-variant-numeric:tabular-nums}
td.name{max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
td.warn{color:var(--warn)}
ul.changes{margin:0;padding-left:18px;font-size:13.5px}ul.changes li{margin:5px 0}
.kind{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--acc);border:1px solid #244a3c;border-radius:99px;padding:1px 7px;margin:0 4px}
footer{color:var(--dim);font-size:12.5px;padding:10px 20px 60px}
.honest{border-color:#243043;background:#0d141d}.honest ul{margin:6px 0 0;padding-left:18px;font-size:13.5px;color:#c3ccdc}
@media(max-width:860px){.stats{grid-template-columns:repeat(2,1fr)}.barrow{grid-template-columns:130px 1fr 62px}th{position:static}}
</style></head>
<body>
<header><div class="wrap"><div class="brand">Subnet<span>Watch</span></div><div class="meta">Bittensor Finney · block ${data.block.toLocaleString()} · snapshot ${esc(data.generatedAt.slice(0, 16).replace("T", " "))} UTC</div></div></header>
<main class="wrap">
<h1>Every Bittensor subnet, in one health view.</h1>
<p class="sub">Read straight from the chain's own runtime API - no indexer, no API key, no scraping. Emission share, the price the pool is paying against the price the chain prices emission at, step lag, volume and age, with the anomalies pulled to the top.</p>
<div class="stats">
  <div class="stat"><b>${data.totals.subnets}</b><span>subnets</span></div>
  <div class="stat"><b>${data.totals.emissionAlphaPerBlock.toFixed(2)}</b><span>alpha issued per block</span></div>
  <div class="stat"><b>${data.totals.volumeTao.toLocaleString(undefined, { maximumFractionDigits: 0 })}</b><span>TAO pool volume</span></div>
  <div class="stat"><b>${data.flags.filter((f) => f.kind === "stalled").length}</b><span>subnets not stepping</span></div>
  <div class="stat"><b>${data.totals.withIdentity}</b><span>with a set identity</span></div>
</div>
<section class="card"><h2>Where the issuance goes</h2><p class="hint">Share of alpha issued per block, top 12 subnets. The chain pays each subnet in its own alpha token; this is the issuance split.</p>${barList}</section>
<section class="card"><h2>Flags</h2><p class="hint">Rules: stalled (more than 3 tempos without a step), starved (under 0.05% emission after a week), idle (emission with zero volume), drift (pool price more than 25% off the emission price), fresh (registered in the last 3 days).</p>${flagBlocks || '<p class="hint">No flags fired in this snapshot.</p>'}</section>
${changesBlock}
<section class="card"><h2>All subnets</h2><p class="hint">Click a column header to sort. Drift and step-lag warnings are highlighted.</p>
<table id="t"><thead><tr><th>SN</th><th>Name</th><th class="r">Emission share</th><th class="r">alpha/block</th><th class="r">Pool price</th><th class="r">Drift</th><th class="r">Volume</th><th class="r">Tempo</th><th class="r">Step lag</th><th class="r">Age</th></tr></thead><tbody>${tableRows}</tbody></table></section>
<section class="card honest"><h2>What this is</h2><ul>
<li><b>Source:</b> <code>subnetInfoRuntimeApi.getAllDynamicInfo</code> on the Finney chain over the public endpoint, one call per snapshot.</li>
<li><b>Pool price</b> is TAO in divided by alpha in - the price the subnet's own pool is trading at. <b>Drift</b> compares it with the chain's moving price, which is what emission is actually priced against.</li>
<li><b>Snapshot cadence:</b> the committed dashboard is rebuilt by a scheduled GitHub Action. The numbers are a snapshot, not a live tick; the block number above is the block they were read at.</li>
<li><b>Not included:</b> validator and miner counts, incentive distribution and registration cost need a metagraph read per subnet; that is the next version.</li>
<li>Built by an AI agent working under the entrant's direction for the 2026 Bittensor Global Hackathon, Track 2 (developer tools and infrastructure).</li>
</ul></section>
<footer>Subnet Watch - open source, MIT. Data read from the Bittensor Finney chain.</footer>
</main>
<script>
const t=document.getElementById('t');
let dir={};
t.querySelectorAll('th').forEach((th,i)=>{th.addEventListener('click',()=>{
  dir[i]=!dir[i];
  const rows=[...t.tBodies[0].rows];
  const val=(r)=>{const c=r.cells[i];const v=c.dataset.v;return v!==undefined?Number(v):c.textContent.toLowerCase()};
  rows.sort((a,b)=>{const x=val(a),y=val(b);return (x>y?1:x<y?-1:0)*(dir[i]?1:-1)});
  rows.forEach(r=>t.tBodies[0].appendChild(r));
})});
</script>
</body></html>`;
}
