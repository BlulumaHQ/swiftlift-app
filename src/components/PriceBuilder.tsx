import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Minus, Plus } from "lucide-react";
import { PRICING } from "@/lib/pricing";
import { setQuote, useWantedVersion } from "@/lib/quoteStore";

/**
 * "Build your price" configurator: pick a version, add pages and extras, choose hosting.
 * One-time total (paid at launch, after revisions) and the yearly Care Plan are shown separately.
 * All prices come from PRICING (Stripe is the source of truth) — never hardcode numbers here.
 */
type Lang = "en" | "zh";

const VERSIONS = [
  { key: "preview-access", price: PRICING.websitePackages.multiPage[0].price, en: "Version A — Classic Facelift", zh: "版本 A — Classic Facelift" },
  { key: "launch-ready", price: PRICING.websitePackages.multiPage[1].price, en: "Version B — Growth Facelift", zh: "版本 B — Growth Facelift" },
] as const;

const price = (list: readonly { key: string; price: number | null }[], key: string) =>
  (list.find((i) => i.key === key)?.price ?? 0) as number;

const EXTRAS: { key: string; price: number; en: string; zh: string }[] = [
  { key: "seo-optimization", price: price(PRICING.addons, "seo-optimization"), en: "SEO setup", zh: "SEO 設定" },
  { key: "performance-optimization", price: price(PRICING.addons, "performance-optimization"), en: "Speed optimization", zh: "速度優化" },
  { key: "booking-request-form", price: price(PRICING.features, "booking-request-form"), en: "Booking request form", zh: "預約表單" },
  { key: "multi-step-quote-form", price: price(PRICING.features, "multi-step-quote-form"), en: "Multi-step quote form", zh: "多步驟報價表單" },
  { key: "review-testimonial-section", price: price(PRICING.features, "review-testimonial-section"), en: "Reviews section", zh: "客戶評價區塊" },
  { key: "google-map-hours-service-area", price: price(PRICING.features, "google-map-hours-service-area"), en: "Map, hours & service area", zh: "地圖、營業時間、服務範圍" },
  { key: "gallery-section", price: price(PRICING.features, "gallery-section"), en: "Photo gallery", zh: "作品相簿" },
  { key: "basic-bilingual-setup", price: price(PRICING.features, "basic-bilingual-setup"), en: "Bilingual site", zh: "雙語網站" },
  { key: "blog-setup", price: price(PRICING.features, "blog-setup"), en: "Blog setup", zh: "Blog 設定" },
  { key: "analytics-pixel-tag-setup", price: price(PRICING.features, "analytics-pixel-tag-setup"), en: "Analytics & ad pixel", zh: "數據分析與廣告追蹤" },
];

const PAGE_PRICE = price(PRICING.addons, "additional-page");
const CARE_PLAN = PRICING.hosting.managedYearly.price;
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

export default function PriceBuilder({ lang, onCta }: { lang: Lang; onCta: () => void }) {
  const en = lang === "en";
  const [version, setVersion] = useState<(typeof VERSIONS)[number]["key"]>("launch-ready");
  const [pages, setPages] = useState(0);
  const [extras, setExtras] = useState<Set<string>>(new Set());
  const [care, setCare] = useState(true);
  const wanted = useWantedVersion();
  const touched = useRef(false);

  useEffect(() => {
    if (!wanted) return;
    touched.current = true;
    setVersion(wanted.version);
  }, [wanted]);

  const toggle = (key: string) =>
    setExtras((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const oneTime = useMemo(() => {
    const base = VERSIONS.find((v) => v.key === version)!.price;
    const add = EXTRAS.filter((e) => extras.has(e.key)).reduce((s, e) => s + e.price, 0);
    return base + pages * PAGE_PRICE + add;
  }, [version, pages, extras]);

  // Only a visitor who actually chose something gets a pick attached to the lead.
  useEffect(() => {
    if (!touched.current) return;
    const parts = [
      version === "launch-ready" ? "Growth Facelift" : "Classic Facelift",
      ...(pages ? [`${pages} extra page${pages > 1 ? "s" : ""}`] : []),
      ...EXTRAS.filter((e) => extras.has(e.key)).map((e) => e.en),
    ];
    setQuote({
      version,
      oneTime,
      summary: `${parts.join(", ")} · US$${oneTime} one-time · ${care ? `Care Plan US$${CARE_PLAN}/yr` : "Free Hosting"}`,
    });
  }, [version, pages, extras, care, oneTime, wanted]);

  const label = "font-display text-xs font-extrabold uppercase tracking-[0.08em] text-muted-foreground";
  const chip = (on: boolean) =>
    `flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left text-[0.95rem] font-semibold transition-colors ${
      on ? "border-[hsl(var(--accent-purple))] bg-[hsl(var(--accent-purple)/0.06)]" : "border-border bg-white hover:border-[hsl(var(--accent-purple)/0.5)]"
    }`;
  const tick = (on: boolean) => (
    <span className={`flex h-5 w-5 flex-none items-center justify-center rounded-md border-2 ${on ? "border-[hsl(var(--accent-purple))] bg-[hsl(var(--accent-purple))] text-white" : "border-border"}`}>
      {on && <Check size={13} strokeWidth={3.2} aria-hidden="true" />}
    </span>
  );

  return (
    <div id="price-builder" onClickCapture={() => { touched.current = true; }} className="mt-16 scroll-mt-24 rounded-[28px] border border-border bg-white px-5 py-10 md:mt-20 md:px-10 md:py-12">
      <h3 className="text-center font-display text-[1.9rem] font-black md:text-[2.2rem]">
        {en ? "Build Your Price" : "算算您的價格"}
      </h3>
      <p className="mx-auto mt-3 max-w-xl text-center text-base leading-relaxed text-foreground/75">
        {en ? "Pick what you need. The total updates as you go — no hidden fees." : "勾選您需要的項目，總價即時更新，沒有隱藏費用。"}
      </p>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-9">
          <fieldset>
            <legend className={label}>{en ? "1. Your website" : "1. 您的網站"}</legend>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {VERSIONS.map((v) => (
                <button key={v.key} type="button" aria-pressed={version === v.key} onClick={() => setVersion(v.key)} className={chip(version === v.key)}>
                  <span>{en ? v.en : v.zh}</span>
                  <span className="font-display font-black">{usd(v.price)}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className={label}>{en ? "2. Extra pages" : "2. 額外頁面"}</legend>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <div className="flex items-center rounded-2xl border-2 border-border bg-white">
                <button type="button" aria-label={en ? "Remove a page" : "減少一頁"} onClick={() => setPages((p) => Math.max(0, p - 1))} className="flex h-12 w-12 items-center justify-center disabled:opacity-30" disabled={pages === 0}><Minus size={18} /></button>
                <span className="w-10 text-center font-display text-xl font-black" aria-live="polite">{pages}</span>
                <button type="button" aria-label={en ? "Add a page" : "增加一頁"} onClick={() => setPages((p) => Math.min(20, p + 1))} className="flex h-12 w-12 items-center justify-center"><Plus size={18} /></button>
              </div>
              <span className="text-[0.95rem] text-foreground/75">
                {en ? `${usd(PAGE_PRICE)} per page beyond what your current site already has` : `現有網站以外的新頁面，每頁 ${usd(PAGE_PRICE)}`}
              </span>
            </div>
          </fieldset>

          <fieldset>
            <legend className={label}>{en ? "3. Extras" : "3. 加購功能"}</legend>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {EXTRAS.map((e) => {
                const on = extras.has(e.key);
                return (
                  <button key={e.key} type="button" aria-pressed={on} onClick={() => toggle(e.key)} className={chip(on)}>
                    <span className="flex items-center gap-3">{tick(on)}{en ? e.en : e.zh}</span>
                    <span className="font-display font-black">+{usd(e.price)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className={label}>{en ? "4. Hosting" : "4. 主機託管"}</legend>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button type="button" aria-pressed={!care} onClick={() => setCare(false)} className={chip(!care)}>
                <span>{en ? "Free Hosting · edits $45 each" : "免費託管 · 每次修改 $45"}</span>
                <span className="font-display font-black">$0</span>
              </button>
              <button type="button" aria-pressed={care} onClick={() => setCare(true)} className={chip(care)}>
                <span>{en ? "Care Plan · 2 edits / month" : "Care Plan · 每月 2 次修改"}</span>
                <span className="font-display font-black">{usd(CARE_PLAN)}{en ? "/yr" : "/年"}</span>
              </button>
            </div>
          </fieldset>

          <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl bg-[hsl(var(--ink))] px-5 py-3 text-white shadow-lg lg:hidden" aria-hidden="true">
            <span className="text-sm text-white/75">{en ? "One-time total" : "一次付清總價"}</span>
            <span className="font-display text-2xl font-black">{usd(oneTime)}{care && <small className="ml-1.5 text-xs font-bold text-white/60">+ {usd(CARE_PLAN)}{en ? "/yr" : "/年"}</small>}</span>
          </div>
        </div>

        <aside className="h-fit rounded-3xl bg-[hsl(var(--ink))] p-7 text-white lg:sticky lg:top-24" aria-live="polite">
          <p className="font-display text-xs font-extrabold uppercase tracking-[0.08em] text-[#C4B1EE]">{en ? "Your total" : "您的總價"}</p>
          <div className="mt-5 flex items-end justify-between gap-3 border-b border-white/15 pb-5">
            <span className="text-[0.95rem] text-white/75">{en ? "One-time, paid at launch" : "一次付清，上線時付款"}</span>
            <span className="font-display text-4xl font-black leading-none">{usd(oneTime)}</span>
          </div>
          <div className="mt-5 flex items-end justify-between gap-3">
            <span className="text-[0.95rem] text-white/75">{en ? "Yearly hosting" : "每年託管"}</span>
            <span className="font-display text-2xl font-black leading-none">{care ? `${usd(CARE_PLAN)}${en ? "/yr" : "/年"}` : "$0"}</span>
          </div>
          <p className="mt-6 text-sm leading-relaxed text-white/70">
            {en ? "Prices in USD. Your previews are free — you pay only after your revisions, when you're happy." : "價格為美金。預覽免費，修改完、滿意了才付款。"}
          </p>
          <button type="button" onClick={onCta} className="sl-cta mt-6 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 font-display text-lg font-extrabold">
            {en ? "Get My 2 Free Previews" : "獲取我的2個免費預覽"}
            <ArrowRight size={20} strokeWidth={2.6} aria-hidden="true" />
          </button>
        </aside>
      </div>
    </div>
  );
}
