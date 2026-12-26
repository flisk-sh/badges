// Makes the preview picture that a link to a certificate shows: assets/learn-<kind>.svg and .png, 1200 x 627. It has no name, so it is
// the same for everyone. Run it again when src/certificate-art.js or the words in src/learn.mjs change:
//   npm install --no-save playwright && npx playwright install chromium
//   node tools/preview-picture.mjs
// The band, the emblem and the logo are cut from post() in src/certificate-art.js, so the picture has the look of the certificate itself.
// The PNG is a screenshot by Chromium with the real typeface, Flisk Sans, read from GitHub. test/learn.test.mjs checks that the SVG is fresh.
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { esc, fit, metalOf, post } from "../src/certificate-art.js";
import { EXAM, KINDS } from "../src/learn.mjs";

const FONTS = "https://raw.githubusercontent.com/flisk-sh/flisk.si/main/assets/fonts/flisk-sans.css";
// Everything of post() before the line with the kind is the same for everyone.

export function previewSvg(kind) {
  const { title, skills, emblem, work } = KINDS[kind], isExam = work === "exam";
  const FIRST = isExam ? "CERTIFICATION" : "COURSE CERTIFICATE", topics = `${isExam ? "Exam areas" : "Course topics"}: ${skills}`;
  const whole = post({ login: "", title, skills, date: "", code: "", url: "", qr: [], badge: emblem, ...(work === "labs" && { work, checked: 1, own: 0 }), ...(work === "test" && { work, asked: 10, pass: 8 }), ...(isExam && { work, ...EXAM }) });
  const end = whole.lastIndexOf("<text", whole.indexOf(`>${FIRST}<`));
  if (end < 0) throw new Error(`post() in src/certificate-art.js no longer has the words "${FIRST}". Change tools/preview-picture.mjs with it.`);
  const top = whole.slice(0, end).replace(/<svg [^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="627" viewBox="0 0 1200 627" role="img" aria-label="${esc(`${isExam ? "Certification" : "Course certificate"}: ${title}. The same picture for everyone`)}">`);
  const text = (y, size, weight, fill, words, more = "") =>
    `<text x="432" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" font-family="'Flisk Sans','Helvetica Neue',Arial,sans-serif"${more}>${esc(words)}</text>\n`;
  const lines = title.split(/ (?=(?:on|in|for|with) )/); // "Node.js and React" and "on Flisk"
  const [first, second] = lines.length > 1 ? lines : title.split(/ (?=and )/); // "Publish" and "and Get Found"
  const size = Math.min(...[first, second ?? ""].map((line) => fit(line, 704, 82)));
  return (
    top +
    text(204, 20, 600, "#0f7a43", FIRST, ' letter-spacing="4"') +
    text(300, size, 650, "#05261a", first, ' letter-spacing="-2"') +
    (second ? text(388, size, 650, "#05261a", second, ' letter-spacing="-2"') : "") +
    `<rect x="432" y="430" width="704" height="2" fill="${metalOf(emblem).metal}"/>\n` +
    text(478, fit(topics, 704, 18), 500, "#0b1f16", topics) +
    text(552, 19, 400, "#4c5f55", isExam ? `Exam: ${EXAM.asked} questions, pass mark ${EXAM.mark}%. Open book. Not supervised.` : work === "test" ? "Short test at the end of the course. Open book. Not supervised." : work === "labs" ? "Lab steps checked by a command. The work was not supervised." : "Checked automatically on the live app. The work was not supervised.") +
    "</svg>\n"
  );
}

const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
};

// The stylesheet with the Latin letters inside it, so Chromium asks for nothing and cannot take the picture without them.
async function fontCss() {
  const css = (await get(FONTS)).toString("utf8");
  const rule = css.split("@font-face").find((part) => part.includes("flisk-sans-latin.woff2"));
  const url = /url\((https:[^)]+)\)/.exec(rule ?? "")?.[1];
  if (!url) throw new Error("The font stylesheet has no Latin file for Flisk Sans.");
  return `@font-face${rule.replace(url, `data:font/woff2;base64,${(await get(url)).toString("base64")}`)}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const css = await fontCss();
  const browser = await chromium.launch();
  try {
    for (const kind of Object.keys(KINDS)) {
      const svg = previewSvg(kind);
      const page = await browser.newPage({ viewport: { width: 1200, height: 627 } });
      await page.setContent(`<style>${css} body{margin:0} svg{display:block}</style>${svg}`);
      const loaded = await page.evaluate(async () => (await document.fonts.load('650 82px "Flisk Sans"')).length > 0 && (await document.fonts.ready).check('650 82px "Flisk Sans"'));
      if (!loaded) throw new Error("Flisk Sans did not load.");
      const file = new URL(`../assets/learn-${kind}`, import.meta.url);
      await writeFile(new URL(`${file}.png`), await page.screenshot());
      await writeFile(new URL(`${file}.svg`), svg);
      console.log(`assets/learn-${kind}.svg and .png are up to date`);
    }
  } finally {
    await browser.close();
  }
}
