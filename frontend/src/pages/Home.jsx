import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import Hero from "../components/home/Hero";
import TrustBar from "../components/home/TrustBar";
import ServicesOverview from "../components/home/ServicesOverview";
import FleetShowcase from "../components/home/FleetShowcase";
import FleetBanner from "../components/home/FleetBanner";
import HowItWorks from "../components/home/HowItWorks";
import JobMarketplaceSection from "../components/home/JobMarketplaceSection";
import DriverNetwork from "../components/home/DriverNetwork";
import WhyChooseUs from "../components/home/WhyChooseUs";
import VideoAd from "../components/home/VideoAd";
import Testimonials from "../components/home/Testimonials";
import BusinessCTA from "../components/home/BusinessCTA";
import ServiceAreasSection from "../components/home/ServiceAreasSection";
import FutureOfTransport from "../components/home/FutureOfTransport";

export default function Home() {
  useSeo(
    "StreamVans | UK Transport & Logistics Marketplace — Removals, Van Hire & Vehicle Transport",
    "StreamVans is the UK's trusted transport marketplace. Post a job and get competitive quotes from verified drivers for removals, logistics, vehicle transport and van hire across the UK.",
    "/"
  );
  useReveal([]);
  return (
    <>
      <Hero />
      <TrustBar />
      <ServicesOverview />
      <FleetShowcase />
      <FleetBanner />
      <HowItWorks />
      <JobMarketplaceSection />
      <DriverNetwork />
      <WhyChooseUs />
      <VideoAd />
      <Testimonials />
      <BusinessCTA />
      <ServiceAreasSection />
      <FutureOfTransport />
    </>
  );
}
