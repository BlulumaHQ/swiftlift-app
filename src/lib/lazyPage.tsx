import { useEffect, type ComponentType } from "react";
import { matchPath } from "react-router-dom";

const stripVariant = (p: string) => p.replace(/\/+$/, "") || "/";

/**
 * Code-split pages without a blank flash. Each page is its own chunk; the browser loads the
 * current route's chunk before React mounts (so the pre-rendered HTML stays on screen), and the
 * build-time pre-render loads all of them up front, so renderToString never suspends.
 */
type Loader = () => Promise<ComponentType>;
const pages: { paths: string[]; preload: () => Promise<void> }[] = [];

/**
 * A tab left open across a deploy asks for page files that no longer exist. Reload once to pick up the
 * new version. Only runs when the visitor opens that page, never while hovering a link or filling a form.
 */
function NewVersion() {
  useEffect(() => {
    const key = "swiftliftChunkReload";
    if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 60_000) return;
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }, []);
  return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      <button className="underline" onClick={() => window.location.reload()}>Reload page / 重新載入</button>
    </div>
  );
}

export function lazyPage(paths: string[], load: Loader): ComponentType {
  let Loaded: ComponentType | undefined;
  let pending: Promise<void> | undefined;
  let failed = false;
  const preload = () =>
    (pending ??= load().then(
      (C) => { Loaded = C; },
      (e) => { failed = true; pending = undefined; throw e; },
    ));
  pages.push({ paths, preload });
  return function LazyPage() {
    if (!Loaded && failed) return <NewVersion />;
    if (!Loaded) throw preload();
    return <Loaded />;
  };
}

const forPath = (pathname: string) =>
  pages.filter((p) => p.paths.some((path) => matchPath({ path, end: true }, stripVariant(pathname))));

export const preloadRoute = (pathname: string) => Promise.all(forPath(pathname).map((p) => p.preload()));
export const preloadAllPages = () => Promise.all(pages.map((p) => p.preload()));
