import { useEffect } from "react";
import { toast } from "sonner";
import { getCheckoutStatus } from "../../api";

// Mounted globally (in Layout). Detects ?session_id on return from Stripe
// Checkout and confirms payment status, on whichever route the user lands.
export default function StripeReturnHandler() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!sessionId) return;
    let attempts = 0;
    const clearParam = () => window.history.replaceState({}, "", window.location.pathname + "#booking");
    const poll = async () => {
      attempts += 1;
      try {
        const data = await getCheckoutStatus(sessionId);
        if (data.payment_status === "paid") {
          toast.success("Payment successful — your booking is confirmed!", { description: "A receipt is available in the booking section." });
          clearParam();
          return;
        }
        if (data.status === "expired") {
          toast.error("Payment session expired. Please try booking again.");
          clearParam();
          return;
        }
        if (attempts < 6) setTimeout(poll, 2000);
        else toast.message("Still processing. Check your email for confirmation.");
      } catch {
        toast.error("Could not verify payment status.");
      }
    };
    toast.message("Checking payment status...");
    poll();
    // Mount-once: intentionally runs a single time on load to detect Stripe's
    // ?session_id return. All referenced values are stable module imports or
    // locals defined inside the effect, so no dependencies are required.
  }, []);
  return null;
}
