export default function SectionHeading({ eyebrow, title, subtitle, center = true, light = false, as: Tag = "h2" }) {
  return (
    <div className={`${center ? "text-center max-w-2xl mx-auto" : "max-w-2xl"} reveal`}>
      {eyebrow && (
        <p className={`font-semibold uppercase tracking-wider text-sm ${light ? "text-sky" : "text-bright"}`}>{eyebrow}</p>
      )}
      <Tag className={`mt-2 font-heading font-extrabold text-3xl sm:text-4xl ${light ? "text-white" : "text-navy"}`}>{title}</Tag>
      {subtitle && <p className={`mt-4 ${light ? "text-white/85" : "text-ink/70"}`}>{subtitle}</p>}
    </div>
  );
}
