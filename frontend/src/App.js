import "./App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "./components/ui/sonner";
import Layout from "./components/layout/Layout";
import Home from "./pages/Home";
import ServicePage from "./pages/ServicePage";
import Fleet from "./pages/Fleet";
import About from "./pages/About";
import { AreasIndex, AreaDetail } from "./pages/Areas";
import Business from "./pages/Business";
import QuotePage from "./pages/QuotePage";
import LegalPage from "./pages/LegalPage";
import BookPage from "./pages/BookPage";
import StaffPage from "./pages/StaffPage";
import ContactPage from "./pages/ContactPage";
import JoinDriver from "./pages/JoinDriver";
import DriverLogin from "./pages/DriverLogin";
import DriverDashboard from "./pages/DriverDashboard";
import PostJob from "./pages/PostJob";
import BusinessContracts from "./pages/BusinessContracts";
import FleetInvestors from "./pages/FleetInvestors";
import JobManage from "./pages/JobManage";
import RevenueModelPage from "./pages/RevenueModelPage";
import MyJobs from "./pages/MyJobs";
import NotFound from "./pages/NotFound";
import { SERVICES } from "./content";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          {SERVICES.map((s) => (
            <Route key={s.slug} path={`/${s.slug}`} element={<ServicePage slug={s.slug} />} />
          ))}
          <Route path="/fleet" element={<Fleet />} />
          <Route path="/areas" element={<AreasIndex />} />
          <Route path="/areas/:slug" element={<AreaDetail />} />
          <Route path="/business" element={<Business />} />
          <Route path="/business-contracts" element={<BusinessContracts />} />
          <Route path="/fleet-owners" element={<FleetInvestors />} />
          <Route path="/about" element={<About />} />
          <Route path="/quote" element={<QuotePage />} />
          <Route path="/book" element={<BookPage />} />
          <Route path="/staff" element={<StaffPage />} />
          <Route path="/admin" element={<StaffPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/post-job" element={<PostJob />} />
          <Route path="/job/:id" element={<JobManage />} />
          <Route path="/revenue-model" element={<RevenueModelPage />} />
          <Route path="/my-jobs" element={<MyJobs />} />
          <Route path="/join-driver" element={<JoinDriver />} />
          <Route path="/driver/login" element={<DriverLogin />} />
          <Route path="/driver/dashboard" element={<DriverDashboard />} />
          <Route path="/legal/:slug" element={<LegalPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <Toaster position="top-right" richColors />
    </BrowserRouter>
  );
}

export default App;
