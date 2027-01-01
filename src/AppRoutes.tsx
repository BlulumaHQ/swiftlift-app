import { Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { lazyPage } from "./lib/lazyPage";

// Each page is its own file, so a visitor downloads only the page they open.
const Index = lazyPage(["/"], () => import("./pages/Index").then((m) => m.default));
const PrivacyPolicy = lazyPage(["/privacy"], () => import("./pages/PrivacyPolicy").then((m) => m.default));
const TermsOfService = lazyPage(["/terms"], () => import("./pages/TermsOfService").then((m) => m.default));
const Deployment = lazyPage(["/deployment"], () => import("./pages/Deployment").then((m) => m.default));
const CustomBrief = lazyPage(["/custom-brief"], () => import("./pages/CustomBrief").then((m) => m.default));
const RevisionSubmit = lazyPage(["/revision-request"], () => import("./pages/RevisionSubmit").then((m) => m.default));
const NotFound = lazyPage(["*"], () => import("./pages/NotFound").then((m) => m.default));
const Features = lazyPage(["/features"], () => import("./pages/Features").then((m) => m.default));
const Addons = lazyPage(["/addons"], () => import("./pages/Addons").then((m) => m.default));
const HostingGuide = lazyPage(["/hosting-guide"], () => import("./pages/HostingGuide").then((m) => m.default));
const Faq = lazyPage(["/faq"], () => import("./pages/Faq").then((m) => m.default));
const Support = lazyPage(["/support"], () => import("./pages/Support").then((m) => m.default));
const PaymentSuccess = lazyPage(["/payment-success"], () => import("./pages/PaymentSuccess").then((m) => m.default));
const PayBuild = lazyPage(["/pay-build"], () => import("./pages/PayBuild").then((m) => m.default));
const RevisionPayment = lazyPage(["/revision-payment"], () => import("./pages/RevisionPayment").then((m) => m.default));
const Portfolio = lazyPage(["/portfolio"], () => import("./pages/Portfolio").then((m) => m.default));
const WorkWithUs = lazyPage(["/work-with-us"], () => import("./pages/WorkWithUs").then((m) => m.default));
const About = lazyPage(["/about"], () => import("./pages/About").then((m) => m.default));
const Start = lazyPage(["/start"], () => import("./pages/Start").then((m) => m.default));
const GoLive = lazyPage(["/go-live"], () => import("./pages/GoLive").then((m) => m.default));
const Review = lazyPage(["/review"], () => import("./pages/Review").then((m) => m.default));
const Preview = lazyPage(["/preview", "/p/:slug", "/p/:slug/:version"], () => import("./pages/Preview").then((m) => m.default));
const AdminSend = lazyPage(["/admin/send"], () => import("./pages/AdminSend").then((m) => m.default));
const ClientUpgrades = lazyPage(["/client-upgrades"], () => import("./pages/ClientUpgrades").then((m) => m.default));
const IndustryPage = lazyPage(["/website-redesign/:slug"], () => import("./pages/IndustryPage").then((m) => m.default));
const Insights = lazyPage(["/insights", "/insights/:slug"], () => import("./pages/Insights").then((m) => m.default));

/** Every page route. Shared by the app and the build-time pre-render (src/prerender.tsx). */
const AppRoutes = () => (
  <Suspense fallback={<div className="min-h-screen" />}>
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
  </Suspense>
);

export default AppRoutes;
