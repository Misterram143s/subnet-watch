#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { readChain } from "./chain.mjs";
import { analyze, diff } from "./analyze.mjs";
import { render } from "./render.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const has = (name) => args.includes(`--${name}`);

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dataDir = path.join(root, "data");
const historyDir = path.join(dataDir, "history");
fs.mkdirSync(historyDir, { recursive: true });

const quiet = has("quiet");
const log = (...a) => {
  if (!quiet) console.log(...a);
};

log("reading Bittensor Finney...");
const raw = await readChain();
log(`  ${raw.subnets.length} subnets at block ${raw.block} via ${raw.endpoint}`);

const result = analyze(raw);
const latestPath = path.join(dataDir, "latest.json");
let previous = null;
if (fs.existsSync(latestPath)) {
  try {
    previous = JSON.parse(fs.readFileSync(latestPath, "utf8"));
  } catch {}
}

const changes = diff(previous, result);
const payload = { ...result, changes };

fs.writeFileSync(latestPath, JSON.stringify(payload, null, 1));
const day = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(historyDir, `${day}.json`), JSON.stringify(payload, null, 0));

const html = render(payload, changes);
fs.writeFileSync(path.join(root, "index.html"), html);

log(`  emission ${result.totals.emissionAlphaPerBlock.toFixed(3)} alpha/block across ${result.totals.subnets} subnets`);
log(`  flags: ${result.flags.length} (${result.totals.stalled} stalled, ${result.totals.starved} starved, ${result.totals.idle} idle, ${result.totals.drift} drift)`);
log(`  wrote data/latest.json, data/history/${day}.json and index.html`);

if (has("print")) {
  console.log(JSON.stringify({ totals: result.totals, flags: result.flags.slice(0, 20) }, null, 1));
}
