// Build-time only (scripts/prerenderPlugin.ts loads this through Vite SSR). Never imported by the app.
// Renders the real page components so the static HTML carries exactly the text visitors see.
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppRoutes from "./AppRoutes";
import { preloadAllPages } from "./lib/lazyPage";

/** Load every page first: rendering cannot wait for a page file. */
export const ready = () => preloadAllPages();

// Pages read browser storage while rendering; there is none at build time, so give them an empty one.
const emptyStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {}, key: () => null, length: 0 };
for (const k of ["sessionStorage", "localStorage"]) Object.defineProperty(globalThis, k, { value: emptyStorage, configurable: true });

export const renderRoute = (path: string) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <StaticRouter location={path}>
          <AppRoutes />
        </StaticRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
