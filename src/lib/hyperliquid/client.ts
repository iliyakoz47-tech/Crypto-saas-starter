import "server-only";

/**
 * Hyperliquid read-only client. Talks to the public `info` endpoint only —
 * NO write access, NO order placement, NO private keys. Just reads a wallet's
 * public perp history.
 *
 * Docs: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
 *
 * Raw fetch (no SDK dep). Base URL is env-overridable so testnet can be
 * swapped in via HYPERLIQUID_API_BASE.
 */

function apiBase(): string {
  return (process.env.HYPERLIQUID_API_BASE || "https://api.hyperliquid.xyz").replace(/\/$/, "");
}

/** A single fill from userFills. Only the fields we use are typed. */
export interface HlFill {
  coin: string; // e.g. "BTC", "SOL"
  px: string; // fill price
  sz: string; // size (base units)
  side: string; // "B" | "A" (bid/ask)
  time: number; // ms
  startPosition?: string;
  dir?: string; // "Open Long" | "Close Short" | "Long > Short" | "Liquidation" ...
  closedPnl?: string; // realized USD on a close
  hash?: string; // tx hash
  oid?: number; // order id
  tid?: number; // trade id (unique per fill)
  fee?: string;
  feeToken?: string;
}

export interface HlFundingEntry {
  time: number;
  coin?: string;
  usdc?: string; // funding paid (negative) / received (positive), USD
  delta?: { usdc?: string; coin?: string; fundingRate?: string };
}

export interface HlAssetPosition {
  position?: {
    coin?: string;
    szi?: string; // signed size
    leverage?: { type?: string; value?: number };
    liquidationPx?: string | null;
    unrealizedPnl?: string;
  };
}
export interface HlClearinghouseState {
  assetPositions?: HlAssetPosition[];
  marginSummary?: { accountValue?: string };
}

const HL_ADDR_RE = /^0x[a-fA-F0-9]{40}$/;
export function isHlAddress(addr: string): boolean {
  return HL_ADDR_RE.test(addr.trim());
}

async function info<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${apiBase()}/info`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Hyperliquid info ${res.status}: ${txt.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Fetch a wallet's fills. HL's userFills returns the most recent ~2000; for full
 * history we page backwards with userFillsByTime windows. We cap total pages to
 * stay polite (1 req / ~1.2s) and bounded.
 */
export async function fetchUserFills(
  address: string,
  opts: { maxPages?: number; pageMs?: number } = {},
): Promise<HlFill[]> {
  const addr = address.trim();
  const maxPages = opts.maxPages ?? 10; // ~10 windows max
  const all: HlFill[] = [];
  const seen = new Set<string>();

  // First: the recent snapshot.
  const recent = await info<HlFill[]>({ type: "userFills", user: addr });
  for (const f of recent) {
    const key = f.hash ?? `${f.oid}-${f.tid}`;
    if (!seen.has(key)) {
      seen.add(key);
      all.push(f);
    }
  }
  if (all.length === 0) return all;

  // Then page backwards by time for deeper history.
  let endTime = Math.min(...all.map((f) => f.time)) - 1;
  for (let page = 0; page < maxPages; page++) {
    await sleep(opts.pageMs ?? 1200); // polite rate limit
    let batch: HlFill[];
    try {
      batch = await info<HlFill[]>({
        type: "userFillsByTime",
        user: addr,
        startTime: 0,
        endTime,
      });
    } catch {
      break; // stop on transient error rather than hammering
    }
    if (!batch || batch.length === 0) break;
    let added = 0;
    for (const f of batch) {
      const key = f.hash ?? `${f.oid}-${f.tid}`;
      if (!seen.has(key)) {
        seen.add(key);
        all.push(f);
        added++;
      }
    }
    if (added === 0) break; // no new data → done
    endTime = Math.min(...batch.map((f) => f.time)) - 1;
  }

  return all;
}

export async function fetchUserFunding(address: string): Promise<HlFundingEntry[]> {
  try {
    return await info<HlFundingEntry[]>({
      type: "userFunding",
      user: address.trim(),
      startTime: 0,
    });
  } catch {
    return [];
  }
}

export async function fetchClearinghouseState(address: string): Promise<HlClearinghouseState> {
  return info<HlClearinghouseState>({ type: "clearinghouseState", user: address.trim() });
}
