import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import Contact from "../components/Contact";

export default function ContactPage() {
  useSeo("Contact StreamVans Ltd | Removals & Logistics Dundee", "Contact StreamVans Ltd for removals, logistics, van hire and vehicle transport. Call, WhatsApp or email — based in Dundee, serving Scotland & the UK.", "/contact");
  useReveal([]);
  return (
    <div className="pt-20">
      <Contact />
    </div>
  );
}
