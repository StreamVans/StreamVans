import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import Hero from "../components/home/Hero";
import ServicesOverview from "../components/home/ServicesOverview";
import WhyChooseUs from "../components/home/WhyChooseUs";
import MarketplaceCTA from "../components/home/MarketplaceCTA";
import VideoAd from "../components/home/VideoAd";
import FleetPreview from "../components/home/FleetPreview";
import HowItWorks from "../components/home/HowItWorks";
import Testimonials from "../components/home/Testimonials";
import ServiceAreasSection from "../components/home/ServiceAreasSection";
import BusinessCTA from "../components/home/BusinessCTA";
import QuoteForm from "../components/QuoteForm";
import SectionHeading from "../components/common/SectionHeading";

export default function Home() {
  useSeo(
    "StreamVans Ltd | Removals, Logistics, Van Hire & Vehicle Transport Scotland",
    "StreamVans Ltd provides affordable removals, logistics, van hire, vehicle transportation and driving school car rental across Dundee, Scotland and the UK.",
    "/"
  );
  useReveal([]);
  return (
    <>
      <Hero />
      <ServicesOverview />
      <WhyChooseUs />
      <MarketplaceCTA />
      <VideoAd />
      <FleetPreview />
      <HowItWorks />
      <Testimonials />
      <ServiceAreasSection />
      <BusinessCTA />
      <section id="quote" className="section-soft py-20 sm:py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <SectionHeading eyebrow="Free Quote" title="Get your instant quote" subtitle="Tell us a few details and we'll email you a tailored, no-obligation quote." />
          <div className="mt-10"><QuoteForm /></div>
        </div>
      </section>
    </>
  );
}
