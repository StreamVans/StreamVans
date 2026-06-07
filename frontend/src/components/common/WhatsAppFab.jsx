import { MessageCircle } from "lucide-react";
import { BUSINESS_INFO } from "../../content";

export default function WhatsAppFab() {
  return (
    <a
      href={`https://wa.me/${BUSINESS_INFO.whatsapp.replace(/[^0-9]/g, "")}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5a] shadow-brand flex items-center justify-center transition-transform hover:scale-105"
    >
      <MessageCircle className="h-7 w-7 text-white" />
    </a>
  );
}
