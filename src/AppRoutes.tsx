import { Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import Deployment from "./pages/Deployment";
import CustomBrief from "./pages/CustomBrief";
import RevisionSubmit from "./pages/RevisionSubmit";
import NotFound from "./pages/NotFound";
import Features from "./pages/Features";
import Addons from "./pages/Addons";
import HostingGuide from "./pages/HostingGuide";
import Faq from "./pages/Faq";
import Support from "./pages/Support";
import PaymentSuccess from "./pages/PaymentSuccess";
import PayBuild from "./pages/PayBuild";
import RevisionPayment from "./pages/RevisionPayment";
import Portfolio from "./pages/Portfolio";
import WorkWithUs from "./pages/WorkWithUs";
import About from "./pages/About";
import Start from "./pages/Start";
import GoLive from "./pages/GoLive";
import Review from "./pages/Review";
import Preview from "./pages/Preview";
import AdminSend from "./pages/AdminSend";
import ClientUpgrades from "./pages/ClientUpgrades";
import IndustryPage from "./pages/IndustryPage";
import Insights from "./pages/Insights";

/** Every page route. Shared by the app and the build-time pre-render (src/prerender.tsx). */
const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<Index />} />
    <Route path="/portfolio" element={<Portfolio />} />
    <Route path="/deployment" element={<Deployment />} />
    <Route path="/custom-brief" element={<CustomBrief />} />
    <Route path="/revision-request" element={<RevisionSubmit />} />
    <Route path="/features" element={<Features />} />
    <Route path="/addons" element={<Addons />} />
    <Route path="/hosting-guide" element={<HostingGuide />} />
    <Route path="/faq" element={<Faq />} />
    <Route path="/support" element={<Support />} />
    <Route path="/payment-success" element={<PaymentSuccess />} />
    <Route path="/pay-build" element={<PayBuild />} />
    <Route path="/revision-payment" element={<RevisionPayment />} />
    <Route path="/privacy" element={<PrivacyPolicy />} />
    <Route path="/terms" element={<TermsOfService />} />
    <Route path="/work-with-us" element={<WorkWithUs />} />
    <Route path="/about" element={<About />} />
    <Route path="/start" element={<Start />} />
    <Route path="/go-live" element={<GoLive />} />
    <Route path="/review" element={<Review />} />
    <Route path="/preview" element={<Preview />} />
    <Route path="/p/:slug" element={<Preview />} />
    <Route path="/p/:slug/:version" element={<Preview />} />
    <Route path="/admin/send" element={<AdminSend />} />
    <Route path="/client-upgrades" element={<ClientUpgrades />} />
    <Route path="/website-redesign/:slug" element={<IndustryPage />} />
    <Route path="/insights" element={<Insights />} />
    <Route path="/insights/:slug" element={<Insights />} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

export default AppRoutes;
