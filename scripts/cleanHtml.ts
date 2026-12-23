// Turns a server-rendered page into plain semantic HTML: headings, paragraphs, lists, links.
// Same words the visitor sees, without layout markup, icons or decoration.
import { JSDOM } from "jsdom";

const DROP = "script,style,svg,img,picture,video,canvas,iframe,input,textarea,select,button,noscript,header,[aria-hidden=true],[hidden],[data-prerender-skip]";
const BLOCK = new Set(["DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "NAV", "ASIDE", "P", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "DL", "DT", "DD", "FORM", "FIGURE", "FIGCAPTION", "BLOCKQUOTE", "BR", "HR", "LABEL", "FIELDSET"]);
const KEEP: Record<string, string> = { H1: "h1", H2: "h2", H3: "h3", H4: "h4", H5: "h5", H6: "h6", UL: "ul", OL: "ol", LI: "li", TABLE: "table", THEAD: "thead", TBODY: "tbody", TR: "tr", TD: "td", TH: "th", DL: "dl", DT: "dt", DD: "dd", BLOCKQUOTE: "blockquote", FOOTER: "footer", NAV: "nav" };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const squash = (s: string) => s.replace(/[\s\u00a0]+/g, " ");

const hasBlock = (el: Element): boolean => [...el.children].some((c) => BLOCK.has(c.tagName) || hasBlock(c));

/** Accordions and option pickers are buttons but hold real text (FAQ questions, quote options): keep the words. */
function unwrapTextButtons(doc: Document) {
  for (const b of [...doc.querySelectorAll("button[aria-expanded], button[aria-controls], button[aria-pressed]")]) {
    const s = doc.createElement("div");
    while (b.firstChild) s.append(b.firstChild);
    b.replaceWith(s);
  }
}

/** Two elements side by side (number + label) are separate words on screen, so keep a space between them. */
const inlineAll = (nodes: Node[]): string =>
  nodes.map((n, i) => (i > 0 && n.nodeType === 1 && nodes[i - 1].nodeType === 1 ? " " : "") + inline(n)).join("");

function inline(node: Node): string {
  if (node.nodeType === 3) return esc(node.textContent ?? "");
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  if (el.tagName === "BR") return " ";
  const inner = inlineAll([...el.childNodes]);
  if (el.tagName === "A") {
    const href = el.getAttribute("href");
    const text = squash(inner).trim() || esc(el.getAttribute("aria-label") ?? "");
    return text && href ? ` <a href="${esc(href)}">${text}</a> ` : text;
  }
  return inner;
}

function block(el: Element): string {
  const tag = KEEP[el.tagName];
  const isHeading = /^H[1-6]$/.test(el.tagName);
  if (isHeading || !hasBlock(el)) {
    const label = isHeading ? el.getAttribute("aria-label") : null;
    const text = squash(label ? esc(label) : inlineAll([...el.childNodes])).trim();
    return text ? `<${tag ?? "p"}>${text}</${tag ?? "p"}>` : "";
  }
  let out = "";
  let run: Node[] = [];
  const flush = () => {
    const t = squash(inlineAll(run)).trim();
    run = [];
    if (t) out += `<p>${t}</p>`;
  };
  for (const n of [...el.childNodes]) {
    if (n.nodeType === 1 && (BLOCK.has((n as Element).tagName) || hasBlock(n as Element))) {
      flush();
      out += block(n as Element);
    } else run.push(n);
  }
  flush();
  return out && tag ? `<${tag}>${out}</${tag}>` : out;
}

export function cleanHtml(html: string): string {
  const doc = new JSDOM(`<body>${html}</body>`).window.document;
  unwrapTextButtons(doc);
  doc.querySelectorAll(DROP).forEach((e) => e.remove());
  const seen = new Set<string>();
  // Carousels and marquees repeat their items; keep each block of text once.
  return block(doc.body).replace(/<(p|h[2-6])>([\s\S]*?)<\/\1>/g, (m) => (seen.has(m) ? "" : (seen.add(m), m)));
}
