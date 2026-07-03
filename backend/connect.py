"""Stripe Connect (Express) helpers for driver onboarding, escrow payouts and refunds.

Uses the raw Stripe SDK because emergentintegrations only covers basic Checkout.
Model: separate charges & transfers — the customer pays the platform (escrow held in
the platform balance), then on job completion 95% is transferred to the driver's
connected account and the platform keeps the 5% commission.
"""
import os
import logging
import stripe

logger = logging.getLogger(__name__)
stripe.api_key = os.environ.get("STRIPE_API_KEY", "sk_test_emergent")


def create_express_account(email: str, name: str = "") -> str:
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
    link = stripe.AccountLink.create(
        account=account_id,
        refresh_url=refresh_url,
        return_url=return_url,
        type="account_onboarding",
    )
    return link.url


def create_login_link(account_id: str) -> str:
    link = stripe.Account.create_login_link(account_id)
    return link.url


def get_account_status(account_id: str) -> dict:
    acct = stripe.Account.retrieve(account_id)
    return {
        "payoutsEnabled": bool(acct.get("payouts_enabled")),
        "chargesEnabled": bool(acct.get("charges_enabled")),
        "detailsSubmitted": bool(acct.get("details_submitted")),
    }


def create_transfer(account_id: str, amount_gbp: float, job_id: str) -> str:
    tr = stripe.Transfer.create(
        amount=int(round(amount_gbp * 100)),
        currency="gbp",
        destination=account_id,
        metadata={"jobId": job_id, "platform": "streamvans"},
    )
    return tr.id


def get_session_payment_intent(session_id: str):
    sess = stripe.checkout.Session.retrieve(session_id)
    return sess.get("payment_intent")


def refund_payment_intent(payment_intent_id: str) -> str:
    rf = stripe.Refund.create(payment_intent=payment_intent_id)
    return rf.id
