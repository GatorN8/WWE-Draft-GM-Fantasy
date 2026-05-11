const SOURCES = [
  ["Raw", "WWE Raw preview match card tonight announced matches when:7d"],
  ["SmackDown", "WWE SmackDown preview match card tonight announced matches when:7d"],
  ["PLE", "WWE premium live event match card upcoming WWE PLE announced matches when:30d"],
  ["Cageside Seats", "site:cagesideseats.com WWE Raw SmackDown preview match card when:7d"],
  ["CBS Sports", "site:cbssports.com/wwe WWE preview match card when:14d"]
];

function decodeHtml(value = "") {
  return value
    .replaceAll("<![CDATA[", "")
    .replaceAll("]]>", "")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function getTag(block = "", tagName = "") {
  const open = "<" + tagName;
  const close = "</" + tagName + ">";
  const lower = block.toLowerCase();
  const start = lower.indexOf(open.toLowerCase());
  if (start === -1) return "";
  const openEnd = block.indexOf(">", start);
  if (openEnd === -1) return "";
  const end = lower.indexOf(close.toLowerCase(), openEnd);
  if (end === -1) return "";
  return decodeHtml(block.slice(openEnd + 1, end).trim());
}

function getItems(xml = "") {
  const items = [];
  const lower = xml.toLowerCase();
  let searchFrom = 0;
  while (items.length < 30) {
    const start = lower.indexOf("<item>", searchFrom);
    if (start === -1) break;
    const end = lower.indexOf("</item>", start);
    if (end === -1) break;
    items.push(xml.slice(start, end + 7));
    searchFrom = end + 7;
  }
  return items;
}

function cleanTitle(title = "") {
  return title
    .replace(/ - [^-]+$/, "")
    .replace(/\s+/g, " ")
    .replace(/^WWE\s+/i, "")
    .trim();
}

function guessShow(title, fallback) {
  if (/raw/i.test(title)) return "Raw";
  if (/smackdown/i.test(title)) return "SmackDown";
  if (/nxt/i.test(title)) return "NXT";
  if (/wrestlemania|summer ?slam|survivor series|royal rumble|money in the bank|crown jewel|elimination chamber|backlash|premium live event|PLE/i.test(title)) return "PLE";
  return fallback;
}

function classify(title) {
  if (/title|championship|champion/i.test(title)) return "Title Match / Title Story";
  if (/return|surprise|mystery|debut|rumor/i.test(title)) return "Return / Surprise";
  if (/contract signing|promo|segment|face[- ]?to[- ]?face|confront/i.test(title)) return "Segment / Promo";
  if (/preview|card|match|vs\.?|versus|against/i.test(title)) return "Advertised Match";
  return "Show Note";
}

function confidence(title) {
  if (/official|announced|set for|will face|scheduled|card/i.test(title)) return 85;
  if (/preview|expected|tonight/i.test(title)) return 70;
  if (/rumor|could|report|spoiler/i.test(title)) return 45;
  return 55;
}

function extractNames(title) {
  let t = cleanTitle(title);
  t = t.replace(/WWE|Raw|SmackDown|NXT|preview|results|tonight|match card|card|announced|set for/ig, "");
  const separators = [" vs. ", " vs ", " versus ", " against "];
  for (const sep of separators) {
    const lower = t.toLowerCase();
    const idx = lower.indexOf(sep.trim().toLowerCase());
    if (idx !== -1) {
      const parts = t.split(new RegExp(sep.trim().replace(".", "\\."), "i")).map(x => x.trim()).filter(Boolean);
      if (parts.length >= 2) return parts.slice(0,2);
    }
  }
  return [];
}

function marketIdeas(card) {
  const ideas = [
    { type: "Match Result", picks: ["First listed side wins", "Second listed side wins / upset"], multiplier: 2 },
    { type: "Match Length", picks: ["Over 10 minutes", "Under 10 minutes"], multiplier: 2 }
  ];
  if (/Title/i.test(card.card_type)) ideas.push({ type: "Title Change", picks: ["Title changes hands", "Champion retains"], multiplier: 3 });
  if (/Return|Surprise/i.test(card.card_type)) ideas.push({ type: "Surprise Return", picks: ["Return/debut happens", "No return/debut"], multiplier: 3 });
  if (/Segment|Promo/i.test(card.card_type)) ideas.push({ type: "Segment Prop", picks: ["Physicality happens", "No physicality"], multiplier: 2 });
  return ideas;
}

async function fetchSource(kind, query) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
  try {
    const res = await fetch(url, { next: { revalidate: 600 } });
    const xml = await res.text();
    return getItems(xml).slice(0, 10).map(item => {
      const title = getTag(item, "title");
      const clean = cleanTitle(title);
      const show = guessShow(clean, kind);
      const people = extractNames(clean);
      const card = {
        id: Buffer.from((show + clean).slice(0,120)).toString("base64").replaceAll("=", "").slice(0,18),
        show,
        headline: clean,
        card_type: classify(clean),
        participants: people,
        source: getTag(item, "source") || kind,
        link: getTag(item, "link"),
        pubDate: getTag(item, "pubDate"),
        confidence: confidence(clean)
      };
      card.markets = marketIdeas(card);
      return card;
    }).filter(x => x.headline);
  } catch {
    return [];
  }
}

export async function GET() {
  const all = [];
  for (const [kind, query] of SOURCES) {
    all.push(...await fetchSource(kind, query));
  }

  const seen = new Set();
  const cards = all.filter(card => {
    const key = (card.show + card.headline).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 40);

  const byShow = {
    Raw: cards.filter(c => c.show === "Raw"),
    SmackDown: cards.filter(c => c.show === "SmackDown"),
    NXT: cards.filter(c => c.show === "NXT"),
    PLE: cards.filter(c => c.show === "PLE"),
    Other: cards.filter(c => !["Raw","SmackDown","NXT","PLE"].includes(c.show))
  };

  return Response.json({
    updated_at: new Date().toISOString(),
    note: "Upcoming card data is generated from current preview/card headlines. Confirm with source links before settling bets.",
    cards,
    byShow
  });
}