import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Send, Loader2, CheckCircle2, Upload, X, ShieldCheck, Truck, FileText, ArrowRight } from "lucide-react";
import useSeo from "../hooks/useSeo";
import { postJob, uploadJobPhoto } from "../api";
import { JOB_TYPES, PRIVACY_NOTICE } from "../marketplace";
import { isValidEmail, isValidUKPhone, sanitizeEmail, sanitizePhone } from "../lib/validators";

const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 w-full";
const errCls = "rounded-lg border border-red-400 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-red-500 focus:ring-2 focus:ring-red-400/20 w-full";

export default function PostJob() {
  useSeo("Post Your Removal, Logistics or Vehicle Transport Job", "Post a job and receive bids from verified StreamVans drivers and transport partners.", "/post-job");
  const prefill = useLocation().state || {};
  const [form, setForm] = useState({
    jobType: JOB_TYPES[0], pickupFull: prefill.pickupFull || "", deliveryFull: prefill.deliveryFull || "",
    date: prefill.date || "", timePreference: "", itemDescription: prefill.itemDescription || "", accessNotes: "", budget: "",
    floor: "Ground floor", stairs: "0", lift: "No",
    customerName: "", customerEmail: "", customerPhone: "",
  });
  const [bookingMode, setBookingMode] = useState("bids");
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const addPhotos = (fileList) => {
    const arr = Array.from(fileList).slice(0, 6 - photos.length);
    setPhotos((p) => [...p, ...arr]);
  };
  const removePhoto = (i) => setPhotos((p) => p.filter((_, idx) => idx !== i));

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidEmail(form.customerEmail)) { toast.error("Please enter a valid email address (e.g. name@email.com)."); return; }
    if (!isValidUKPhone(form.customerPhone)) { toast.error("Please enter a valid UK phone number (e.g. 07123 456789)."); return; }
    setBusy(true);
    try {
      const fileIds = [];
      for (const f of photos) {
        try { const { fileId } = await uploadJobPhoto(f); fileIds.push(fileId); }
        catch { toast.error(`Could not upload ${f.name}.`); }
      }
      const res = await postJob({
        ...form,
        accessNotes: `Floor: ${form.floor}; Stairs: ${form.stairs} flight(s); Lift: ${form.lift}. ${form.accessNotes}`.trim(),
        photoFileIds: fileIds,
      });
      setDone(res);
      toast.success("Job posted! Verified drivers can now bid.");
    } catch (err) {
      const msg = err?.response?.data?.detail;
      toast.error(typeof msg === "string" ? msg : "Could not post your job. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="pt-28 pb-24 max-w-2xl mx-auto px-4 text-center" data-testid="post-job-done">
        <div className="h-16 w-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto"><CheckCircle2 className="h-9 w-9 text-emerald-600" /></div>
        <h1 className="mt-5 font-heading font-extrabold text-3xl text-navy">Job posted!</h1>
        <p className="mt-3 text-ink/70">Your job reference is <strong className="text-brand" data-testid="job-ref">{done.id}</strong>. Verified StreamVans drivers will review and submit bids. We'll email you when bids arrive.</p>
        <div className="mt-4 rounded-xl bg-sky/60 border border-slate-100 p-4 text-xs text-ink/70 flex gap-2 text-left"><ShieldCheck className="h-4 w-4 text-brand shrink-0 mt-0.5" /> {PRIVACY_NOTICE}</div>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <Link to={`/job/${done.id}?token=${done.token}`} data-testid="manage-job-link" className="inline-flex items-center justify-center gap-2 bg-brand text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-navy transition-colors">View your job & bids</Link>
          <button onClick={() => { setDone(null); setPhotos([]); }} className="inline-flex items-center justify-center gap-2 border border-slate-200 text-ink font-semibold px-6 py-3.5 rounded-xl hover:bg-slate-50 transition-colors">Post another job</button>
        </div>
        <p className="mt-4 text-xs text-ink/40">Bookmark your job link above — you'll use it to review bids and book your driver. We've also emailed it to you.</p>
      </div>
    );
  }

  return (
    <div className="pt-24 pb-24" data-testid="post-job-page">
      <section className="bg-navy text-white py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <span className="inline-flex items-center gap-2 text-sky text-sm font-semibold"><FileText className="h-4 w-4" /> Job Marketplace</span>
          <h1 className="mt-3 font-heading font-extrabold text-4xl sm:text-5xl">Post Your Removal, Logistics or Vehicle Transport Job</h1>
          <p className="mt-4 text-white/75 max-w-2xl">Post a job and receive bids from verified StreamVans drivers — or book StreamVans directly / request a quote instead.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/book" className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-4 py-2.5 rounded-lg transition-colors"><Truck className="h-4 w-4" /> Book StreamVans Directly</Link>
            <Link to="/quote" className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-4 py-2.5 rounded-lg transition-colors">Request a Quote</Link>
          </div>
        </div>
      </section>

      <form onSubmit={submit} className="max-w-5xl mx-auto px-4 sm:px-6 mt-10 space-y-8">
        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">How would you like to book?</legend>
          <div className="grid sm:grid-cols-2 gap-4 mt-2">
            <button type="button" onClick={() => setBookingMode("bids")} data-testid="mode-bids" className={`text-left rounded-xl border-2 p-4 transition-colors ${bookingMode === "bids" ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"}`}>
              <span className="font-heading font-bold text-navy">Get driver bids</span>
              <p className="text-sm text-ink/70 mt-1">Post your job and let verified drivers compete — choose the best price & rating.</p>
            </button>
            <button type="button" onClick={() => setBookingMode("instant")} data-testid="mode-instant" className={`text-left rounded-xl border-2 p-4 transition-colors ${bookingMode === "instant" ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"}`}>
              <span className="font-heading font-bold text-navy">Book StreamVans instantly</span>
              <p className="text-sm text-ink/70 mt-1">Skip bidding and book a StreamVans crew now at our fixed live price.</p>
            </button>
          </div>
          {bookingMode === "instant" && (
            <div className="mt-4 rounded-xl bg-bright/10 border border-bright/20 p-4 flex items-center justify-between gap-3 flex-wrap" data-testid="instant-cta">
              <p className="text-sm text-ink/80">Great — instant booking uses our direct booking flow with live pricing.</p>
              <Link to="/book" state={{ pickupFull: form.pickupFull, deliveryFull: form.deliveryFull, date: form.date }} className="inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-2.5 rounded-lg transition-colors">Continue to instant booking <ArrowRight className="h-4 w-4" /></Link>
            </div>
          )}
        </fieldset>

        <fieldset className={`bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8 ${bookingMode === "instant" ? "opacity-50 pointer-events-none" : ""}`}>
          <legend className="font-heading font-bold text-lg text-navy px-2">Job details</legend>
          <div className="grid sm:grid-cols-2 gap-4 mt-2">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Job Type<select data-testid="job-type" className={inputCls} value={form.jobType} onChange={(e) => set("jobType", e.target.value)}>{JOB_TYPES.map((t) => (<option key={t}>{t}</option>))}</select></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Preferred Budget (£)<input data-testid="job-budget" className={inputCls} value={form.budget} onChange={(e) => set("budget", e.target.value)} placeholder="e.g. 250" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Pickup Address<input required data-testid="job-pickup" className={inputCls} value={form.pickupFull} onChange={(e) => set("pickupFull", e.target.value)} placeholder="Full pickup address" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Delivery Address<input required data-testid="job-delivery" className={inputCls} value={form.deliveryFull} onChange={(e) => set("deliveryFull", e.target.value)} placeholder="Full delivery address" /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Job Date<input type="date" data-testid="job-date" className={inputCls} value={form.date} onChange={(e) => set("date", e.target.value)} /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Preferred Time<input data-testid="job-time" className={inputCls} value={form.timePreference} onChange={(e) => set("timePreference", e.target.value)} placeholder="e.g. Morning / flexible" /></label>
          </div>
          <label className="text-sm font-medium text-ink flex flex-col gap-1.5 mt-4">Item Description<textarea rows={3} required data-testid="job-desc" className={inputCls} value={form.itemDescription} onChange={(e) => set("itemDescription", e.target.value)} placeholder="What needs moving? e.g. 2-bed flat, sofa, washing machine..." /></label>
          <div className="grid sm:grid-cols-3 gap-4 mt-4">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Floor
              <select data-testid="job-floor" className={inputCls} value={form.floor} onChange={(e) => set("floor", e.target.value)}>
                <option>Ground floor</option><option>1st floor</option><option>2nd floor</option><option>3rd floor</option><option>4th floor +</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Flights of stairs
              <select data-testid="job-stairs" className={inputCls} value={form.stairs} onChange={(e) => set("stairs", e.target.value)}>
                <option value="0">None</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4+</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Lift available?
              <select data-testid="job-lift" className={inputCls} value={form.lift} onChange={(e) => set("lift", e.target.value)}>
                <option>No</option><option>Yes</option>
              </select>
            </label>
          </div>
          <label className="text-sm font-medium text-ink flex flex-col gap-1.5 mt-4">Other access notes<input data-testid="job-access" className={inputCls} value={form.accessNotes} onChange={(e) => set("accessNotes", e.target.value)} placeholder="e.g. narrow doorway, parking restrictions, long carry" /></label>

          <div className="mt-4">
            <span className="text-sm font-medium text-ink">Photos of items <span className="text-ink/40">(up to 6)</span></span>
            <div className="mt-2 flex flex-wrap gap-3">
              {photos.map((p, i) => (
                <div key={`${p.name}-${p.size}-${p.lastModified}`} className="relative h-20 w-20 rounded-lg overflow-hidden border border-slate-200" data-testid={`job-photo-${i}`}>
                  <img src={URL.createObjectURL(p)} alt="" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => removePhoto(i)} className="absolute top-0.5 right-0.5 bg-black/60 rounded-full p-0.5"><X className="h-3 w-3 text-white" /></button>
                </div>
              ))}
              {photos.length < 6 && (
                <label className="h-20 w-20 rounded-lg border border-dashed border-slate-300 flex items-center justify-center cursor-pointer hover:bg-slate-50" data-testid="job-photo-add">
                  <Upload className="h-5 w-5 text-ink/40" />
                  <input type="file" accept=".jpg,.jpeg,.png,.webp,.heic" multiple className="hidden" onChange={(e) => addPhotos(e.target.files)} />
                </label>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
          <legend className="font-heading font-bold text-lg text-navy px-2">Your contact details</legend>
          <p className="text-xs text-ink/50 mt-1 mb-3">Kept private — only shared with a driver after you pay a booking deposit.</p>
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Name<input required data-testid="job-name" className={inputCls} value={form.customerName} onChange={(e) => set("customerName", e.target.value)} /></label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Email<input required type="email" data-testid="job-email" className={form.customerEmail && !isValidEmail(form.customerEmail) ? errCls : inputCls} value={form.customerEmail} onChange={(e) => set("customerEmail", sanitizeEmail(e.target.value))} />
              {form.customerEmail && !isValidEmail(form.customerEmail) && <span data-testid="job-email-error" className="text-xs text-red-500">Enter a valid email address.</span>}
            </label>
            <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Phone<input required inputMode="tel" data-testid="job-phone" className={form.customerPhone && !isValidUKPhone(form.customerPhone) ? errCls : inputCls} value={form.customerPhone} onChange={(e) => set("customerPhone", sanitizePhone(e.target.value))} />
              {form.customerPhone && !isValidUKPhone(form.customerPhone) && <span data-testid="job-phone-error" className="text-xs text-red-500">Enter a valid UK phone number.</span>}
            </label>
          </div>
        </fieldset>

        <div className="rounded-xl bg-sky/60 border border-slate-100 p-5 flex gap-3"><ShieldCheck className="h-5 w-5 text-brand shrink-0 mt-0.5" /><p className="text-xs text-ink/70">{PRIVACY_NOTICE}</p></div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-5" data-testid="deposit-notice">
          <h3 className="font-heading font-bold text-navy text-sm">A 30% deposit secures your booking</h3>
          <ul className="mt-2 space-y-1 text-xs text-ink/75 list-disc pl-5">
            <li>Your booking is <strong>not fully secured</strong> until the 30% deposit is paid.</li>
            <li>The deposit confirms your <strong>vehicle, driver and crew</strong>.</li>
            <li>If the deposit isn't paid, StreamVans may allocate available resources to other confirmed jobs.</li>
            <li>Cancellation fees apply according to our <Link to="/legal/refund-policy" className="text-brand underline">Refund Policy</Link>.</li>
          </ul>
          <p className="mt-3 text-xs text-ink/60">Pay securely by <strong>card, Apple Pay or Google Pay</strong> via Stripe. Bank transfer instructions are available on request.</p>
        </div>

        {bookingMode === "bids" && (
          <button type="submit" disabled={busy} data-testid="job-submit" className="btn-shimmer w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-8 py-4 rounded-xl transition-colors shadow-brand">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} Post Job for Drivers to Bid
          </button>
        )}
      </form>
    </div>
  );
}
