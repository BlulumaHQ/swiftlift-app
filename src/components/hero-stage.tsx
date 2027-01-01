// Hero 工廠 engine — Revolution-Slider-style hero for React + GSAP.
// Each slide has its own text, its own text entrance and its own reveal transition.
// Slide kinds: "designed" (generic, typographic + interactive canvas) and "photo".
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

export type Reveal = "shutters" | "slices" | "circle" | "diagonal" | "zoom" | "fade";
export type TextFx = "chars" | "words" | "lines" | "blur";
export type Canvas = "flow" | "dots" | "none";

export type HeroSlide = {
  kind: "designed" | "photo";
  src?: string;
  srcSm?: string; // smaller copy for phones
  alt?: string;
  reveal: Reveal;
  textFx: TextFx;
  canvas?: Canvas;
  content: ReactNode; // the slide's own eyebrow / headline / copy / buttons. Headline must carry data-hero-title.
};

type Props = {
  slides: HeroSlide[];
  className?: string;
  overlay?: string; // tint over photos so text passes contrast
  designedBg?: string;
  canvasColor?: string;
  accent?: string;
  aside?: ReactNode; // optional fixed layer (e.g. a form) shown over every slide on desktop
  intervalMs?: number;
  track?: string; // progress-bar track colour (use a dark rgba on light designed slides)
};

const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- interactive canvases for the designed slide ---------- */
function useCanvas(ref: React.RefObject<HTMLCanvasElement | null>, mode: Canvas, color: string, active: boolean) {
  useEffect(() => {
    const cv = ref.current;
    if (!cv || mode === "none") return;
    const ctx = cv.getContext("2d")!;
    let w = 0, h = 0, raf = 0, t = 0;
    const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const small = window.innerWidth < 768;
    const resize = () => {
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top;
    };
    const leave = () => { mouse.tx = -9999; mouse.ty = -9999; };
    resize();
    window.addEventListener("resize", resize);
    // listen on the whole hero: the text layer sits above the canvas and would swallow the events
    const host: HTMLElement | null = cv.closest("section") ?? cv.parentElement;
    host?.addEventListener("pointermove", move);
    host?.addEventListener("pointerleave", leave);
    const still = reduceMotion();
    const draw = () => {
      t += still ? 0 : 0.006;
      mouse.x += (mouse.tx - mouse.x) * 0.08; mouse.y += (mouse.ty - mouse.y) * 0.08;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = color; ctx.fillStyle = color;
      if (mode === "flow") {
        // water-like flow lines that bend away from the cursor
        const lines = small ? 18 : 34;
        for (let i = 0; i < lines; i++) {
          const y0 = (h / (lines - 1)) * i;
          ctx.globalAlpha = 0.12 + 0.5 * (i / lines) * 0.4;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 12) {
            let y = y0 + Math.sin(x * 0.006 + t * 3 + i * 0.35) * 14 + Math.sin(x * 0.013 - t * 2 + i) * 6;
            const dx = x - mouse.x, dy = y - mouse.y, d = Math.hypot(dx, dy);
            if (d < 220) y += (dy / (d || 1)) * (220 - d) * 0.35;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (mode === "dots") {
        // dot grid that swells and pushes away from the cursor
        const gap = small ? 34 : 28;
        for (let x = gap / 2; x < w; x += gap) {
          for (let y = gap / 2; y < h; y += gap) {
            const dx = x - mouse.x, dy = y - mouse.y, d = Math.hypot(dx, dy);
            const f = d < 180 ? (180 - d) / 180 : 0;
            const px = x + (dx / (d || 1)) * f * 18, py = y + (dy / (d || 1)) * f * 18;
            ctx.globalAlpha = 0.18 + f * 0.8;
            ctx.beginPath(); ctx.arc(px, py, 1.6 + f * 3.2 + Math.sin(t * 4 + x * 0.02) * 0.3, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      if (!still && active) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      host?.removeEventListener("pointermove", move);
      host?.removeEventListener("pointerleave", leave);
    };
  }, [ref, mode, color, active]);
}

function DesignedBg({ mode, color, bg, active }: { mode: Canvas; color: string; bg: string; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useCanvas(ref, mode, color, active);
  return (
    <div className="absolute inset-0" style={{ background: bg }}>
      <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />
    </div>
  );
}

/* ---------- photo layer, split into strips for shutter/slice reveals ---------- */
function PhotoLayer({ slide, strips, dir }: { slide: HeroSlide; strips: number; dir: "v" | "h" }) {
  const srcSet = slide.srcSm ? `${slide.srcSm} 900w, ${slide.src} 1600w` : undefined;
  if (strips <= 1)
    return <img data-photo src={slide.src} srcSet={srcSet} sizes="100vw" alt={slide.alt ?? ""} className="absolute inset-0 h-full w-full object-cover object-[65%_center]" />;
  return (
    <div className="absolute inset-0">
      {Array.from({ length: strips }).map((_, i) => (
        <div
          key={i}
          data-strip
          className="absolute overflow-hidden"
          style={
            dir === "v"
              ? { left: `${(100 / strips) * i}%`, top: 0, width: `${100 / strips + 0.2}%`, height: "100%" }
              : { top: `${(100 / strips) * i}%`, left: 0, height: `${100 / strips + 0.2}%`, width: "100%" }
          }
        >
          <img
            data-photo
            src={slide.src}
            srcSet={srcSet}
            sizes="100vw"
            alt={i === 0 ? (slide.alt ?? "") : ""}
            className="absolute max-w-none object-cover object-[65%_center]"
            style={
              dir === "v"
                ? { width: `${strips * 100}%`, height: "100%", left: `${-i * 100}%`, top: 0 }
                : { height: `${strips * 100}%`, width: "100%", top: `${-i * 100}%`, left: 0 }
            }
          />
        </div>
      ))}
    </div>
  );
}

export function HeroStage({
  slides, className = "", overlay = "rgba(0,0,0,.5)", designedBg = "#111", canvasColor = "#fff",
  accent = "#fff", aside, intervalMs = 7000, track = "rgba(255,255,255,.35)",
}: Props) {
  const [cur, setCur] = useState(0);
  // Photos behind the first slide wait until the page itself has loaded, so they never slow the first screen.
  const [photosReady, setPhotosReady] = useState(false);
  useEffect(() => {
    let t = 0;
    const soon = () => { t = window.setTimeout(() => setPhotosReady(true), 1200); };
    if (document.readyState === "complete") soon(); else window.addEventListener("load", soon, { once: true });
    return () => { clearTimeout(t); window.removeEventListener("load", soon); };
  }, []);
  const root = useRef<HTMLElement>(null);
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const texts = useRef<(HTMLDivElement | null)[]>([]);
  const parallax = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);
  // The parent builds `slides` again on every render; reading it from a ref keeps a re-render from replaying the entrance.
  const slidesRef = useRef(slides);
  slidesRef.current = slides;

  const go = useCallback((n: number) => setCur(((n % slides.length) + slides.length) % slides.length), [slides.length]);

  // reveal + text entrance for the active slide
  useEffect(() => {
    gsap.registerPlugin(SplitText);
    const el = layers.current[cur], tx = texts.current[cur];
    if (!el || !tx) return;
    const s = slidesRef.current[cur];
    if (!s) return;
    const opening = first.current; // first screen: headline and button are readable at once, no entrance
    const still = reduceMotion();
    const ctx = gsap.context(() => {
      layers.current.forEach((l, i) => l && gsap.set(l, { zIndex: i === cur ? 2 : 1 }));
      texts.current.forEach((t, i) => t && gsap.set(t, { autoAlpha: i === cur ? 1 : 0 }));
      if (still) { gsap.set(el, { autoAlpha: 1, clipPath: "none" }); return; }
      const tl = gsap.timeline({
        onComplete: () => layers.current.forEach((l, i) => l && i !== cur && gsap.set(l, { autoAlpha: 0 })),
      });
      gsap.set(el, { autoAlpha: 1 });
      const strips = el.querySelectorAll("[data-strip]");
      if (!first.current) {
        if (s.reveal === "shutters" && strips.length)
          tl.fromTo(strips, { scaleY: 0, transformOrigin: (i: number) => (i % 2 ? "top" : "bottom") }, { scaleY: 1, duration: 0.9, ease: "power4.inOut", stagger: 0.07 });
        else if (s.reveal === "slices" && strips.length)
          tl.fromTo(strips, { xPercent: (i: number) => (i % 2 ? 100 : -100) }, { xPercent: 0, duration: 1, ease: "expo.inOut", stagger: 0.06 });
        else if (s.reveal === "circle")
          tl.fromTo(el, { clipPath: "circle(0% at 72% 50%)" }, { clipPath: "circle(150% at 72% 50%)", duration: 1.3, ease: "power3.inOut" });
        else if (s.reveal === "diagonal")
          tl.fromTo(el, { clipPath: "polygon(0 0, 0 0, 0 100%, 0 100%)" }, { clipPath: "polygon(0 0, 130% 0, 100% 100%, 0 100%)", duration: 1.2, ease: "power4.inOut" });
        else if (s.reveal === "zoom")
          tl.fromTo(el, { scale: 1.35, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1.4, ease: "expo.out" });
        else tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, ease: "power2.out" });
      }
      // slow push-in on photos after the reveal
      const photos = el.querySelectorAll("[data-photo]");
      if (photos.length) gsap.fromTo(photos, { scale: 1.08 }, { scale: 1, duration: intervalMs / 1000 + 1.5, ease: "none" });
      // text entrance
      const title = tx.querySelector("[data-hero-title]");
      const rest = tx.querySelectorAll("[data-hero-in]");
      if (title && !opening) {
        const type = s.textFx === "chars" ? "chars,words" : s.textFx === "lines" ? "lines" : "words";
        const split = SplitText.create(title, s.textFx === "lines" ? { type, mask: "lines" } : { type });
        const parts = s.textFx === "chars" ? split.chars : s.textFx === "lines" ? split.lines : split.words;
        const from =
          s.textFx === "chars" ? { yPercent: 110, rotate: 6, autoAlpha: 0 }
          : s.textFx === "lines" ? { yPercent: 105 }
          : s.textFx === "blur" ? { autoAlpha: 0, filter: "blur(14px)", y: 10 }
          : { autoAlpha: 0, y: 28 };
        tl.from(parts, { ...from, duration: 0.9, ease: "expo.out", stagger: s.textFx === "chars" ? 0.025 : 0.07 }, "-=0.45");
      }
      if (rest.length && !opening) tl.from(rest, { autoAlpha: 0, y: 18, duration: 0.7, ease: "power3.out", stagger: 0.1 }, "-=0.5");
    }, root);
    first.current = false;
    // progress bar + autoplay
    if (!still) {
      gsap.fromTo(bar.current, { scaleX: 0 }, { scaleX: 1, duration: intervalMs / 1000, ease: "none" });
      timer.current = setTimeout(() => go(cur + 1), intervalMs);
    }
    return () => { if (timer.current) clearTimeout(timer.current); ctx.revert(); };
  }, [cur, intervalMs, go]);

  // gentle mouse parallax on the text layer (desktop only)
  useEffect(() => {
    const el = root.current, p = parallax.current;
    if (!el || !p || reduceMotion() || window.innerWidth < 1024) return;
    const xTo = gsap.quickTo(p, "x", { duration: 0.8, ease: "power3" });
    const yTo = gsap.quickTo(p, "y", { duration: 0.8, ease: "power3" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo(((e.clientX - r.left) / r.width - 0.5) * -14);
      yTo(((e.clientY - r.top) / r.height - 0.5) * -10);
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);

  return (
    <section ref={root} aria-roledescription="carousel" aria-label="Featured" className={`relative overflow-hidden ${className}`}>
      {slides.map((s, i) => (
        <div key={i} ref={(n) => { layers.current[i] = n; }} className="absolute inset-0" style={{ opacity: i === 0 ? 1 : 0, zIndex: i === 0 ? 2 : 1 }} aria-hidden={i !== cur}>
          {s.kind === "designed" ? (
            <DesignedBg mode={s.canvas ?? "none"} color={canvasColor} bg={designedBg} active={i === cur} />
          ) : (
            <>
              {(photosReady || cur > 0) && <PhotoLayer slide={s} strips={s.reveal === "shutters" ? 8 : s.reveal === "slices" ? 6 : 1} dir={s.reveal === "slices" ? "h" : "v"} />}
              <div className="pointer-events-none absolute inset-0" style={{ background: overlay }} />
            </>
          )}
        </div>
      ))}
      <div ref={parallax} className="relative z-10 h-full">
        {slides.map((s, i) => (
          <div key={i} ref={(n) => { texts.current[i] = n; }} className={i === 0 ? "h-full" : "absolute inset-0"} style={{ opacity: i === 0 ? 1 : 0 }} aria-hidden={i !== cur}>
            {s.content}
          </div>
        ))}
      </div>
      {aside && <div className="pointer-events-none absolute inset-0 z-20 hidden lg:block">{aside}</div>}
      <div className="absolute inset-x-0 bottom-4 z-30 mx-auto flex max-w-[1240px] items-center gap-2 px-5 md:px-10">
        {slides.map((_, i) => (
          <button key={i} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === cur} onClick={() => go(i)} className="flex h-11 w-11 items-center">
            <span className="relative block h-[3px] w-full overflow-hidden" style={{ background: track }}>
              {i === cur && <span ref={bar} className="absolute inset-0 origin-left" style={{ background: accent }} />}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
