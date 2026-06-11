import { IMAGES } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function VideoAd() {
  return (
    <section className="py-20 sm:py-24 bg-navy" data-testid="video-ad-section">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="reveal text-center max-w-2xl mx-auto">
          <p className="text-sky font-semibold uppercase tracking-wider text-sm">Watch</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-white">See StreamVans in action</h2>
          <p className="mt-3 text-white/70 text-sm sm:text-base">Removals, logistics, van hire and vehicle transport across Scotland &amp; the UK — done the StreamVans way.</p>
        </div>
        <div className="reveal mt-10 relative rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10 bg-black">
          <video
            data-testid="video-ad-player"
            className="w-full aspect-video"
            controls
            playsInline
            preload="metadata"
            poster={IMAGES.heroCarVan}
          >
            <source src="/streamvans-ad.mp4" type="video/mp4" />
            Your browser does not support the video tag.
          </video>
        </div>
      </div>
    </section>
  );
}
