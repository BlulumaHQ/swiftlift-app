// Turns a server-rendered page into markup the browser can show at once, before any JavaScript:
// same classes as the live app, with dev-server asset URLs swapped for the built (hashed) files.
import fs from "node:fs";
import path from "node:path";

type Chunk = { file: string; imports?: string[]; isEntry?: boolean };
type Manifest = Record<string, Chunk>;

/** Reads Vite's manifest, then deletes it: it is only needed during the build. */
export function readManifest(outDir: string): Manifest {
  const file = path.join(outDir, ".vite", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(file, "utf8")) as Manifest;
  fs.rmSync(path.dirname(file), { recursive: true });
  return manifest;
}

const MIME: Record<string, string> = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".avif": "image/avif" };

export function styledHtml(html: string, root: string, manifest: Manifest) {
  const real = (url: string) => {
    const src = decodeURIComponent(url.replace(/^\//, "").replace(/\?.*$/, ""));
    if (manifest[src]) return `/${manifest[src].file}`;
    // Files under 4 KB are inlined by Vite, so they are not in the manifest.
    const file = path.join(root, src);
    const mime = MIME[path.extname(src).toLowerCase()];
    if (mime && fs.existsSync(file)) return `data:${mime};base64,${fs.readFileSync(file).toString("base64")}`;
    return "";
  };
  return html.replace(/\/src\/assets\/[^"'&)\s]+/g, real).replace(/\s(src|srcset|srcSet)=""/g, "");
}

/** <link rel="modulepreload"> for a page's own chunk, read from the lazyPage([...paths], () => import("…/pages/X")) lines. */
export function pagePreloads(routesFile: string, manifest: Manifest): (p: string) => string {
  const routes = [...fs.readFileSync(routesFile, "utf8").matchAll(/lazyPage\(\[([^\]]*)\], \(\) => import\("[^"]*pages\/(\w+)"\)/g)].map((m) => ({
    paths: [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).filter((x) => x !== "*"),
    chunk: `src/pages/${m[2]}.tsx`,
  }));
  if (!routes.length) throw new Error(`no lazyPage() routes found in ${routesFile}`);
  const files = (key: string, seen = new Set<string>()): string[] => {
    const c = manifest[key];
    if (!c || c.isEntry || seen.has(key)) return [];
    seen.add(key);
    return [c.file, ...(c.imports ?? []).flatMap((i) => files(i, seen))];
  };
  return (p) => {
    const hits = routes.flatMap((r) => r.paths
      .filter((x) => new RegExp(`^${x.replace(/:\w+/g, "[^/]+")}$`).test(p))
      .map((x) => ({ s: x.includes(":") ? 1 : 2, chunk: r.chunk })));
    const best = hits.sort((a, b) => b.s - a.s)[0];
    return best ? [...new Set(files(best.chunk))].map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`).join("") : "";
  };
}
