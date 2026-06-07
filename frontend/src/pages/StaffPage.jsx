import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import StaffPortal from "../components/StaffPortal";

export default function StaffPage() {
  useSeo("Staff Portal | StreamVans Ltd", "StreamVans Ltd staff portal — manage bookings, availability and vehicle blocks.", "/staff");
  useReveal([]);
  return (
    <div className="pt-28">
      <StaffPortal />
    </div>
  );
}
