// Source: https://github.com/flisk-sh/learn/blob/main/web/certificate-art.js. flisk-sh/badges has the same file, byte for byte: change it in learn first.
// The certificate (docs/adr/0022 in flisk-sh/learn): the A4 sheet, the picture for a LinkedIn post and the badge. Pure: values in, one SVG
// out. No DOM, so a browser, a build and a test can use it. The page around it brings the fonts, Flisk Sans and JetBrains Mono.
//   c = { name, login, title, skills, date, code, url, qr, badge: { lines, ribbon }, lang }; name may be empty, qr is qrModules(url) of qr.js
//   work is 'app' (the default), 'labs' or 'test'. With 'labs' (docs/adr/0031), checked and own say how many lab steps were checked, and how many not
//   With 'test' (docs/adr/0032), asked is the number of questions and pass the pass mark. The result itself is on nothing
//   With 'exam' (docs/adr/0030) it is the certification and not a course: until is the day it ends, asked and mark are the number of questions and
//   the pass mark in percent, and badge.gold is true. Nothing else is gold
//   lang is 'en' or 'uk'. title, skills, date and the badge come in that language already; the other words are here.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const WORDS = {
  en: {
    certificate: 'Course certificate', code: 'code', by: 'PROJECT CHECKED LIVE BY', kind: 'COURSE CERTIFICATE', to: 'This certificate is awarded to',
    why: ['for completing the course project, a full-stack web application', 'that runs online, and earning the certificate'], short: 'completed the project and earned the certificate',
    topics: 'Course topics', date: 'Date of issue', id: 'Certificate ID', account: 'GitHub account', verify: 'Verify', honest: 'Checked automatically on the live app. The work was not supervised.',
    level: 'This is a course certificate. The Flisk certification is a separate exam, Flisk Foundations.',
  },
  uk: {
    certificate: 'Сертифікат курсу', code: 'код', by: 'ПРОЄКТ ПЕРЕВІРЕНО НАЖИВО', kind: 'СЕРТИФІКАТ КУРСУ', to: 'Цей сертифікат отримує',
    why: ['за виконаний проєкт курсу: повноцінний вебзастосунок,', 'який працює в інтернеті'], short: 'за виконаний проєкт курсу',
    topics: 'Теми курсу', date: 'Дата видачі', id: 'Номер сертифіката', account: 'Акаунт GitHub', verify: 'Перевірити', honest: 'Перевірено автоматично на живому застосунку. Робота виконувалася без нагляду.',
    level: 'Це сертифікат курсу. Сертифікація Flisk: окремий іспит Flisk Foundations.',
  },
};
// What differs when the certificate is for the labs of a course.
const LABS = {
  en: ({ checked, own }) => ({
    by: 'LAB STEPS CHECKED BY', why: ['for passing the lab steps of the course that Flisk Learn checks', 'with a command, and earning the certificate'], short: `passed ${checked} of ${checked + own} lab steps, each checked by a command`,
    honest: own ? `${checked} of ${checked + own} lab steps were checked by a command. The other ${own} were not checked. The work was not supervised.` : `All ${checked} lab steps were checked by a command. The work was not supervised.`,
  }),
  uk: ({ checked, own }) => ({
    by: 'КРОКИ ЛАБ ПЕРЕВІРЕНО', why: ['за виконані кроки лаб цього курсу,', 'які Flisk Learn перевіряє командою'], short: `кроків лаб перевірено командою: ${checked} з ${checked + own}`,
    honest: own ? `Кроків лаб перевірено командою: ${checked} з ${checked + own}. Не перевірено: ${own}. Робота виконувалася без нагляду.` : `Усі кроки лаб (${checked}) перевірено командою. Робота виконувалася без нагляду.`,
  }),
};
// What differs when the certificate is for the test at the end of a course.
const TEST = {
  en: ({ asked, pass }) => ({
    by: 'COURSE TEST CHECKED BY', why: ['for passing the short test at the end of the course', 'and earning the certificate'], short: 'passed the short test at the end of the course',
    honest: `Course test: ${pass} of ${asked} right answers are needed to pass. Open book. Not supervised.`,
  }),
  uk: ({ asked, pass }) => ({
    by: 'ТЕСТ КУРСУ ПЕРЕВІРЕНО', why: ['за складений короткий тест', 'наприкінці курсу'], short: 'за складений короткий тест наприкінці курсу',
    honest: `Тест курсу: щоб скласти, треба ${pass} правильних відповідей з ${asked}. Можна користуватися уроками. Без нагляду.`,
  }),
};
// What differs when it is the certification, for the Flisk Foundations exam.
const EXAM = {
  en: ({ asked, mark }) => ({
    certificate: 'Certification', by: 'EXAM GRADED BY', kind: 'CERTIFICATION', why: ['for passing the exam on the whole Flisk ecosystem', 'and earning the certification'], short: 'passed the exam and earned the certification',
    topics: 'Exam areas', id: 'Certification ID', until: 'Valid until', honest: `Exam: ${asked} questions from a private set, pass mark ${mark}%. Open book. Not supervised.`, level: 'The score is private. The questions follow the products, so the certification ends after 12 months.',
  }),
  uk: ({ asked, mark }) => ({
    certificate: 'Сертифікація', by: 'ІСПИТ ПЕРЕВІРЕНО', kind: 'СЕРТИФІКАЦІЯ', to: 'Цю сертифікацію отримує', why: ['за складений іспит', 'про всю екосистему Flisk'], short: 'за складений іспит про всю екосистему Flisk',
    topics: 'Теми іспиту', id: 'Номер сертифікації', until: 'Дійсна до', honest: `Іспит: ${asked} запитань із закритого набору, прохідний бал ${mark}%. Можна користуватися матеріалами. Без нагляду.`, level: 'Результат приватний. Запитання змінюються разом із продуктами, тому сертифікація діє 12 місяців.',
  }),
};
const wordsOf = (c) => { const lang = WORDS[c.lang] ? c.lang : 'en'; return { ...WORDS[lang], ...(c.work === 'labs' && LABS[lang](c)), ...(c.work === 'test' && TEST[lang](c)), ...(c.work === 'exam' && EXAM[lang](c)) }; };
const DEEP = '#05261a', INK = '#0b1f16', MUTE = '#4c5f55', GREEN = '#0f7a43', MINT = '#7be0a6', PAPER = '#ffffff', LINE = '#d9d4c5';
// A course certificate is silver. Gold is kept for the certification, the Flisk Foundations exam (docs/adr/0030).
const SILVER = { metal: '#9fb0aa', light: '#e6eeeb', shade: '#566a63', rim: ['#e6eeeb', '#9fb0aa', '#d3dfdb', '#7d918a'] };
const GOLD = { metal: '#c9a227', light: '#f6e3a1', shade: '#7a5c0e', rim: ['#f6e3a1', '#c9a227', '#f3d97e', '#a67c12'] };
export const metalOf = (b) => (b.gold ? GOLD : SILVER);
const SANS = `'Flisk Sans','Helvetica Neue',Arial,sans-serif`, MONO = `'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace`;
const n = (v, digits = 2) => +v.toFixed(digits);

// How wide a letter can be, in parts of the font size: never less than in Flisk Sans, or in Arial, which is there when Flisk Sans does
// not load. The first line that fits counts. test/certificate-art.test.js and the e2e test hold the measured widths.
const WIDTHS = [
  [/^[ .'’/·ijlıłіїIІЇ]$/u, 0.32], [/^[rtfzгґтз-]$/u, 0.5], [/^[acesxyvkJаесухкчэяєҐ127]$/u, 0.6], [/^[GOQwØДОЦ]$/u, 0.8], [/^[mжшщюфыФЪ]$/u, 0.9], [/^[MWМШЩЮЫЖ]$/u, 1.1],
  [/^[a-zа-лн-щь-я03568-9FLTZøđðþßŋŁЗ]$/u, 0.65], [/^[A-ZА-ЯЄĐÐÞŊмъ4]$/u, 0.75],
  [/^[\u0300-\u036f\u0483-\u0489]$/u, 0.13], [/^\p{Script=Greek}$/u, 1.02], [/^[\p{Script=Latin}\p{Script=Cyrillic}]$/u, 1.42],
  [/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\p{Script=Hebrew}\p{Script=Thai}\p{Script=Lao}ー]$/u, 1.05],
  [/^[\ufb13-\ufb17\ufdf0-\ufdff\u{12000}-\u{1254f}]$/u, 6], [/^[\p{Script=Arabic}\p{Script=Armenian}\p{Script=Georgian}]$/u, 1.3],
  [/^[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Telugu}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Ethiopic}\p{Script=Cherokee}]$/u, 1.55],
];
// É counts as an E and its accent. A letter of another script is not taken apart: a Korean 한 would become three.
const parts = (s) => String(s).replace(/\s+/g, ' ').replace(/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/gu, (c) => c.normalize('NFD'));
/** The width of a text in parts of its font size, a little more than the real one. */
export const ems = (s) => [...parts(s)].reduce((sum, c) => sum + (WIDTHS.find(([is]) => is.test(c))?.[1] ?? 2.3), 0);
/** The biggest font size, at most `big`, at which the text is not wider than `max`. */
export const fit = (s, max, big) => Math.floor(Math.min(big, max / Math.max(1, ems(s))) * 10) / 10;

// The fine crossing lines of a banknote: one closed wave, turned a little for each copy.
function rosette(cx, cy, R, amp, waves, copies, attrs, digits = 1) {
  const steps = waves * 14;
  let out = '';
  for (let k = 0; k < copies; k += 1) {
    const ph = (k / copies) * Math.PI * 2, at = [];
    for (let i = 0; i < steps; i += 1) {
      const t = (i / steps) * Math.PI * 2, r = R + amp * Math.sin(waves * t + ph) + amp * 0.35 * Math.sin(waves * 2 * t - ph);
      at.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
    // Curves from the middle of one step to the middle of the next, each written from where the last one ended.
    const mid = (i) => at[i % steps].map((v, j) => n((v + at[(i + 1) % steps][j]) / 2, digits));
    let from = mid(steps - 1), d = `M${from.join(' ')}q`;
    at.forEach((p, i) => { const to = mid(i); d += [p[0] - from[0], p[1] - from[1], to[0] - from[0], to[1] - from[1]].map((v) => n(v, digits)).join(' ').replace(/ -/g, '-') + (i < steps - 1 ? ' ' : ''); from = to; });
    out += `<path d="${d}Z"/>`;
  }
  return `<g fill="none" ${attrs}>${out}</g>`;
}
const hex = (cx, cy, r, round) => { // a hexagon that stands on its point, with soft corners
  const p = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const f = round / r, toward = (c, to) => `${n(c[0] + (to[0] - c[0]) * f)} ${n(c[1] + (to[1] - c[1]) * f)}`;
  return `${p.map((c, i) => `${i ? 'L' : 'M'}${toward(c, p[(i + 5) % 6])}Q${n(c[0])} ${n(c[1])} ${toward(c, p[(i + 1) % 6])}`).join('')}Z`;
};
// o.m is the most room there is: the text gets smaller when it could be wider.
const text = (x, y, s, size, o = {}) => `<text x="${n(x)}" y="${n(y)}" font-size="${o.m ? fit(s, o.m, size) : size}" font-weight="${o.w ?? 400}" fill="${o.c ?? INK}" text-anchor="${o.a ?? 'start'}" font-family="${o.f ?? SANS}"${o.ls ? ` letter-spacing="${o.ls}"` : ''}>${esc(s)}</text>`;
const bolt = (x, y, s, c) => `<path transform="translate(${n(x)} ${n(y)}) scale(${s})" fill="${c}" d="M11 0 0 14h7l-2 10L18 9h-8z"/>`;

/** The badge: 400 x 440 around (cx, cy) at scale 1. `id` keeps two drawings on one page apart. */
export function emblem(cx, cy, s, b, id = 'e') {
  const { lines, ribbon } = b, { light, shade, rim } = metalOf(b);
  return `<g transform="translate(${n(cx)} ${n(cy)}) scale(${s})">
<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1">${[0, 0.45, 0.7, 1].map((at, i) => `<stop offset="${at}" stop-color="${rim[i]}"/>`).join('')}</linearGradient>
<linearGradient id="${id}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e6a3d"/><stop offset="1" stop-color="#06301f"/></linearGradient><clipPath id="${id}c"><path d="${hex(0, 0, 178, 24)}"/></clipPath></defs>
<path d="${hex(0, 0, 214, 30)}" fill="url(#${id}g)"/><path d="${hex(0, 0, 204, 28)}" fill="${DEEP}"/><path d="${hex(0, 0, 184, 25)}" fill="url(#${id}g)"/><path d="${hex(0, 0, 180, 24)}" fill="url(#${id}d)"/>
<g clip-path="url(#${id}c)">${rosette(0, 0, 118, 34, 12, 10, `stroke="${MINT}" stroke-opacity=".16" stroke-width=".8"`, 2)}</g>
${bolt(-18, -134, 2, light)}
${text(0, -58, 'FLISK LEARN', 17, { a: 'middle', w: 600, c: light, ls: 4 })}
${lines.map((l, i) => text(0, -4 + i * 46, l, 45, { a: 'middle', w: 650, c: '#fff', ls: -0.8 })).join('')}
<path d="M-196 74H196L186 98L196 122H-196L-186 98Z" fill="${shade}"/><path d="M-176 70H176V118H-176Z" fill="url(#${id}g)"/>
${text(0, 101, ribbon, 19, { a: 'middle', w: 700, c: DEEP, ls: ribbon.length > 16 ? 1.5 : 3 })}
</g>`;
}
/** `modules` is rows of booleans. The dark squares that touch in a row are one piece. */
export function qr(modules, x, y, size) {
  const q = size / modules.length;
  let d = '';
  modules.forEach((row, r) => row.forEach((on, c) => {
    if (!on || row[c - 1]) return;
    let end = c; while (row[end + 1]) end += 1;
    const w = n((end - c + 1) * q + 0.05);
    d += `M${n(x + c * q)} ${n(y + r * q)}h${w}v${n(q + 0.05)}h-${w}z`;
  }));
  return `<path d="${d}" fill="${INK}"/>`;
}

/** A4, landscape, in 1/10 mm, so 2970 x 2100. */
export function sheet(c) {
  const X = 1070, W = wordsOf(c), name = c.name || c.login, ns = fit(name, 1690, 168), { metal } = metalOf(c.badge);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2970 2100" role="img" aria-label="${esc(`${W.certificate}: ${name}, ${c.title}, ${c.date}, ${W.code} ${c.code}, github.com/${c.login}`)}">
<rect width="2970" height="2100" fill="${PAPER}"/>
<clipPath id="sb"><path d="M0 0H860V2100H0Z"/></clipPath>
<rect width="860" height="2100" fill="${DEEP}"/><g clip-path="url(#sb)">${rosette(430, 800, 620, 150, 18, 18, `stroke="${MINT}" stroke-opacity=".13" stroke-width="2"`)}${rosette(430, 800, 980, 120, 26, 12, `stroke="${metal}" stroke-opacity=".14" stroke-width="2"`)}</g>
<rect x="860" width="12" height="2100" fill="${metal}"/>
${emblem(430, 800, 1.62, c.badge, 's')}
${text(430, 1690, W.by, 30, { a: 'middle', w: 600, c: MINT, ls: 6 })}${text(430, 1744, 'learn.flisk.si', 42, { a: 'middle', w: 500, c: '#fff' })}
<clipPath id="sp"><path d="M872 0H2970V2100H872Z"/></clipPath><g clip-path="url(#sp)">${rosette(2970, 0, 330, 60, 14, 9, `stroke="${GREEN}" stroke-opacity=".14" stroke-width="1.6"`)}</g>
${bolt(X, 176, 3.1, GREEN)}${text(X + 78, 236, 'Flisk Learn', 62, { w: 650, ls: -1 })}
${text(X, 482, W.kind, 42, { w: 600, c: GREEN, ls: 9 })}
${text(X, 606, W.to, 46, { c: MUTE })}
${text(X - 4, 806, name, ns, { w: 550, ls: n(-ns * 0.02) })}
<rect x="${X}" y="852" width="1690" height="4" fill="${metal}"/>
${text(X, 950, W.why[0], 46, { c: MUTE })}
${text(X, 1010, W.why[1], 46, { c: MUTE })}
${text(X - 3, 1160, c.title, 104, { w: 650, ls: -2, c: DEEP, m: 1690 })}
${text(X, 1262, `${W.topics}: ${c.skills}`, 40, { w: 500, m: 1690 })}
<rect x="${X}" y="1440" width="1690" height="2" fill="${LINE}"/>
${[[W.date, c.date, X, SANS], [W.id, c.code, X + 520, MONO], ...(c.until ? [[W.until, c.until, X + 950, SANS]] : [])].map(([l, v, x, f]) => text(x, 1526, l, 34, { c: MUTE }) + text(x, 1586, v, 46, { w: 550, f, m: c.until && 440 })).join('')}
${text(X, 1700, W.account, 34, { c: MUTE })}${text(X, 1760, `github.com/${c.login}`, 46, { w: 550, m: 1340 })}
${qr(c.qr, 2470, 1500, 290)}
${text(X, 1886, `${W.verify}: ${c.url.replace('https://', '')}`, 36, { w: 550, c: GREEN })}
${text(X, 1942, W.honest, 30, { c: MUTE, m: 1780 })}
${text(X, 1988, W.level, 30, { c: MUTE })}
</svg>`;
}
/** LinkedIn's shape, 1200 x 627. */
export function post(c) {
  const X = 432, W = wordsOf(c), name = c.name || c.login, ns = fit(name, 704, 70), { metal } = metalOf(c.badge);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 627" role="img" aria-label="${esc(`${W.certificate}: ${name}, ${c.title}, ${c.date}, ${W.code} ${c.code}, github.com/${c.login}`)}">
<rect width="1200" height="627" fill="${PAPER}"/><clipPath id="pb"><path d="M0 0H372V627H0Z"/></clipPath><rect width="372" height="627" fill="${DEEP}"/>
<g clip-path="url(#pb)">${rosette(186, 300, 265, 60, 18, 16, `stroke="${MINT}" stroke-opacity=".14" stroke-width="1"`, 2)}${rosette(186, 300, 420, 50, 26, 10, `stroke="${metal}" stroke-opacity=".15" stroke-width="1"`, 2)}</g>
<rect x="372" width="5" height="627" fill="${metal}"/>${emblem(186, 312, 0.72, c.badge, 'p')}
${bolt(X, 56, 1.25, GREEN)}${text(X + 32, 80, 'Flisk Learn', 26, { w: 650 })}
${text(X, 176, W.kind, 18, { w: 600, c: GREEN, ls: 3.6 })}
${text(X - 2, 264, name, ns, { w: 550, ls: n(-ns * 0.02) })}
<rect x="${X}" y="292" width="704" height="2" fill="${metal}"/>
${text(X, 334, W.short, 23, { c: MUTE, m: 704 })}
${text(X - 1, 398, c.title, 50, { w: 650, ls: -1, c: DEEP, m: 704 })}
${text(X, 440, `${W.topics}: ${c.skills}`, 18, { w: 500, m: 704 })}
${text(X, 502, W.date, 16, { c: MUTE })}${text(X, 529, c.date, 22, { w: 550, m: c.until && 190 })}
${text(X + 230, 502, W.id, 16, { c: MUTE })}${text(X + 230, 529, c.code, 22, { w: 550, f: MONO })}
${c.until ? text(X + 420, 502, W.until, 16, { c: MUTE }) + text(X + 420, 529, c.until, 22, { w: 550, m: 190 }) : ''}
${text(X, 567, `github.com/${c.login}`, 18, { w: 500, m: 580 })}
${qr(c.qr, 1050, 482, 86)}
</svg>`;
}
export const badge = (b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 440" role="img" aria-label="${esc(`${b.lines.join(' ')}: ${b.ribbon.toLowerCase()}`)}">${emblem(220, 220, 1, b, 'b')}</svg>`;
