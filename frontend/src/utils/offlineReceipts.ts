import AsyncStorage from "@react-native-async-storage/async-storage";
import { depotReceive, depotReceiveSync, depotSort, ReceiveException } from "@/src/api/depot";

/**
 * Offline queue for depot scans (receive + sort). A scan that can't reach the server is stored locally with a
 * clientRef; the server treats clientRef as an idempotency key, so replaying never creates a second
 * receipt and already-received parcels never inflate the daily count. Queued scans are shown apart from
 * server-confirmed receipts until they sync.
 */
const KEY = "depotReceipts:v1";
export type ScanAction = "receive" | "sort";
export type QueuedReceipt = { barcode: string; clientRef: string; at: number; exception?: ReceiveException | null; action?: ScanAction };

export const isNetworkError = (e: any) => {
  const m = String(e?.message || e || "").toLowerCase();
  return !e?.status && (m.includes("network") || m.includes("failed to fetch") || m.includes("timeout") || m.includes("offline") || m.includes("load failed"));
};

const newRef = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function readReceiptQueue(): Promise<QueuedReceipt[]> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) || "[]"); } catch { return []; }
}

async function write(q: QueuedReceipt[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(q));
}

export async function queueReceipt(barcode: string, exception?: ReceiveException | null, action: ScanAction = "receive"): Promise<number> {
  const q = await readReceiptQueue();
  const code = barcode.trim().toUpperCase();
  const existing = q.find((x) => x.barcode === code);
  if (!existing) q.push({ barcode: code, clientRef: newRef(), at: Date.now(), exception: exception || null, action });
  else if (action === "sort") existing.action = "sort";   // a later sort scan upgrades a queued receive (sort receives first server-side)
  await write(q);
  return q.length;
}

/** Try the live receipt; when offline, queue it instead. */
export async function receiveOrQueue(barcode: string, exception?: ReceiveException | null) {
  const ref = newRef();
  try {
    return await depotReceive(barcode, ref, exception);
  } catch (e: any) {
    if (!isNetworkError(e)) throw e;
    const n = await queueReceipt(barcode, exception, "receive");
    return { result: "queued", queued: n, message: `Saved offline (${n} waiting) — will sync when you're back online.`, parcel: null, receipt: null };
  }
}

/** Try the live sort scan; when offline, queue it (the server receives + sorts on replay). */
export async function sortOrQueue(barcode: string) {
  const ref = newRef();
  try {
    return await depotSort(barcode, ref);
  } catch (e: any) {
    if (!isNetworkError(e)) throw e;
    const n = await queueReceipt(barcode, null, "sort");
    return { result: "queued", queued: n, message: `Saved offline (${n} waiting) — bay will be confirmed when you're back online.`, parcel: null, receipt: null, bay: null };
  }
}

/** Replay the queue in one request. Items the server accepted (any result) are removed; network failure keeps them. */
export async function syncReceiptQueue(): Promise<{ synced: number; remaining: number; results: any[] }> {
  const q = await readReceiptQueue();
  if (!q.length) return { synced: 0, remaining: 0, results: [] };
  try {
    const r = await depotReceiveSync(q.sort((a, b) => a.at - b.at).map(({ barcode, clientRef, exception, action }) => ({ barcode, clientRef, exception, action: action || "receive" })));
    const done = new Set((r.results || []).filter((x: any) => x.result !== "error").map((x: any) => x.clientRef));
    const left = q.filter((x) => !done.has(x.clientRef));
    await write(left);
    return { synced: done.size, remaining: left.length, results: r.results || [] };
  } catch (e: any) {
    if (isNetworkError(e)) return { synced: 0, remaining: q.length, results: [] };
    throw e;
  }
}
