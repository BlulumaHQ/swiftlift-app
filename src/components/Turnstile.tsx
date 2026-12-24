import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Cloudflare Turnstile, inside a <form>. It only checks form submissions: pages stay open to
 * Google and AI crawlers. The script loads when the form comes near the screen, and the box is
 * shown only if Cloudflare wants a click. The token is added to the form as `cf-turnstile-response`.
 * Submitting waits a few seconds for the check, or asks the visitor to tick the box if it is showing.
 * If it can't load (ad blocker, offline) the form still sends: the server marks the lead instead.
 */
const SITE_KEY = "0x4AAAAAAHAE-RPRYzoBEcho";
const TEST_KEY = "1x00000000000000000000AA"; // Cloudflare's public always-pass key, for local dev
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const MAX_WAIT_MS = 6000;

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
const api = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** off: not loaded, don't hold the form · wait: checking · click: visitor must tick the box · ok: has a token */
type State = "off" | "wait" | "click" | "ok";

/** `error`: the form's error message. A token works once, so a failed send needs a new one. */
export default function Turnstile({ error }: { error?: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | undefined>(undefined);
  const state = useRef<State>("off");
  const [ask, setAsk] = useState(false);
  const zh = useLanguage().lang === "zh";

  useEffect(() => {
    const el = box.current;
    const form = el?.closest("form");
    if (!el || !form || typeof IntersectionObserver === "undefined") return;
    let gone = false;
    let go = false;
    let timer = 0;
    const set = (s: State) => {
      state.current = s;
      if (s === "ok") setAsk(false);
    };

    // Runs before React's onSubmit.
    const onSubmit = (e: Event) => {
      if (go || state.current === "ok" || state.current === "off") {
        go = false;
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (state.current === "click") {
        setAsk(true);
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      if (timer) return;
      const start = Date.now();
      timer = window.setInterval(() => {
        if (state.current === "wait" && Date.now() - start < MAX_WAIT_MS) return;
        window.clearInterval(timer);
        timer = 0;
        if (gone) return;
        go = state.current !== "click";
        form.requestSubmit();
      }, 100);
    };
    form.addEventListener("submit", onSubmit, true);

    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        set("wait");
        load()
          .then(() => {
            if (gone) return;
            id.current = api()?.render(el, {
              sitekey: ["localhost", "127.0.0.1"].includes(location.hostname) ? TEST_KEY : SITE_KEY,
              appearance: "interaction-only",
              language: zh ? "zh-tw" : "en",
              theme: "light",
              size: "flexible",
              callback: () => set("ok"),
              "expired-callback": () => set("wait"),
              "before-interactive-callback": () => set("click"),
              "after-interactive-callback": () => state.current === "click" && set("wait"),
              "error-callback": () => {
                set("off");
                return true;
              },
            });
            if (!id.current) set("off");
          })
          .catch(() => set("off"));
      },
      { rootMargin: "400px" },
    );
    seen.observe(form);
    return () => {
      gone = true;
      window.clearInterval(timer);
      seen.disconnect();
      form.removeEventListener("submit", onSubmit, true);
      if (id.current) api()?.remove(id.current);
      id.current = undefined;
      state.current = "off";
    };
  }, [zh]);

  useEffect(() => {
    if (!error || !id.current) return;
    state.current = "wait";
    api()?.reset(id.current);
  }, [error]);

  return (
    <div>
      <div ref={box} />
      {ask && (
        <p role="alert" style={{ marginTop: 8, fontSize: 14, fontWeight: 600 }}>
          {zh ? "請先勾選上面的方框，再送出一次。" : "Please tick the box above, then send again."}
        </p>
      )}
    </div>
  );
}
