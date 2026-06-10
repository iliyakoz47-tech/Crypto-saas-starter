"use client";

import { useState } from "react";

type Activity = {
  id: string;
  time: number;
  kind: string;
  summary: string;
};

type Chain = "solana" | "hyperliquid";

/**
 * Minimal read-only wallet reader. Posts an address to the appropriate
 * server route and lists the normalized recent activity. No wallet connect,
 * no signing — public data only.
 */
export default function WalletReader() {
  const [chain, setChain] = useState<Chain>("solana");
  const [address, setAddress] = useState("");
  const [items, setItems] = useState<Activity[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    setItems([]);
    try {
      const res = await fetch(`/api/wallet/${chain}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: address.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? `request failed (${res.status})`);
        return;
      }
      setItems(data.activity ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 640, margin: "0 auto", fontFamily: "system-ui" }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <select value={chain} onChange={(e) => setChain(e.target.value as Chain)}>
          <option value="solana">Solana</option>
          <option value="hyperliquid">Hyperliquid</option>
        </select>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={chain === "solana" ? "Solana address" : "0x… (40 hex)"}
          style={{ flex: 1, padding: 8 }}
        />
        <button onClick={load} disabled={loading || !address.trim()}>
          {loading ? "Reading…" : "Read"}
        </button>
      </div>

      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {items.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {items.map((a) => (
            <li
              key={a.id}
              style={{ borderBottom: "1px solid #eee", padding: "8px 0" }}
            >
              <strong>{a.kind}</strong> — {a.summary}
              <div style={{ fontSize: 12, color: "#888" }}>
                {new Date(a.time).toLocaleString()}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && items.length === 0 && (
        <p style={{ color: "#888" }}>No activity loaded yet.</p>
      )}
    </div>
  );
}
