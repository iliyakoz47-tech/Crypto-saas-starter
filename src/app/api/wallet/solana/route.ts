import { NextResponse } from "next/server";
import { fetchSwapsForWallet } from "@/lib/helius";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Solana addresses are base58, 32-44 chars. Loose check is fine here;
// Helius will reject anything truly malformed.
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Normalized activity item returned to the client. */
type Activity = {
  id: string;
  time: number; // unix ms
  kind: string; // source, e.g. "JUPITER"
  summary: string;
};

/**
 * POST { address } -> normalized recent Solana swap activity.
 * Read-only: reads the wallet's public swap history via Helius.
 */
export async function POST(request: Request) {
  let body: { address?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const address = body.address?.trim();
  if (!address || !SOLANA_ADDRESS_RE.test(address)) {
    return NextResponse.json(
      { error: "missing or invalid Solana `address`" },
      { status: 400 },
    );
  }

  try {
    const trades = await fetchSwapsForWallet(address, { limit: 25 });
    const activity: Activity[] = trades.map((t) => {
      const out = t.tokenOut;
      const inn = t.tokenIn;
      const fmt = (x?: { amount: number; symbol?: string; mint: string }) =>
        x ? `${x.amount} ${x.symbol ?? x.mint.slice(0, 4)}` : "?";
      return {
        id: t.signature,
        time: t.timestamp * 1000,
        kind: t.source,
        summary: t.description || `swap ${fmt(out)} -> ${fmt(inn)}`,
      };
    });
    return NextResponse.json({ address, chain: "solana", activity });
  } catch (err) {
    console.error("[/api/wallet/solana] failed:", err);
    const message = err instanceof Error ? err.message : "unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
