// Per-route <title>/description for indexable marketing pages.
// Used at build time by scripts/prerenderPlugin.ts (static HTML per route) and
// at runtime by the pages themselves, so both stay in sync. No "@/..." imports.
import { INDUSTRY_PAGES } from "./industryContent";
import { INSIGHTS_META, insights } from "./insights";

export const SITE = "https://swiftlift.app";

export const SEO_ROUTES: Record<string, { title: string; description: string }> = {
  "/": {
    title: "Website Facelift & Redesign for Small Businesses | SwiftLift",
    description:
      "Done-for-you website facelift for US small businesses: 2 live redesigns in 48 hours, Classic $299 or Growth $499, free hosting. Pay only when happy.",
  },
  "/portfolio": {
    title: "Website Facelift Portfolio — Before & After | SwiftLift",
    description:
      "Real small business website makeovers. See each before and after, plus the Classic and Growth Facelift versions every client chose from.",
  },
  "/features": {
    title: "Website Facelift Features & Add-ons | SwiftLift",
    description:
      "What every SwiftLift facelift includes — mobile design, contact form, basic SEO, free hosting — plus add-ons like booking forms, extra pages and SEO.",
  },
  "/about": {
    title: "About SwiftLift — Fast Website Facelifts by Sony Lin",
    description:
      "SwiftLift is run by Lead Designer Sony Lin: 20 years and 500+ websites, plus an AI system that rebuilds your existing site fast and affordably.",
  },
  "/work-with-us": {
    title: "White Label Website Partner Program for Designers & Agencies | SwiftLift",
    description:
      "Sell website facelifts under your own brand. Build Partner: we build at 30% off. White-label System: your own SwiftLift pipeline for $2,500 setup + $99/month.",
  },
  "/faq": {
    title: "Website Facelift FAQ — Pricing, Timeline & Hosting | SwiftLift",
    description:
      "Website facelift FAQ: what SwiftLift is, how much it costs ($299 or $499), how long it takes (48-hour previews), revisions, free hosting and domains.",
  },
  "/hosting-guide": {
    title: "Free Website Hosting & Care Plan | SwiftLift",
    description:
      "Every SwiftLift website gets fast, secure hosting with SSL free forever. Need changes? $45 per edit, or the $135/year Care Plan with 2 edits a month.",
  },
  "/privacy": {
    title: "Privacy Policy | SwiftLift",
    description: "How SwiftLift collects, uses and protects your information.",
  },
  "/terms": {
    title: "Terms of Service | SwiftLift",
    description: "The terms that apply to SwiftLift website redesign and hosting services.",
  },
  "/insights": INSIGHTS_META,
  ...Object.fromEntries(insights.map((a) => [`/insights/${a.slug}`, { title: a.seoTitle, description: a.description }])),
  ...Object.fromEntries(
    INDUSTRY_PAGES.map((p) => [`/website-redesign/${p.slug}`, { title: p.title, description: p.description }]),
  ),
};
