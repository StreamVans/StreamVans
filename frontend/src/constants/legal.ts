// Legal content copied verbatim from streamvans.com/legal/* (source of truth).
export type LegalSection = { heading: string; body: string };
export type LegalDoc = { slug: string; title: string; updated: string; sections: LegalSection[] };

export const LEGAL: LegalDoc[] = [
  {
    slug: "terms",
    title: "Terms & Conditions",
    updated: "StreamVans Ltd — last updated June 2026",
    sections: [
      {
        heading: "Bookings",
        body: "All bookings are subject to availability, accurate customer information, payment confirmation, access conditions, parking availability and service suitability.",
      },
      {
        heading: "Refusal & rescheduling",
        body: "StreamVans Ltd may refuse or reschedule jobs where safety, legality, vehicle capacity or access conditions are unsuitable.",
      },
      {
        heading: "Services",
        body: "StreamVans provides Home & Office Removals, Single-Item Delivery and Business Deliveries & Parcel Rounds. Vehicle rental and vehicle transportation are no longer offered.",
      },
      {
        heading: "Insurance",
        body: "Goods in Transit cover up to £20,000 (removals), Cargo cover up to £15,000 per load (logistics), Public Liability £5 million and Employers' Liability £10 million are included where stated.",
      },
      {
        heading: "Marketplace quotes",
        body: "When you accept a driver's quote you pay securely by card and the funds are held until the job is completed with proof of delivery. Driver payouts are released after StreamVans reviews completion.",
      },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    updated: "StreamVans Ltd — last updated June 2026",
    sections: [
      {
        heading: "What we collect",
        body: "StreamVans Ltd collects your contact details, booking information, payment status, job notes and agreement records to manage bookings, safety, payment, customer service and legal obligations.",
      },
      {
        heading: "How we use it",
        body: "We use your data only to provide and improve our services, process payments, communicate about your booking and meet legal requirements.",
      },
      {
        heading: "Sharing",
        body: "Data is stored securely and only shared with drivers, payment providers (e.g. Stripe), insurers or legal authorities where strictly necessary.",
      },
      {
        heading: "Your rights",
        body: "You can request access to, correction of, or deletion of your personal data by contacting info@streamvans.com.",
      },
    ],
  },
  {
    slug: "refund-policy",
    title: "Refund Policy",
    updated: "StreamVans Ltd — last updated June 2026",
    sections: [
      {
        heading: "Eligibility",
        body: "Refunds are considered where a job is cancelled before completion, a service is not delivered as agreed, or a duplicate or incorrect payment is taken.",
      },
      {
        heading: "Marketplace escrow",
        body: "For marketplace jobs, customer funds are held securely until completion. If a job is cancelled before the driver completes it, the held amount (less any non-refundable processing fees) is returned.",
      },
      {
        heading: "Processing time",
        body: "Approved refunds are returned to the original payment method, typically within 5–10 business days depending on your bank or card provider.",
      },
      {
        heading: "How to request",
        body: "Email info@streamvans.com with your booking or job reference and reason. Our team will review and respond promptly.",
      },
    ],
  },
  {
    slug: "cancellation",
    title: "Cancellation Policy",
    updated: "StreamVans Ltd — last updated June 2026",
    sections: [
      {
        heading: "Notice",
        body: "Please give as much notice as possible. Free date changes are subject to availability.",
      },
      {
        heading: "Charges",
        body: "Cancellation charges may apply within 48 hours of the booking. No-show or incorrect details may be chargeable.",
      },
      {
        heading: "Refunds",
        body: "Deposit and refund rules are confirmed at the time of booking. Contact info@streamvans.com to discuss any cancellation.",
      },
    ],
  },
  {
    slug: "cookies",
    title: "Cookie Policy",
    updated: "StreamVans Ltd — last updated June 2026",
    sections: [
      {
        heading: "Use of cookies",
        body: "Our website uses essential cookies to function correctly and may use analytics cookies to understand how visitors use the site so we can improve it.",
      },
      {
        heading: "Managing cookies",
        body: "You can control or delete cookies through your browser settings. Disabling essential cookies may affect site functionality.",
      },
    ],
  },
  {
    slug: "driver-terms",
    title: "Driver & Partner Terms",
    updated: "StreamVans Ltd — last updated June 2026",
    sections: [
      {
        heading: "Verification",
        body: "Drivers and transport partners must provide valid identity, licence, insurance and vehicle documents. StreamVans verifies these before allowing bidding on jobs.",
      },
      {
        heading: "Conduct",
        body: "Partners must complete accepted jobs professionally, on time and with appropriate insurance and care for customer goods.",
      },
      {
        heading: "Commission & payouts",
        body: "StreamVans charges a 5% commission on completed jobs. Driver earnings (95%) are released after successful completion and customer confirmation.",
      },
      {
        heading: "Suspension",
        body: "Accounts may be suspended for fraud, repeated cancellations, unsafe practices, or failure to maintain valid documents and insurance.",
      },
    ],
  },
];

export const getLegal = (slug: string) => LEGAL.find((l) => l.slug === slug);
