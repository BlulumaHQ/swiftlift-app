// Industry landing pages (/website-redesign/:slug).
// Plain data only — no image or "@/..." imports — because scripts/prerenderPlugin.ts
// and scripts/sitemapPlugin.ts import this file in Node at build time.
// Images per case are mapped in src/pages/IndustryPage.tsx.

export type CaseKey =
  | "friendlyDental"
  | "westsideMedical"
  | "phoenixRemodel"
  | "architect57"
  | "genes"
  | "presotea"
  | "studio21"
  | "stylesHair"
  | "onePark"
  | "artsAutomotive";

export interface IndustryPage {
  slug: string;
  /** Short label used in nav/footer and breadcrumbs, e.g. "Dentists" */
  label: string;
  title: string;
  description: string;
  eyebrow: string;
  h1: string;
  /** Answer-first opening under the H1: who, what, where, for whom (2–3 sentences). */
  intro: string;
  /** "Who it's for" line in the Key facts list. */
  audience: string;
  painH2: string;
  pains: string[];
  buildH2: string;
  builds: { title: string; body: string }[];
  cases: CaseKey[];
  faqs: { q: string; a: string }[];
}

export const INDUSTRY_PAGES: IndustryPage[] = [
  {
    slug: "dentists",
    label: "Dentists",
    title: "Dental Website Redesign — See 2 Versions Free | SwiftLift",
    description:
      "Dental website redesign for US practices: 2 live previews in 48 hours, Classic $299 or Growth $499, free hosting. Pay only when you're happy.",
    eyebrow: "Website redesign for dental practices",
    h1: "A dental website that turns visitors into booked patients",
    intro:
      "SwiftLift is a done-for-you website facelift service for dental practices across the United States that already have a website. We rebuild your existing dental site into two modern versions in 48 hours, with booking, services and new-patient details easy to find on a phone. You browse both live previews, choose one, and pay only when you're happy.",
    audience: "Dental practices that already have a website and want it to look modern and bring in more patients",
    painH2: "Signs your dental website is costing you patients",
    pains: [
      "The phone number and booking button are hard to find on mobile",
      "Service pages (implants, Invisalign, cleanings) are thin or missing",
      "Photos of the team and office look outdated — or there are none",
      "The site loads slowly and looks broken on phones",
      "New-patient information, insurance and hours are hard to find",
    ],
    buildH2: "What we build for dental practices",
    builds: [
      {
        title: "Booking-first layout",
        body: "Call and book-appointment buttons stay visible on every page, so a patient is never more than one tap away from contacting you.",
      },
      {
        title: "Clear service pages",
        body: "Each treatment gets its own section in plain language, so patients understand what you offer and search engines can match it.",
      },
      {
        title: "Trust built in",
        body: "Team introductions, office photos, reviews and new-patient details are placed where nervous patients look for reassurance.",
      },
      {
        title: "Fast and mobile-ready",
        body: "Lightweight static sites that load quickly on phones — with basic on-page SEO structure included.",
      },
    ],
    cases: ["friendlyDental", "westsideMedical"],
    faqs: [
      {
        q: "Can you redesign my dental website if it was built by another agency?",
        a: "Yes. Send us your current website address. We use your existing content as the starting point and rebuild it into two new versions. Your current site stays live until you are ready to switch.",
      },
      {
        q: "Can patients book appointments online from the new site?",
        a: "Yes. We link your booking buttons to the scheduling system you already use. Deeper booking integrations are available as a quoted upgrade.",
      },
      {
        q: "How much does a dental website redesign cost?",
        a: "Classic Facelift is $299 USD and Growth Facelift, our conversion-focused layout, is $499 USD. You see both versions and only pay after your revisions, once you're happy.",
      },
      {
        q: "Will the new website store patient health information?",
        a: "No. SwiftLift builds marketing websites. Contact forms are meant for general inquiries; patient records and health information should stay in your practice management software.",
      },
    ],
  },
  {
    slug: "medical-clinics",
    label: "Medical Clinics",
    title: "Medical Clinic Website Redesign: 2 Free Previews | SwiftLift",
    description:
      "Medical clinic website redesign for small US practices: 2 live previews in 48 hours, from $299, free hosting. Pay only when you're happy.",
    eyebrow: "Website redesign for medical clinics",
    h1: "A medical clinic website patients can trust and use",
    intro:
      "SwiftLift is a done-for-you website facelift service for small medical clinics and family practices across the United States. We rebuild your existing site into two modern versions in 48 hours, so patients can quickly find your services, hours and how to book. You browse both live previews, choose one, and pay only when you're happy.",
    audience: "Small medical clinics and family practices that already have a website",
    painH2: "Signs your clinic website is letting patients down",
    pains: [
      "The phone number, hours and address are hard to find on mobile",
      "Services and doctors are listed on one long, crowded page",
      "Booking or new-patient information is missing or out of date",
      "The design looks dated next to other clinics in search results",
      "The site loads slowly and looks broken on phones",
    ],
    buildH2: "What we build for medical clinics",
    builds: [
      {
        title: "Contact-first layout",
        body: "Call and booking buttons stay visible on every page, so a patient is never more than one tap away from reaching your clinic.",
      },
      {
        title: "Clear services and doctors",
        body: "Each service and practitioner is explained in plain language, so patients understand what you offer and search engines can match it.",
      },
      {
        title: "Trustworthy presentation",
        body: "Calm, professional layouts with team introductions, clinic photos and new-patient details where patients look for them.",
      },
      {
        title: "Fast and mobile-ready",
        body: "Lightweight static sites that load quickly on phones — with basic on-page SEO structure included.",
      },
    ],
    cases: ["westsideMedical", "friendlyDental"],
    faqs: [
      {
        q: "How much does a medical clinic website redesign cost?",
        a: "Classic Facelift is $299 USD and Growth Facelift, our conversion-focused layout, is $499 USD. You see both versions and only pay after your revisions, once you're happy.",
      },
      {
        q: "Can you redesign my clinic website if another company built it?",
        a: "Yes. Send us your current website address. We use your existing content as the starting point and rebuild it into two new versions. Your current site stays live until you are ready to switch.",
      },
      {
        q: "Can patients book appointments online from the new site?",
        a: "Yes. We link your booking buttons to the scheduling system you already use. Deeper booking integrations are available as a quoted upgrade.",
      },
      {
        q: "Will the new website store patient health information?",
        a: "No. SwiftLift builds marketing websites. Contact forms are meant for general inquiries; patient records and health information should stay in your clinic's own software.",
      },
    ],
  },
  {
    slug: "contractors",
    label: "Contractors",
    title: "Contractor Website Redesign — 2 Free Previews | SwiftLift",
    description:
      "Contractor website redesign for US remodelers and builders: 2 live previews in 48 hours, from $299, free hosting. Pay only when you're happy.",
    eyebrow: "Website redesign for contractors & remodelers",
    h1: "A contractor website that wins more estimate requests",
    intro:
      "SwiftLift is a done-for-you website facelift service for contractors, remodelers and builders across the United States that already have a website. We rebuild your existing site into two modern versions in 48 hours that put your projects, service area and quote request front and center. You choose the one you like and pay only when you're happy.",
    audience: "Remodelers, general contractors, builders and specialty trades that already have a website",
    painH2: "Signs your contractor website is losing jobs",
    pains: [
      "Your best project photos are buried or missing",
      "Visitors can't quickly tell which services and areas you cover",
      "There's no clear 'Get a Free Estimate' path on mobile",
      "The site looks older than the quality of your work",
      "Reviews and licensing details are hard to find",
    ],
    buildH2: "What we build for contractors",
    builds: [
      {
        title: "Project-first galleries",
        body: "Before-and-after and finished-project photos are given room to sell your workmanship.",
      },
      {
        title: "Estimate request flow",
        body: "A short quote form and click-to-call buttons on every page turn browsing into real leads.",
      },
      {
        title: "Services & service area",
        body: "Clear sections for each service you offer and the cities you cover — helpful to homeowners and to local search.",
      },
      {
        title: "Credibility signals",
        body: "Reviews, years in business, licensing and insurance details placed where homeowners look for them.",
      },
    ],
    cases: ["phoenixRemodel", "architect57"],
    faqs: [
      {
        q: "Do you build websites for general contractors, remodelers and specialty trades?",
        a: "Yes. Remodelers, general contractors, builders and specialty trades all share the same need: show the work, explain the services and make it easy to request a quote.",
      },
      {
        q: "Can I add new project photos after launch?",
        a: "Yes. Send us new photos and we will add them for $45 USD per edit, or join the Care Plan ($135 USD/year), which includes up to 2 small edits every month.",
      },
      {
        q: "How long does a contractor website redesign take?",
        a: "You receive two live previews within 48 hours of submitting your current website. After you choose a version and pay, launch typically follows within a few days.",
      },
      {
        q: "Do I need to have a website already?",
        a: "SwiftLift specializes in redesigning existing websites. If you are starting from scratch, visit our Lead Designer at Sonykun Design (sonykundesign.com) for a custom quote.",
      },
    ],
  },
  {
    slug: "restaurants",
    label: "Restaurants",
    title: "Restaurant Website Redesign — See 2 Versions Free | SwiftLift",
    description:
      "Restaurant website redesign for US food businesses: menu, hours and location up front. 2 live previews in 48 hours, from $299. Pay when happy.",
    eyebrow: "Website redesign for restaurants & food businesses",
    h1: "A restaurant website that gets people through the door",
    intro:
      "SwiftLift is a done-for-you website facelift service for restaurants and food businesses across the United States that already have a website. We rebuild your existing site into two modern versions in 48 hours, with your menu, hours and location up front on every phone. You browse both live previews, choose one, and pay only when you're happy.",
    audience: "Restaurants and food businesses that already have a website",
    painH2: "Signs your restaurant website is turning diners away",
    pains: [
      "Your menu is a PDF or an image that's hard to read on a phone",
      "Hours, address and parking info take too long to find",
      "Food photos don't do your dishes justice",
      "Ordering, reservation or delivery links are missing or broken",
      "The site still shows old prices or old seasonal specials",
    ],
    buildH2: "What we build for restaurants",
    builds: [
      {
        title: "Mobile-friendly menus",
        body: "Your menu as real text on the page — readable on any phone and visible to search engines.",
      },
      {
        title: "Hours, map & directions up front",
        body: "The information diners need most is visible within seconds, on every device.",
      },
      {
        title: "Food-first visuals",
        body: "Layouts that give your dishes and space room to look as good as they taste.",
      },
      {
        title: "Order & reserve buttons",
        body: "Prominent links to the ordering, delivery or reservation platforms you already use.",
      },
    ],
    cases: ["genes", "presotea"],
    faqs: [
      {
        q: "Can you put my menu on the website instead of a PDF?",
        a: "Yes. We build your menu into the page as real text, which reads better on phones and helps search engines understand what you serve.",
      },
      {
        q: "Can I link to my online ordering or reservations?",
        a: "Yes. We add clear buttons to the ordering, delivery or reservation services you already use.",
      },
      {
        q: "How do I update menu prices later?",
        a: "Send us the changes. Edits are $45 USD each, or join the Care Plan ($135 USD/year), which includes up to 2 small edits every month.",
      },
      {
        q: "Can you build an online store for my food products?",
        a: "SwiftLift sites are fast static websites and don't include shopping carts. For e-commerce, visit our Lead Designer at Sonykun Design (sonykundesign.com).",
      },
    ],
  },
  {
    slug: "salons",
    label: "Salons & Spas",
    title: "Salon & Spa Website Redesign — 2 Free Previews | SwiftLift",
    description:
      "Salon & spa website redesign for US hair salons, beauty salons and spas: 2 live previews in 48 hours, from $299. Pay only when you're happy.",
    eyebrow: "Website redesign for salons & spas",
    h1: "A salon website as polished as your work",
    intro:
      "SwiftLift is a done-for-you website facelift service for hair salons, beauty salons and spas across the United States that already have a website. We rebuild your existing site into two modern, on-brand versions in 48 hours that showcase your services and make booking effortless. You browse both live previews, choose one, and pay only when you're happy.",
    audience: "Hair salons, beauty salons and spas that already have a website",
    painH2: "Signs your salon website is losing bookings",
    pains: [
      "The 'Book Now' button is hard to find, especially on mobile",
      "Service menus and prices are out of date or missing",
      "Your portfolio of work isn't showcased",
      "The look of the site doesn't match the experience in your chair",
      "Stylist bios and specialties are missing",
    ],
    buildH2: "What we build for salons & spas",
    builds: [
      {
        title: "Book-now everywhere",
        body: "Booking buttons linked to the scheduling app you already use, visible on every page.",
      },
      {
        title: "Clear service menu",
        body: "Services and pricing laid out so clients know what to book before they arrive.",
      },
      {
        title: "Portfolio & team",
        body: "Space for your best work and your stylists, so clients can choose who they want.",
      },
      {
        title: "A premium look",
        body: "Typography, color and imagery that match the feel of your space.",
      },
    ],
    cases: ["studio21", "stylesHair"],
    faqs: [
      {
        q: "Will my booking app work with the new website?",
        a: "Yes. We link your Book Now buttons to the online booking system you already use.",
      },
      {
        q: "Can you show each stylist's work and specialties?",
        a: "Yes. Team and portfolio sections are part of the redesign, built from the photos and details you provide.",
      },
      {
        q: "How much does a salon website redesign cost?",
        a: "Classic Facelift is $299 USD and Growth Facelift, our conversion-focused layout, is $499 USD. You see both versions live and only pay once you're happy.",
      },
      {
        q: "What if I don't like either preview?",
        a: "You are under no obligation. You only pay if you choose a version to launch.",
      },
    ],
  },
  {
    slug: "real-estate",
    label: "Real Estate",
    title: "Realtor Website Redesign — 2 Free Previews | SwiftLift",
    description:
      "Real estate website redesign for US realtors and teams: 2 live previews in 48 hours, from $299, free hosting. Pay only when you're happy.",
    eyebrow: "Website redesign for realtors & real estate",
    h1: "A real estate website that makes you look like the obvious choice",
    intro:
      "SwiftLift is a done-for-you website facelift service for realtors, real estate teams and property businesses across the United States that already have a website. We rebuild your existing site into two polished versions in 48 hours that put your listings, your track record and your contact details where they count. You browse both live previews, choose one, and pay only when you're happy.",
    audience: "Individual agents, teams and property businesses that already have a website",
    painH2: "Signs your real estate website is holding you back",
    pains: [
      "Your site looks like a template every other agent uses",
      "Featured properties and sold listings are hard to browse",
      "There's no clear way for sellers to request a home valuation",
      "Your personal brand and local expertise don't come through",
      "Contact details and a headshot aren't visible on mobile",
    ],
    buildH2: "What we build for real estate professionals",
    builds: [
      {
        title: "Property-first presentation",
        body: "Large, clean property layouts that let your listings and photography shine.",
      },
      {
        title: "Lead capture",
        body: "Valuation and contact forms positioned to turn browsing buyers and sellers into conversations.",
      },
      {
        title: "Personal brand",
        body: "Your story, local expertise and testimonials presented with confidence.",
      },
      {
        title: "Mobile-ready",
        body: "Fast pages that look sharp on the phones your clients are using.",
      },
    ],
    cases: ["onePark"],
    faqs: [
      {
        q: "Can the website show my MLS listings automatically?",
        a: "SwiftLift sites showcase featured properties you select. Automatic MLS/IDX feeds require a custom integration — ask our Lead Designer at Sonykun Design (sonykundesign.com).",
      },
      {
        q: "Do you work with real estate teams and brokerages?",
        a: "Yes. Individual agents, teams and property businesses all use the same two-preview process.",
      },
      {
        q: "How much does a realtor website redesign cost?",
        a: "Classic Facelift is $299 USD and Growth Facelift, our conversion-focused layout, is $499 USD. You see both versions and only pay once you're happy.",
      },
      {
        q: "Can I keep my current domain name?",
        a: "Yes. You keep full ownership of your domain, and we help connect it to your new site when you're ready to launch.",
      },
    ],
  },
  {
    slug: "auto-repair",
    label: "Auto Repair",
    title: "Auto Repair Shop Website Redesign — 2 Free Previews | SwiftLift",
    description:
      "Auto repair shop website redesign for US mechanics: 2 live previews in 48 hours, from $299, free hosting. Pay only when you're happy.",
    eyebrow: "Website redesign for auto repair shops",
    h1: "An auto repair website that earns trust before the first call",
    intro:
      "SwiftLift is a done-for-you website facelift service for auto repair shops and mechanics across the United States that already have a website. We rebuild your existing site into two modern versions in 48 hours that show what you fix, why drivers can trust you and how fast they can get in. You browse both live previews, choose one, and pay only when you're happy.",
    audience: "Auto repair shops and mechanics that already have a website",
    painH2: "Signs your shop's website is sending customers elsewhere",
    pains: [
      "Services you offer aren't clearly listed",
      "There's no easy way to call or request an appointment on mobile",
      "Hours, location and warranty info are hard to find",
      "Reviews and certifications aren't shown",
      "The site looks like it hasn't been updated in years",
    ],
    buildH2: "What we build for auto repair shops",
    builds: [
      {
        title: "Service menu",
        body: "Brakes, diagnostics, maintenance and more — listed clearly so drivers know you can help.",
      },
      {
        title: "Call & book buttons",
        body: "One tap to call or request service, on every page and every device.",
      },
      {
        title: "Trust signals",
        body: "Reviews, certifications, warranties and years in business, where customers look for them.",
      },
      {
        title: "Local information",
        body: "Hours, map and directions up front for drivers nearby.",
      },
    ],
    cases: ["artsAutomotive"],
    faqs: [
      {
        q: "Can customers request an appointment from the website?",
        a: "Yes. Every redesign includes a contact form and click-to-call buttons; we can also link to an online booking tool you already use.",
      },
      {
        q: "How fast will I see my previews?",
        a: "You receive two live, clickable previews within 48 hours of submitting your current website.",
      },
      {
        q: "How much does an auto repair website redesign cost?",
        a: "Classic Facelift is $299 USD and Growth Facelift, our conversion-focused layout, is $499 USD. You only pay for the version you choose, once you're happy.",
      },
      {
        q: "Is hosting included?",
        a: "Yes. Hosting is free forever with no monthly fees. The optional Care Plan is $135 USD/year and includes up to 2 small edits every month.",
      },
    ],
  },
];

export const industryBySlug = (slug: string | undefined) =>
  INDUSTRY_PAGES.find((p) => p.slug === slug);
