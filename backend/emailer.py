"""StreamVans Ltd - SendGrid email confirmations.
Sends branded booking & payment confirmation emails. Never blocks/raises
to the caller - failures are logged only.
"""
import os
import logging
from typing import Any, Dict, List, Optional
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

logger = logging.getLogger(__name__)

# Read at call-time (not import-time) so config is independent of import order
# vs. load_dotenv() in server.py.
def _cfg(key: str, default: str = "") -> str:
    return os.environ.get(key, default)


NAVY = "#002C66"
BRAND = "#075AA5"
BRIGHT = "#0277D6"
SKY = "#EAF7FF"


def _gbp(n: Any) -> str:
    try:
        return "\u00a3{:,.2f}".format(float(n))
    except (TypeError, ValueError):
        return "\u00a30.00"


def _rows(breakdown: Optional[List[Dict[str, Any]]]) -> str:
    out = []
    for x in breakdown or []:
        out.append(
            f"<tr><td style='padding:6px 0;color:#475569;font-size:14px'>{x.get('label','')}</td>"
            f"<td style='padding:6px 0;text-align:right;color:#12213A;font-size:14px'>{_gbp(x.get('amount'))}</td></tr>"
        )
    return "".join(out)


def _send(to_email: str, subject: str, html: str) -> bool:
    sendgrid_api_key = _cfg("SENDGRID_API_KEY")
    from_email = _cfg("FROM_EMAIL", "info@streamvans.com")
    from_name = _cfg("FROM_NAME", "StreamVans Ltd")
    if not sendgrid_api_key:
        logger.warning("SENDGRID_API_KEY not set - skipping email to %s", to_email)
        return False
    try:
        message = Mail(
            from_email=(from_email, from_name),
            to_emails=to_email,
            subject=subject,
            html_content=html,
        )
        sg = SendGridAPIClient(sendgrid_api_key)
        sg.client.timeout = 10  # seconds - never let a hanging call pile up
        resp = sg.send(message)
        ok = resp.status_code in (200, 201, 202)
        if not ok:
            logger.warning("SendGrid non-2xx (%s) for %s - email skipped (non-blocking)", resp.status_code, to_email)
        return ok
    except Exception as e:  # noqa: BLE001
        # Non-blocking by design: a failed/unverified sender or network issue
        # must never break booking/payment flows or crash the worker.
        logger.warning("SendGrid email skipped for %s (non-blocking): %s", to_email, e)
        return False


def _deposit_block(b: Dict[str, Any]) -> str:
    """Shown only when a partial (deposit) payment leaves a balance outstanding."""
    try:
        balance = float(b.get("balanceDue") or 0)
    except (TypeError, ValueError):
        balance = 0.0
    if balance <= 0.009:
        return ""
    return (
        f"<table width='100%' style='margin-top:10px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px'>"
        f"<tr><td style='padding:12px 16px 4px;color:#9a3412;font-size:13px'>Deposit paid now</td>"
        f"<td style='padding:12px 16px 4px;text-align:right;color:#166534;font-weight:800;font-size:16px'>{_gbp(b.get('amountPaid'))}</td></tr>"
        f"<tr><td style='padding:0 16px 12px;color:#9a3412;font-size:13px'>Balance due on-site / on completion</td>"
        f"<td style='padding:0 16px 12px;text-align:right;color:#9a3412;font-weight:800;font-size:16px'>{_gbp(balance)}</td></tr>"
        f"</table>"
    )


def _bank_block(b: Dict[str, Any]) -> str:
    if b.get("paymentChoice") != "Bank transfer":
        return ""
    return (
        f"<div style='background:{SKY};border-radius:10px;padding:14px 16px;margin-top:16px;font-size:13px;color:#12213A'>"
        f"<strong style='color:{BRAND}'>Bank Transfer Details</strong><br/>"
        f"Account Name: StreamVans Ltd<br/>Sort Code: 04-06-05<br/>Account Number: 30391919<br/>"
        f"Reference: {b.get('id')}</div>"
    )


def _shell(title: str, intro: str, booking: Dict[str, Any], status_badge: str) -> str:
    b = booking
    bank_block = _bank_block(b)
    return f"""\
<!DOCTYPE html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(18,33,58,0.12)">
  <tr><td style="background:linear-gradient(135deg,{NAVY},{BRIGHT});padding:28px 32px">
    <div style="color:#fff;font-size:22px;font-weight:800">StreamVans <span style="color:{SKY}">Ltd</span></div>
    <div style="color:#cfe8ff;font-size:12px;margin-top:2px">Removals &amp; Logistics | Vehicle Rental</div>
  </td></tr>
  <tr><td style="padding:32px">
    <h1 style="margin:0 0 6px;color:{NAVY};font-size:20px">{title}</h1>
    <p style="margin:0 0 18px;color:#475569;font-size:14px;line-height:1.6">{intro}</p>
    {status_badge}
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;border-collapse:collapse">
      <tr><td style="padding:6px 0;color:#94a3b8;font-size:12px;text-transform:uppercase">Booking ID</td>
          <td style="padding:6px 0;text-align:right;color:{BRAND};font-weight:700;font-size:14px">{b.get('id')}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;font-size:14px">Service</td>
          <td style="padding:6px 0;text-align:right;color:#12213A;font-size:14px">{b.get('package')}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;font-size:14px">Date &amp; Slot</td>
          <td style="padding:6px 0;text-align:right;color:#12213A;font-size:14px">{b.get('date')} &bull; {b.get('slot')}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;font-size:14px">Pickup</td>
          <td style="padding:6px 0;text-align:right;color:#12213A;font-size:14px">{b.get('pickup') or '-'}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;font-size:14px">Drop-off</td>
          <td style="padding:6px 0;text-align:right;color:#12213A;font-size:14px">{b.get('dropoff') or '-'}</td></tr>
    </table>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0"/>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
      {_rows(b.get('breakdown'))}
      <tr><td style="padding:6px 0;color:#475569;font-size:14px">Subtotal excl. VAT</td>
          <td style="padding:6px 0;text-align:right;color:#12213A;font-size:14px">{_gbp(b.get('subtotal'))}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;font-size:14px">VAT @ 20%</td>
          <td style="padding:6px 0;text-align:right;color:#12213A;font-size:14px">{_gbp(b.get('vat'))}</td></tr>
    </table>
    <table width="100%" style="margin-top:10px;background:{SKY};border-radius:10px"><tr>
      <td style="padding:14px 16px;color:{NAVY};font-weight:700;font-size:15px">Total to Pay</td>
      <td style="padding:14px 16px;text-align:right;color:{BRAND};font-weight:800;font-size:20px">{_gbp(b.get('total'))}</td>
    </tr></table>
    {_deposit_block(b)}
    {bank_block}
    <p style="margin:22px 0 0;color:#94a3b8;font-size:12px;line-height:1.6">
      StreamVans Ltd &bull; Dundee &bull; Scotland &bull; UK-wide Service<br/>
      01382 699 500 &bull; info@streamvans.com &bull; www.streamvans.com
    </p>
  </td></tr>
</table>
</td></tr></table></body></html>"""


def send_booking_confirmation(booking: Dict[str, Any]) -> bool:
    badge = (
        f"<span style='display:inline-block;background:#fef3c7;color:#92400e;font-size:12px;"
        f"font-weight:700;padding:6px 12px;border-radius:999px'>Status: {booking.get('status')}</span>"
    )
    html = _shell(
        f"Thank you, {booking.get('customerName','')}!",
        "We've received your booking. Details are below. If you chose to pay online, "
        "complete payment to confirm your slot.",
        booking, badge,
    )
    return _send(booking.get("email"), f"StreamVans Booking {booking.get('id')} received", html)


def send_payment_confirmation(booking: Dict[str, Any]) -> bool:
    try:
        balance = float(booking.get("balanceDue") or 0)
    except (TypeError, ValueError):
        balance = 0.0
    is_deposit = booking.get("paymentStatus") == "deposit_paid" or balance > 0.009
    if is_deposit:
        badge = (
            "<span style='display:inline-block;background:#ffedd5;color:#9a3412;font-size:12px;"
            "font-weight:700;padding:6px 12px;border-radius:999px'>Deposit received &bull; Booking held</span>"
        )
        html = _shell(
            "Deposit received \u2014 your booking is held!",
            "Thank you \u2014 your deposit has been received and your booking is confirmed. "
            "The remaining balance is payable on-site or on completion. Our team will be in touch ahead of your service date.",
            booking, badge,
        )
        return _send(booking.get("email"), f"StreamVans Booking {booking.get('id')} \u2014 deposit received", html)

    badge = (
        "<span style='display:inline-block;background:#dcfce7;color:#166534;font-size:12px;"
        "font-weight:700;padding:6px 12px;border-radius:999px'>Payment received &bull; Confirmed</span>"
    )
    html = _shell(
        "Payment received \u2014 you're all booked!",
        "Your payment was successful and your booking is now confirmed. "
        "Our team will be in touch ahead of your service date.",
        booking, badge,
    )
    return _send(booking.get("email"), f"StreamVans Booking {booking.get('id')} confirmed & paid", html)


# --- Admin notifications (sent to the business for every booking state) ---
ADMIN_EVENTS = {
    "started": ("Booking Started (Incomplete)", "#fef3c7", "#92400e",
                "A customer started a booking but has not completed checkout yet. Follow up to recover the sale."),
    "created": ("New Booking Received", "#dbeafe", "#1e40af",
                "A new booking has just been created on the website."),
    "confirmed": ("Booking Confirmed", "#dcfce7", "#166534",
                  "A booking has been confirmed."),
    "cancelled": ("Booking Cancelled", "#fee2e2", "#991b1b",
                  "A booking has been cancelled."),
    "payment_success": ("Payment Successful", "#dcfce7", "#166534",
                        "A payment was received successfully and the booking is confirmed."),
    "payment_failed": ("Payment Failed / Abandoned", "#fee2e2", "#991b1b",
                       "An online payment attempt failed, expired or was abandoned at checkout."),
}


def _admin_row(label: str, value: Any) -> str:
    return (f"<tr><td style='padding:5px 0;color:#64748b;font-size:13px;width:150px;vertical-align:top'>{label}</td>"
            f"<td style='padding:5px 0;color:#12213A;font-size:13px'><strong>{value if (value not in (None, '')) else '-'}</strong></td></tr>")


def _admin_breakdown_rows(b: Dict[str, Any]) -> str:
    return "".join(
        f"<tr><td style='padding:4px 0;color:#64748b;font-size:13px'>{x.get('label','')}</td>"
        f"<td style='padding:4px 0;text-align:right;color:#12213A;font-size:13px'>{_gbp(x.get('amount'))}</td></tr>"
        for x in (b.get("breakdown") or [])
    )


def _admin_detail_rows(b: Dict[str, Any]) -> str:
    return "".join([
        _admin_row("Booking Ref", b.get("id")),
        _admin_row("Status", b.get("status")),
        _admin_row("Payment", f"{b.get('paymentChoice','-')} &bull; {b.get('paymentStatus','unpaid')}"),
        _admin_row("Customer", b.get("customerName")),
        _admin_row("Email", b.get("email")),
        _admin_row("Phone", b.get("phone")),
        _admin_row("Service", f"{b.get('category','')} &mdash; {b.get('package','')}"),
        _admin_row("Date &amp; Slot", f"{b.get('date','')} &bull; {b.get('slot','')}"),
        _admin_row("Pickup", b.get("pickup")),
        _admin_row("Drop-off", b.get("dropoff")),
        _admin_row("Notes", b.get("notes")),
        _admin_row("Created by", b.get("createdBy")),
    ])


def _admin_html(title: str, badge: str, intro: str, b: Dict[str, Any]) -> str:
    return f"""\
<!DOCTYPE html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(18,33,58,0.12)">
  <tr><td style="background:linear-gradient(135deg,{NAVY},{BRIGHT});padding:24px 32px">
    <div style="color:#fff;font-size:20px;font-weight:800">StreamVans <span style="color:{SKY}">Ltd</span> &middot; Admin Alert</div>
  </td></tr>
  <tr><td style="padding:28px 32px">
    {badge}
    <h1 style="margin:14px 0 6px;color:{NAVY};font-size:19px">{title}</h1>
    <p style="margin:0 0 18px;color:#475569;font-size:14px;line-height:1.6">{intro}</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">{_admin_detail_rows(b)}</table>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0"/>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">{_admin_breakdown_rows(b)}
      <tr><td style="padding:5px 0;color:#475569;font-size:13px">Subtotal excl. VAT</td>
          <td style="padding:5px 0;text-align:right;color:#12213A;font-size:13px">{_gbp(b.get('subtotal'))}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;font-size:13px">VAT @ 20%</td>
          <td style="padding:5px 0;text-align:right;color:#12213A;font-size:13px">{_gbp(b.get('vat'))}</td></tr>
    </table>
    <table width="100%" style="margin-top:10px;background:{SKY};border-radius:10px"><tr>
      <td style="padding:12px 16px;color:{NAVY};font-weight:700;font-size:14px">Total</td>
      <td style="padding:12px 16px;text-align:right;color:{BRAND};font-weight:800;font-size:18px">{_gbp(b.get('total'))}</td>
    </tr></table>
    {_deposit_block(b)}
    <p style="margin:20px 0 0;color:#94a3b8;font-size:12px">Reference: {b.get('id')} &bull; Sent automatically by the StreamVans website.</p>
  </td></tr>
</table></td></tr></table></body></html>"""


def send_admin_notification(booking: Dict[str, Any], event: str) -> bool:
    """Notify the business (ADMIN_EMAIL) for every booking lifecycle event."""
    cfg = ADMIN_EVENTS.get(event)
    if not cfg:
        return False
    title, bg, color, intro = cfg
    b = booking or {}
    badge = (f"<span style='display:inline-block;background:{bg};color:{color};font-size:12px;"
             f"font-weight:700;padding:6px 12px;border-radius:999px'>{title}</span>")
    subject = f"[StreamVans Admin] {title} \u2014 {b.get('id','')} ({b.get('customerName','') or 'Customer'})"
    return _send(_cfg("ADMIN_EMAIL", "info@streamvans.com"), subject, _admin_html(title, badge, intro, b))


def _quote_row(label: str, value: Any) -> str:
    return (f"<tr><td style='padding:6px 0;color:#475569;font-size:14px;width:160px'>{label}</td>"
            f"<td style='padding:6px 0;color:#12213A;font-size:14px'><strong>{value or '-'}</strong></td></tr>")


def send_quote_request(q: Dict[str, Any], to_business: bool = True) -> bool:
    """Send the quote request: notify the business and/or acknowledge the customer."""
    rows = "".join([
        _quote_row("Name", q.get("name")),
        _quote_row("Email", q.get("email")),
        _quote_row("Phone", q.get("phone")),
        _quote_row("Service", q.get("serviceType")),
        _quote_row("Pickup", q.get("pickupPostcode")),
        _quote_row("Delivery", q.get("deliveryPostcode")),
        _quote_row("Preferred date", q.get("date")),
        _quote_row("Description", q.get("description")),
    ])
    body = (
        f"<!DOCTYPE html><html><body style='margin:0;background:#f1f5f9;font-family:Arial,sans-serif'>"
        f"<table width='100%' cellpadding='0' cellspacing='0' style='padding:24px 0'><tr><td align='center'>"
        f"<table width='600' cellpadding='0' cellspacing='0' style='background:#fff;border-radius:16px;overflow:hidden'>"
        f"<tr><td style='background:linear-gradient(135deg,{NAVY},{BRIGHT});padding:24px 32px'>"
        f"<div style='color:#fff;font-size:22px;font-weight:800'>StreamVans <span style='color:{SKY}'>Ltd</span></div></td></tr>"
        f"<tr><td style='padding:28px 32px'><h1 style='margin:0 0 12px;color:{NAVY};font-size:20px'>{{title}}</h1>"
        f"<p style='color:#475569;font-size:14px'>{{intro}}</p>"
        f"<table width='100%' cellpadding='0' cellspacing='0' style='margin-top:8px'>{rows}</table>"
        f"<p style='margin-top:22px;color:#94a3b8;font-size:12px'>StreamVans Ltd &bull; 01382 699 500 &bull; info@streamvans.com</p>"
        f"</td></tr></table></td></tr></table></body></html>"
    )
    if to_business:
        html = body.replace("{title}", "New Quote Request").replace(
            "{intro}", "A new quote request was submitted via the website:")
        _send(_cfg("FROM_EMAIL", "info@streamvans.com"), f"New Quote Request \u2014 {q.get('serviceType')} ({q.get('name')})", html)
    # acknowledgement to the customer
    if q.get("email"):
        ack = body.replace("{title}", f"Thanks, {q.get('name','').split(' ')[0] or 'there'}!").replace(
            "{intro}", "We've received your quote request and will email you a tailored price shortly. Here's what you sent us:")
        _send(q.get("email"), "We've received your StreamVans quote request", ack)
    return True



# ===================== MARKETPLACE (Job board) emails =====================
def _mkt_button(url: str, label: str) -> str:
    return (f"<a href='{url}' style='display:inline-block;margin-top:18px;background:{BRAND};color:#fff;"
            f"text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px'>{label}</a>")


def _mkt_shell(title: str, intro: str, body_rows: str, button: str = "", badge: str = "") -> str:
    return f"""\
<!DOCTYPE html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(18,33,58,0.12)">
  <tr><td style="background:linear-gradient(135deg,{NAVY},{BRIGHT});padding:26px 32px">
    <div style="color:#fff;font-size:21px;font-weight:800">StreamVans <span style="color:{SKY}">Ltd</span></div>
    <div style="color:#cfe8ff;font-size:12px;margin-top:2px">Job Marketplace</div>
  </td></tr>
  <tr><td style="padding:30px 32px">
    {badge}
    <h1 style="margin:8px 0 6px;color:{NAVY};font-size:20px">{title}</h1>
    <p style="margin:0 0 14px;color:#475569;font-size:14px;line-height:1.6">{intro}</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">{body_rows}</table>
    {button}
    <p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.6">
      StreamVans Ltd &bull; Dundee &bull; Scotland &bull; UK-wide<br/>01382 699 500 &bull; info@streamvans.com</p>
  </td></tr>
</table></td></tr></table></body></html>"""


def _mkt_row(label: str, value: Any) -> str:
    return (f"<tr><td style='padding:5px 0;color:#64748b;font-size:13px;width:150px;vertical-align:top'>{label}</td>"
            f"<td style='padding:5px 0;color:#12213A;font-size:13px'><strong>{value if value not in (None,'') else '-'}</strong></td></tr>")


def _job_rows(job: Dict[str, Any]) -> str:
    return "".join([
        _mkt_row("Job Ref", job.get("id")),
        _mkt_row("Type", job.get("jobType")),
        _mkt_row("From", job.get("pickupArea") or job.get("pickupFull")),
        _mkt_row("To", job.get("deliveryArea") or job.get("deliveryFull")),
        _mkt_row("Date", f"{job.get('date','') or 'Flexible'} {job.get('timePreference','')}".strip()),
    ])


def send_job_posted(job: Dict[str, Any], manage_url: str) -> bool:
    rows = _job_rows(job)
    html = _mkt_shell(
        f"Your job is live, {job.get('customerName','').split(' ')[0] or 'there'}!",
        "Verified StreamVans drivers can now submit bids on your job. We'll email you each time a new bid arrives. "
        "Use the link below to review bids and book your driver — your contact details stay private until you pay.",
        rows, _mkt_button(manage_url, "View bids & manage job"))
    return _send(job.get("customerEmail"), f"Your StreamVans job {job.get('id')} is live", html)


def send_new_bid(job: Dict[str, Any], manage_url: str, driver: Dict[str, Any], amount: float) -> bool:
    badge = (f"<span style='display:inline-block;background:#dbeafe;color:#1e40af;font-size:12px;"
             f"font-weight:700;padding:6px 12px;border-radius:999px'>New bid: {_gbp(amount)}</span>")
    rows = "".join([
        _mkt_row("Bid amount", _gbp(amount)),
        _mkt_row("Driver", f"{driver.get('name','')} &bull; {driver.get('badge','')} &bull; ⭐ {driver.get('rating',0)}"),
        _mkt_row("Vehicle", driver.get("vehicleType")),
        _mkt_row("Job", f"{job.get('id')} — {job.get('jobType')}"),
    ])
    html = _mkt_shell("You've received a new bid!",
                      "A verified driver has bid on your job. Review all bids and book your preferred driver below.",
                      rows, _mkt_button(manage_url, "Compare bids & book"), badge)
    return _send(job.get("customerEmail"), f"New bid on your StreamVans job {job.get('id')}", html)


def send_job_confirmed_customer(job: Dict[str, Any], manage_url: str, driver: Dict[str, Any]) -> bool:
    badge = ("<span style='display:inline-block;background:#dcfce7;color:#166534;font-size:12px;"
             "font-weight:700;padding:6px 12px;border-radius:999px'>Driver booked &bull; Payment held in escrow</span>")
    rows = "".join([
        _mkt_row("Driver", f"{driver.get('name','')} &bull; {driver.get('badge','')}"),
        _mkt_row("Amount paid", _gbp(job.get("acceptedAmount"))),
        _job_rows(job),
        _mkt_row("Full pickup", job.get("pickupFull")),
        _mkt_row("Full delivery", job.get("deliveryFull")),
    ])
    html = _mkt_shell("Your driver is booked!",
                      "Your payment is held securely by StreamVans and released to your driver once the job is "
                      "completed. You can now see your driver's contact details and track the job below.",
                      rows, _mkt_button(manage_url, "Track your job"), badge)
    return _send(job.get("customerEmail"), f"Driver booked for your StreamVans job {job.get('id')}", html)


def send_bid_won_driver(driver: Dict[str, Any], job: Dict[str, Any]) -> bool:
    badge = ("<span style='display:inline-block;background:#dcfce7;color:#166534;font-size:12px;"
             "font-weight:700;padding:6px 12px;border-radius:999px'>You won this job!</span>")
    rows = "".join([
        _mkt_row("Job Ref", job.get("id")),
        _mkt_row("Type", job.get("jobType")),
        _mkt_row("Your earnings", _gbp(job.get("driverEarnings"))),
        _mkt_row("Pickup", job.get("pickupFull")),
        _mkt_row("Delivery", job.get("deliveryFull")),
        _mkt_row("Customer", job.get("customerName")),
        _mkt_row("Customer phone", job.get("customerPhone")),
        _mkt_row("Date", f"{job.get('date','') or 'Flexible'} {job.get('timePreference','')}".strip()),
    ])
    html = _mkt_shell("Congratulations — you've won a job!",
                      "The customer has booked you and paid into StreamVans escrow. Their full address and contact "
                      "details are below. Log in to your driver dashboard to update the job status as you progress. "
                      "Your earnings (bid minus 5% commission) are released after the customer confirms completion.",
                      rows, "", badge)
    return _send(driver.get("email"), f"You won StreamVans job {job.get('id')}", html)


_STATUS_LABELS = {"en_route": "Driver en route", "loading": "Loading in progress", "delivered": "Delivered"}


def send_job_status_update(job: Dict[str, Any], manage_url: str, status: str) -> bool:
    label = _STATUS_LABELS.get(status, status)
    rows = _mkt_row("Job Ref", job.get("id")) + _mkt_row("New status", label)
    extra = ""
    if status == "delivered":
        extra = _mkt_button(manage_url, "Confirm completion & leave a review")
    html = _mkt_shell(f"Job update: {label}",
                      "Your StreamVans job status has been updated by your driver." +
                      (" Once everything's complete, please confirm completion so we can release payment and you can leave a review."
                       if status == "delivered" else ""),
                      rows, extra)
    return _send(job.get("customerEmail"), f"StreamVans job {job.get('id')} — {label}", html)


def send_payout_due_admin(job: Dict[str, Any], driver: Dict[str, Any]) -> bool:
    badge = ("<span style='display:inline-block;background:#fef3c7;color:#92400e;font-size:12px;"
             "font-weight:700;padding:6px 12px;border-radius:999px'>Payout due</span>")
    rows = "".join([
        _mkt_row("Job Ref", job.get("id")),
        _mkt_row("Driver", driver.get("name")),
        _mkt_row("Total paid (escrow)", _gbp(job.get("acceptedAmount"))),
        _mkt_row("Commission (5%)", _gbp(job.get("commission"))),
        _mkt_row("Driver payout due", _gbp(job.get("driverEarnings"))),
    ])
    html = _mkt_shell("A job is complete — payout due",
                      "The customer confirmed completion. Release the driver's payout from the escrow balance via the staff portal.",
                      rows, "", badge)
    return _send(_cfg("ADMIN_EMAIL", "info@streamvans.com"), f"[StreamVans Admin] Payout due — {job.get('id')}", html)


def send_job_cancelled_driver(driver: Dict[str, Any], job: Dict[str, Any]) -> bool:
    badge = ("<span style='display:inline-block;background:#fee2e2;color:#991b1b;font-size:12px;"
             "font-weight:700;padding:6px 12px;border-radius:999px'>Job cancelled</span>")
    rows = "".join([
        _mkt_row("Job Ref", job.get("id")),
        _mkt_row("Type", job.get("jobType")),
        _mkt_row("Route", f"{job.get('pickupArea') or job.get('pickupFull')} → {job.get('deliveryArea') or job.get('deliveryFull')}"),
    ])
    html = _mkt_shell("A booked job has been cancelled",
                      "The customer has cancelled this job. You are no longer expected to carry it out. "
                      "Any payment held in escrow will be refunded to the customer — you will not be charged or paid for this job.",
                      rows, "", badge)
    return _send(driver.get("email"), f"StreamVans job {job.get('id')} cancelled", html)



def send_customer_access_link(email: str, link: str) -> bool:
    rows = _mkt_row("Account", email)
    html = _mkt_shell("Your StreamVans dashboard link",
                      "Use the secure button below to view all your jobs and bookings, track active moves and "
                      "download invoices. This link is private to you — please don't share it.",
                      rows, _mkt_button(link, "Open my dashboard"))
    return _send(email, "Your StreamVans dashboard access link", html)


def send_dispute_admin(job: Dict[str, Any], by: str, reason: str) -> bool:
    badge = ("<span style='display:inline-block;background:#fee2e2;color:#991b1b;font-size:12px;"
             "font-weight:700;padding:6px 12px;border-radius:999px'>Dispute raised</span>")
    rows = "".join([
        _mkt_row("Job Ref", job.get("id")),
        _mkt_row("Raised by", by.title()),
        _mkt_row("Customer", job.get("customerName")),
        _mkt_row("Amount", _gbp(job.get("acceptedAmount"))),
        _mkt_row("Reason", reason),
    ])
    html = _mkt_shell("A dispute has been raised",
                      "A customer or driver has raised a dispute on a booked job. Review it in the staff portal and resolve.",
                      rows, "", badge)
    return _send(_cfg("ADMIN_EMAIL", "info@streamvans.com"), f"[StreamVans Admin] Dispute — {job.get('id')}", html)


def send_booking_reminder(booking: Dict[str, Any]) -> bool:
    """Day-before reminder for a confirmed website/app booking."""
    badge = (
        "<span style='display:inline-block;background:#dbeafe;color:#1d4ed8;font-size:12px;"
        "font-weight:700;padding:6px 12px;border-radius:999px'>Reminder: tomorrow</span>"
    )
    html = _shell(
        f"See you tomorrow, {booking.get('customerName','')}!",
        "A friendly reminder that your StreamVans booking is scheduled for tomorrow. "
        "Details are below — if anything has changed, call us on 01382 699 500 and we'll sort it.",
        booking, badge,
    )
    return _send(booking.get("email"), f"Reminder: StreamVans booking {booking.get('id')} is tomorrow", html)


def send_job_reminder(job: Dict[str, Any], manage_url: str) -> bool:
    """Day-before reminder for a paid marketplace job with a booked driver."""
    rows = _job_rows(job)
    html = _mkt_shell(
        "Your move is tomorrow",
        "A friendly reminder that your booked StreamVans job is scheduled for tomorrow. "
        "Your driver's contact details are on your job page if you need to coordinate.",
        rows, _mkt_button(manage_url, "View job & driver details"))
    return _send(job.get("customerEmail"), f"Reminder: StreamVans job {job.get('id')} is tomorrow", html)

