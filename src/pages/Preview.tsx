import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Check, ExternalLink, Loader2, RotateCcw, Send } from "lucide-react";
import { LanguageProvider } from "@/contexts/LanguageContext";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { externalSupabase as supabase } from "@/lib/externalSupabase";
import { JOURNEY_FN } from "@/lib/journey";

// Public gate for preview links in client emails: /p/<business>-<code> and /p/<business>-<code>/B (older emails: /preview?p=<project>&v=A|B).
// Open → full-screen viewer: "Concept style only" top bar, 2-day countdown, A/B switch and "Choose This One".
// Closed → "reopen" button (48h, Sony is notified) or a short message to us.

type Gate = {
  projectId?: string;
  open: boolean;
  business: string;
  firstName: string;
  hasB: boolean;
  imgA?: string | null;
  imgB?: string | null;
  expiresAt?: string | null;
  selected?: "A" | "B" | null;
  paid?: boolean;
  reviewUrl?: string;
  url?: string;
  urlA?: string;
  urlB?: string;
};

const REASONS = [
  { key: "time", label: "I need more time to decide" },
  { key: "price", label: "I have a question about the price" },
  { key: "changes", label: "I'd like some changes" },
  { key: "not_now", label: "Not interested right now" },
] as const;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(JOURNEY_FN, { body });
  if (data?.error) throw new Error(data.error);
  if (error) {
    try {
      const j = await (error as { context?: Response }).context?.json();
      if (j?.error) throw new Error(j.error);
    } catch (e) {
      if (e instanceof Error && e.message) throw e;
    }
    throw new Error("Something went wrong. Please try again.");
  }
  return data as T;
}

function useCountdown(expiresAt?: string | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "Closing now";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(sec)}s` : `${pad(h)}h ${pad(m)}m ${pad(sec)}s`;
}

const Viewer = ({ gate, projectId, initial }: { gate: Gate; projectId: string; initial: "A" | "B" }) => {
  const [v, setV] = useState<"A" | "B">(gate.hasB ? initial : "A");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const left = useCountdown(gate.paid ? null : gate.expiresAt);
  const src = (v === "B" ? gate.urlB : gate.urlA) || gate.url || "";

  useEffect(() => {
    document.title = `${gate.business ? `${gate.business} — ` : ""}homepage concept${gate.hasB ? ` ${v}` : ""}`;
  }, [gate.business, gate.hasB, v]);

  const choose = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await call<{ reviewUrl: string }>({ action: "preview_choose", projectId, v });
      window.location.href = r.reviewUrl || `/review?p=${encodeURIComponent(projectId)}`;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-neutral-900">
      {/* Desktop: one bar on top. Phone and tablet: one bar at the bottom — time left, then A/B on the left and the button on the right. */}
      <div className="z-10 order-2 flex shrink-0 flex-col gap-2 bg-neutral-900 px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] text-white shadow-[0_-6px_24px_rgba(0,0,0,.25)] lg:order-none lg:flex-row lg:items-center lg:gap-4 lg:px-5 lg:py-2.5 lg:shadow-lg">
        <div className="flex min-w-0 items-center justify-between gap-3 lg:flex-1 lg:justify-start">
          <span className="whitespace-nowrap text-[12px] font-semibold text-amber-400 lg:rounded-full lg:bg-amber-400 lg:px-2.5 lg:py-1 lg:text-[11px] lg:font-bold lg:uppercase lg:tracking-wide lg:text-neutral-900">Concept style only</span>
          <span className="hidden truncate text-sm text-white/75 lg:inline">Homepage concept. After you choose, we build every page and refine it with you.</span>
          {left && (
            <div className="flex items-baseline gap-1.5 whitespace-nowrap text-[13px] lg:ml-auto lg:text-sm">
              <span className="text-white/60">Closes in</span>
              <span className="font-semibold tabular-nums">{left}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {gate.hasB && (
            <div className="flex shrink-0 rounded-full bg-white/10 p-0.5" role="tablist" aria-label="Choose a version">
              {(["A", "B"] as const).map((x) => (
                <button
                  key={x}
                  role="tab"
                  aria-selected={v === x}
                  aria-label={`Version ${x}`}
                  onClick={() => setV(x)}
                  className={`min-h-10 min-w-11 rounded-full px-3 text-sm font-semibold transition lg:min-h-9 ${v === x ? "bg-white text-neutral-900" : "text-white/80 hover:text-white"}`}
                >
                  <span className="hidden lg:inline">Version </span>{x}
                </button>
              ))}
            </div>
          )}
          <a href={src} target="_blank" rel="noopener" title="Open full page" className="hidden shrink-0 rounded-lg p-2 text-white/70 hover:text-white lg:inline-flex">
            <ExternalLink size={16} />
          </a>
          {gate.paid ? (
            <a href={gate.reviewUrl} className="ml-auto inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-white px-5 text-sm font-bold text-neutral-900 lg:min-h-10">
              Back to my project
            </a>
          ) : (
            <button
              onClick={choose}
              disabled={busy}
              className="ml-auto inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-white px-5 text-sm font-bold text-neutral-900 disabled:opacity-60 lg:min-h-10"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              Choose This One{gate.hasB && <span className="hidden sm:inline">({v})</span>}
            </button>
          )}
        </div>
        {err && <p className="w-full text-xs text-red-300">{err}</p>}
      </div>
      <iframe key={src} src={src} title={`Homepage concept ${v}`} className="order-1 min-h-0 w-full flex-1 border-0 bg-white lg:order-none" />
    </div>
  );
};

const PreviewContent = () => {
  const [params] = useSearchParams();
  const { slug, version } = useParams();
  const projectId = slug || params.get("p") || "";
  const v = (version || params.get("v") || "").toUpperCase() === "B" ? "B" : "A";
  const [gate, setGate] = useState<Gate | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<"" | "reopen" | "message">("");
  const [error, setError] = useState("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [hp, setHp] = useState("");
  const [thanks, setThanks] = useState<Gate | null>(null);

  useEffect(() => {
    document.title = "Your website preview — SwiftLift";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  useEffect(() => {
    if (!projectId) {
      setLoadError("This link isn't complete. Please open it again from our email.");
      return;
    }
    call<Gate>({ action: "preview_gate", projectId, v })
      .then((g) => setGate(g))
      .catch((e) => setLoadError(e.message));
  }, [projectId, v]);

  const reopen = async () => {
    setBusy("reopen");
    setError("");
    try {
      const g = await call<Gate>({ action: "preview_reopen", projectId, v });
      if (!g.open) throw new Error("Something went wrong. Please try again.");
      setGate(g);
      setBusy("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy("");
    }
  };

  const sendMessage = async () => {
    setBusy("message");
    setError("");
    try {
      const g = await call<Gate & { ok: boolean }>({ action: "preview_message", projectId, v, reasons, message, website_hp: hp });
      setThanks(g);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  if (loadError) {
    return <p className="mx-auto max-w-xl px-5 py-24 text-center text-muted-foreground">{loadError}</p>;
  }
  if (!gate) {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-32 text-muted-foreground">
        <Loader2 className="animate-spin" />
        <p className="text-sm">Opening your preview…</p>
      </div>
    );
  }

  if (gate.open) return <Viewer gate={gate} projectId={gate.projectId || projectId} initial={v} />;

  const plural = gate.hasB;
  const thumb = (v === "B" && gate.imgB) || gate.imgA || gate.imgB;

  if (thanks) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <div className="rounded-2xl border border-border bg-card p-6 text-center md:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Check />
          </div>
          <h1 className="font-display text-2xl font-bold text-foreground">Thank you — we got your message</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            A real person from our team will get back to you shortly.
            {thanks.open && ` Your preview${plural ? "s are" : " is"} back online for the next 7 days.`}
          </p>
          {thanks.open && (
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {thanks.urlA && (
                <a href={thanks.urlA} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white">
                  {plural ? "Open Version A" : "Open my new website"} <ExternalLink size={14} />
                </a>
              )}
              {plural && thanks.urlB && (
                <a href={thanks.urlB} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground">
                  Open Version B <ExternalLink size={14} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 pb-20 pt-28 md:pt-32">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {thumb && (
          <div className="relative">
            <img src={thumb} alt="" className="aspect-[16/10] w-full object-cover object-top opacity-60 blur-[2px]" />
            <span className="absolute left-4 top-4 rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background">Preview closed</span>
          </div>
        )}
        <div className="p-6 md:p-8">
          <h1 className="font-display text-2xl font-bold text-foreground md:text-3xl">
            {gate.firstName ? `${gate.firstName}, your` : "Your"} preview{plural ? "s are" : " is"} closed
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The new website{plural ? " designs" : ""} we made{gate.business ? ` for ${gate.business}` : ""} {plural ? "are" : "is"} still here. Want another look?
          </p>
          <button
            onClick={reopen}
            disabled={!!busy}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-4 text-base font-semibold text-white disabled:opacity-60"
          >
            {busy === "reopen" ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />}
            Reopen my preview{plural ? "s" : ""}
          </button>
          <p className="mt-2 text-center text-xs text-muted-foreground">Opens right away for 48 hours. Nothing to pay.</p>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-border bg-card p-6 md:p-8">
        <h2 className="font-display text-lg font-bold text-foreground">Have a question or concern? Let us know</h2>
        <div className="mt-4 space-y-2">
          {REASONS.map((r) => {
            const on = reasons.includes(r.key);
            return (
              <button
                key={r.key}
                type="button"
                aria-pressed={on}
                onClick={() => setReasons((s) => (on ? s.filter((x) => x !== r.key) : [...s, r.key]))}
                className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${on ? "border-primary bg-primary/5 font-semibold text-foreground" : "border-border text-foreground"}`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? "border-primary bg-primary text-white" : "border-border"}`}>
                  {on && <Check size={13} />}
                </span>
                {r.label}
              </button>
            );
          })}
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          placeholder="Anything else you'd like to tell us (optional)"
          className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <input value={hp} onChange={(e) => setHp(e.target.value)} name="website_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button
          onClick={sendMessage}
          disabled={!!busy || (!reasons.length && !message.trim())}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-foreground px-5 py-3 text-sm font-semibold text-foreground disabled:opacity-40"
        >
          {busy === "message" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          Send
        </button>
      </div>
    </div>
  );
};

// The viewer is full screen (position: fixed), so it covers the site header/footer when a preview is open.
const Preview = () => (
  <LanguageProvider>
    <div className="min-h-screen bg-background">
      <Header />
      <PreviewContent />
      <Footer />
    </div>
  </LanguageProvider>
);

export default Preview;
