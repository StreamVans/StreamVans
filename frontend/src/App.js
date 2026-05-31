import { useEffect } from "react";
import "./App.css";
import { toast } from "sonner";
import { Toaster } from "./components/ui/sonner";
import Header from "./components/Header";
import Hero from "./components/Hero";
import Services from "./components/Services";
import Coverage from "./components/Coverage";
import Availability from "./components/Availability";
import BookingForm from "./components/BookingForm";
import Policies from "./components/Policies";
import StaffPortal from "./components/StaffPortal";
import Contact from "./components/Contact";
import Footer from "./components/Footer";
import useReveal from "./hooks/useReveal";
import { getCheckoutStatus } from "./api";

function App() {
  useReveal([]);

  // Handle return from Stripe Checkout (?session_id=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!sessionId) return;

    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      try {
        const data = await getCheckoutStatus(sessionId);
        if (data.payment_status === "paid") {
          toast.success("Payment successful — your booking is confirmed!", {
            description: "A receipt is available to download in the booking section.",
          });
          window.history.replaceState({}, "", window.location.pathname + "#booking");
          return;
        }
        if (data.status === "expired") {
          toast.error("Payment session expired. Please try booking again.");
          window.history.replaceState({}, "", window.location.pathname + "#booking");
          return;
        }
        if (attempts < 6) {
          toast.message("Confirming your payment...");
          setTimeout(poll, 2000);
        } else {
          toast.message("Still processing. Check your email for confirmation.");
        }
      } catch (e) {
        toast.error("Could not verify payment status.");
      }
    };
    toast.message("Checking payment status...");
    poll();
  }, []);

  return (
    <div className="App bg-white">
      <Header />
      <main>
        <Hero />
        <Services />
        <Coverage />
        <Availability />
        <BookingForm />
        <Policies />
        <StaffPortal />
        <Contact />
      </main>
      <Footer />
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;
