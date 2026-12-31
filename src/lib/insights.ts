// Insight articles (English only). Newest first. No "@/..." imports: build scripts read this file too.
export type Block =
  | { t: "p"; x: string }
  | { t: "h"; x: string }
  | { t: "ul"; items: string[] }
  | { t: "ol"; items: string[] }
  | { t: "img"; src: string; alt: string; w: number; h: number; view?: "before" | "after" };

export interface Insight {
  slug: string;
  date: string;
  title: string;
  seoTitle: string;
  description: string;
  cover: { src: string; w: number; h: number; alt: string; caption?: string };
  blocks: Block[];
  cta: { title: string; body: string };
}

export const INSIGHTS_META = {
  title: "Website Redesign Insights for Small Businesses | SwiftLift",
  description: "Before-and-after website rebuilds for US small businesses, with the reason behind every change.",
};

export const insights: Insight[] = [{
  "slug": "dog-grooming-website-before-after",
  "date": "2026-12-31",
  "title": "Before and after: a dog grooming website rebuild",
  "seoTitle": "Before and After: A Dog Grooming Website Rebuild | SwiftLift",
  "description": "See what changes when an old dog grooming website is rebuilt for people booking from a phone, section by section, with the reason for each change.",
  "cover": {
    "src": "/images/insights/dog-grooming-website-before-after.webp",
    "alt": "A muddy dog in the back seat beside a phone showing the rebuilt Cedar and Suds demo homepage",
    "w": 1536,
    "h": 1024,
    "caption": "Cedar and Suds is a demonstration business."
  },
  "blocks": [
    {
      "t": "p",
      "x": "Picture someone in a parking lot with a muddy dog in the back seat. They search \"dog groomer near me\", tap the first three results, and call whoever makes it easiest. Your website has about as long as that takes."
    },
    {
      "t": "p",
      "x": "Cedar and Suds is a demonstration business we made up, so we can show every decision without putting a real shop on the spot. The problems are ones we see on older grooming sites again and again."
    },
    {
      "t": "h",
      "x": "Before"
    },
    {
      "t": "img",
      "src": "/images/insights/dog-grooming-website-before.webp",
      "alt": "The old Cedar and Suds demo homepage on a phone",
      "w": 780,
      "h": 1966,
      "view": "before"
    },
    {
      "t": "ul",
      "items": [
        "The first thing on the page is a slideshow. The phone number is at the very bottom.",
        "Services are listed in one long paragraph, with no prices.",
        "The price list is a PDF, so on a phone you have to pinch and drag to read it.",
        "The photos are small and show the lobby, not the dogs.",
        "The only way to book is a contact form that says \"Message\"."
      ]
    },
    {
      "t": "p",
      "x": "None of this looks terrible on a desktop. On a phone, in a parking lot, it means calling the next shop."
    },
    {
      "t": "h",
      "x": "After"
    },
    {
      "t": "img",
      "src": "/images/insights/dog-grooming-website-after.webp",
      "alt": "The rebuilt Cedar and Suds demo homepage on a phone",
      "w": 780,
      "h": 8334,
      "view": "after"
    },
    {
      "t": "p",
      "x": "**The first screen has a job.** One large photo of a freshly groomed dog, one line that says \"Dog grooming in [town]\", and two buttons: Call and Request a time. Both stay within thumb reach."
    },
    {
      "t": "p",
      "x": "**Services become a menu.** Bath and brush, full groom, nails, puppy's first visit. Each gets a starting price and a rough time. Owners with a nervous dog or a big coat can see where they fit before they call."
    },
    {
      "t": "p",
      "x": "**The form asks what a groomer needs to know.** Dog's name, breed or size, last groom, anything to be careful about. Four quick questions save a phone call, and the shop can answer with a real time."
    },
    {
      "t": "p",
      "x": "**The photos show the work.** Before-and-after pairs of actual dogs sell grooming better than any paragraph. For a real shop we use your own photos."
    },
    {
      "t": "p",
      "x": "**The details owners look for are easy to find.** Hours, parking, vaccination rules and the cancellation policy sit on one short page."
    },
    {
      "t": "h",
      "x": "What we kept"
    },
    {
      "t": "p",
      "x": "The name, the logo, the colors people recognize, and the web address. A rebuild should feel like the same shop after a good renovation. Regular customers shouldn't wonder whether you've been sold."
    },
    {
      "t": "h",
      "x": "Why we show you two versions"
    },
    {
      "t": "p",
      "x": "A groomer who is booked solid and one who just opened need different homepages. So we make two: a clean one that puts your work first, and one built around getting the booking. You open both on your own phone and pick."
    },
    {
      "t": "p",
      "x": "In one of our own test runs this December, the time from sending the request form to receiving both drafts was 9 minutes 46 seconds. A real shop gets both within 48 hours, and a designer finishes the version you choose before it goes live."
    },
    {
      "t": "p",
      "x": "You see both versions before you pay anything. The Classic rebuild is $299 and the Growth version is $499, one time, with hosting included. You pay when you're happy with the site, right before it goes live."
    }
  ],
  "cta": {
    "title": "Have an older site?",
    "body": "Send us the address and see two new homepages for your shop, free."
  }
}];
