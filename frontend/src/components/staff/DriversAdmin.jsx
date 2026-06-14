import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck, FileText, Phone, Mail, Car, ExternalLink, CheckCircle2, XCircle, Ban, Clock, Star } from "lucide-react";
import { adminListDrivers, adminSetDriverStatus, adminSetFeatured, fileUrl } from "../../api";

const STATUS_BADGE = {
  pending: "bg-amber-50 text-amber-700",
  verified: "bg-emerald-50 text-emerald-700",
  rejected: "bg-red-50 text-red-700",
  suspended: "bg-red-50 text-red-700",
};

const ACTIONS = [
  { status: "verified", label: "Verify", icon: CheckCircle2, cls: "bg-emerald-600 hover:bg-emerald-700 text-white" },
  { status: "rejected", label: "Reject", icon: XCircle, cls: "border border-red-200 text-red-600 hover:bg-red-50" },
  { status: "suspended", label: "Suspend", icon: Ban, cls: "border border-red-200 text-red-600 hover:bg-red-50" },
  { status: "pending", label: "Set Pending", icon: Clock, cls: "border border-slate-200 text-ink hover:bg-slate-50" },
];

export default function DriversAdmin({ token }) {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setDrivers(await adminListDrivers(token)); }
    catch { toast.error("Could not load drivers."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const setStatus = async (id, status) => {
    try {
      await adminSetDriverStatus(token, id, status);
      setDrivers((p) => p.map((d) => (d.id === id ? { ...d, status } : d)));
      toast.success(`Driver ${id} → ${status}`);
    } catch { toast.error("Could not update driver."); }
  };

  const toggleFeatured = async (id, featured) => {
    try {
      await adminSetFeatured(token, id, featured);
      setDrivers((p) => p.map((d) => (d.id === id ? { ...d, featured } : d)));
      toast.success(featured ? "Driver marked as Featured ⭐" : "Featured removed");
    } catch { toast.error("Could not update featured status."); }
  };

  if (loading) return <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-bright mx-auto" /></div>;
  if (drivers.length === 0) return <div className="py-10 text-center text-ink/50" data-testid="drivers-empty">No driver applications yet.</div>;

  return (
    <div className="space-y-4" data-testid="drivers-admin">
      {drivers.map((d) => (
        <div key={d.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`driver-row-${d.id}`}>
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-heading font-bold text-navy">{d.name}</h4>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_BADGE[d.status] || ""}`} data-testid={`driver-status-${d.id}`}>{d.status}</span>
                {d.featured && <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700" data-testid={`driver-featured-${d.id}`}><Star className="h-3 w-3" /> Featured</span>}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/70">
                <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{d.email}</span>
                <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{d.phone}</span>
                <span className="inline-flex items-center gap-1.5"><Car className="h-3.5 w-3.5" />{d.vehicleType}{d.vehicleReg ? ` • ${d.vehicleReg}` : ""}</span>
              </div>
              {d.businessName && <p className="mt-1 text-xs text-ink/50">Business: {d.businessName} {d.businessNumber ? `(${d.businessNumber})` : ""}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {ACTIONS.map((a) => (
                <button key={a.status} disabled={d.status === a.status} onClick={() => setStatus(d.id, a.status)} data-testid={`driver-${a.status}-${d.id}`}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${a.cls}`}>
                  <a.icon className="h-3.5 w-3.5" /> {a.label}
                </button>
              ))}
              <button onClick={() => toggleFeatured(d.id, !d.featured)} data-testid={`driver-featured-toggle-${d.id}`}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg transition-colors ${d.featured ? "bg-indigo-600 text-white hover:bg-indigo-700" : "border border-indigo-200 text-indigo-600 hover:bg-indigo-50"}`}>
                <Star className="h-3.5 w-3.5" /> {d.featured ? "Unfeature" : "Feature"}
              </button>
            </div>
          </div>
          <div className="mt-4 border-t border-slate-50 pt-3">
            <div className="text-xs font-semibold uppercase text-ink/40 mb-2 flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Documents ({(d.documents || []).length})</div>
            {(d.documents || []).length === 0 ? (
              <p className="text-xs text-ink/40">No documents uploaded.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {d.documents.map((doc) => (
                  <a key={doc.fileId} href={fileUrl(doc.fileId, token)} target="_blank" rel="noopener noreferrer" data-testid={`doc-link-${doc.fileId}`}
                    className="inline-flex items-center gap-1.5 text-xs bg-sky text-brand font-medium px-3 py-1.5 rounded-lg hover:bg-bright hover:text-white transition-colors">
                    <ShieldCheck className="h-3.5 w-3.5" /> {doc.type} <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
