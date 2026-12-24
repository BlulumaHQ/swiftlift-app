// Starting points for a homepage design, so that no two clients get the same page.
// These are NOT rules and NOT templates. A card is one sentence that starts a designer thinking; the page bends it, joins two, or
// drops it for something better. Add cards freely. What every page must do (be readable, true, usable on a phone) is not here.
// What the last pages used is remembered in auto_previews.qc.dna; those cards are out of the deck until ten other pages have passed.

type Cards = Record<string, string>;
export type Suit = "hero" | "footer" | "nav" | "flow" | "type" | "ground" | "delight";
export type Dna = Partial<Record<Suit, string>> & { font?: string; summary?: string };

export const DECK: Record<Suit, Cards> = {
  hero: {
    "cut-out": "One object of the trade, cut out of its background and shown enormous on a plain field, running off the edge of the screen; words sit in the space it leaves",
    "word-behind": "One giant word stands behind the cut-out subject, so the subject overlaps the letters and the screen has real depth",
    "cinema": "A single breathtaking full-screen photograph that is left alone; the words are small, in one corner, and very sure of themselves",
    "poster": "A printed poster made of type only: strict grid, extreme scale contrast, a photo just peeking in from the fold",
    "two-doors": "The screen is two halves for the two kinds of customer they have; the half you point at or tap grows and shows its own scene",
    "mosaic": "A wall of photos in unequal tiles fills the whole screen edge to edge and the headline simply owns one of the tiles",
    "table-top": "Seen straight from above: tools, materials or samples laid out on a bench, and each object is the way into one service",
    "territory": "Their service area is the hero: a large quiet map or skyline drawn in simple shapes with the town names set as type",
    "tool-first": "The hero is the useful thing itself: a question, picker or price finder made from their real facts, with a strong photo behind or beside it",
    "seen-through": "A photograph seen through one huge shape: a letter or form from their logo, a keyhole, a tyre, a window pane",
    "film-strip": "A row of tall photos runs sideways past the edge of the screen, dragged by hand or moved by scrolling; the headline rides over the seam",
    "magazine": "A magazine cover: masthead, one portrait-format picture, the services as cover lines around the subject",
    "paper": "A real paper object of the trade is the hero (job card, tag, order pad, blueprint, logbook) lying on a photographed or coloured surface, and its lines carry the headline and the action",
    "cutaway": "A large precise cutaway or section drawing of the thing they work on, with short labels that name what they do to each part",
    "it-opens": "The trade's own object is the interface: a sash slides up, a lid lifts, a cover unrolls, a garage door rises, and the scene behind it appears",
    "journey": "A tall scene that starts here and goes on down the page: climb down a tree, follow a pipe, walk through the shop",
    "framed": "A generous margin in the brand colour surrounds one picture, like a print in a mount, and the words run in the margin",
    "question": "The page opens by asking what the customer is thinking right now, very large, and the answers are big tappable lines that change the picture",
    "prints": "A loose stack of photo prints or swatches, overlapping and turned a little, that spreads or shuffles under the pointer",
    "lamp": "The scene is dim and the pointer (or a slow sweep on phones) is a lamp that shows the finished, lit version underneath",
    "timetable": "Time is the layout: opening hours, a day with them, or the steps of a job drawn as one long line across the screen",
    "close-up": "An extreme close-up of a texture they know by heart fills the screen (grain, weave, brushed steel, bark, fur) with one short line set into it",
  },
  footer: {
    "door-sign": "A shop-door sign: open or closed right now worked out from their real hours, the address and how to get there",
    "last-picture": "One full-width photograph ends the story; contact details are small and calm at its edge",
    "colophon": "Almost nothing: a wide quiet field with one small, beautifully set paragraph that holds every detail",
    "postcard": "A card or letter to them that the visitor fills in, with real lines, a stamp and the address side already written",
    "index": "The whole business as an alphabetical index in columns of small type, every service and town a link",
    "real-logo": "Their real logo file, very large, standing on its own colour",
    "two-ways": "Two big halves with two different next steps (call now, or send photos; daycare or grooming)",
    "receipt": "A receipt or claim ticket that adds up what the visitor gets, with the contact details as its header",
    "hero-returns": "The object from the first screen comes back, finished: window closed, tree now a clean lawn, car handed over",
    "route": "Directions as a drawing: the main road, the cross street, the turn, and their door",
    "owner-note": "A short signed-off note in the voice of the business, set like a letter, using only facts from their site",
    "timeline-end": "The line that ran through the page arrives here and stops at the next step",
    "big-number": "The phone number across the whole width",
    "ground": "The page literally lands: floor, lawn, workbench or road runs along the bottom and the details stand on it",
    "business-card": "One oversized business card on a surface, front and back, that turns when you point at it",
  },
  nav: {
    "bar": "A normal quiet bar",
    "pill": "A small floating capsule that sits over the picture",
    "rail": "A narrow vertical rail at the left on desktop, a normal bar on phones",
    "centred": "Logo in the middle, links split to its left and right",
    "over-photo": "No bar at all: logo and links stand directly on the hero",
    "two-row": "A thin practical line on top (hours, area, phone), the logo and links below",
    "corners": "Logo, menu, phone and address each hold one corner of the first screen",
    "bottom-dock": "The links sit along the bottom edge of the first screen, then stay at the top",
    "wide-index": "The links are part of the hero, set large as a list",
  },
  flow: {
    "one-scene": "One continuous scene without section borders; the background changes slowly as you go down",
    "chapters": "Few, very tall chapters with one strong picture each",
    "article": "Reads like a good magazine feature: columns, captions, pull lines, pictures that break the column",
    "catalogue": "A catalogue: dense, orderly rows with numbers, names and small pictures; pointing at a row brings up its large picture",
    "shelf": "Things stand on shelves you move sideways",
    "bento": "Unequal tiles of picture, fact, map and action fitted tightly together",
    "pinned": "A title or picture stays in place while its text moves past it",
    "layers": "Pictures and colour fields overlap across section borders",
    "ledger": "A ledger or spec sheet: rules, columns, exact facts, beautiful tables",
    "path": "One line runs through the whole page and the steps hang from it",
    "day": "Morning to evening: the page follows a day with them and its light changes",
    "gallery": "Pictures first, large and many; words only as captions",
    "stack": "Full-width panels that slide over each other like cards",
  },
  type: {
    "condensed": "Tall condensed grotesque, workshop poster",
    "book-serif": "Warm book serif with real italics",
    "slab": "Sturdy slab serif, stamped on a crate",
    "wide": "Calm wide grotesque, set not too large",
    "soft": "Soft rounded sans, friendly",
    "precise": "Small, precise humanist sans with a lot of air",
    "technical": "Technical sans with a monospaced partner for measures and facts",
    "sharp-serif": "Sharp high-contrast serif, elegant",
    "geometric": "Clean geometric sans",
    "hand": "Plain sans plus one sign-painter or hand-lettered face for a few words",
    "chunky": "Chunky playful display",
    "old-style": "Old newspaper mix: a black grotesque with a text serif",
  },
  ground: {
    "paper": "Soft paper white with ink and one brand colour",
    "deep": "Dark and rich from top to bottom, lit by the photographs",
    "flood": "The brand colour floods whole screens, with white and one dark",
    "photo-led": "Hardly any flat colour; the photographs are the colour",
    "tint": "Pale tints of the brand colour change from section to section",
    "material": "Real photographed material of the trade as the ground (wood, steel, felt, canvas, soil)",
    "mono-spot": "Black, white and grey photographs with a single spot of the brand colour",
    "two-tone": "Two brand colours meet on a hard edge and trade places down the page",
    "bright": "White, bright and airy, colour only in the pictures",
  },
  delight: {
    "draws-itself": "A line drawing draws itself while the visitor scrolls",
    "handle": "Something can be grabbed and moved, and it behaves like the real thing",
    "live-now": "The page knows the time: open now, closing in 2 hours, next free day",
    "swap-material": "Choose a material, colour or finish and the picture changes",
    "follow": "The object turns, tilts or looks toward the pointer",
    "measure": "A ruler, gauge or counter reacts to scrolling and says something true",
    "sound-off": "A tiny loop, purely visual, of the thing at work (saw blade, flame, wagging tail) in CSS or SVG",
    "peel": "A corner, cover or tape peels back to show what is underneath",
    "sort": "Tap what you have and everything else steps back",
    "light": "Light travels over a surface when the pointer passes",
    "hover-photo": "Names in a list bring up a photo that follows the pointer",
    "stamp": "Finishing a small task stamps, ticks or tags something on the page",
  },
};

const SUITS = Object.keys(DECK) as Suit[];

/** The cards nobody used on the last pages, as text for the designer. Cast cards are the art director's first choice for this client. */
export function hand(recent: Dna[], cast: Dna = {}): string {
  const out = SUITS.map((s) => {
    const used = new Set(recent.map((d) => d[s]).filter(Boolean));
    const free = Object.entries(DECK[s]).filter(([k]) => !used.has(k) || cast[s] === k);
    const first = cast[s] && DECK[s][cast[s]!] ? `\n  First choice for this client: ${cast[s]}` : "";
    return `${s.toUpperCase()}${first}\n${free.map(([k, t]) => `  ${k}: ${t}`).join("\n")}`;
  });
  return out.join("\n\n");
}
export function taken(recent: Dna[]): string {
  return recent.map((d) => `- ${SUITS.map((s) => d[s]).filter(Boolean).join(" / ")}${d.font ? ` / ${d.font}` : ""}${d.summary ? `. ${d.summary}` : ""}`).join("\n") || "- nothing yet";
}
