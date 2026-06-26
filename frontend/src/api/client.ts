import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const SESSION_KEY = "sv_session";

export type Role = "customer" | "driver" | "staff";
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string | null;
  address?: string | null;
};
export type Session = { token: string; user: User };

export async function saveSession(s: Session) {
  await storage.secureSet(SESSION_KEY, s as any);
}
export async function loadSession(): Promise<Session | null> {
  return (await storage.secureGet<any>(SESSION_KEY, null)) as Session | null;
}
export async function clearSession() {
  await storage.secureRemove(SESSION_KEY);
}
export async function getToken(): Promise<string | null> {
  const s = await loadSession();
  return s?.token ?? null;
}

type Opts = { method?: string; body?: any; auth?: boolean };

export async function api(path: string, opts: Opts = {}) {
  const { method = "GET", body, auth = true } = opts;
  const token = auth ? await getToken() : null;
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = (data && (data.detail || data.message)) || `Request failed (${res.status})`;
    throw new Error(typeof msg === "string" ? msg : "Request failed");
  }
  return data;
}

export const roleHome = (role?: Role): any => {
  if (role === "driver") return "/(driver)";
  if (role === "staff") return "/(admin)";
  return "/(customer)";
};
