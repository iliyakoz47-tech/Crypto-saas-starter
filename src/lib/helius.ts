import "server-only";

/**
 * Helius Enhanced Transactions API client (read-only).
 *
 * Docs: https://docs.helius.dev/api-reference/enhanced-transactions-api
 *
 * Uses the "transactions by address" endpoint, which returns parsed
 * transactions for a given wallet. This pattern reads a wallet's public
 * on-chain activity — no private keys, public REST endpoint only. Here we
 * focus on SWAP-type transactions, but the same shape works for any type.
 */

const HELIUS_BASE = "https://api.helius.xyz";

const SOL_MINT = "So11111111111111111111111111111111111111112";

function requireApiKey(): string {
  const key = process.env.HELIUS_API_KEY;
  if (!key) {
    throw new Error(
      "HELIUS_API_KEY is not set. Add it to .env.local locally and to your hosting provider's env vars in production.",
    );
  }
  return key;
}

/**
 * A simplified projection of a Helius parsed swap. Amounts are floats in
 * human units (UI amounts), not raw lamports.
 */
export type Trade = {
  signature: string;
  timestamp: number; // unix seconds
  source: string; // e.g. "JUPITER", "RAYDIUM"
  description: string; // helius's natural-language description
  fee: number; // SOL
  tokenIn?: {
    mint: string;
    symbol?: string;
    amount: number;
  };
  tokenOut?: {
    mint: string;
    symbol?: string;
    amount: number;
  };
};

// Minimal shape of the Helius parsed-transaction items we touch.
type HeliusTokenTransfer = {
  mint?: string;
  fromUserAccount?: string;
  toUserAccount?: string;
  tokenAmount?: number;
};
type HeliusNativeTransfer = {
  fromUserAccount?: string;
  toUserAccount?: string;
  amount?: number; // lamports
};
type HeliusTx = {
  signature: string;
  timestamp: number;
  type?: string;
  source?: string;
  description?: string;
  fee?: number;
  tokenTransfers?: HeliusTokenTransfer[];
  nativeTransfers?: HeliusNativeTransfer[];
};

/**
 * Pull up to `limit` SWAP transactions for a wallet, newest first.
 * Helius caps at 100 per page; for more, use the `before` cursor (signature).
 */
export async function fetchSwapsForWallet(
  walletAddress: string,
  opts: { limit?: number; before?: string } = {},
): Promise<Trade[]> {
  const apiKey = requireApiKey();
  const limit = Math.min(opts.limit ?? 50, 100);

  const url = new URL(`${HELIUS_BASE}/v0/addresses/${walletAddress}/transactions`);
  url.searchParams.set("api-key", apiKey);
  url.searchParams.set("type", "SWAP");
  url.searchParams.set("limit", String(limit));
  if (opts.before) url.searchParams.set("before", opts.before);

  const res = await fetch(url.toString(), {
    headers: { accept: "application/json" },
    // Don't cache wallet history — fresh on every request.
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // Helius returns 404 + "Failed to find events within the search period" when
    // there are no transactions of the requested type in its initial scan window.
    // We treat that as "no activity" rather than an error. (A later version can
    // paginate using the `before-signature` hint Helius includes.)
    if (res.status === 404 && body.includes("Failed to find events")) {
      return [];
    }
    throw new Error(
      `Helius request failed: ${res.status} ${res.statusText} :: ${body.slice(0, 200)}`,
    );
  }

  const raw = (await res.json()) as HeliusTx[];
  if (!Array.isArray(raw)) return [];

  // TODO: your app logic here — e.g. token-metadata enrichment, filtering,
  // or persistence. The core read returns the normalized projection below.
  return raw.map((tx) => projectTx(tx, walletAddress));
}

/**
 * Reduce a Helius parsed transaction down to the in/out token movement
 * from the perspective of `wallet`. Helius gives us tokenTransfers and
 * nativeTransfers — for a swap, the wallet should appear as the sender
 * of one asset and the receiver of another.
 */
function projectTx(tx: HeliusTx, wallet: string): Trade {
  const tokenTransfers = tx.tokenTransfers ?? [];
  const nativeTransfers = tx.nativeTransfers ?? [];

  // SPL token movements involving the wallet.
  const tokenOutTransfer = tokenTransfers.find((t) => t.fromUserAccount === wallet);
  const tokenInTransfer = tokenTransfers.find((t) => t.toUserAccount === wallet);

  // Native SOL movements involving the wallet (lamports -> SOL).
  const lamportsOut = nativeTransfers
    .filter((n) => n.fromUserAccount === wallet)
    .reduce((sum, n) => sum + (n.amount ?? 0), 0);
  const lamportsIn = nativeTransfers
    .filter((n) => n.toUserAccount === wallet)
    .reduce((sum, n) => sum + (n.amount ?? 0), 0);
  const solOut = lamportsOut / 1e9;
  const solIn = lamportsIn / 1e9;

  // Build the "token out" (what the wallet sent). Prefer SPL, fall back to SOL.
  let tokenOut: Trade["tokenOut"] | undefined;
  if (tokenOutTransfer) {
    tokenOut = {
      mint: tokenOutTransfer.mint ?? "",
      amount: tokenOutTransfer.tokenAmount ?? 0,
    };
  } else if (solOut > 0) {
    tokenOut = { mint: SOL_MINT, symbol: "SOL", amount: solOut };
  }

  let tokenIn: Trade["tokenIn"] | undefined;
  if (tokenInTransfer) {
    tokenIn = {
      mint: tokenInTransfer.mint ?? "",
      amount: tokenInTransfer.tokenAmount ?? 0,
    };
  } else if (solIn > 0) {
    tokenIn = { mint: SOL_MINT, symbol: "SOL", amount: solIn };
  }

  return {
    signature: tx.signature,
    timestamp: tx.timestamp,
    source: tx.source ?? "UNKNOWN",
    description: tx.description ?? "",
    fee: (tx.fee ?? 0) / 1e9,
    tokenIn,
    tokenOut,
  };
}
