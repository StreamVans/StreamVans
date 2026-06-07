import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import Availability from "../components/Availability";
import BookingForm from "../components/BookingForm";

export default function BookPage() {
  useSeo("Book Online — Removals, Van Hire & Transport | StreamVans Ltd", "Book removals, van hire, logistics or vehicle transport online with StreamVans Ltd. Check availability, see your total price with VAT and pay securely.", "/book");
  useReveal([]);
  return (
    <div className="pt-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-navy">Check Availability &amp; Book Online</h1>
        <p className="mt-3 text-ink/70 max-w-2xl">Choose your service, check live availability, see your total price including VAT, accept the agreement and pay online, by bank transfer or on site.</p>
      </div>
      <Availability />
      <BookingForm />
    </div>
  );
}
