import AsyncStorage from "@react-native-async-storage/async-storage";
import { driverRoundScan } from "@/src/api/courier";

/**
 * Lite offline queue for driver load scans. When the network call fails (offline), the scan is stored
 * locally (deduped per round+barcode) and replayed in order via syncQueuedScans(). The backend is
 * idempotent for load scans (a replayed duplicate returns "duplicate", never a second record).
 */
const KEY = "offlineScans:v1";
export type QueuedScan = { roundId: string; barcode: string; at: number };

const isNetworkError = (e: any) => {
  const m = String(e?.message || e || "").toLowerCase();
  return !e?.status && (m.includes("network") || m.includes("failed to fetch") || m.includes("timeout") || m.includes("offline") || m.includes("load failed"));
};

export async function readQueue(): Promise<QueuedScan[]> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) || "[]"); } catch { return []; }
}

async function writeQueue(q: QueuedScan[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(q));
}

export async function queueScan(roundId: string, barcode: string): Promise<number> {
  const q = await readQueue();
  const code = barcode.trim().toUpperCase();
  if (!q.some((x) => x.roundId === roundId && x.barcode === code)) q.push({ roundId, barcode: code, at: Date.now() });
  await writeQueue(q);
  return q.filter((x) => x.roundId === roundId).length;
}

/** Try the live scan; if we're offline, queue it instead. Returns the server result or a synthetic "queued" result. */
export async function scanOrQueue(roundId: string, barcode: string) {
  try {
    return await driverRoundScan(roundId, barcode);
  } catch (e: any) {
    if (!isNetworkError(e)) throw e;
    const n = await queueScan(roundId, barcode);
    return { result: "queued", message: `Saved offline (${n} waiting) — will sync when you're back online.`, parcel: null };
  }
}

/** Replay queued scans for a round (or all). Stops at the first network failure; other errors drop the item. */
export async function syncQueuedScans(roundId?: string): Promise<{ synced: number; remaining: number }> {
  let q = await readQueue();
  const mine = q.filter((x) => !roundId || x.roundId === roundId).sort((a, b) => a.at - b.at);
  let synced = 0;
  for (const item of mine) {
    try {
      await driverRoundScan(item.roundId, item.barcode);
      synced += 1;
      q = q.filter((x) => !(x.roundId === item.roundId && x.barcode === item.barcode));
    } catch (e: any) {
      if (isNetworkError(e)) break;                 // still offline — keep the rest for later
      q = q.filter((x) => !(x.roundId === item.roundId && x.barcode === item.barcode));  // rejected by server → drop
    }
  }
  await writeQueue(q);
  return { synced, remaining: q.filter((x) => !roundId || x.roundId === roundId).length };
}
