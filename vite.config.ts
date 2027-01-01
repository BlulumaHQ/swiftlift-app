import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import sitemapPlugin from "./scripts/sitemapPlugin";
import prerenderPlugin from "./scripts/prerenderPlugin";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.VITE_BUILD_DATE': JSON.stringify(new Date().toISOString().split('T')[0]),
  },
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger(), sitemapPlugin(), prerenderPlugin()].filter(Boolean),
  build: {
    manifest: true, // the pre-render reads it for asset names and page files, then deletes it
    cssCodeSplit: false, // one stylesheet: the pre-rendered HTML must be styled before any JS runs
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom"],
  },
}));
