import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  clearSession,
  customerLoginApi,
  customerRegisterApi,
  depotLoginApi,
  driverLoginApi,
  driverMe,
  driverRegisterApi,
  loadSession,
  Role,
  saveSession,
  Session,
  staffLoginApi,
} from "@/src/api/client";
import { registerForPush } from "@/src/utils/push";

type AuthValue = {
  session: Session | null;
  role: Role | null;
  profile: any | null;
  loading: boolean;
  customerLogin: (email: string, password: string) => Promise<void>;
  customerRegister: (data: any) => Promise<void>;
  driverLogin: (email: string, password: string) => Promise<void>;
  driverRegister: (data: any) => Promise<void>;
  staffLogin: (email: string, password: string) => Promise<void>;
  depotLogin: (email: string, password: string) => Promise<void>;
  setProfile: (p: any) => void;
  refreshDriver: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const s = await loadSession();
      setSession(s);
      setLoading(false);
    })();
  }, []);

  // Register this device for push notifications, keyed to the app user id.
  useEffect(() => {
    if (!session?.profile) return;
    const uid = session.role === "driver" ? session.profile.id : session.role === "customer" ? session.profile.email : session.role === "staff" && session.profile.email ? `staff:${session.profile.email}` : null;
    if (uid) registerForPush(uid);
  }, [session?.role, session?.profile?.id, session?.profile?.email]);

  const persist = useCallback(async (next: Session) => {
    await saveSession(next);
    setSession(next);
  }, []);

  const customerLogin = useCallback(async (email: string, password: string) => {
    const d = await customerLoginApi(email, password);
    await persist({ role: "customer", token: d.token, profile: d.customer });
  }, [persist]);

  const customerRegister = useCallback(async (data: any) => {
    const d = await customerRegisterApi(data);
    await persist({ role: "customer", token: d.token, profile: d.customer });
  }, [persist]);

  const driverLogin = useCallback(async (email: string, password: string) => {
    const d = await driverLoginApi(email, password);
    await persist({ role: "driver", token: d.token, profile: d.driver });
  }, [persist]);

  const driverRegister = useCallback(async (data: any) => {
    const d = await driverRegisterApi(data);
    await persist({ role: "driver", token: d.token, profile: d.driver });
  }, [persist]);

  const staffLogin = useCallback(async (email: string, password: string) => {
    const d = await staffLoginApi(email, password);
    await persist({ role: "staff", token: d.token, profile: { email: d.email, name: "Staff" } });
  }, [persist]);

  const depotLogin = useCallback(async (email: string, password: string) => {
    const d = await depotLoginApi(email, password);
    await persist({ role: "depot", token: d.token, profile: d.staff });
  }, [persist]);

  const setProfile = useCallback((p: any) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, profile: p };
      saveSession(next);
      return next;
    });
  }, []);

  const refreshDriver = useCallback(async () => {
    try {
      const p = await driverMe();
      setProfile(p);
    } catch {
      /* ignore */
    }
  }, [setProfile]);

  const signOut = useCallback(async () => {
    await clearSession();
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        role: session?.role ?? null,
        profile: session?.profile ?? null,
        loading,
        customerLogin,
        customerRegister,
        driverLogin,
        driverRegister,
        staffLogin,
        depotLogin,
        setProfile,
        refreshDriver,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
