import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Loader2, MapPin, Calendar, PoundSterling, User, Mail, Phone, Image as ImageIcon } from "lucide-react";
import { adminListJobs, fileUrl } from "../../api";

export default function JobsAdmin({ token }) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setJobs(await adminListJobs(token)); }
    catch { toast.error("Could not load job posts."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-bright mx-auto" /></div>;
  if (jobs.length === 0) return <div className="py-10 text-center text-ink/50" data-testid="jobs-admin-empty">No customer job posts yet.</div>;

  return (
    <div className="space-y-4" data-testid="jobs-admin">
      {jobs.map((j) => (
        <div key={j.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`job-admin-${j.id}`}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-ink/50">{j.id}</span>
              <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{j.jobType}</span>
              <span className="text-xs text-ink/40">{j.status}</span>
            </div>
            {j.budget && <span className="inline-flex items-center gap-1 text-sm font-bold text-navy"><PoundSterling className="h-4 w-4" />{j.budget}</span>}
          </div>
          <div className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-ink/80">
            <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-bright shrink-0 mt-0.5" /> <span><strong>From:</strong> {j.pickupFull || j.pickupArea}</span></p>
            <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-brand shrink-0 mt-0.5" /> <span><strong>To:</strong> {j.deliveryFull || j.deliveryArea}</span></p>
            {j.date && <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-bright shrink-0" /> {j.date} {j.timePreference}</p>}
            <p className="flex items-center gap-2"><User className="h-4 w-4 text-bright shrink-0" /> {j.customerName}</p>
            <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-bright shrink-0" /> {j.customerEmail}</p>
            <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-bright shrink-0" /> {j.customerPhone}</p>
          </div>
          {j.itemDescription && <p className="mt-2 text-sm text-ink/70"><strong>Items:</strong> {j.itemDescription}</p>}
          {j.accessNotes && <p className="text-xs text-ink/50">Access: {j.accessNotes}</p>}
          {(j.photos || []).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {j.photos.map((fid) => (
                <a key={fid} href={fileUrl(fid, token)} target="_blank" rel="noopener noreferrer" className="h-16 w-16 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center bg-slate-50" data-testid={`job-photo-link-${fid}`}>
                  <img src={fileUrl(fid, token)} alt="item" className="h-full w-full object-cover" onError={(e) => { e.target.style.display = "none"; }} />
                  <ImageIcon className="h-5 w-5 text-ink/30 absolute" />
                </a>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
