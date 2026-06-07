import { Lock } from "lucide-react";
import { STAFF_LOGIN_HINT } from "../../mock";

export default function StaffLogin({ creds, setCreds, onLogin }) {
  return (
    <form onSubmit={onLogin} className="reveal mt-8 max-w-md bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
      <div className="flex items-center gap-2 text-navy">
        <Lock className="h-5 w-5 text-bright" />
        <h3 className="font-heading font-bold text-lg">Staff Login</h3>
      </div>
      <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium text-ink">
        Staff Email
        <input type="email" required placeholder="you@streamvans.com" data-testid="staff-email"
          className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-bright focus:ring-2 focus:ring-bright/20"
          value={creds.email} onChange={(e) => setCreds((c) => ({ ...c, email: e.target.value }))} />
      </label>
      <label className="mt-4 flex flex-col gap-1.5 text-sm font-medium text-ink">
        Password
        <input type="password" required placeholder="Enter your password" data-testid="staff-password"
          className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-bright focus:ring-2 focus:ring-bright/20"
          value={creds.password} onChange={(e) => setCreds((c) => ({ ...c, password: e.target.value }))} />
      </label>
      <button type="submit" data-testid="staff-login-submit" className="mt-6 w-full bg-brand hover:bg-navy text-white font-semibold px-5 py-3 rounded-xl transition-colors">Login</button>
      <p className="mt-3 text-xs text-ink/50">{STAFF_LOGIN_HINT}</p>
    </form>
  );
}
