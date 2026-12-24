import { ArrowRight } from "lucide-react";
import { PRICING } from "@/lib/pricing";
import { requestVersion, type VersionKey } from "@/lib/quoteStore";

/** "What do you need?" — three doors under the hero. Two preset the price builder, one goes to Quick Fix. */
const [CLASSIC, GROWTH] = PRICING.websitePackages.multiPage;

const track = (need: string) => {
  try {
    (window as Window & { gtag?: (...a: unknown[]) => void }).gtag?.("event", "need_select", { need });
    (window as Window & { clarity?: (...a: unknown[]) => void }).clarity?.("event", `need_${need}`);
  } catch { /* tracking is best-effort */ }
};

const DOORS: { key: string; version?: VersionKey; price: number; en: [string, string, string]; zh: [string, string, string] }[] = [
  { key: "calls", version: "launch-ready", price: GROWTH.price,
    en: ["I need more calls.", "Growth Facelift. Every page pushes visitors to call or book.", "Price it"],
    zh: ["我要更多電話和預約。", "Growth Facelift：每一頁都引導客人打電話或預約。", "看總價"] },
  { key: "look", version: "preview-access", price: CLASSIC.price,
    en: ["My site looks old.", "Classic Facelift. Same content, clean new design.", "Price it"],
    zh: ["我的網站看起來很舊。", "Classic Facelift：內容不變，換上乾淨的新設計。", "看總價"] },
  { key: "fix", price: 99,
    en: ["Something's broken.", "Quick Fix. Keep your site. We fix up to 5 things.", "See what we fix"],
    zh: ["網站有地方壞了。", "Quick Fix：網站不換，最多修 5 個地方。", "看可以修什麼"] },
];

export default function NeedPicker({ lang }: { lang: "en" | "zh" }) {
  const en = lang === "en";
  const open = (d: (typeof DOORS)[number]) => {
    track(d.key);
    if (d.version) requestVersion(d.version);
    document.getElementById(d.version ? "price-builder" : "quick-fix")?.scrollIntoView({ behavior: "smooth" });
  };
  return (
    <section id="need" aria-labelledby="need-title" className="px-6 pb-20 pt-4 md:pb-24">
      <div className="mx-auto max-w-6xl">
        <h2 id="need-title" className="font-display text-[clamp(1.9rem,4vw,2.9rem)] font-black leading-[1.1] tracking-tight text-foreground">
          {en ? "What do you need?" : "您需要什麼？"}
        </h2>
        <p className="mt-3 text-base text-foreground/75 md:text-lg">
          {en ? "Pick one. See your price right away. No call, no email." : "選一個，馬上看到價格，不用打電話，也不用留 email。"}
        </p>
        <div className="mt-8 overflow-hidden rounded-[24px] border border-border bg-white md:grid md:grid-cols-3">
          {DOORS.map((d, i) => {
            const [say, what, go] = en ? d.en : d.zh;
            return (
              <button key={d.key} type="button" onClick={() => open(d)}
                className={`group flex w-full flex-col items-start gap-2 p-6 text-left transition-colors hover:bg-[hsl(var(--ink))] hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-[hsl(var(--accent-purple))] md:p-8 ${i ? "border-t border-border md:border-l md:border-t-0" : ""}`}>
                <span className="font-display text-[1.6rem] font-black leading-tight md:text-[1.8rem]">{say}</span>
                <span className="text-[0.98rem] leading-relaxed text-foreground/75 group-hover:text-white/80">{what}</span>
                <span className="mt-auto flex w-full items-end justify-between gap-3 pt-5">
                  <span className="font-display text-3xl font-black leading-none">${d.price}<span className="ml-1 text-sm font-bold opacity-60">USD</span></span>
                  <span className="inline-flex items-center gap-1.5 font-display text-[0.95rem] font-extrabold text-[hsl(var(--accent-purple))] group-hover:text-[hsl(var(--highlight))]">
                    {go}<ArrowRight size={18} strokeWidth={2.6} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
