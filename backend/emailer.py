"""StreamVans Ltd - SendGrid email confirmations.
Sends branded booking & payment confirmation emails. Never blocks/raises
to the caller - failures are logged only.
"""
import os
import logging
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

logger = logging.getLogger(__name__)

SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "")
FROM_EMAIL = os.environ.get("FROM_EMAIL", "info@streamvans.com")
FROM_NAME = os.environ.get("FROM_NAME", "StreamVans Ltd")

NAVY = "#002C66"
BRAND = "#075AA5"
BRIGHT = "#0277D6"
SKY = "#EAF7FF"


def _gbp(n):
    try:
        return "\u00a3{:,.2f}".format(float(n))
    except (TypeError, ValueError):
        return "\u00a30.00"


def _rows(breakdown):
    out = []
    for x in breakdown or []:
        out.append(
            f"<tr><td style='padding:6px 0;color:#475569;font-size:14px'>{x.get('label','')}</td>"
            f"<td style='padding:6px 0;text-align:right;color:#12213A;font-size:14px'>{_gbp(x.get('amount'))}</td></tr>"
        )
    return "".join(out)


def _send(to_email, subject, html):
    if not SENDGRID_API_KEY:
        logger.warning("SENDGRID_API_KEY not set - skipping email to %s", to_email)
        return False
    try:
        message = Mail(
            from_email=(FROM_EMAIL, FROM_NAME),
            to_emails=to_email,
            subject=subject,
            html_content=html,
        )
        sg = SendGridAPIClient(SENDGRID_API_KEY)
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


def _shell(title, intro, booking, status_badge):
    b = booking
    pay_method = b.get("paymentChoice", "")
    bank_block = ""
    if pay_method == "Bank transfer":
        bank_block = (
            f"<div style='background:{SKY};border-radius:10px;padding:14px 16px;margin-top:16px;font-size:13px;color:#12213A'>"
            f"<strong style='color:{BRAND}'>Bank Transfer Details</strong><br/>"
            f"Account Name: StreamVans Ltd<br/>Sort Code: 04-06-05<br/>Account Number: 30391919<br/>"
            f"Reference: {b.get('id')}</div>"
        )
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
    {bank_block}
    <p style="margin:22px 0 0;color:#94a3b8;font-size:12px;line-height:1.6">
      StreamVans Ltd &bull; Dundee &bull; Scotland &bull; UK-wide Service<br/>
      01382 699 500 &bull; info@streamvans.com &bull; www.streamvans.com
    </p>
  </td></tr>
</table>
</td></tr></table></body></html>"""


def send_booking_confirmation(booking):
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


def send_payment_confirmation(booking):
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


def _quote_row(label, value):
    return (f"<tr><td style='padding:6px 0;color:#475569;font-size:14px;width:160px'>{label}</td>"
            f"<td style='padding:6px 0;color:#12213A;font-size:14px'><strong>{value or '-'}</strong></td></tr>")


def send_quote_request(q, to_business=True):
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
        _send(FROM_EMAIL, f"New Quote Request \u2014 {q.get('serviceType')} ({q.get('name')})", html)
    # acknowledgement to the customer
    if q.get("email"):
        ack = body.replace("{title}", f"Thanks, {q.get('name','').split(' ')[0] or 'there'}!").replace(
            "{intro}", "We've received your quote request and will email you a tailored price shortly. Here's what you sent us:")
        _send(q.get("email"), "We've received your StreamVans quote request", ack)
    return True
