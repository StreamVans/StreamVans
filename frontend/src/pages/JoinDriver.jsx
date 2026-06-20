import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ShieldCheck, Upload, Loader2, CheckCircle2, FileText, ArrowRight, Truck } from "lucide-react";
import useSeo from "../hooks/useSeo";
import { driverRegister, uploadDriverDoc } from "../api";
import { DRIVER_DOCS, VEHICLE_TYPES, saveDriverSession, PRIVACY_NOTICE } from "../marketplace";

const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 transition-shadow w-full";

export default function JoinDriver() {
  useSeo("Join StreamVans as a Verified Driver or Transport Partner", "Drivers, van owners, removal teams and transport companies can apply to join the StreamVans partner network for free.", "/join-driver");
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "",
    vehicleType: VEHICLE_TYPES[0], vehicleReg: "", vehicleMakeModel: "",
    businessName: "", businessNumber: "", rightToWork: "",
    coverageArea: "", yearsExperience: "", servicesOffered: "", about: "",
  });
  const [files, setFiles] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setFile = (doc, file) => setFiles((p) => ({ ...p, [doc]: file }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) return toast.error("Password must be at least 6 characters.");
    setBusy(true);
    try {
      const { token, driver } = await driverRegister(form);
      saveDriverSession({ token, driver });
      // upload any provided documents (authenticated)
      const docs = Object.entries(files).filter(([, f]) => f);
      for (const [docType, file] of docs) {
        try { await uploadDriverDoc(token, docType, file); }
        catch { toast.error(`Could not upload ${docType}.`); }
      }
      setDone(true);
      toast.success("Application submitted! We'll verify your details shortly.");
    } catch (err) {
      const msg = err?.response?.data?.detail;
      toast.error(typeof msg === "string" ? msg : "Could not submit application. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="pt-28 pb-24 max-w-2xl mx-auto px-4 text-center" data-testid="driver-apply-done">
        <div className="h-16 w-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto"><CheckCircle2 className="h-9 w-9 text-emerald-600" /></div>
        <h1 className="mt-5 font-heading font-extrabold text-3xl text-navy">Application received!</h1>
        <p className="mt-3 text-ink/70">Thanks {form.name.split(" ")[0]}. Our team will review your documents and verify your account. You'll be able to view and bid on jobs once verified.</p>
        <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/driver/dashboard" data-testid="go-dashboard" className="btn-shimmer inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">Go to Driver Dashboard <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/" className="inline-flex items-center justify-center gap-2 border border-slate-200 text-ink font-semibold px-6 py-3.5 rounded-xl hover:bg-slate-50 transition-colors">Back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-24 pb-24" data-testid="join-driver-page">
      <section className="bg-navy text-white py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <span className="inline-flex items-center gap-2 text-sky text-sm font-semibold"><Truck className="h-4 w-4" /> Partner Network</span>
          <h1 className="mt-3 font-heading font-extrabold text-4xl sm:text-5xl">Join StreamVans as a Verified Driver or Transport Partner</h1>
          <p className="mt-4 text-white/75 max-w-2xl">Drivers, van owners, removal teams and transport companies can apply to join the StreamVans partner network for <strong className="text-white">free</strong>. We verify driver identity, vehicle details, insurance and required documents before allowing drivers to bid for customer jobs.</p>
        </div>
      </section>

      <form onSubmit={submit} className="max-w-5xl mx-auto px-4 sm:px-6 mt-10 space-y-8">
        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">Your details</legend>
          <div className="grid sm:grid-cols-2 gap-4 mt-2">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Full Name<input required data-testid="drv-name" className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Email<input required type="email" data-testid="drv-email" className={inputCls} value={form.email} onChange={(e) => set("email", e.target.value)} /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Phone<input required data-testid="drv-phone" className={inputCls} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Create Password<input required type="password" data-testid="drv-password" className={inputCls} value={form.password} onChange={(e) => set("password", e.target.value)} placeholder="Min 6 characters" /></label>
          </div>
        </fieldset>

        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">Vehicle details</legend>
          <div className="grid sm:grid-cols-2 gap-4 mt-2">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Vehicle Type<select data-testid="drv-vehicle-type" className={inputCls} value={form.vehicleType} onChange={(e) => set("vehicleType", e.target.value)}>{VEHICLE_TYPES.map((v) => (<option key={v}>{v}</option>))}</select></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Vehicle Registration<input className={inputCls} value={form.vehicleReg} onChange={(e) => set("vehicleReg", e.target.value)} placeholder="e.g. AB12 CDE" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Make &amp; Model<input className={inputCls} value={form.vehicleMakeModel} onChange={(e) => set("vehicleMakeModel", e.target.value)} placeholder="e.g. Ford Transit 350" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Right to Work (if applicable)<input className={inputCls} value={form.rightToWork} onChange={(e) => set("rightToWork", e.target.value)} placeholder="Share code / status" /></label>
          </div>
        </fieldset>

        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">Experience &amp; coverage</legend>
          <div className="grid sm:grid-cols-2 gap-4 mt-2">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Coverage Area<input data-testid="drv-coverage" className={inputCls} value={form.coverageArea} onChange={(e) => set("coverageArea", e.target.value)} placeholder="e.g. Dundee, Fife, Scotland-wide" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Years of Experience<input data-testid="drv-experience" className={inputCls} value={form.yearsExperience} onChange={(e) => set("yearsExperience", e.target.value)} placeholder="e.g. 5" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5 sm:col-span-2">Services Offered<input data-testid="drv-services" className={inputCls} value={form.servicesOffered} onChange={(e) => set("servicesOffered", e.target.value)} placeholder="e.g. Removals, single-item delivery, vehicle transport" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5 sm:col-span-2">About You / Your Business<textarea rows={3} data-testid="drv-about" className={inputCls} value={form.about} onChange={(e) => set("about", e.target.value)} placeholder="Tell customers about your experience, vehicles and the jobs you take on." /></label>
          </div>
        </fieldset>

        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">Business details <span className="text-ink/40 font-normal text-sm">(if operating as a company)</span></legend>
          <div className="grid sm:grid-cols-2 gap-4 mt-2">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Business Name<input className={inputCls} value={form.businessName} onChange={(e) => set("businessName", e.target.value)} /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Company Number<input className={inputCls} value={form.businessNumber} onChange={(e) => set("businessNumber", e.target.value)} /></label>
          </div>
        </fieldset>

        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">Upload verification documents</legend>
          <p className="text-sm text-ink/60 mt-1 mb-4">JPG, PNG or PDF, up to 15&nbsp;MB each. You can also add any missing documents later from your dashboard.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {DRIVER_DOCS.map((doc) => (
              <label key={doc} className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${files[doc] ? "border-emerald-300 bg-emerald-50" : "border-slate-200 hover:bg-slate-50"}`} data-testid={`doc-${doc.replace(/[^a-z]/gi, "-").toLowerCase()}`}>
                {files[doc] ? <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" /> : <Upload className="h-5 w-5 text-ink/40 shrink-0" />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-ink">{doc}</span>
                  <span className="block text-xs text-ink/50 truncate">{files[doc] ? files[doc].name : "Tap to upload"}</span>
                </span>
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.heic" className="hidden" onChange={(e) => setFile(doc, e.target.files[0])} />
              </label>
            ))}
          </div>
        </fieldset>

        <div className="rounded-xl bg-sky/60 border border-slate-100 p-5 flex gap-3">
          <ShieldCheck className="h-5 w-5 text-brand shrink-0 mt-0.5" />
          <p className="text-xs text-ink/70">{PRIVACY_NOTICE}</p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          <button type="submit" disabled={busy} data-testid="drv-submit" className="btn-shimmer w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-8 py-4 rounded-xl transition-colors shadow-brand">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />} Apply to Become a StreamVans Driver
          </button>
          <p className="text-sm text-ink/60">Already a partner? <Link to="/driver/login" className="text-brand font-semibold hover:underline">Driver Login</Link></p>
        </div>
      </form>
    </div>
  );
}
