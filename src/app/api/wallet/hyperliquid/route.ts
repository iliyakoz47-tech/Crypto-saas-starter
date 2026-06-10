import { NextResponse } from "next/server";
import { fetchUserFills, isHlAddress } from "@/lib/hyperliquid/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Normalized activity item returned to the client. */
type Activity = {
  id: string;
  time: number; // unix ms
  kind: string; // direction, e.g. "Open Long"
  summary: string;
};

/**
 * POST { address } -> normalized recent Hyperliquid perp activity.
 * Read-only: reads the wallet's public fills via the HL info endpoint.
 */
export async function POST(request: Request) {
  let body: { address?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const address = body.address?.trim();
  if (!address || !isHlAddress(address)) {
    return NextResponse.json(
      { error: "invalid hyperliquid address (expected 0x…40)" },
      { status: 400 },
    );
  }

  try {
    // Just the recent snapshot — no deep paging — for a fast read.
    const fills = await fetchUserFills(address, { maxPages: 0 });
    const activity: Activity[] = fills
      .sort((a, b) => b.time - a.time)
      .slice(0, 25)
      .map((f) => ({
        id: f.hash ?? `${f.oid}-${f.tid}`,
        time: f.time,
        kind: f.dir ?? (f.side === "B" ? "Buy" : "Sell"),
        summary: `${f.dir ?? f.side} ${f.sz} ${f.coin} @ ${f.px}`,
      }));
    return NextResponse.json({ address, chain: "hyperliquid", activity });
  } catch (err) {
    console.error("[/api/wallet/hyperliquid] failed:", err);
    const message = err instanceof Error ? err.message : "unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
