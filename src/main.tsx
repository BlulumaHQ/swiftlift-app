import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { preloadRoute } from "./lib/lazyPage";

// The pre-rendered page stays on screen until this page's own file has arrived.
const mount = () => createRoot(document.getElementById("root")!).render(<App />);
preloadRoute(window.location.pathname).then(mount, mount);
