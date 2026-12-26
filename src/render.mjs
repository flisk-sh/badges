// Turns the per-person records from collect.mjs into static files: one page and three
// embeddable SVGs per person, plus a leaderboard. No client-side script, no web fonts in SVGs.

import { BADGE_WORDS } from "./badge-words.mjs";
import { LABS, TEST, WORDS } from "./certificate-words.mjs";
import { beltFor, nextTier, rankName, tierFor, TIERS } from "./levels.mjs";
import { sheet } from "./certificate-art.js";
import { isCertificate, issueDay, KINDS, LEARN_ORIGIN, longDay } from "./learn.mjs";
import { qrModules } from "./qr.js";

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

function page({ title, description, path, body, head = "", css = "", scripts = "", lang = "en" }) {
  return `<!doctype html>
<html lang="${lang}">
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
        ...learn.filter((b) => !optout.includes(b.id)).flatMap((b) => [`${SITE}/learn/${b.code}/`, `${SITE}/learn/${b.code}/uk/`]),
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
    const about = { updated, learnOrigin, owner, noindex: optout.includes(badge.id) };
    const draw = isCertificate(badge.badge) ? certificatePage : learnPage;
    files[`learn/${badge.code}/index.html`] = draw(badge, about);
    files[`learn/${badge.code}/uk/index.html`] = draw(badge, { ...about, lang: "uk" });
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

// Every page of a badge or a certificate names the same page in the other language.
const languageLink = (english, isUk) => (isUk ? `<a href="${SITE}${english}" lang="en" hreflang="en">English</a>` : `<a href="${SITE}${english}uk/" lang="uk" hreflang="uk">Українська</a>`);
const alternates = (english) => [["en", english], ["uk", `${english}uk/`], ["x-default", english]].map(([code, to]) => `<link rel="alternate" hreflang="${code}" href="${SITE}${to}">\n`).join("");

// The public page of one badge: /learn/<code>/, or /learn/<code>/uk/ in Ukrainian. `owner` is the person's contributor record, when they have a page.
export function learnPage(badge, { updated, learnOrigin = LEARN_ORIGIN, owner = null, noindex = false, lang = "en" }) {
  const isUk = lang === "uk";
  const W = BADGE_WORDS[lang];
  const kind = { ...KINDS[badge.badge], ...(isUk && KINDS[badge.badge].uk) };
  const state = buildState(badge, updated);
  const valid = state === "valid";
  const english = `/learn/${badge.code}/`;
  const path = isUk ? `${english}uk/` : english;
  const passed = isUk ? issueDay(badge.passed, lang) : longDay(badge.passed);
  const until = isUk ? issueDay(badge.validUntil, lang) : longDay(badge.validUntil);
  const title = W.title(badge.login, kind.title);
  const description = W.description(passed, until, valid);
  const head = shareHead({ path, image: kind.image, alt: W.picture(kind.title, kind.summary), noindex }) + alternates(english);
  const github = `https://github.com/${esc(badge.login)}`;
  const body = `
<div class="label">${W.label} · <a href="${SITE}/">badges.flisk.si</a> · ${languageLink(english, isUk)}</div>
<div class="hero">
  ${HEX.replace("Flisk Learn badge", W.label)}
  <div>
    <h1>${esc(kind.title)}</h1>
    <p data-private><a href="${github}">${esc(badge.login)}</a> ${W.did}</p>
    <div id="status" data-api="${esc(learnOrigin)}" data-code="${esc(badge.code)}" data-badge="${esc(badge.badge)}" data-built="${esc(updated)}">
      <span class="pill" data-state="${state}" role="status">${esc(valid ? W.valid(until) : W.expired(until))}</span>
      <span class="note">${W.asOf} ${esc(updated)}</span>
    </div>
  </div>
</div>
<section data-private>
  <dl>
    <dt>${W.passed}</dt><dd>${esc(passed)}</dd>
    <dt>${W.until}</dt><dd>${esc(until)}</dd>
    <dt>${W.version}</dt><dd>${esc(badge.version)}</dd>
    <dt>${W.id}</dt><dd><code>${esc(badge.code)}</code></dd>
    <dt>${W.by}</dt><dd>${W.flisk}</dd>
  </dl>
  <div class="box">
    <p><strong>${W.shows}</strong></p>
    <p>${W.does}</p>
    <p>${W.doesNot}</p>
  </div>
  <div class="btns">
    <a class="btn fill" href="${github}">${W.github}</a>
    <button class="btn" id="recheck" type="button" hidden>${W.again}</button>
  </div>
  ${owner ? `<p><a href="${SITE}/${esc(slug(owner))}/">${W.contributor(esc(owner.login))}</a></p>` : ""}
</section>
<section>
  <p class="label">${W.status(esc(updated))}</p>
</section>
<footer>${W.font} <a href="https://github.com/flisk-sh/badges">${W.source}</a>.</footer>`;
  return page({
    title,
    description,
    path,
    body,
    head,
    lang,
    css: LEARN_CSS,
    scripts: `<script src="/learn/status.js" defer></script>\n`,
  }).replace("<body>", `<body data-state="${state}">`);
}

// ---- course certificates (ADR 0022, 0030 and 0031 in flisk-sh/learn): for a finished project, for the labs of a course, or for its test (ADR 0032) ----

const CERT_CSS = `
main{max-width:1152px;padding-top:32px}
.sheet{position:relative;margin:14px 0 0}
.sheet>svg,.pass{display:block;box-shadow:0 0 0 1px var(--hair),0 18px 50px -18px rgba(4,18,10,.45)}
.sheet>svg{width:100%;height:auto}
/* Over the ribbon of the emblem, and clear of the name and the title. */
.stamp{display:none;position:absolute;left:0;right:0;top:41%;height:9%;margin:0;align-items:center;justify-content:center;background:#fff4d6;color:#6b4500;border:solid #c98a00;border-width:3px 0;font-size:clamp(22px,3.4vw,42px);font-weight:650;line-height:1}
body[data-state=unknown] .stamp,body[data-state=expired] .stamp{display:flex}
body[data-state=unknown] :is(.sheet>svg,.pass),body[data-state=expired] :is(.sheet>svg,.pass){filter:grayscale(1);opacity:.45}
.pass{display:none;background:#fff;color:#0b1f16}
.pass svg{display:block;width:100%;height:auto}
.pass>div{border-top:5px solid #9fb0aa;padding:26px 22px 24px;overflow-wrap:anywhere}
.pass dl>div:last-child{flex-basis:100%}
.pass p{margin:0;color:#4c5f55;font-size:15px;line-height:1.45}
.pass .kind{color:#0f7a43;font-size:13px;font-weight:600;letter-spacing:.16em;overflow-wrap:normal}
.pass .who{margin:12px 0 14px;padding-bottom:14px;border-bottom:2px solid #9fb0aa;color:#0b1f16;font-size:38px;font-weight:550;letter-spacing:-.02em;line-height:1.1}
.pass .who.long{font-size:29px}
.pass .what{margin:6px 0 10px;color:#05261a;font-size:27px;font-weight:650;letter-spacing:-.02em;line-height:1.15}
.pass .skills{color:#0b1f16;font-weight:500}
.pass dl{display:flex;flex-wrap:wrap;gap:0 24px;margin:20px 0 0;padding-top:16px;border-top:1px solid #d9d4c5}
.pass dt{color:#4c5f55}.pass dd{margin:0 0 10px;font-size:17px;font-weight:550}
.pass .fine{font-size:13px}
.live{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:22px 0 32px}.live #status{flex:1 1 300px}
.live .pill{padding:9px 18px;font-size:18px}.live .pill[data-state=withdrawn]{border-radius:12px}
.live .btn{padding:12px 18px;font-size:15px}
.cert-id{font-family:"JetBrains Mono",${MONO};background:none;padding:0}
.means{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px 56px;padding:32px 0 36px}
.means h1{font-size:clamp(30px,4.6vw,46px);line-height:1.08;overflow-wrap:anywhere;word-break:normal;text-wrap:balance}
.means>div>p{font-size:17px}
.means dl{display:block}.means dd{margin:0 0 14px;font-size:16px;font-weight:500}.means dd small{display:block;color:var(--faint);font-size:13px;font-weight:400}
.big{font-size:clamp(24px,4.4vw,34px);font-weight:450;letter-spacing:-.016em;text-transform:none;line-height:1.15}
.work{padding:30px 0 36px}.work .lead{font-size:17px;max-width:680px;margin:0}.work h3{margin:28px 0 4px;font-size:17px;font-weight:600}
p.label{font-size:13px;letter-spacing:0;text-transform:none;max-width:760px}
.proof{list-style:none;padding:0;margin:0;max-width:760px}.proof li{display:grid;grid-template-columns:22px minmax(0,1fr);gap:12px;margin:0;padding:11px 0;border-top:1px solid var(--hair);font-size:16px;overflow-wrap:anywhere}
.proof li:first-child{border-top:0}.proof svg{width:20px;height:20px;margin-top:3px;color:var(--acc-text)}
.start{background:var(--bg2);border:0;border-top:2px solid var(--rule);padding:clamp(20px,4vw,32px);margin-bottom:28px}
.start p{font-size:16px;max-width:600px}.start .btns{margin-bottom:0}
@media (max-width:820px){.means{grid-template-columns:minmax(0,1fr)}}
@media screen and (max-width:720px){
main{padding-top:20px}
.pass{display:block}
/* Not display:none, because the picture on the phone form is a part of this same drawing, and a colour in a part that is not displayed can get lost. */
.sheet>svg{position:absolute;width:1px;height:1px;opacity:0!important;box-shadow:none;pointer-events:none}
.stamp{top:0;height:54px;margin-top:51%;font-size:27px}
.live .btn{width:100%}.live #status{flex-basis:100%}
}
@page{size:A4 landscape;margin:0}
@media print{
body{background:#fff;color:#04120a}
body:not([data-state=valid]) main{padding:12mm}body:not([data-state=valid]) .sheet{width:200mm}body:not([data-state=valid]) section{break-inside:avoid;padding-top:10mm}
body[data-state=valid]>:not(main),body[data-state=valid] main>:not(.sheet){display:none!important}
body[data-state=valid] main{max-width:none;margin:0;padding:0}
body[data-state=valid] .sheet{margin:0}
/* A little lower than the paper, so that rounding never makes a second page. */
body[data-state=valid] .sheet>svg{width:297mm;height:209.9mm;box-shadow:none}
.sheet>svg{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.btn,.start{display:none}
}
`;
const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// What there is to look at: the repository and the app of a finished project, or the open course.
function projectWork(badge, W, checked) {
  const login = esc(badge.login);
  const repo = `https://github.com/${login}/${esc(badge.repo)}`;
  return `<p class="lead">${W.repository} <a href="${repo}">${login}/${esc(badge.repo)}</a>, ${W.appAt} <a href="https://${esc(badge.host)}/">${esc(badge.host)}</a>.</p>
  <div class="btns">
    <a class="btn fill" href="${repo}">${W.code}</a>
    <a class="btn" href="https://${esc(badge.host)}/">${W.open}</a>
  </div>
  <p class="label">${W.sleeps}</p>
  <h3>${W.what(esc(checked))}</h3>
  <ul class="proof">
    ${W.proof(esc(badge.host)).map((text) => `<li>${TICK}<span>${text}</span></li>`).join("\n    ")}
  </ul>`;
}
const courseWork = (kind, W) => `<p class="lead">${W.lead}</p>
  <div class="btns"><a class="btn" href="${esc(kind.course)}">${W.open}</a></div>`;

// The public page of one certificate. The same address, status check and rules as a badge; another look, and another claim.
// In this order: the certificate, whether Learn confirms it, what it means, the work itself, and the way to the course.
// The line above the certificate links to the course too: the last part is almost four screens down on a phone.
export function certificatePage(badge, { updated, learnOrigin = LEARN_ORIGIN, owner = null, noindex = false, lang = "en" }) {
  const isUk = lang === "uk";
  const { work } = KINDS[badge.badge];
  const W = { ...WORDS[lang], ...(work === "labs" && LABS[lang](badge)), ...(work === "test" && TEST[lang](badge)) };
  const kind = { ...KINDS[badge.badge], ...(isUk && KINDS[badge.badge].uk) };
  const english = `/learn/${badge.code}/`;
  const path = isUk ? `${english}uk/` : english;
  const issued = issueDay(badge.passed, lang);
  const checked = isUk ? issued : longDay(badge.passed);
  const login = esc(badge.login);
  const shown = badge.name ?? badge.login;
  const name = `<bdi>${esc(shown)}</bdi>`;
  const github = `https://github.com/${login}`;
  const url = `${SITE}${english}`; // on the certificate and in its QR code: one address in both languages
  const drawing = sheet({ name: badge.name, login: badge.login, title: kind.title, skills: kind.skills, date: issued, code: badge.code, url, qr: qrModules(url), badge: kind.emblem, lang, ...(work === "labs" && { work, checked: badge.checked, own: badge.own }), ...(work === "test" && { work, asked: badge.asked, pass: badge.pass }) });
  const body = `
<div class="label">${W.label} · <a href="${esc(kind.course)}">${W.about}</a> · <a href="${SITE}/">badges.flisk.si</a> · ${languageLink(english, isUk)}</div>
<div class="sheet" data-private>
  ${drawing.replace("<svg ", '<svg id="sheet" ')}
  <div class="pass">
    <svg viewBox="0 424 872 752" aria-hidden="true"><use href="#sheet" width="2970" height="2100"/></svg>
    <div>
      <p class="kind">${W.kind}</p>
      <p class="who${[...shown].length > 18 ? " long" : ""}">${name}</p>
      <p>${W.why}</p>
      <p class="what">${esc(kind.title)}</p>
      <p class="skills">${esc(kind.skills)}</p>
      <dl>
        <div><dt>${W.issued}</dt><dd>${esc(issued)}</dd></div>
        <div><dt>${W.id}</dt><dd class="cert-id">${esc(badge.code)}</dd></div>
        <div><dt>${W.account}</dt><dd>github.com/${login}</dd></div>
      </dl>
      <p class="fine">${W.honest}</p>
    </div>
  </div>
  <p class="stamp" aria-hidden="true">${W.stamp}</p>
</div>
<div class="live">
  <div id="status" data-api="${esc(learnOrigin)}" data-code="${esc(badge.code)}" data-badge="${esc(badge.badge)}" data-built="${esc(updated)}" data-endless="yes">
    <span class="pill" data-state="valid" role="status">${W.valid}</span>
    <span class="note">${W.asOf} ${esc(updated)}</span>
  </div>
  <button class="btn" id="recheck" type="button" hidden>${W.again}</button>
  <button class="btn fill" id="print" type="button" hidden>${W.print}</button>
</div>
<section class="means" data-private>
  <div>
    <h1>${W.did(name, esc(kind.title))}</h1>
    <p>${W.checked(esc(checked))}</p>
    <div class="box">
      <p><strong>${W.shows}</strong></p>
      <p>${W.does}</p>
      <p>${W.doesNot}</p>
      <p>${W.level} <a href="${W.exam}">Flisk Foundations</a>.</p>
    </div>
  </div>
  <dl>
    ${badge.name ? `<dt>${W.name}</dt><dd>${name}<small>${W.wrote}</small></dd>` : ""}
    <dt>${W.account}</dt><dd><a href="${github}">${login}</a></dd>
    <dt>${W.issued}</dt><dd>${esc(issued)}<small>${W.endless}</small></dd>
    <dt>${W.id}</dt><dd><code class="cert-id">${esc(badge.code)}</code></dd>
    <dt>${W.teaches}</dt><dd>${esc(kind.skills)}</dd>
    <dt>${W.by}</dt><dd>${W.flisk}<small>${W.version(esc(badge.version))}</small></dd>
  </dl>
</section>
<section class="work" data-private>
  <h2 class="big">${W.work}</h2>
  ${work ? courseWork(kind, W) : projectWork(badge, W, checked)}
  ${owner ? `<p><a href="${SITE}/${esc(slug(owner))}/">${W.contributor(esc(owner.login))}</a></p>` : ""}
</section>
<section class="start">
  <h2 class="big">${W.start}</h2>
  <p>${W.course}</p>
  <div class="btns"><a class="btn fill" href="${esc(kind.course)}">${W.build}</a></div>
</section>
<p class="label">${W.status(esc(updated))}</p>
<footer>${W.font} <a href="https://github.com/flisk-sh/badges/blob/main/PRIVACY.md">${W.privacy}</a>. <a href="https://github.com/flisk-sh/badges">${W.source}</a>.</footer>`;
  return page({
    title: W.did(shown, kind.title),
    description: W.description(kind.title, checked, badge.name && badge.login),
    path,
    body,
    head: shareHead({ path, image: kind.image, alt: W.picture(kind.title, kind.summary), noindex }) + alternates(english),
    lang,
    css: LEARN_CSS + CERT_CSS,
    scripts: `<script src="/learn/status.js" defer></script>\n`,
  }).replace("<body>", '<body data-state="valid">');
}
