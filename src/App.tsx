import { lazy, Suspense } from "react";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion } from "framer-motion";
import AppRoutes from "./AppRoutes";
import RouteHead from "./components/RouteHead";
import ScrollToTop from "./components/ScrollToTop";
import CookieConsent from "./components/CookieConsent";

// Only form pages show toasts, so their code never delays the first screen.
const Toaster = lazy(() => import("@/components/ui/toaster").then((m) => ({ default: m.Toaster })));

const queryClient = new QueryClient();
const motionFeatures = () => import("@/lib/motionFeatures").then((m) => m.default);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LazyMotion features={motionFeatures}>
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
      <BrowserRouter>
        <ScrollToTop />
        <RouteHead />
        <AppRoutes />
      </BrowserRouter>
      <CookieConsent />
    </LazyMotion>
  </QueryClientProvider>
);

export default App;
