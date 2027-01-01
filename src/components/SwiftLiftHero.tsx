// Hero工廠 H07 Collage Stack — SwiftLift homepage hero.
// Slide 1 is designed (fanned stack of real facelift screenshots, cursor tilts it in 3D on desktop);
// slides 2–4 are full-bleed real photos, each with its own copy, reveal and text entrance.
import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { HeroStage, type HeroSlide } from "@/components/hero-stage";
import { useLanguage } from "@/contexts/LanguageContext";
import heroDevices from "@/assets/hero-bg-desktop.webp";
import wallOfSites from "@/assets/about-workspace.webp";
import wallOfSitesSm from "@/assets/about-workspace-sm.webp";
import twoVersions from "@/assets/about-transform.webp";
import twoVersionsSm from "@/assets/about-transform-sm.webp";
import genesB from "@/assets/hero-card-genes-b.webp";
import a57B from "@/assets/hero-card-architect57-b.webp";
import phoenixB from "@/assets/hero-card-phoenix-remodel-b.webp";
import presoteaB from "@/assets/hero-card-presotea-b.webp";
import oneParkB from "@/assets/hero-card-one-park-b.webp";

// Space above the hero (fixed header + offset): 60px on phones, 88px from lg (measured).
export const SL_HERO_H =
  "h-[max(440px,min(560px,calc(100svh-180px)))] md:h-[min(70svh,640px)] lg:h-[max(460px,min(80svh,750px,calc(100svh-152px)))]";

const scrollTo = (id: string) => (e: React.MouseEvent) => {
  const el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  el.scrollIntoView({ behavior: "smooth" });
};

type Cta = { label: string; href: string; scroll?: string };

function Copy({ eyebrow, title, body, primary, secondary, main = false, narrow = false }: {
  eyebrow: string; title: ReactNode; body: string; primary: Cta; secondary: Cta; main?: boolean; narrow?: boolean;
}) {
  const H = main ? "h1" : "h2";
  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col justify-center gap-3 px-6 pb-16 pt-5 md:pt-0 md:gap-5 md:pb-12">
      <p data-hero-in className="sl-eyebrow text-[12.5px] sm:text-sm !text-[hsl(var(--highlight))]">{eyebrow}</p>
      <H
        data-hero-title
        className={`${narrow ? "max-w-[560px] text-[clamp(1.75rem,4.4vw,3.3rem)]" : "max-w-[720px] text-[clamp(1.75rem,5.2vw,3.6rem)]"} font-display font-black leading-[1.04] tracking-[-0.02em] text-white`}
      >
        {title}
      </H>
      <p data-hero-in className={`max-w-[520px] text-base leading-relaxed text-white/85 md:text-lg ${main ? "[@media(max-width:767px)_and_(max-height:700px)]:hidden" : ""}`}>{body}</p>
      <div data-hero-in className="flex flex-wrap gap-3">
        <a href={primary.href} onClick={primary.scroll ? scrollTo(primary.scroll) : undefined} className="sl-cta inline-flex min-h-12 items-center rounded-xl px-6 py-3 font-display font-extrabold">
          {primary.label}
        </a>
        <a href={secondary.href} onClick={secondary.scroll ? scrollTo(secondary.scroll) : undefined} className="inline-flex min-h-12 items-center rounded-xl border-[1.5px] border-white/70 px-6 py-3 font-display font-extrabold text-white hover:bg-white/10">
          {secondary.label}
        </a>
      </div>
    </div>
  );
}

/* Fanned stack of real facelift screenshots. 3D tilt follows the cursor on desktop; static on touch / reduced motion. */
const CARDS = [
  { src: a57B, x: -34, y: 18, r: -11, z: -60 },
  { src: phoenixB, x: 30, y: 26, r: 9, z: -40 },
  { src: presoteaB, x: -18, y: 2, r: -5, z: -10 },
  { src: oneParkB, x: 22, y: 6, r: 5, z: 20 },
  { src: genesB, x: 0, y: -6, r: -1, z: 60 },
];

function CollageStack({ label, en }: { label: string; en: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const w = wrap.current, s = stack.current;
    if (!w || !s) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || window.innerWidth < 1024) return;
    const rx = gsap.quickTo(s, "rotationX", { duration: 0.9, ease: "power3" });
    const ry = gsap.quickTo(s, "rotationY", { duration: 0.9, ease: "power3" });
    const host = w.closest("section") ?? w;
    const move = (e: Event) => {
      const p = e as PointerEvent;
      const r = w.getBoundingClientRect();
      ry(((p.clientX - r.left) / r.width - 0.5) * 18);
      rx(((p.clientY - r.top) / r.height - 0.5) * -14);
    };
    const leave = () => { rx(0); ry(0); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    // cards fan out on first paint
    const cards = s.querySelectorAll("[data-card]");
    gsap.from(cards, { x: 0, y: 40, rotate: 0, autoAlpha: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, delay: 0.2 });
    return () => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <div ref={wrap} role="img" aria-label={label} className="pointer-events-none absolute inset-y-0 right-[2%] hidden w-[42%] items-center justify-center lg:flex xl:right-[5%]" style={{ perspective: "1200px" }}>
      <div ref={stack} className="relative h-[78%] max-h-[540px] w-[min(100%,380px)]" style={{ transformStyle: "preserve-3d" }}>
        {CARDS.map((c, i) => (
          <figure
            key={i}
            data-card
            className="absolute inset-x-[8%] top-[6%] m-0 aspect-[4/5] overflow-hidden rounded-2xl border border-white/15 bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)]"
            style={{ transform: `translate3d(${c.x}%, ${c.y}%, ${c.z}px) rotate(${c.r}deg)` }}
          >
            <img src={c.src} alt="" loading={i === CARDS.length - 1 ? "eager" : "lazy"} className="h-full w-full object-cover object-top" />
          </figure>
        ))}
        <div className="absolute -bottom-2 left-[2%] flex h-24 w-24 -rotate-[10deg] flex-col items-center justify-center rounded-full bg-[hsl(var(--highlight))] font-display italic leading-none text-foreground shadow-[0_10px_24px_-10px_rgba(0,0,0,0.5)]" style={{ transform: "translateZ(90px) rotate(-10deg)" }}>
          <span className="text-[2.2rem] font-black">48</span>
          <span className="mt-0.5 text-[0.7rem] font-extrabold tracking-[0.06em]">{en ? "HOURS" : "小時"}</span>
        </div>
      </div>
    </div>
  );
}

export function SwiftLiftHero({ variant = "home" }: { variant?: "home" | "start" }) {
  const { lang } = useLanguage();
  const en = lang === "en";
  const start: Cta = { label: en ? "Get my 2 free previews" : "取得 2 個免費預覽", href: "#intake", scroll: "intake" };

  const h1 =
    variant === "start"
      ? en
        ? <>Your Website Exists. Your Phone Should Be <span className="italic text-[hsl(var(--highlight))]">Ringing More.</span></>
        : <>您的網站已存在。<br /><span className="italic text-[hsl(var(--highlight))]">電話應該響更多。</span></>
      : en
        ? <>Your Old Website Is Costing You Customers. <span className="italic text-[hsl(var(--highlight))]">Get a Facelift in 48 Hours.</span></>
        : <>舊網站正在讓您流失客戶。<br /><span className="italic text-[hsl(var(--highlight))]">48 小時改頭換面。</span></>;

  const slides: HeroSlide[] = [
    {
      kind: "designed", canvas: "none", reveal: "fade", textFx: "words",
      content: (
        <div className="relative h-full">
          <CollageStack en={en} label={en ? "Gene's Sausage Shop and other SwiftLift facelifts" : "Gene's Sausage Shop 等 SwiftLift 改版作品"} />
          <div className="relative h-full">
            <Copy
              main
              narrow
              eyebrow={en ? "Website facelift · 2 free previews" : "網站改版 · 2 個免費預覽"}
              title={h1}
              body={en ? "SwiftLift is a done-for-you website facelift service for US small businesses that already have a website. We rebuild yours into 2 new versions in 48 hours. Love one? Pay. Don't? Walk away free." : "SwiftLift 為已經有網站的美國小型企業提供全包式網站改版服務。我們在 48 小時內把您的網站重建成 2 個全新版本。喜歡就付款，不喜歡就免費離開。"}
              primary={start}
              secondary={{ label: en ? "See before & after" : "看改版前後", href: "/portfolio" }}
            />
          </div>
        </div>
      ),
    },
    {
      kind: "photo", src: heroDevices, alt: en ? "Two new website versions on a laptop and phone" : "筆電和手機上的兩個新網站版本", reveal: "shutters", textFx: "chars",
      content: (
        <Copy
          eyebrow={en ? "02 · Ready in 48 hours" : "02 · 48 小時內完成"}
          title={en ? <>Two real websites. <span className="italic text-[hsl(var(--highlight))]">Not mockups.</span></> : <>兩個真的網站，<br /><span className="italic text-[hsl(var(--highlight))]">不是示意圖。</span></>}
          body={en ? "A Classic Facelift and a Growth Facelift: live links you can click through on your phone." : "一個 Classic Facelift、一個 Growth Facelift：可以直接在手機上點擊瀏覽的即時連結。"}
          primary={start}
          secondary={{ label: en ? "How it works" : "如何運作", href: "#process", scroll: "process" }}
        />
      ),
    },
    {
      kind: "photo", src: wallOfSites, srcSm: wallOfSitesSm, alt: en ? "A wall of websites designed by the SwiftLift team" : "SwiftLift 團隊設計的網站作品牆", reveal: "circle", textFx: "lines",
      content: (
        <Copy
          eyebrow={en ? "03 · Real designer, real work" : "03 · 真正的設計師"}
          title={en ? <>500+ websites. <span className="italic text-[hsl(var(--highlight))]">20 years.</span></> : <>500+ 個網站，<br /><span className="italic text-[hsl(var(--highlight))]">20 年經驗。</span></>}
          body={en ? "Every preview is checked by a designer who has built websites for 20 years, not churned out by a template machine." : "每個預覽都由做了 20 年網站的設計師親自把關，不是範本機器量產。"}
          primary={{ label: en ? "See the portfolio" : "看作品集", href: "/portfolio" }}
          secondary={{ label: en ? "About us" : "關於我們", href: "/about" }}
        />
      ),
    },
    {
      kind: "photo", src: twoVersions, srcSm: twoVersionsSm, alt: en ? "An old website next to its two new SwiftLift versions" : "舊網站與兩個 SwiftLift 新版本並排", reveal: "diagonal", textFx: "blur",
      content: (
        <Copy
          eyebrow={en ? "04 · No risk" : "04 · 零風險"}
          title={en ? <>Pay only if you <span className="italic text-[hsl(var(--highlight))]">love one.</span></> : <>喜歡了，<br /><span className="italic text-[hsl(var(--highlight))]">才付款。</span></>}
          body={en ? "Pick your favourite, send 2 rounds of changes, then pay. Love neither? Walk away free." : "選出最喜歡的版本，修改 2 輪後再付款。都不喜歡？免費離開。"}
          primary={start}
          secondary={{ label: en ? "See pricing" : "看價格", href: "#pricing", scroll: "pricing" }}
        />
      ),
    },
  ];

  return (
    <HeroStage
      key={lang + variant}
      slides={slides}
      className={`bg-[hsl(var(--ink))] ${SL_HERO_H}`}
      overlay="linear-gradient(90deg, rgba(10,14,30,0.86) 0%, rgba(10,14,30,0.62) 55%, rgba(10,14,30,0.35) 100%)"
      designedBg="radial-gradient(110% 90% at 78% 45%, hsl(267 55% 30%) 0%, hsl(224 44% 12%) 55%, hsl(224 44% 8%) 100%)"
      accent="hsl(51 100% 68%)"
    />
  );
}
