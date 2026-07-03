"""Stripe helpers for the StreamVans marketplace — REAL Stripe (merchant account).

One platform secret key is used for BOTH:
  * hosted Checkout Sessions (customer deposits + marketplace escrow), created on the
    platform account so funds land in the platform balance, and
  * Connect Express (driver onboarding + payouts + refunds).

Escrow model = separate charges & transfers: the customer pays the platform, funds are
held in the platform balance, then on job completion 95% is transferred to the driver's
connected account (via source_transaction=charge) and the platform keeps the 5% commission.
"""
import os
import logging
import stripe

logger = logging.getLogger(__name__)


def _resolve_key() -> str:
    # Prefer STRIPE_SECRET_KEY (the merchant's real key from .env). Fall back to
    # STRIPE_API_KEY (which the pod sets to the Emergent test sentinel).
    return os.environ.get("STRIPE_SECRET_KEY") or os.environ.get("STRIPE_API_KEY", "sk_test_emergent")


# Set at import; server startup also re-applies after load_dotenv to be safe.
stripe.api_key = _resolve_key()


def ensure_key() -> None:
    stripe.api_key = _resolve_key()


# ----------------------------- Checkout -----------------------------
def create_checkout_session(amount_gbp: float, description: str, success_url: str,
                            cancel_url: str, metadata: dict) -> dict:
    ensure_key()
    transfer_group = (metadata or {}).get("jobId") or (metadata or {}).get("bookingId") or ""
    session = stripe.checkout.Session.create(
        mode="payment",
        line_items=[{
            "price_data": {
                "currency": "gbp",
                "product_data": {"name": description[:250] or "StreamVans"},
                "unit_amount": int(round(amount_gbp * 100)),
            },
            "quantity": 1,
        }],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata or {},
        payment_intent_data={"transfer_group": transfer_group} if transfer_group else {},
    )
    return {"id": session.id, "url": session.url}


def get_checkout_status(session_id: str) -> dict:
    ensure_key()
    s = stripe.checkout.Session.retrieve(session_id, expand=["payment_intent"])
    pi = s.get("payment_intent")
    pi_id = pi.get("id") if isinstance(pi, dict) else pi
    charge_id = None
    if isinstance(pi, dict):
        charge_id = pi.get("latest_charge")
        if not charge_id:
            data = (pi.get("charges") or {}).get("data") or []
            if data:
                charge_id = data[0].get("id")
    return {
        "status": s.get("status"),                    # open | complete | expired
        "payment_status": s.get("payment_status"),    # paid | unpaid | no_payment_required
        "amount_total": (s.get("amount_total") or 0) / 100.0,
        "currency": s.get("currency") or "gbp",
        "payment_intent_id": pi_id,
        "charge_id": charge_id,
    }


# ----------------------------- Connect ------------------------------
def create_express_account(email: str, name: str = "") -> str:
    ensure_key()
    acct = stripe.Account.create(
        type="express",
        country="GB",
        email=email or None,
        business_type="individual",
        capabilities={"transfers": {"requested": True}},
        business_profile={
            "product_description": "Removals, delivery and transport services via the StreamVans marketplace",
        },
        metadata={"platform": "streamvans", "driverName": name or ""},
    )
    return acct.id


def create_account_link(account_id: str, refresh_url: str, return_url: str) -> str:
    ensure_key()
    link = stripe.AccountLink.create(
        account=account_id,
        refresh_url=refresh_url,
        return_url=return_url,
        type="account_onboarding",
    )
    return link.url


def create_login_link(account_id: str) -> str:
    ensure_key()
    link = stripe.Account.create_login_link(account_id)
    return link.url


def get_account_status(account_id: str) -> dict:
    ensure_key()
    acct = stripe.Account.retrieve(account_id)
    return {
        "payoutsEnabled": bool(acct.get("payouts_enabled")),
        "chargesEnabled": bool(acct.get("charges_enabled")),
        "detailsSubmitted": bool(acct.get("details_submitted")),
    }


def create_transfer(account_id: str, amount_gbp: float, job_id: str, source_transaction: str = None) -> str:
    ensure_key()
    kwargs = dict(
        amount=int(round(amount_gbp * 100)),
        currency="gbp",
        destination=account_id,
        transfer_group=job_id,
        metadata={"jobId": job_id, "platform": "streamvans"},
    )
    if source_transaction:
        # Ties the transfer to the specific escrow charge so funds are available immediately.
        kwargs["source_transaction"] = source_transaction
    tr = stripe.Transfer.create(**kwargs)
    return tr.id


def get_session_payment_intent(session_id: str):
    ensure_key()
    sess = stripe.checkout.Session.retrieve(session_id)
    return sess.get("payment_intent")


def refund_payment_intent(payment_intent_id: str) -> str:
    ensure_key()
    rf = stripe.Refund.create(payment_intent=payment_intent_id, reverse_transfer=True)
    return rf.id
