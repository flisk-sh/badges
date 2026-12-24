// Turns the per-person records from collect.mjs into static files: one page and three
// embeddable SVGs per person, plus a leaderboard. No client-side script, no web fonts in SVGs.

import { beltFor, nextTier, rankName, tierFor, TIERS } from "./levels.mjs";
import { isCertificate, KINDS, LEARN_ORIGIN, longDay } from "./learn.mjs";

export const SITE = "https://badges.flisk.si";
export const DISCORD = "https://discord.gg/qMu5Xn8Kaq";
// The same colours as the shields badges the merged-PR bot posts: cyan on near-black.
const SEAT_COLOR = "06b6d4";
const LABEL_BG = "#07080f";

export function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function slug(person) {
  return `${person.login.toLowerCase()}-${person.id}`;
}

export function day(iso) {
  return iso ? iso.slice(0, 10) : "";
}

const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
// Monospace glyphs are 0.6em wide in every font of the stack above, so widths can be computed.
const charWidth = (size) => size * 0.6;
const textWidth = (text, size) => Math.ceil(String(text).length * charWidth(size));

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

// Readable text on a coloured fill: dark ink on light fills, white on dark ones.
export function inkOn(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? "#04120a" : "#ffffff";
}

export function describe(person) {
  const tier = tierFor(person.prs);
  const belt = beltFor(person.rank ?? "");
  const next = nextTier(person.prs);
  return { tier, belt, next, rank: rankName(person.rank ?? ""), seat: seatName(person.seat) };
}

// Seats 1-100 are Founding Contributor badges, later ones numbered Flisk Contributor badges.
export function seatName(n, total = 100) {
  if (!n) return null;
  return n <= total ? `Founding Contributor #${n}` : `Flisk Contributor #${n}`;
}

// The locked badge from the bot's thank-you comment, so the page and the comment match.
export function lockedBadgeUrl(seatsLeft, total = 100) {
  const founding = seatsLeft !== 0;
  const params = new URLSearchParams({
    label: `\u{1F512} ${founding ? "FOUNDING CONTRIBUTOR" : "FLISK CONTRIBUTOR"}`,
    message: founding && seatsLeft !== null ? `${seatsLeft} of ${total} left` : "claim yours",
    color: SEAT_COLOR,
    labelColor: LABEL_BG.slice(1),
    style: "for-the-badge",
  });
  return `https://img.shields.io/static/v1?${params.toString().replaceAll("+", "%20")}`;
}

function svg(width, height, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${body}</svg>\n`;
}

// Shields-style plate: a black "flisk" segment and a tier-coloured segment.
export function plateSvg(person) {
  const { tier } = describe(person);
  const left = "flisk";
  const right = `${tier.name} · ${plural(person.prs, "PR")}`;
  const size = 11;
  const lw = textWidth(left, size) + 16;
  const rw = textWidth(right, size) + 16;
  const title = `${person.login}: ${right} merged in flisk-sh`;
  return svg(
    lw + rw,
    20,
    title,
    `<rect width="${lw}" height="20" fill="${LABEL_BG}"/>` +
      `<rect x="${lw}" width="${rw}" height="20" fill="#${tier.color}"/>` +
      `<g font-family="${MONO}" font-size="${size}" font-weight="700">` +
      `<text x="8" y="14" fill="#22c55e">${left}</text>` +
      `<text x="${lw + 8}" y="14" fill="${inkOn(tier.color)}">${esc(right)}</text></g>`,
  );
}

// Round medal: tier colour ring, the PR count in the middle.
export function medalSvg(person) {
  const { tier, belt } = describe(person);
  const ring = `#${tier.color}`;
  const top = person.seat ? `FLISK #${person.seat}` : "FLISK";
  const title = `${person.login}: ${tier.name}, ${plural(person.prs, "merged PR")}${belt ? `, ${belt.name} belt` : ""}`;
  const count = String(person.prs);
  const big = count.length > 2 ? 30 : 38;
  return svg(
    120,
    120,
    title,
    `<circle cx="60" cy="60" r="56" fill="${ring}"/>` +
      `<circle cx="60" cy="60" r="46" fill="#08080c"/>` +
      (belt ? `<rect x="22" y="84" width="76" height="6" fill="#${belt.color}" stroke="#71717a" stroke-width="0.5"/>` : "") +
      `<g font-family="${MONO}" text-anchor="middle" font-weight="700">` +
      `<text x="60" y="38" font-size="9" fill="#${person.seat ? SEAT_COLOR : "22c55e"}" letter-spacing="1">${top}</text>` +
      `<text x="60" y="${big === 38 ? 73 : 70}" font-size="${big}" fill="#eeece5">${count}</text>` +
      `<text x="60" y="${belt ? 102 : 92}" font-size="8" fill="${ring}" letter-spacing="1">${esc(tier.name.toUpperCase())}</text></g>`,
  );
}

// Wide card for a README: name, tier, belt, counts and progress to the next tier.
export function cardSvg(person) {
  const { tier, belt, next, rank } = describe(person);
  const W = 460;
  const H = 132;
  const title = `${person.login} on Flisk: ${tier.name}, ${plural(person.prs, "merged PR")}`;
  const from = TIERS.includes(tier) ? tier.at : 0;
  const progress = next ? Math.max(0, Math.min(1, (person.prs - from) / (next.at - from))) : 1;
  const barW = W - 40;
  const stats = [
    ["PRS", person.prs],
    ["ISSUES", person.issues],
    ["REPOS", person.repos.length],
    ["SINCE", day(person.first).slice(0, 7)],
  ];
  const col = barW / stats.length;
  const login = person.login.length > 24 ? `${person.login.slice(0, 23)}…` : person.login;
  return svg(
    W,
    H,
    title,
    `<rect width="${W}" height="${H}" fill="#08080c"/>` +
      `<rect width="6" height="${H}" fill="#${tier.color}"/>` +
      `<g font-family="${MONO}">` +
      `<text x="20" y="26" font-size="10" fill="#${person.seat ? SEAT_COLOR : "22c55e"}" font-weight="700" letter-spacing="1">${esc((seatName(person.seat) ?? "Flisk contributor").toUpperCase())}</text>` +
      `<text x="${W - 20}" y="26" font-size="10" fill="#${tier.color}" font-weight="700" text-anchor="end" letter-spacing="1">${esc(tier.name.toUpperCase())}${belt ? ` · ${esc(belt.name.toUpperCase())} BELT` : ""}</text>` +
      `<text x="20" y="52" font-size="18" fill="#eeece5" font-weight="700">${esc(login)}</text>` +
      `<line x1="20" y1="64" x2="${W - 20}" y2="64" stroke="#2a2a30"/>` +
      stats
        .map(
          ([label, value], i) =>
            `<text x="${20 + i * col}" y="82" font-size="8" fill="#71717a" letter-spacing="1">${label}</text>` +
            `<text x="${20 + i * col}" y="98" font-size="13" fill="#eeece5" font-weight="700">${esc(value)}</text>`,
        )
        .join("") +
      `<rect x="20" y="110" width="${barW}" height="4" fill="#2a2a30"/>` +
      `<rect x="20" y="110" width="${Math.round(barW * progress)}" height="4" fill="#${tier.color}"/>` +
      `<text x="20" y="126" font-size="8" fill="#71717a" letter-spacing="1">${
        next ? `${next.at - person.prs} MORE TO ${esc(next.name.toUpperCase())}` : "TOP TIER"
      }${rank ? ` · BEST ISSUE ${esc(rank.toUpperCase())}` : ""}</text></g>`,
  );
}

// The typeface is Flisk Sans, from the one shared stylesheet on flisk.si (its font files come from raw.githubusercontent.com).
export const FONT_LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
const SANS = '"Flisk Sans",system-ui,-apple-system,"Segoe UI",sans-serif';

const CSS = `
:root{--seat:#0e7490;--paper:#eeece5;--bg2:#e5e2d9;--ink:#04120a;--faint:#5d5d66;--rule:#04120a;--hair:#cfcabd;--accent:#22c55e;--acc-text:#137a3a}
@media (prefers-color-scheme:dark){:root{--seat:#22d3ee;--paper:#08080c;--bg2:#111116;--ink:#eeece5;--faint:#a1a1aa;--rule:#eeece5;--hair:#2a2a30;--acc-text:#6ee7a0}}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:400 15px/1.55 ${SANS};letter-spacing:normal}
a{color:var(--acc-text)}
main{max-width:880px;margin:0 auto;padding:48px 16px 64px}
.label{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint)}
h1,.num{font-weight:450;letter-spacing:-.016em;margin:0}
h1{font-size:clamp(36px,8vw,64px);line-height:1;word-break:break-word}
h2{font-size:11px;letter-spacing:.12em;text-transform:uppercase;margin:0 0 12px;font-weight:700}
section{border-top:2px solid var(--rule);padding:20px 0 28px}
.top{display:flex;justify-content:space-between;gap:16px;align-items:flex-end;flex-wrap:wrap;margin:12px 0 28px}
.chip{display:inline-block;padding:4px 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
.stats{display:grid;grid-template-columns:repeat(4,1fr);border-left:1px solid var(--hair)}
.stats>div{border-right:1px solid var(--hair);padding:4px 14px}
.num{font-size:clamp(28px,6vw,44px);line-height:1.1}
.bar{height:8px;background:var(--bg2);margin:10px 0 6px}
.bar i{display:block;height:100%}
table{width:100%;border-collapse:collapse}
td a{overflow-wrap:anywhere}
.scroll{overflow-x:auto}
td,th{text-align:left;padding:8px 8px 8px 0;border-bottom:1px solid var(--hair);vertical-align:top}
td+td,th+th{padding-left:14px}
th{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:400}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.embeds{display:grid;gap:18px}
.embed{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.embed img{max-width:100%;height:auto}
ol{padding-left:20px;margin:8px 0}li{margin:4px 0}code,pre{font-family:${MONO}}code{background:var(--bg2);padding:1px 4px}
pre{margin:0;padding:10px 12px;background:var(--bg2);overflow-x:auto;font-size:12px;white-space:pre}
footer{border-top:1px solid var(--hair);padding-top:16px;font-size:12px;color:var(--faint)}
@media (max-width:560px){td+td,th+th{padding-left:8px}.stats{grid-template-columns:repeat(2,1fr)}.stats>div{border-bottom:1px solid var(--hair)}.hide-sm{display:none}}
`;

function page({ title, description, path, body, head = "", css = "", scripts = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${head}<link rel="icon" href="https://flisk.si/favicon.ico">
${FONT_LINK}
<style>${CSS}${css}</style>
</head>
<body>
<script src="https://flisk.si/assets/bar.js" defer></script>
<main>
${body}
</main>
${scripts}</body>
</html>
`;
}

const PRIVACY = "The typeface Flisk Sans loads from GitHub (the stylesheet from flisk.si), so GitHub receives your IP address.";

const FOOTER = (updated) =>
  `<footer>Built from GitHub's public merge record of <a href="https://github.com/flisk-sh">flisk-sh</a>, about every 6 hours. Last built ${esc(updated)}. ` +
  `Counts merged pull requests by people outside the Flisk team, across the org's public repos. ` +
  `To hide your page, open a PR adding your GitHub user id to <a href="https://github.com/flisk-sh/badges/blob/main/optout.json">optout.json</a>. ` +
  `${PRIVACY} ` +
  `<a href="https://github.com/flisk-sh/badges">Source</a>.</footer>`;

function seatSection(person, { seatsLeft, totalSeats }) {
  if (person.seat) return "";
  const locked = lockedBadgeUrl(seatsLeft, totalSeats);
  const name = seatsLeft === 0 ? "Flisk Contributor" : "Founding Contributor";
  return `
<section>
  <h2>Claim your numbered ${name} badge</h2>
  <p><a href="${DISCORD}"><img src="${esc(locked)}" alt="${name} badge, locked" height="28"></a></p>
  <ol>
    <li>Join <a href="${DISCORD}">the Flisk Discord</a>.</li>
    <li>Post the link of one of your merged PRs in <code>#start-here</code>.</li>
    <li>The bot gives you your number, your level roles and the private <code>#contributors</code> channel. This page shows the number within a few hours.</li>
  </ol>
  ${seatsLeft ? `<p class="label">First ${totalSeats} only. ${seatsLeft} left.</p>` : ""}
</section>`;
}

export function personPage(person, { updated, seatsLeft = null, totalSeats = 100, learn = [] }) {
  const { tier, belt, next, rank, seat } = describe(person);
  const base = `${SITE}/${slug(person)}`;
  const from = TIERS.includes(tier) ? tier.at : 0;
  const progress = next ? Math.max(0, Math.min(1, (person.prs - from) / (next.at - from))) : 1;
  const embeds = [
    ["Card", "card.svg", 460],
    ["Plate", "plate.svg", null],
    ["Medal", "medal.svg", 120],
  ];
  const body = `
<div class="label">Flisk contributor · <a href="${SITE}/">all contributors</a></div>
<div class="top">
  <h1><a href="https://github.com/${esc(person.login)}" style="color:inherit;text-decoration:none">${esc(person.login)}</a></h1>
  <div>
    ${seat ? `<span class="chip" style="background:#${SEAT_COLOR};color:${inkOn(SEAT_COLOR)}">&#9889; ${esc(seat)}</span>` : ""}
    <span class="chip" style="background:#${tier.color};color:${inkOn(tier.color)}">${esc(tier.name)}</span>
    ${belt ? `<span class="chip" style="background:#${belt.color};color:${inkOn(belt.color)}">${esc(belt.name)} belt</span>` : ""}
  </div>
</div>
<section>
  <div class="stats">
    <div><div class="label">Merged PRs</div><div class="num">${person.prs}</div></div>
    <div><div class="label">Issues fixed</div><div class="num">${person.issues}</div></div>
    <div><div class="label">Repos</div><div class="num">${person.repos.length}</div></div>
    <div><div class="label">First merge</div><div class="num" style="font-size:clamp(18px,3.2vw,24px);white-space:nowrap">${esc(day(person.first))}</div></div>
  </div>
</section>
<section>
  <h2>${next ? `Next: ${esc(next.name)} at ${next.at}` : "Top tier reached"}</h2>
  <div class="bar"><i style="width:${Math.round(progress * 100)}%;background:#${tier.color}"></i></div>
  <div class="label">${next ? `${plural(next.at - person.prs, "more merged PR")} to go` : "the top tier"}${rank ? ` · hardest issue fixed: ${esc(rank)}` : ""}</div>
</section>
<section>
  <h2>Latest merges</h2>
  <table>
    <tr><th>Pull request</th><th class="hide-sm">Repo</th><th class="n">Merged</th></tr>
    ${person.merges
      .map(
        (m) =>
          `<tr><td><a href="${esc(m.url)}">${esc(m.title)}</a></td><td class="hide-sm">${esc(m.repo)}</td><td class="n">${esc(day(m.mergedAt))}</td></tr>`,
      )
      .join("\n    ")}
  </table>
  <p class="label">Repos: ${person.repos.map(esc).join(", ")}</p>
</section>
${learnSection(learn, updated)}
${seatSection(person, { seatsLeft, totalSeats })}
<section>
  <h2>Put it in your README</h2>
  <div class="embeds">
  ${embeds
    .map(
      ([name, file, width]) => `<div class="embed">
    <div class="label">${name}</div>
    <img src="${file}" alt="${esc(person.login)} Flisk ${name.toLowerCase()}"${width ? ` width="${width}"` : ""}>
    <pre>[![${esc(person.login)} on Flisk](${base}/${file})](${base}/)</pre>
  </div>`,
    )
    .join("\n  ")}
  </div>
</section>
${FOOTER(updated)}`;
  return page({
    title: `${person.login} · Flisk badges`,
    description: `${person.login} is a ${tier.name} Flisk contributor${seat ? ` (${seat})` : ""} with ${plural(person.prs, "merged pull request")}.`,
    path: `/${slug(person)}/`,
    body,
  });
}

export function indexPage(people, { updated, repos, claimed = 0, totalSeats = 100 }) {
  const total = people.reduce((sum, p) => sum + p.prs, 0);
  const touched = new Set(people.flatMap((p) => p.repos)).size;
  const rows = people
    .map((p, i) => {
      const { tier, belt } = describe(p);
      const seat = p.seat ? `<span style="color:var(--seat)">#${p.seat}</span>` : "";
      return `<tr><td class="n">${i + 1}</td><td><a href="${slug(p)}/">${esc(p.login)}</a></td><td class="n hide-sm">${seat}</td><td><span class="chip" style="background:#${tier.color};color:${inkOn(tier.color)};padding:1px 6px;font-size:10px">${esc(tier.name)}</span></td><td class="hide-sm">${belt ? esc(belt.name) : ""}</td><td class="n">${p.prs}</td><td class="n hide-sm">${esc(day(p.first))}</td></tr>`;
    })
    .join("\n");
  const body = `
<div class="label">Flisk · badges</div>
<div class="top"><h1>Contributors</h1></div>
<section>
  <div class="stats">
    <div><div class="label">People</div><div class="num">${people.length}</div></div>
    <div><div class="label">Merged PRs</div><div class="num">${total}</div></div>
    <div><div class="label">Repos of ${repos.length}</div><div class="num">${touched}</div></div>
    <div><div class="label">Founding seats</div><div class="num">${claimed}<span style="font-size:.45em;color:var(--faint)"> / ${totalSeats}</span></div></div>
  </div>
</section>
<section>
  <h2>How levels work</h2>
  <p>Tiers come from merged PRs: ${TIERS.map((t) => `${esc(t.name)} ${t.at}`).join(", ")}. Belts come from the hardest <code>rank:</code> label on an issue your PR fixed: White 8-7 kyu, Green 6-5 kyu, Brown 4-1 kyu, Black dan. The first ${totalSeats} people to claim one on <a href="${DISCORD}">Discord</a> get a numbered Founding Contributor badge. The same levels are your roles on the Flisk Discord.</p>
</section>
<section>
  <h2>Everyone with a merged PR, most first</h2>
  <div class="scroll"><table>
    <tr><th class="n">#</th><th>GitHub</th><th class="n hide-sm">Seat</th><th>Tier</th><th class="hide-sm">Belt</th><th class="n">PRs</th><th class="n hide-sm">First merge</th></tr>
${rows}
  </table></div>
</section>
${FOOTER(updated)}`;
  return page({
    title: "Flisk badges",
    description: `${people.length} people outside the Flisk team have merged ${total} pull requests. Each has a page and README badges.`,
    path: "/",
    body,
  });
}

export function notFoundPage() {
  return page({
    title: "Not found · Flisk badges",
    description: "No badge page here.",
    path: "/404.html",
    body: `<div class="label">Flisk · badges</div><div class="top"><h1>No page here</h1></div><section><p>A page appears within a few hours of a first merged pull request in <a href="https://github.com/flisk-sh">flisk-sh</a>. See <a href="${SITE}/">all contributors</a>.</p></section><footer>${PRIVACY}</footer>`,
  });
}

// Every file the site needs, as { path: contents }. build.mjs writes them to disk.
export function renderSite({ people, repos, updated, seats = [], totalSeats = 100, learn = [], optout = [], learnOrigin = LEARN_ORIGIN }) {
  const claimed = seats.filter(({ n }) => n > 0 && n <= totalSeats).length;
  const seatsLeft = seats.length ? Math.max(totalSeats - claimed, 0) : null;
  const files = {
    "index.html": indexPage(people, { updated, repos, claimed, totalSeats }),
    "404.html": notFoundPage(),
    "robots.txt": `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.txt\n`,
    "sitemap.txt":
      [
        `${SITE}/`,
        ...people.map((p) => `${SITE}/${slug(p)}/`),
        ...learn.filter((b) => !optout.includes(b.id)).map((b) => `${SITE}/learn/${b.code}/`),
      ].join("\n") + "\n",
    CNAME: "badges.flisk.si\n",
    ".nojekyll": "",
    "data.json": `${JSON.stringify(
      {
        updated,
        repos,
        people: people.map((p) => ({ ...p, ...summary(p), page: `${SITE}/${slug(p)}/` })),
      },
      null,
      2,
    )}\n`,
  };
  for (const person of people) {
    const dir = slug(person);
    files[`${dir}/index.html`] = personPage(person, { updated, seatsLeft, totalSeats, learn: learn.filter((b) => b.id === person.id) });
    files[`${dir}/card.svg`] = cardSvg(person);
    files[`${dir}/plate.svg`] = plateSvg(person);
    files[`${dir}/medal.svg`] = medalSvg(person);
  }
  for (const badge of learn) {
    const owner = people.find((p) => p.id === badge.id);
    files[`learn/${badge.code}/index.html`] = (isCertificate(badge.badge) ? certificatePage : learnPage)(badge, { updated, learnOrigin, owner, noindex: optout.includes(badge.id) });
  }
  return files;
}

function summary(person) {
  const { tier, belt } = describe(person);
  return { tier: tier.name, belt: belt?.name ?? null, seat: person.seat ?? null };
}

// ---- Flisk Learn badges (ADR 0014 in flisk-sh/learn) ----

// "2026-12-23 10:00 UTC" (the build's own stamp) back to a time.
export function stampTime(updated) {
  return Date.parse(`${updated.replace(" UTC", "").replace(" ", "T")}:00Z`);
}

// What the build knows. Learn's live answer can differ, and the page's script shows that instead.
export function buildState(badge, updated) {
  return badge.validUntil && Date.parse(badge.validUntil) <= stampTime(updated) ? "expired" : "valid";
}

function buildWords(badge, updated) {
  if (!badge.validUntil) return "Valid, no end date";
  return buildState(badge, updated) === "valid" ? `Valid until ${longDay(badge.validUntil)}` : `Expired on ${longDay(badge.validUntil)}`;
}

function learnSection(learn, updated) {
  if (!learn.length) return "";
  return `<section id="learn">
  <h2>Flisk Learn</h2>
  <table>
    <tr><th>Badge or certificate</th><th class="hide-sm">Passed</th><th>Status as of ${esc(updated)}</th></tr>
    ${learn
      .map((b) => {
        const kind = KINDS[b.badge];
        return `<tr><td><a href="${SITE}/learn/${esc(b.code)}/">${esc(kind.title)}</a></td><td class="hide-sm">${esc(longDay(b.passed))}</td><td>${esc(buildWords(b, updated))}</td></tr>`;
      })
      .join("\n    ")}
  </table>
  <p class="label">Shared by this person on Flisk Learn. Not supervised.</p>
</section>`;
}

const LEARN_CSS = `
.hex{flex:none;width:120px;height:120px}
.hero{display:flex;gap:28px;align-items:center;flex-wrap:wrap;margin:12px 0 28px}
.hero h1{font-size:clamp(30px,6vw,48px)}
.hero p{margin:6px 0}
.pill{display:inline-block;padding:6px 14px;border:1.5px solid;border-radius:999px;font-weight:700;font-size:14px;background:var(--bg2)}
.pill[data-state=valid]{color:var(--acc-text);border-color:var(--accent)}
.pill[data-state=expired]{color:var(--faint);border-color:var(--faint)}
.pill[data-state=withdrawn]{color:#b42318;border-color:#b42318}
.pill[data-state=unknown],.pill[data-state=checking]{color:#8a5a00;border-color:#c98a00;border-radius:12px}
@media (prefers-color-scheme:dark){.pill[data-state=withdrawn]{color:#ff8a80;border-color:#ff8a80}.pill[data-state=unknown],.pill[data-state=checking]{color:#f5c76b;border-color:#f5c76b}}
.note{display:block;margin-top:6px;font-size:12px;color:var(--faint)}
body[data-state=expired] .hex,body[data-state=withdrawn] .hex,body[data-state=unknown] .hex{filter:grayscale(1);opacity:.55}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 24px;margin:0}
dt{color:var(--faint);font-size:13px}dd{margin:0;overflow-wrap:anywhere}
.box{border:1px solid #c9a227;background:var(--bg2);padding:14px 16px;margin:20px 0}
.box p{margin:6px 0}
.btns{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0}
.btn{display:inline-block;padding:12px 18px;border:1.5px solid var(--acc-text);font:700 15px/1.2 ${SANS};text-decoration:none;color:var(--acc-text);background:transparent;cursor:pointer}
.btn.fill{background:var(--acc-text);color:var(--paper)}
.btn[disabled]{opacity:.5;cursor:wait}
[hidden]{display:none!important}
@media (max-width:560px){.hex{width:84px;height:84px}.hero{gap:16px}dl{grid-template-columns:minmax(0,1fr);gap:2px}dd{margin-bottom:10px}.btn{width:100%;text-align:center}}
`;

const HEX = `<svg class="hex" viewBox="-80 -80 160 160" role="img" aria-label="Flisk Learn badge"><polygon points="0,-76 66,-38 66,38 0,76 -66,38 -66,-38" fill="#15803d" stroke="#86efac" stroke-width="4"/><path d="M-26 2 L-8 20 L27 -18" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// The tags in the head that make the link preview, the same for badges and certificates.
function shareHead({ path, image, alt, noindex }) {
  return (
    `<meta property="og:url" content="${SITE}${path}">\n` +
    `<meta property="og:type" content="website">\n` +
    `<meta property="og:site_name" content="Flisk badges">\n` +
    `<meta property="og:image" content="${SITE}/learn/${image}">\n` +
    `<meta property="og:image:width" content="1200">\n` +
    `<meta property="og:image:height" content="627">\n` +
    `<meta property="og:image:alt" content="${esc(alt)}">\n` +
    `<meta name="twitter:card" content="summary_large_image">\n` +
    (noindex ? `<meta name="robots" content="noindex">\n` : "")
  );
}

const statusNote = (updated) =>
  `<p class="label">Status is read from learn.flisk.si when this page opens. If it cannot be read, the page says so and never shows "valid". Without JavaScript the page shows what was known when it was built, as of ${esc(updated)}. The only request this page sends to Learn is that status check, without cookies.</p>`;

// The public page of one badge: /learn/<code>/. `owner` is the person's contributor record, when they have a page.
export function learnPage(badge, { updated, learnOrigin = LEARN_ORIGIN, owner = null, noindex = false }) {
  const kind = KINDS[badge.badge];
  const state = buildState(badge, updated);
  const path = `/learn/${badge.code}/`;
  const passed = longDay(badge.passed);
  const until = longDay(badge.validUntil);
  const title = `${badge.login} passed ${kind.title}`;
  const description = `Open book, not supervised. Passed ${passed}, ${state === "valid" ? "valid until" : "expired"} ${until}.`;
  const head = shareHead({ path, image: kind.image, alt: `${kind.title} badge: ${kind.summary}. Open book, not supervised.`, noindex });
  const github = `https://github.com/${esc(badge.login)}`;
  const body = `
<div class="label">Flisk Learn badge · <a href="${SITE}/">badges.flisk.si</a></div>
<div class="hero">
  ${HEX}
  <div>
    <h1>${esc(kind.title)}</h1>
    <p data-private><a href="${github}">${esc(badge.login)}</a> (GitHub account) passed the exam.</p>
    <div id="status" data-api="${esc(learnOrigin)}" data-code="${esc(badge.code)}" data-badge="${esc(badge.badge)}" data-built="${esc(updated)}">
      <span class="pill" data-state="${state}" role="status">${esc(buildWords(badge, updated))}</span>
      <span class="note">as of ${esc(updated)}</span>
    </div>
  </div>
</div>
<section data-private>
  <dl>
    <dt>Passed</dt><dd>${esc(passed)}</dd>
    <dt>Expiry date</dt><dd>${esc(until)}</dd>
    <dt>Exam version</dt><dd>${esc(badge.version)}</dd>
    <dt>Credential ID</dt><dd><code>${esc(badge.code)}</code></dd>
    <dt>Issued by</dt><dd>Flisk, an open-source GitHub organization</dd>
  </dl>
  <div class="box">
    <p><strong>What this shows, and what it does not</strong></p>
    <p>Open book, not supervised. It shows that this GitHub account passed the exam.</p>
    <p>It does not show who typed the answers, or that the person can do the work.</p>
  </div>
  <div class="btns">
    <a class="btn fill" href="${github}">See the GitHub account</a>
    <button class="btn" id="recheck" type="button" hidden>Check this badge again (live)</button>
  </div>
  ${owner ? `<p><a href="${SITE}/${esc(slug(owner))}/">Flisk contributor page of ${esc(owner.login)}</a></p>` : ""}
</section>
<section>
  ${statusNote(updated)}
</section>
<footer>${PRIVACY} <a href="https://github.com/flisk-sh/badges">Source</a>.</footer>`;
  return page({
    title,
    description,
    path,
    body,
    head,
    css: LEARN_CSS,
    scripts: `<script src="/learn/status.js" defer></script>\n`,
  }).replace("<body>", `<body data-state="${state}">`);
}

// ---- certificates for a finished project (ADR 0022 in flisk-sh/learn) ----

const CERT_CSS = `
main{max-width:960px}
.cert{background:#fffdf8;color:#04120a;border:1px solid #cfcabd;border-top:8px solid #137a3a;padding:clamp(22px,5vw,52px);margin:16px 0 20px}
.cert header{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:clamp(15px,2.4vw,20px);color:#46544b}
.cert header b{display:flex;align-items:center;gap:10px;font-weight:600;color:#04120a}
.cert header svg{width:.95em;height:1.27em;flex:none}
.cert h1{margin:clamp(32px,7vw,72px) 0 8px;line-height:1.05;overflow-wrap:anywhere;word-break:normal}
.cert h1 a{color:inherit;text-decoration:none}.cert h1 a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.12em}
.cert .n1{font-size:clamp(40px,9.5vw,84px)}.cert .n2{font-size:clamp(30px,6.4vw,56px)}.cert .n3{font-size:clamp(24px,4.6vw,38px)}
.cert .did{margin:0;font-size:clamp(16px,2.8vw,23px);line-height:1.4;color:#46544b}
.cert .what{margin:clamp(20px,4vw,36px) 0 clamp(24px,5vw,44px);font-size:clamp(23px,4.8vw,40px);line-height:1.15;font-weight:600;letter-spacing:-.016em;color:#137a3a}
.cert dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) minmax(0,1.1fr);gap:20px 28px;border-top:1px solid #cfcabd;padding-top:20px}
.cert dt{color:#46544b;font-size:14px}.cert dd{margin:2px 0 0;font-size:17px;font-weight:500}.cert dd a{color:inherit}.cert dd code{background:none;padding:0;font-size:16px}
.live{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;margin:0 0 28px}.live #status{flex:1 1 260px}
.live .btn{padding:10px 16px;font-size:14px}
body[data-state=unknown] .cert{filter:grayscale(1)}
.lead{font-size:17px;margin:0 0 16px;max-width:640px;text-wrap:balance}
p.label{font-size:13px;letter-spacing:0;text-transform:none}
.proof{list-style:none;padding:0;margin:0;max-width:720px}.proof li{display:grid;grid-template-columns:22px minmax(0,1fr);gap:12px;margin:0;padding:11px 0;border-top:1px solid var(--hair);font-size:16px;overflow-wrap:anywhere}
.proof li:first-child{border-top:0}.proof svg{width:20px;height:20px;margin-top:3px;color:var(--acc-text)}
.start{background:var(--bg2);border:0;border-top:2px solid var(--rule);padding:clamp(20px,4vw,32px);margin-bottom:28px}.start h2{font-size:clamp(24px,4.4vw,34px);font-weight:450;letter-spacing:-.016em;text-transform:none;line-height:1.15}
.start p{font-size:16px;max-width:600px}.start .btns{margin-bottom:0}
@media (max-width:640px){.cert dl{grid-template-columns:minmax(0,1fr);gap:14px}.live .btn{width:100%}}
`;
const BOLT = '<svg viewBox="0 0 18 24" aria-hidden="true"><path fill="#137a3a" d="M11 0 0 14h7l-2 10L18 9h-8z"/></svg>';
const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// The public page of one certificate. The same address, status check and rules as a badge; another look, and another claim.
export function certificatePage(badge, { updated, learnOrigin = LEARN_ORIGIN, owner = null, noindex = false }) {
  const kind = KINDS[badge.badge];
  const path = `/learn/${badge.code}/`;
  const checked = longDay(badge.passed);
  const login = esc(badge.login);
  const github = `https://github.com/${login}`;
  const repo = `${github}/${esc(badge.repo)}`;
  const size = badge.login.length <= 14 ? "n1" : badge.login.length <= 24 ? "n2" : "n3";
  const proof = [
    "The public repository lists React and has a start script.",
    `The app was online at ${esc(badge.host)}.`,
    "The app answers with a code that Flisk Learn made for this GitHub account only.",
    "The API gives its list to everyone, and refuses a change without the password.",
    "The page has the Flisk Analytics tag, set for its own address.",
  ];
  const body = `
<div class="label">Flisk Learn certificate · <a href="${SITE}/">badges.flisk.si</a></div>
<article class="cert" data-private>
  <header><b>${BOLT}Flisk Learn</b><span>Certificate</span></header>
  <h1 class="${size}"><a href="${github}">${login}</a></h1>
  <p class="did">deployed a working app: an API, a React page, a password, analytics</p>
  <p class="what">${esc(kind.title)}</p>
  <dl>
    <div><dt>Checked on</dt><dd>${esc(checked)}</dd></div>
    <div><dt>Repository</dt><dd><a href="${repo}">${login}/${esc(badge.repo)}</a></dd></div>
    <div><dt>Certificate code</dt><dd><code>${esc(badge.code)}</code></dd></div>
  </dl>
</article>
<div class="live">
  <div id="status" data-api="${esc(learnOrigin)}" data-code="${esc(badge.code)}" data-badge="${esc(badge.badge)}" data-built="${esc(updated)}" data-endless="yes">
    <span class="pill" data-state="valid" role="status">${esc(buildWords(badge, updated))}</span>
    <span class="note">as of ${esc(updated)}</span>
  </div>
  <button class="btn" id="recheck" type="button" hidden>Check again</button>
</div>
<section data-private>
  <h2>What Flisk Learn checked</h2>
  <p class="lead">Learn opened the repository and the live app itself on ${esc(checked)}, and saw all of this:</p>
  <ul class="proof">
    ${proof.map((text) => `<li>${TICK}<span>${text}</span></li>`).join("\n    ")}
  </ul>
  <div class="btns">
    <a class="btn fill" href="${repo}">See the code</a>
    <a class="btn" href="https://${esc(badge.host)}/">Open the app</a>
  </div>
  <p class="label">The app sleeps when nobody uses it. Waking it can take a few minutes, and its owner may have changed or stopped it since.</p>
  <div class="box">
    <p><strong>What this shows, and what it does not</strong></p>
    <p>This GitHub account controls a working app with these parts. Nobody watched it being built, and help from AI was allowed.</p>
    <p>It does not show who wrote each line. Learn did not compare the app with the repository. The code is public: read it, and ask about it.</p>
  </div>
  <p class="label">Issued by Flisk, an open-source GitHub organization. Version ${esc(badge.version)} of the check. No end date.</p>
  ${owner ? `<p><a href="${SITE}/${esc(slug(owner))}/">Flisk contributor page of ${esc(owner.login)}</a></p>` : ""}
</section>
<section class="start">
  <h2>Make one like this</h2>
  <p>The course goes from an empty project to a live app: Node.js, React, deploy and analytics. You make every part yourself and keep it. Sign in with GitHub to start.</p>
  <div class="btns"><a class="btn fill" href="${esc(kind.course)}">Build yours, free</a></div>
</section>
${statusNote(updated)}
<footer>${PRIVACY} <a href="https://github.com/flisk-sh/badges/blob/main/PRIVACY.md">Privacy</a>. <a href="https://github.com/flisk-sh/badges">Source</a>.</footer>`;
  return page({
    title: `${badge.login} deployed a Node.js and React app`,
    description: `${kind.title}. Flisk Learn opened the live app and checked it on ${checked}. Not supervised.`,
    path,
    body,
    head: shareHead({ path, image: kind.image, alt: `Certificate: ${kind.title}. ${kind.summary}.`, noindex }),
    css: LEARN_CSS + CERT_CSS,
    scripts: `<script src="/learn/status.js" defer></script>\n`,
  }).replace("<body>", '<body data-state="valid">');
}
