export default function StatsCards({ bookings, blocks }) {
  const stats = [
    { label: "Total Bookings", value: bookings.length },
    { label: "Confirmed", value: bookings.filter((b) => b.status === "Confirmed").length },
    { label: "Awaiting Payment", value: bookings.filter((b) => b.status === "Awaiting Payment").length },
    { label: "Active Blocks", value: blocks.length },
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-sky rounded-xl p-4">
          <div className="font-heading font-extrabold text-2xl text-brand">{s.value}</div>
          <div className="text-xs text-ink/60 mt-0.5">{s.label}</div>
        </div>
      ))}
    </div>
  );
}
