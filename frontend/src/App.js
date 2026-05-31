import { useState, useEffect } from "react";
import "./App.css";
import { Toaster } from "./components/ui/sonner";
import Header from "./components/Header";
import Hero from "./components/Hero";
import Services from "./components/Services";
import Coverage from "./components/Coverage";
import Availability from "./components/Availability";
import BookingForm from "./components/BookingForm";
import Policies from "./components/Policies";
import StaffPortal from "./components/StaffPortal";
import Contact from "./components/Contact";
import Footer from "./components/Footer";
import useReveal from "./hooks/useReveal";
import { loadBookings, loadBlocks } from "./mock";

function App() {
  // shared booking/block state so Availability, Booking & Staff stay in sync
  const [bookings, setBookings] = useState(() => loadBookings());
  const [blocks, setBlocks] = useState(() => loadBlocks());

  useReveal([bookings.length, blocks.length]);

  useEffect(() => {
    const onStorage = () => {
      setBookings(loadBookings());
      setBlocks(loadBlocks());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <div className="App bg-white">
      <Header />
      <main>
        <Hero />
        <Services />
        <Coverage />
        <Availability bookings={bookings} blocks={blocks} />
        <BookingForm
          bookings={bookings}
          blocks={blocks}
          setBookings={setBookings}
        />
        <Policies />
        <StaffPortal
          bookings={bookings}
          setBookings={setBookings}
          blocks={blocks}
          setBlocks={setBlocks}
        />
        <Contact />
      </main>
      <Footer />
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;
