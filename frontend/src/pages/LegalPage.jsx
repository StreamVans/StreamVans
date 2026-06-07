import { useParams, Navigate } from "react-router-dom";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { findLegal } from "../content";

export default function LegalPage() {
  const { slug } = useParams();
  const doc = findLegal(slug);
  useSeo(doc ? `${doc.title} | StreamVans Ltd` : "", doc?.metaDescription, `/legal/${slug}`);
  useReveal([slug]);
  if (!doc) return <Navigate to="/" replace />;
  return (
    <section className="pt-32 pb-20 bg-white min-h-screen">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-navy">{doc.title}</h1>
        <p className="mt-2 text-sm text-ink/50">StreamVans Ltd — last updated {new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
        <div className="mt-8 space-y-7">
          {doc.sections.map((s) => (
            <div key={s.heading}>
              <h2 className="font-heading font-bold text-navy text-lg">{s.heading}</h2>
              <p className="mt-2 text-ink/75 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
        <p className="mt-10 text-sm text-ink/60">Questions? Contact us at info@streamvans.com.</p>
      </div>
    </section>
  );
}
