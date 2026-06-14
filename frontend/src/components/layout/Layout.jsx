import { Outlet } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import ScrollToTop from "../ScrollToTop";
import WhatsAppFab from "../common/WhatsAppFab";
import StripeReturnHandler from "../common/StripeReturnHandler";
import StickyMobileCTA from "./StickyMobileCTA";

export default function Layout() {
  return (
    <div className="bg-white min-h-screen flex flex-col">
      <ScrollToTop />
      <StripeReturnHandler />
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <WhatsAppFab />
      <StickyMobileCTA />
    </div>
  );
}
