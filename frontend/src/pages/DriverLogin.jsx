import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LogIn, Loader2, Truck } from "lucide-react";
import useSeo from "../hooks/useSeo";
import { driverLogin } from "../api";
import { saveDriverSession } from "../marketplace";

const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 w-full";

export default function DriverLogin() {
  useSeo("Driver Login | StreamVans Partner Network", "Log in to your StreamVans driver account to view and bid on jobs.", "/driver/login");
  const navigate = useNavigate();
  const [creds, setCreds] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { token, driver } = await driverLogin(creds.email, creds.password);
      saveDriverSession({ token, driver });
      toast.success(`Welcome back, ${driver.name.split(" ")[0]}.`);
      navigate("/driver/dashboard");
    } catch (err) {
      const msg = err?.response?.data?.detail;
      toast.error(typeof msg === "string" ? msg : "Login failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-28 pb-24 min-h-[70vh] flex items-center" data-testid="driver-login-page">
      <div className="max-w-md w-full mx-auto px-4">
        <div className="text-center mb-8">
          <span className="h-14 w-14 rounded-2xl bg-navy flex items-center justify-center mx-auto"><Truck className="h-7 w-7 text-sky" /></span>
          <h1 className="mt-4 font-heading font-extrabold text-3xl text-navy">Driver Login</h1>
          <p className="mt-2 text-ink/60 text-sm">Access your StreamVans partner dashboard.</p>
        </div>
        <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-100 shadow-card p-7 space-y-4">
          <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Email<input required type="email" data-testid="drvlogin-email" className={inputCls} value={creds.email} onChange={(e) => setCreds((c) => ({ ...c, email: e.target.value }))} /></label>
          <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Password<input required type="password" data-testid="drvlogin-password" className={inputCls} value={creds.password} onChange={(e) => setCreds((c) => ({ ...c, password: e.target.value }))} /></label>
          <button type="submit" disabled={busy} data-testid="drvlogin-submit" className="btn-shimmer w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />} Log In
          </button>
          <p className="text-center text-sm text-ink/60">New partner? <Link to="/join-driver" className="text-brand font-semibold hover:underline">Join as a Driver</Link></p>
        </form>
      </div>
    </div>
  );
}
