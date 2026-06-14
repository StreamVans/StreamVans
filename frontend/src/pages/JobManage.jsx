import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Loader2, MapPin, Calendar, PoundSterling, ShieldCheck, Star, Truck, Phone, Mail,
  CheckCircle2, Package, Clock, BadgeCheck, XCircle, Ban, AlertTriangle, Navigation,
} from "lucide-react";
import useSeo from "../hooks/useSeo";
import { manageJob, acceptBid, confirmJobComplete, reviewJob, getCheckoutStatus, cancelJob, raiseDispute } from "../api";
import { BADGE_STYLES, JOB_STATUS } from "../marketplace";

const FeaturedTag = () => (
  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700"><Star className="h-2.5 w-2.5" /> Featured</span>
);

function LiveMap({ loc }) {
  const d = 0.01;
  const bbox = `${loc.lng - d}%2C${loc.lat - d}%2C${loc.lng + d}%2C${loc.lat + d}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${loc.lat}%2C${loc.lng}`;
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6" data-testid="live-map">
      <h2 className="font-heading font-bold text-lg text-navy mb-3 flex items-center gap-2"><Navigation className="h-5 w-5 text-emerald-600" /> Live driver location</h2>
      <iframe title="Driver live location" src={src} className="w-full h-64 rounded-lg border border-slate-200" loading="lazy" />
      <p className="mt-2 text-xs text-ink/50">Last updated {(loc.at || "").slice(11, 16)} · location shared by your driver</p>
    </div>
  );
}

const Stars = ({ value, onChange, size = "h-7 w-7" }) => (
  <div className="flex gap-1" data-testid="star-rating">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" onClick={() => onChange?.(n)} data-testid={`star-${n}`}
        className={onChange ? "cursor-pointer" : "cursor-default"}>
        <Star className={`${size} ${n <= value ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
      </button>
    ))}
  </div>
);

const STEPS = ["accepted", "en_route", "loading", "delivered", "completed"];

export default function JobManage() {
  useSeo("Manage Your Job | StreamVans", "Review bids and manage your StreamVans job.", "/job");
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const token = params.get("token") || "";
  const sessionId = params.get("session_id");

  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeText, setDisputeText] = useState("");
  const [disputing, setDisputing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await manageJob(id, token);
      setJob(data);
    } catch {
      setError("We couldn't find this job, or your link has expired.");
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  // Return-from-Stripe: poll payment status, then refresh the job.
  useEffect(() => {
    if (!sessionId) { load(); return; }
    let cancelled = false;
    setVerifying(true);
    const poll = async (attempt = 0) => {
      try {
        const s = await getCheckoutStatus(sessionId);
        if (s.payment_status === "paid") {
          if (cancelled) return;
          toast.success("Payment received — your driver is booked!");
          setVerifying(false);
          params.delete("session_id"); setParams(params, { replace: true });
          load();
          return;
        }
      } catch { /* keep polling */ }
      if (attempt < 6 && !cancelled) setTimeout(() => poll(attempt + 1), 2000);
      else if (!cancelled) { setVerifying(false); load(); }
    };
    poll();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const book = async (bidId) => {
    setPaying(bidId);
    try {
      const { url } = await acceptBid(id, token, bidId);
      window.location.href = url;
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Could not start payment. Please try again.");
      setPaying(null);
    }
  };

  const confirmComplete = async () => {
    try {
      await confirmJobComplete(id, token);
      toast.success("Thanks for confirming! Please leave a review.");
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not confirm completion."); }
  };

  const submitReview = async () => {
    if (rating < 1) { toast.error("Please pick a star rating."); return; }
    setSubmittingReview(true);
    try {
      await reviewJob(id, token, rating, reviewText);
      toast.success("Review submitted — thank you!");
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not submit review."); }
    finally { setSubmittingReview(false); }
  };

  const cancel = async () => {
    const paid = job?.paymentStatus === "paid";
    const msg = paid
      ? "Cancel this job? Your payment will be refunded to you (processed by StreamVans) and the driver will be notified."
      : "Cancel this job? Drivers will no longer be able to bid.";
    if (!window.confirm(msg)) return;
    setCancelling(true);
    try {
      const res = await cancelJob(id, token);
      toast.success(res.refund ? "Job cancelled — a refund will be processed." : "Job cancelled.");
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not cancel the job."); }
    finally { setCancelling(false); }
  };

  const submitDispute = async () => {
    if (!disputeText.trim()) { toast.error("Please describe the problem."); return; }
    setDisputing(true);
    try {
      await raiseDispute(id, token, disputeText.trim());
      toast.success("Your report has been sent to StreamVans support.");
      setDisputeOpen(false); setDisputeText("");
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not submit your report."); }
    finally { setDisputing(false); }
  };

  if (loading || verifying) {
    return (
      <div className="pt-32 pb-24 text-center" data-testid="job-manage-loading">
        <Loader2 className="h-8 w-8 animate-spin text-brand mx-auto" />
        {verifying && <p className="mt-3 text-sm text-ink/60">Confirming your payment…</p>}
      </div>
    );
  }
  if (error || !job) {
    return (
      <div className="pt-32 pb-24 max-w-lg mx-auto px-4 text-center" data-testid="job-manage-error">
        <h1 className="font-heading font-extrabold text-2xl text-navy">Job not found</h1>
        <p className="mt-3 text-ink/70">{error}</p>
        <Link to="/post-job" className="mt-6 inline-block bg-brand text-white font-semibold px-6 py-3 rounded-xl hover:bg-navy transition-colors">Post a new job</Link>
      </div>
    );
  }

  const st = JOB_STATUS[job.status] || JOB_STATUS.open;
  const isPaid = job.paymentStatus === "paid";
  const stepIdx = STEPS.indexOf(job.status);

  return (
    <div className="pt-24 pb-24" data-testid="job-manage-page">
      <section className="bg-navy text-white py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <span className="font-mono text-xs text-sky">{job.id}</span>
              <h1 className="mt-1 font-heading font-extrabold text-3xl sm:text-4xl">{job.jobType}</h1>
            </div>
            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-full ${st.cls}`} data-testid="job-status-badge">{st.label}</span>
          </div>
          <div className="mt-5 grid sm:grid-cols-2 gap-2 text-sm text-white/85">
            <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-sky shrink-0" /> {job.pickupFull} → {job.deliveryFull}</p>
            {job.date && <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-sky shrink-0" /> {job.date} {job.timePreference}</p>}
            {job.itemDescription && <p className="flex items-center gap-2"><Package className="h-4 w-4 text-sky shrink-0" /> {job.itemDescription}</p>}
          </div>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-10 space-y-8">
        {/* Cancelled */}
        {job.status === "cancelled" && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center" data-testid="job-cancelled">
            <Ban className="h-8 w-8 text-red-600 mx-auto" />
            <p className="mt-2 text-sm text-red-900 font-semibold">This job has been cancelled.</p>
            {job.refundStatus && (
              <p className="mt-1 text-sm text-red-800">{job.refundStatus === "refunded" ? "Your refund has been processed." : "Your refund is being processed by StreamVans."}</p>
            )}
            <Link to="/post-job" className="mt-4 inline-block bg-brand text-white font-semibold px-6 py-3 rounded-xl hover:bg-navy transition-colors">Post a new job</Link>
          </div>
        )}
        {/* Status tracker (after booking) */}
        {isPaid && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6" data-testid="job-tracker">
            <h2 className="font-heading font-bold text-lg text-navy mb-4">Job progress</h2>
            <div className="flex items-center justify-between">
              {STEPS.map((s, i) => (
                <div key={s} className="flex-1 flex flex-col items-center text-center">
                  <div className={`h-9 w-9 rounded-full flex items-center justify-center ${i <= stepIdx ? "bg-brand text-white" : "bg-slate-100 text-slate-400"}`}>
                    {i < stepIdx ? <CheckCircle2 className="h-5 w-5" /> : i === stepIdx ? <Clock className="h-5 w-5" /> : <span className="text-xs">{i + 1}</span>}
                  </div>
                  <span className={`mt-2 text-[11px] ${i <= stepIdx ? "text-navy font-semibold" : "text-slate-400"}`}>{(JOB_STATUS[s] || {}).label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Assigned driver (after payment) */}
        {isPaid && job.driver && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6" data-testid="assigned-driver">
            <h2 className="font-heading font-bold text-lg text-navy mb-3">Your driver</h2>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="h-12 w-12 rounded-xl bg-navy flex items-center justify-center"><Truck className="h-6 w-6 text-sky" /></span>
              <div>
                <div className="flex items-center gap-2 font-semibold text-navy">{job.driver.name}
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${BADGE_STYLES[job.driver.badge]}`}><BadgeCheck className="h-3 w-3 inline -mt-0.5" /> {job.driver.badge}</span>
                  {job.driver.featured && <FeaturedTag />}
                </div>
                <div className="text-sm text-ink/60 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {job.driver.rating || "New"} ({job.driver.reviewCount})</span>
                  • {job.driver.vehicleType} • {job.driver.completedJobs} jobs
                </div>
              </div>
            </div>
            <div className="mt-4 grid sm:grid-cols-2 gap-3 text-sm">
              <a href={`tel:${job.driver.phone}`} className="flex items-center gap-2 bg-sky/60 rounded-lg px-4 py-3 text-navy font-semibold" data-testid="driver-phone"><Phone className="h-4 w-4 text-brand" /> {job.driver.phone}</a>
              <a href={`mailto:${job.driver.email}`} className="flex items-center gap-2 bg-sky/60 rounded-lg px-4 py-3 text-navy font-semibold" data-testid="driver-email"><Mail className="h-4 w-4 text-brand" /> {job.driver.email}</a>
            </div>
          </div>
        )}

        {/* Live driver location */}
        {isPaid && job.driverLocation && <LiveMap loc={job.driverLocation} />}

        {/* Dispute status / report a problem */}
        {job.dispute && (
          <div className={`rounded-2xl border p-5 ${job.dispute.status === "open" ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`} data-testid="dispute-banner">
            <div className="flex items-center gap-2 font-semibold text-sm">
              {job.dispute.status === "open" ? <><AlertTriangle className="h-4 w-4 text-amber-600" /> <span className="text-amber-800">Issue reported — StreamVans support is reviewing it.</span></> : <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> <span className="text-emerald-800">Your reported issue has been resolved.</span></>}
            </div>
            {job.dispute.resolution && <p className="mt-2 text-xs text-emerald-800">Resolution: {job.dispute.resolution}</p>}
          </div>
        )}
        {isPaid && job.status !== "completed" && (!job.dispute || job.dispute.status === "resolved") && (
          <div data-testid="report-problem">
            {disputeOpen ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold text-navy text-sm">Report a problem with this job</h3>
                <textarea rows={3} value={disputeText} onChange={(e) => setDisputeText(e.target.value)} data-testid="dispute-text" className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:ring-2 focus:ring-brand/30 outline-none" placeholder="Tell us what went wrong…" />
                <div className="mt-2 flex gap-2">
                  <button onClick={submitDispute} disabled={disputing} data-testid="dispute-submit" className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">{disputing ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="h-4 w-4" />} Submit report</button>
                  <button onClick={() => setDisputeOpen(false)} className="text-sm font-semibold text-ink/60 px-3">Cancel</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setDisputeOpen(true)} data-testid="report-problem-btn" className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 hover:text-amber-800 transition-colors"><AlertTriangle className="h-4 w-4" /> Report a problem</button>
            )}
          </div>
        )}

        {/* Delivered -> confirm completion */}
        {job.status === "delivered" && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center" data-testid="confirm-complete-card">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
            <p className="mt-2 text-sm text-emerald-900">Your driver has marked this job as delivered. Please confirm completion to release the payment from escrow.</p>
            <button onClick={confirmComplete} data-testid="confirm-complete-btn" className="mt-4 bg-emerald-600 text-white font-semibold px-6 py-3 rounded-xl hover:bg-emerald-700 transition-colors">Confirm completion</button>
          </div>
        )}

        {/* Completed -> review */}
        {job.status === "completed" && !job.reviewed && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6" data-testid="review-card">
            <h2 className="font-heading font-bold text-lg text-navy">Rate your driver</h2>
            <p className="text-sm text-ink/60 mt-1">How was your experience?</p>
            <div className="mt-3"><Stars value={rating} onChange={setRating} /></div>
            <textarea rows={3} value={reviewText} onChange={(e) => setReviewText(e.target.value)} data-testid="review-text"
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:ring-2 focus:ring-brand/30 outline-none" placeholder="Share a few words about your move (optional)" />
            <button onClick={submitReview} disabled={submittingReview} data-testid="submit-review-btn" className="mt-3 inline-flex items-center gap-2 bg-brand text-white font-semibold px-6 py-3 rounded-xl hover:bg-navy disabled:opacity-60 transition-colors">
              {submittingReview ? <Loader2 className="h-4 w-4 animate-spin" /> : <Star className="h-4 w-4" />} Submit review
            </button>
          </div>
        )}
        {job.status === "completed" && job.reviewed && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center" data-testid="review-done">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
            <p className="mt-2 text-sm text-emerald-900">Job complete and reviewed — thank you for choosing StreamVans!</p>
            <div className="mt-2"><Stars value={job.rating || 0} size="h-5 w-5" /></div>
          </div>
        )}

        {/* Bids (open jobs) */}
        {job.status === "open" && (
          <div data-testid="bids-section">
            {job.expired && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800 flex gap-2" data-testid="job-expired">
                <Clock className="h-4 w-4 shrink-0 mt-0.5" /> This job's date has passed, so it no longer appears to drivers. Post a new job with an updated date to receive fresh bids.
              </div>
            )}
            <h2 className="font-heading font-bold text-xl text-navy flex items-center gap-2"><PoundSterling className="h-5 w-5 text-bright" /> {job.bids.length} {job.bids.length === 1 ? "bid" : "bids"} received</h2>
            {job.bids.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="bids-empty">No bids yet — verified drivers will start bidding soon. We'll email you when they do.</div>
            ) : (
              <div className="mt-4 space-y-4">
                {job.bids.map((b) => (
                  <div key={b.id} className="rounded-2xl border border-slate-100 bg-white shadow-card p-5" data-testid={`bid-${b.id}`}>
                    <div className="flex items-start justify-between flex-wrap gap-4">
                      <div className="flex items-center gap-3">
                        <span className="h-11 w-11 rounded-xl bg-navy flex items-center justify-center"><Truck className="h-5 w-5 text-sky" /></span>
                        <div>
                          <div className="flex items-center gap-2 font-semibold text-navy">{b.driver.name}
                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${BADGE_STYLES[b.driver.badge]}`}>{b.driver.badge}</span>
                            {b.driver.featured && <FeaturedTag />}
                          </div>
                          <div className="text-sm text-ink/60 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {b.driver.rating || "New"} ({b.driver.reviewCount})</span>
                            • {b.driver.vehicleType} • {b.driver.completedJobs} jobs
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-extrabold text-navy">£{b.amount}</div>
                        {b.etaText && <div className="text-xs text-ink/50">{b.etaText}</div>}
                      </div>
                    </div>
                    {b.message && <p className="mt-3 text-sm text-ink/70 bg-slate-50 rounded-lg p-3">“{b.message}”</p>}
                    <button onClick={() => book(b.id)} disabled={paying === b.id} data-testid={`book-bid-${b.id}`}
                      className="mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-6 py-3 rounded-xl transition-colors">
                      {paying === b.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Book this driver for £{b.amount}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-6 rounded-xl bg-sky/60 border border-slate-100 p-4 text-xs text-ink/70 flex gap-2"><ShieldCheck className="h-4 w-4 text-brand shrink-0 mt-0.5" /> When you book a driver, your payment is held securely by StreamVans (escrow) and only released to the driver once your job is completed. Contact details are unlocked after payment.</div>
          </div>
        )}

        {/* Cancel job */}
        {job.status !== "completed" && job.status !== "cancelled" && (
          <div className="text-center pt-2" data-testid="cancel-job-section">
            <button onClick={cancel} disabled={cancelling} data-testid="cancel-job-btn"
              className="inline-flex items-center gap-2 text-sm font-semibold text-red-600 hover:text-red-700 disabled:opacity-60 transition-colors">
              {cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
              Cancel this job{job.paymentStatus === "paid" ? " (refund)" : ""}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
