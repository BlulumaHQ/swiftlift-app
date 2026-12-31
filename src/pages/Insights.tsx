import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import NotFound from "./NotFound";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { insights, type Block, type Insight } from "@/lib/insights";

const bold = (s: string) => s.split(/\*\*([^*]+)\*\*/).map((p, i) => (i % 2 ? <strong key={i} className="font-bold text-foreground">{p}</strong> : p));
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

const Body = ({ b }: { b: Block }) => {
  if (b.t === "h") return <h2 className="mb-4 mt-14 font-display text-[1.75rem] font-black leading-[1.15] tracking-tight md:text-[2.1rem]">{b.x}</h2>;
  if (b.t === "p") return <p className="mb-5 text-[1.08rem] leading-[1.75] text-foreground/80">{bold(b.x)}</p>;
  if (b.t !== "img") {
    const List = b.t;
    return <List className={`mb-6 space-y-2 pl-6 text-[1.08rem] leading-[1.7] text-foreground/80 ${b.t === "ul" ? "list-disc" : "list-decimal"}`}>{b.items.map((x) => <li key={x}>{bold(x)}</li>)}</List>;
  }
  // The old page is small and faded; the new one is a phone-size window you scroll through.
  if (b.view === "before") return <img src={b.src} width={b.w} height={b.h} alt={b.alt} loading="lazy" className="my-7 h-auto w-[220px] rounded-xl border border-border saturate-[.35]" />;
  return (
    <figure className="my-7 w-full max-w-[390px]">
      <div tabIndex={0} role="region" aria-label="The new homepage, scrollable" className="h-[min(740px,78vh)] overflow-y-auto rounded-[28px] border-[7px] border-[hsl(var(--ink))] bg-white shadow-[0_30px_60px_-28px_rgba(14,20,37,.55)]">
        <img src={b.src} width={b.w} height={b.h} alt={b.alt} loading="lazy" className="block h-auto w-full" />
      </div>
      <figcaption className="mt-3 text-sm text-muted-foreground">Scroll inside the phone to see the whole page.</figcaption>
    </figure>
  );
};

const Cta = ({ a }: { a: Insight }) => (
  <section className="bg-[hsl(var(--ink))] px-6 py-20 text-white md:py-24">
    <div className="mx-auto flex max-w-5xl flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
      <div>
        <h2 className="font-display text-[clamp(1.9rem,4vw,2.8rem)] font-black leading-[1.1]">{a.cta.title}</h2>
        <p className="mt-4 max-w-md text-lg text-white/75">{a.cta.body}</p>
      </div>
      <Link to="/#contact" className="sl-cta inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-8 py-4 font-display text-lg font-extrabold">
        Get My 2 Free Previews <ArrowRight size={20} strokeWidth={2.6} aria-hidden="true" />
      </Link>
    </div>
  </section>
);

const Article = ({ a }: { a: Insight }) => (
  <main>
    <article className="px-6 pb-20 pt-28 md:pb-24 md:pt-36">
      <div className="mx-auto max-w-5xl">
        <p className="text-sm text-muted-foreground"><Link to="/insights" className="underline underline-offset-4 hover:text-foreground">Insights</Link> / {day(a.date)}</p>
        <h1 className="mt-4 max-w-4xl font-display text-[2.2rem] font-black leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:text-[3.6rem]">{a.title}</h1>
        <img src={a.cover.src} width={a.cover.w} height={a.cover.h} alt={a.cover.alt} className="mt-9 h-auto w-full rounded-2xl" />
        {a.cover.caption && <p className="mt-3 text-sm text-muted-foreground">{a.cover.caption}</p>}
      </div>
      <div className="mx-auto mt-10 max-w-[680px] md:mt-14">{a.blocks.map((b, i) => <Body key={i} b={b} />)}</div>
    </article>
    <Cta a={a} />
  </main>
);

const List = () => (
  <main className="px-6 pb-24 pt-28 md:pt-36">
    <div className="mx-auto max-w-5xl">
      <h1 className="max-w-3xl text-balance font-display text-[2.2rem] font-black leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:text-[3.6rem]">Why we change what we change</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-foreground/80">Website rebuilds for small shops, section by section, with the reason for each decision.</p>
      <div className="mt-14 space-y-16">
        {insights.map((a) => (
          <Link key={a.slug} to={`/insights/${a.slug}`} className="group grid items-center gap-7 md:grid-cols-[1.4fr_1fr] md:gap-12">
            <img src={a.cover.src} width={a.cover.w} height={a.cover.h} alt={a.cover.alt} className="h-auto w-full rounded-2xl" />
            <div>
              <p className="text-sm text-muted-foreground">{day(a.date)}</p>
              <h2 className="mt-2 font-display text-[1.8rem] font-black leading-[1.12] group-hover:text-[hsl(var(--accent-purple))]">{a.title}</h2>
              <p className="mt-3 leading-relaxed text-foreground/75">{a.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  </main>
);

/** /insights and /insights/:slug */
const Insights = () => {
  const { slug } = useParams();
  const a = insights.find((x) => x.slug === slug);
  if (slug && !a) return <NotFound />;
  return (
    <LanguageProvider>
      <Header />
      {a ? <Article a={a} /> : <List />}
      <Footer />
    </LanguageProvider>
  );
};

export default Insights;
