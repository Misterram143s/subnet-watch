import { ApiPromise, WsProvider } from "@polkadot/api";

export const ENDPOINTS = [
  "wss://entrypoint-finney.opentensor.ai:443",
  "wss://lite.chain.opentensor.ai",
];

const big = (v) => {
  if (v === null || v === undefined) return 0n;
  if (typeof v === "string") return BigInt(v.startsWith("0x") ? v : Math.trunc(Number(v)).toString());
  if (typeof v === "number") return BigInt(Math.trunc(v));
  if (typeof v === "bigint") return v;
  return 0n;
};

const bytesToText = (arr) => {
  if (arr === null || arr === undefined) return "";
  try {
    if (typeof arr === "string") {
      // polkadot's toJSON gives either a byte array or a hex string for Vec<u8>
      const bytes = arr.startsWith("0x") ? Buffer.from(arr.slice(2), "hex") : Buffer.from(arr, "utf8");
      return bytes.toString("utf8").replace(/\u0000/g, "").trim();
    }
    if (Array.isArray(arr)) {
      return Buffer.from(arr).toString("utf8").replace(/\u0000/g, "").trim();
    }
  } catch {
    return "";
  }
  return "";
};

export async function connect() {
  let lastErr;
  for (const url of ENDPOINTS) {
    try {
      const provider = new WsProvider(url, 1500);
      const api = await ApiPromise.create({ provider, noInitWarn: true, throwOnConnect: true });
      await api.isReady;
      return { api, endpoint: url };
    } catch (e) {
      lastErr = e;
      try {
        lastErr = e;
      } catch {}
    }
  }
  throw lastErr || new Error("no Bittensor endpoint reachable");
}

/**
 * Pull the full dynamic state of every subnet from the Finney chain.
 * Everything here comes from the chain's own runtime API - no third-party indexer,
 * no API key, no scraping.
 */
export async function readChain() {
  const { api, endpoint } = await connect();
  try {
    const header = await api.rpc.chain.getHeader();
    const block = header.number.toNumber();
    const raw = (await api.call.subnetInfoRuntimeApi.getAllDynamicInfo()).toJSON() || [];

    const subnets = raw.map((s) => {
      const netuid = Number(s.netuid);
      const tempo = Number(s.tempo) || 0;
      const identity = s.subnetIdentity || null;
      const idName = identity ? bytesToText(identity.subnetName) || bytesToText(identity.name) : "";
      const name = idName || bytesToText(s.subnetName) || `SN${netuid}`;
      return {
        netuid,
        name: String(name).slice(0, 60),
        symbol: bytesToText(s.tokenSymbol) || "α",
        tempo,
        lastStep: Number(s.lastStep) || 0,
        blocksSinceLastStep: Number(s.blocksSinceLastStep) || 0,
        registeredAt: Number(s.networkRegisteredAt) || 0,
        // In this runtime `emission` is retired; per-block issuance is reported as
        // alphaOutEmission (alpha paid to the subnet) plus alphaInEmission (alpha to the pool).
        emissionRao: big(s.alphaOutEmission).toString(),
        emissionInRao: big(s.alphaInEmission).toString(),
        taoInEmissionRao: big(s.taoInEmission).toString(),
        alphaInRao: big(s.alphaIn).toString(),
        alphaOutRao: big(s.alphaOut).toString(),
        taoInRao: big(s.taoIn).toString(),
        volumeRao: big(s.subnetVolume).toString(),
        movingPriceBits: Number((s.movingPrice && s.movingPrice.bits) || 0),
        hasIdentity: Boolean(idName),
        github: identity ? bytesToText(identity.githubRepo) : "",
        url: identity ? bytesToText(identity.subnetUrl) : "",
      };
    });

    return { block, endpoint, fetchedAt: new Date().toISOString(), subnets };
  } finally {
    try {
      await api.disconnect();
    } catch {}
  }
}
