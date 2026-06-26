import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, clearSession, loadSession, saveSession, Session, User } from "@/src/api/client";

type AuthValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<Session>;
  signUp: (data: {
    name: string;
    email: string;
    password: string;
    role: "customer" | "driver";
    phone?: string;
    address?: string;
  }) => Promise<Session>;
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

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await api("/auth/login", { method: "POST", auth: false, body: { email, password } });
    const next: Session = { token: data.access_token, user: data.user };
    await saveSession(next);
    setSession(next);
    return next;
  }, []);

  const signUp = useCallback<AuthValue["signUp"]>(async (payload) => {
    const data = await api("/auth/register", { method: "POST", auth: false, body: payload });
    const next: Session = { token: data.access_token, user: data.user };
    await saveSession(next);
    setSession(next);
    return next;
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading, signIn, signUp, signOut }}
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
