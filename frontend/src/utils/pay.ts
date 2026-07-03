import * as WebBrowser from "expo-web-browser";
import { checkoutStatus } from "@/src/api/client";

export type PayResult = "paid" | "cancelled" | "pending";

/**
 * Opens a Stripe Checkout session in an in-app browser, then polls the backend
 * for the final payment status (mobile has no redirect callback, so we poll).
 */
export async function payWithStripe(session: { url: string; session_id: string }): Promise<PayResult> {
  await WebBrowser.openBrowserAsync(session.url, { dismissButtonStyle: "close" });
  for (let i = 0; i < 10; i++) {
    try {
      const st = await checkoutStatus(session.session_id);
      if (st.payment_status === "paid") return "paid";
      if (st.status === "expired") return "cancelled";
    } catch {
      /* ignore transient poll errors */
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return "pending";
}
