import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { aggregate, attachSeats } from "../src/collect.mjs";
import { sheet } from "../src/certificate-art.js";
import { EXAM, LABS, TEST, WORDS } from "../src/certificate-words.mjs";
import { goodName, isCertificate, KINDS, LearnListError, parseList, readList } from "../src/learn.mjs";
import { qrModules } from "../src/qr.js";
import { certificatePage, renderSite } from "../src/render.mjs";
import { answer, serve } from "../tools/learn-stand-in.mjs";
import { previewSvg } from "../tools/preview-picture.mjs";
import { sync } from "../tools/sync-certificate-art.mjs";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const read = (file) => JSON.parse(readFileSync(here(file), "utf8"));
// The page loads this file as a plain script. Run it the same way, with a `module` to catch what it offers.
const loaded = { exports: {} };
new Function("module", readFileSync(new URL("../web/status.js", import.meta.url), "utf8"))(loaded);
const status = loaded.exports;

const list = read("./fixtures/learn.json");
const prs = read("./fixtures/prs.json");
const people = attachSeats(aggregate(prs, { maintainers: ["odykyi"], optout: [303] }), []);
const UPDATED = "2026-12-23 10:00 UTC";
const { badges } = parseList(list);
const site = renderSite({ people, repos: ["flisk"], updated: UPDATED, learn: badges, optout: [303] });
const good = list.badges[0];
const one = (patch) => ({ badges: [{ ...good, ...patch }] });

// ---- the list ----

test("a good list is read and extra fields such as a score are dropped", () => {
  assert.equal(badges.length, 10);
  assert.deepEqual(Object.keys(badges[4]).sort(), ["badge", "code", "id", "login", "passed", "validUntil", "version"]);
  assert.ok(!JSON.stringify(site).includes("970213"), "no score anywhere") // a number that the drawing of the certificate cannot have;
});

test("an empty list is normal and builds", () => {
  assert.deepEqual(parseList({ badges: [] }), { badges: [], skipped: [] });
  const empty = renderSite({ people, repos: [], updated: UPDATED, learn: [] });
  assert.ok(empty["index.html"]);
  assert.ok(!Object.keys(empty).some((path) => path.startsWith("learn/")));
  assert.ok(!empty["ada-renamed-101/index.html"].includes('id="learn"'));
});

const bad = [
  ["not an object", []],
  ["no badges array", { badges: {} }],
  ["entry is a string", { badges: ["x"] }],
  ["code with an I", one({ code: "K7QF3M9XH2TI" })],
  ["code too short", one({ code: "K7QF3M9XH2T" })],
  ["lowercase code", one({ code: "k7qf3m9xh2td" })],
  ["login with markup", one({ login: "<script>alert(1)</script>" })],
  ["login with a slash", one({ login: "a/b" })],
  ["id as a string", one({ id: "101" })],
  ["id zero", one({ id: 0 })],
  ["badge not a string", one({ badge: 5 })],
  ["passed without Z", one({ passed: "2026-12-23T09:00:00+01:00" })],
  ["passed is a word", one({ passed: "yesterday" })],
  ["validUntil before passed", one({ validUntil: "2026-01-01T00:00:00Z" })],
  ["validUntil missing", one({ validUntil: undefined })],
  ["version with markup", one({ version: "<b>1</b>" })],
  ["same code twice", { badges: [good, good] }],
];
for (const [name, body] of bad) {
  test(`a malformed list stops the build: ${name}`, () => {
    assert.throws(() => parseList(body), LearnListError);
  });
}

test("a badge kind this build does not know is skipped and named", () => {
  const result = parseList(one({ badge: "builder" }));
  assert.deepEqual(result.badges, []);
  assert.deepEqual(result.skipped, ["K7QF3M9XH2TD (builder)"]);
});

const reply = (status, text) => async () => ({ status, text: async () => text });
const noSleep = { sleep: async () => {} };

test("readList reads a 200 answer", async () => {
  const result = await readList({ fetch: reply(200, JSON.stringify(list)), ...noSleep });
  assert.equal(result.badges.length, 10);
});

test("readList asks the public list route", async () => {
  let url;
  await readList({ fetch: async (u) => ((url = u), { status: 200, text: async () => '{"badges":[]}' }), ...noSleep });
  assert.equal(url, "https://learn.flisk.si/api/badges/public.json");
});

for (const [name, fetch, tries] of [
  ["a 503 (storage down), after retries", reply(503, "{}"), 3],
  ["a 404", reply(404, "{}"), 1],
  ["a 200 that is not JSON", reply(200, "<html>"), 1],
  ["a 200 with the wrong shape", reply(200, '{"badges":[{"code":"x"}]}'), 1],
  ["no answer at all", async () => { throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }); }, 3],
]) {
  test(`readList stops on ${name}`, async () => {
    let calls = 0;
    await assert.rejects(
      readList({ fetch: async (...a) => (calls++, fetch(...a)), ...noSleep }),
      (error) => {
        assert.ok(error instanceof LearnListError);
        assert.match(error.message, /Could not read the public Learn badge list at https:\/\/learn\.flisk\.si\/api\/badges\/public\.json/);
        assert.match(error.message, /last published site stays up/);
        return true;
      },
    );
    assert.equal(calls, tries);
  });
}

test("readList does not turn an empty 503 into an empty list", async () => {
  await assert.rejects(readList({ fetch: reply(503, '{"badges":[]}'), ...noSleep }), LearnListError);
});

// ---- the build ----

function build(args, cwd) {
  const env = { ...process.env };
  delete env.GITHUB_TOKEN;
  delete env.GH_TOKEN;
  return spawnSync(process.execPath, [here("../build.mjs"), ...args], { cwd, env, encoding: "utf8" });
}
const scratch = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "badges-learn-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const FIX = ["--fixture", here("./fixtures/prs.json")];

test("the build writes a page per badge, the preview picture and the script", (t) => {
  const dir = scratch(t);
  const result = build([...FIX, "--learn-fixture", here("./fixtures/learn.json"), "--out", "out"], dir);
  assert.equal(result.status, 0, result.stderr);
  for (const { code } of list.badges) assert.ok(existsSync(join(dir, "out/learn", code, "index.html")), code);
  assert.ok(existsSync(join(dir, "out/learn/status.js")));
  assert.deepEqual(readFileSync(join(dir, "out/learn/foundations.png")), readFileSync(here("../assets/learn-foundations.png")));
});

test("with only --fixture the list is empty and Learn is not asked", (t) => {
  const dir = scratch(t);
  const result = build([...FIX, "--out", "out"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!existsSync(join(dir, "out/learn/K7QF3M9XH2TD")));
});

test("a failed read stops the build and leaves the old site untouched", async (t) => {
  const dir = scratch(t);
  mkdirSync(join(dir, "out"));
  writeFileSync(join(dir, "out/index.html"), "old site");
  // Nothing listens on port 9: the read is refused.
  const result = build([...FIX, "--learn-origin", "http://127.0.0.1:9", "--learn-tries", "1", "--out", "out"], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Build stopped\. Could not read the public Learn badge list at http:\/\/127\.0\.0\.1:9\/api\/badges\/public\.json/);
  assert.match(result.stderr, /last published site stays up/);
  assert.equal(readFileSync(join(dir, "out/index.html"), "utf8"), "old site");
});

test("a malformed list stops the build and leaves the old site untouched", (t) => {
  const dir = scratch(t);
  mkdirSync(join(dir, "out"));
  writeFileSync(join(dir, "out/index.html"), "old site");
  writeFileSync(join(dir, "bad.json"), JSON.stringify(one({ code: "nope" })));
  const result = build([...FIX, "--learn-fixture", join(dir, "bad.json"), "--out", "out"], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Build stopped\. badges\[0\]\.code/);
  assert.equal(readFileSync(join(dir, "out/index.html"), "utf8"), "old site");
});

test("the build reads the list from a server and a 503 stops it", async (t) => {
  const server = await serve(0);
  t.after(() => server.close());
  const dir = scratch(t);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const ok = await new Promise((resolve) => {
    execFile(process.execPath, [here("../build.mjs"), ...FIX, "--learn-origin", origin, "--out", "out"], { cwd: dir }, (error, stdout) => resolve({ error, stdout }));
  });
  assert.equal(ok.error, null);
  assert.match(ok.stdout, /5 Learn badges/);
});

// ---- the pages ----

test("a badge page has the facts, the Open Graph tags and the fixed picture", () => {
  const page = site["learn/K7QF3M9XH2TD/index.html"];
  assert.match(page, /<title>ada-renamed passed Flisk Foundations<\/title>/);
  assert.match(page, /<meta property="og:title" content="ada-renamed passed Flisk Foundations">/);
  assert.match(page, /<meta property="og:description" content="Open book, not supervised\. Passed 23 Dec 2026, valid until 23 Dec 2027\. Pass mark 70%\.">/);
  assert.match(page, /<meta property="og:url" content="https:\/\/badges\.flisk\.si\/learn\/K7QF3M9XH2TD\/">/);
  assert.match(page, /<meta property="og:image" content="https:\/\/badges\.flisk\.si\/learn\/foundations\.png">/);
  assert.match(page, /og:image:width" content="1200"/);
  assert.match(page, /og:image:height" content="627"/);
  assert.match(page, /<meta property="og:type" content="website">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/badges\.flisk\.si\/learn\/K7QF3M9XH2TD\/">/);
  assert.match(page, /<code class="cert-id">K7QF3M9XH2TD<\/code>/);
  assert.match(page, /foundations-1/);
  assert.match(page, /Open book, not supervised\./);
  assert.match(page, /<a href="https:\/\/github\.com\/ada-renamed">ada-renamed<\/a>/);
  assert.ok(!page.includes("noindex"));
});

test("the preview picture is a 1200 x 627 PNG under 5 MB", () => {
  const png = readFileSync(here("../assets/learn-foundations.png"));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 627);
  assert.ok(statSync(here("../assets/learn-foundations.png")).size < 5 * 1024 * 1024);
  assert.match(readFileSync(here("../assets/learn-foundations.svg"), "utf8"), /viewBox="0 0 1200 627"/);
});

test("without JavaScript the page shows the build's data, as of the build time", () => {
  const valid = site["learn/K7QF3M9XH2TD/index.html"];
  assert.match(valid, /data-state="valid" role="status">Valid until 23 Dec 2027<\/span>\s*<span class="note">as of 2026-12-23 10:00 UTC<\/span>/);
  const expired = site["learn/A1B2C3D4E5F6/index.html"];
  assert.match(expired, /data-state="expired" role="status">Expired on 10 Jan 2026</);
  assert.match(expired, /<body data-state="expired">/);
  assert.match(expired, /<meta property="og:description" content="Open book, not supervised\. Passed 10 Jan 2025, expired 10 Jan 2026\. Pass mark 70%\.">/);
  // the re-check button needs JavaScript, so it starts hidden
  assert.match(valid, /id="recheck" type="button" hidden/);
  assert.match(valid, /<script src="\/learn\/status\.js" defer><\/script>/);
  assert.match(valid, /data-api="https:\/\/learn\.flisk\.si" data-code="K7QF3M9XH2TD" data-badge="foundations"/);
});

test("everything from the list is escaped", () => {
  const hostile = { ...good, login: 'a"><img src=x onerror=1>', version: "<i>1</i>", code: "K7QF3M9XH2TD" };
  const page = certificatePage(hostile, { updated: UPDATED });
  assert.ok(!page.includes("<img src=x"));
  assert.ok(!page.includes("<i>1</i>"));
  assert.match(page, /a&quot;&gt;&lt;img src=x onerror=1&gt;/);
});

test("a person with a page gets a Learn section and a link both ways", () => {
  const person = site["ada-renamed-101/index.html"];
  assert.match(person, /<section id="learn">/);
  assert.match(person, /<a href="https:\/\/badges\.flisk\.si\/learn\/K7QF3M9XH2TD\/">Flisk Foundations<\/a>/);
  assert.match(person, /Valid until 23 Dec 2027/);
  assert.match(person, /Status as of 2026-12-23 10:00 UTC/);
  assert.match(site["learn/K7QF3M9XH2TD/index.html"], /href="https:\/\/badges\.flisk\.si\/ada-renamed-101\/">Flisk contributor page of ada-renamed/);
  assert.ok(!site["grace-202/index.html"].includes('id="learn"'));
  assert.ok(!site["learn/A1B2C3D4E5F6/index.html"].includes("contributor page"), "a person with no merged PR has no contributor page to link");
});

test("a person who left badges.flisk.si has no contributor page, but keeps the Learn badge they made public", () => {
  assert.ok(!Object.keys(site).some((path) => path.startsWith("private-person")));
  const page = site["learn/0PT00T000303/index.html"];
  assert.ok(page, "their own later choice in Learn stands until they make it private there");
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.ok(!page.includes("contributor page"));
  assert.ok(!site["sitemap.txt"].includes("0PT00T000303"));
  assert.ok(site["sitemap.txt"].includes("learn/K7QF3M9XH2TD/"));
});

test("the page has no analytics and sends nothing but the status check", () => {
  const page = site["learn/K7QF3M9XH2TD/index.html"];
  assert.ok(!/google-analytics|gtag|plausible|fetch\(/.test(page));
  assert.ok(!readFileSync(here("../web/status.js"), "utf8").includes("localStorage"));
  assert.match(readFileSync(here("../web/status.js"), "utf8"), /credentials: "omit"/);
});

// ---- the status script ----

const NOW = Date.parse("2026-12-23T10:00:00Z");
const ask = (httpStatus, body) => status.classify(httpStatus, body, "foundations", NOW).state;
const okBody = (patch = {}) => ({ status: "valid", badge: "foundations", passed: "2026-12-23T09:00:00Z", validUntil: "2027-12-23T09:00:00Z", ...patch });

test("the script says valid only for a clear valid answer", () => {
  assert.equal(ask(200, okBody()), "valid");
  assert.equal(ask(200, okBody({ status: "expired", validUntil: "2026-01-01T00:00:00Z" })), "expired");
  assert.equal(ask(404, { status: "withdrawn" }), "withdrawn");
});

test("the script never says valid when it could not check", () => {
  for (const [code, body] of [
    [503, { status: "valid" }],
    [503, okBody()],
    [500, okBody()],
    [404, {}],
    [404, okBody()],
    [200, null],
    [200, "valid"],
    [200, {}],
    [200, okBody({ status: "maybe" })],
    [200, okBody({ validUntil: "soon" })],
    [200, okBody({ validUntil: undefined })],
    [200, okBody({ badge: "builder" })],
    [200, { status: "withdrawn" }],
    [404, { status: "valid" }],
  ]) {
    assert.equal(ask(code, body), "unknown", `${code} ${JSON.stringify(body)}`);
  }
});

test("a valid answer whose own date is past is shown as expired", () => {
  assert.equal(ask(200, okBody({ validUntil: "2026-12-23T09:59:59Z" })), "expired");
});

test("words for 'could not check' never say the badge is good", () => {
  const words = status.words({ state: "unknown" }, UPDATED);
  assert.match(words, /Could not check/);
  assert.match(words, /2026-12-23 10:00 UTC/);
  assert.ok(!/valid/i.test(words));
});

// A small stand-in for the page, to run check() with.
function fakePage(fetchFn, more = {}) {
  const attrs = { "data-api": "http://stand-in", "data-code": "K7QF3M9XH2TD", "data-badge": "foundations", "data-built": UPDATED, ...more };
  const pill = { textContent: "Valid until 23 Dec 2027", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const note = { textContent: "as of build" };
  const box = { getAttribute: (k) => attrs[k], querySelector: (s) => (s === ".pill" ? pill : note) };
  const button = { hidden: true, disabled: false, listeners: [], addEventListener(_, f) { this.listeners.push(f); } };
  const secret = { hidden: false };
  const body = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const doc = { body, getElementById: (id) => (id === "status" ? box : id === "recheck" ? button : null), querySelectorAll: () => [secret] };
  return { doc, pill, note, button, secret, body, run: () => status.check(doc, fetchFn) };
}
const settle = () => new Promise((r) => setTimeout(r, 10));
const json = (code, body) => async () => ({ status: code, json: async () => body });

for (const [name, fetchFn, state, text] of [
  ["valid", () => json(200, okBody({ validUntil: "2099-01-01T00:00:00Z" }))(), "valid", /^Valid until 1 Jan 2099/],
  ["expired", json(200, okBody({ status: "expired", validUntil: "2026-01-10T12:30:00Z" })), "expired", /^Expired on 10 Jan 2026/],
  ["withdrawn", json(404, { status: "withdrawn" }), "withdrawn", /^Withdrawn/],
  ["could not check (503)", json(503, { error: "storage" }), "unknown", /^Could not check/],
  ["could not check (network)", async () => { throw new TypeError("offline"); }, "unknown", /^Could not check/],
  ["could not check (not JSON)", async () => ({ status: 200, json: async () => { throw new SyntaxError("x"); } }), "unknown", /^Could not check/],
]) {
  test(`the script shows ${name}`, async () => {
    const seen = [];
    const page = fakePage(async (url, options) => (seen.push([url, options]), fetchFn(url, options)));
    page.run();
    assert.equal(page.pill.attrs["data-state"], "checking");
    assert.ok(!/valid/i.test(page.pill.textContent), "while checking it must not say valid");
    await settle();
    assert.equal(page.pill.attrs["data-state"], state);
    assert.match(page.pill.textContent, text);
    assert.equal(page.body.attrs["data-state"], state);
    assert.equal(page.secret.hidden, state === "withdrawn");
    assert.equal(seen[0][0], "http://stand-in/api/badge/K7QF3M9XH2TD");
    assert.equal(seen[0][1].credentials, "omit");
    assert.equal(page.button.hidden, false);
    assert.equal(page.button.disabled, false);
    assert.equal(page.button.listeners.length, 1);
  });
}

test("the stand-in answers the way the contract says", () => {
  const now = Date.parse("2026-12-23T10:00:00Z");
  assert.equal(answer("/api/badge/K7QF3M9XH2TD", { now })[1].status, "valid");
  assert.equal(answer("/api/badge/A1B2C3D4E5F6", { now })[1].status, "expired");
  assert.deepEqual(answer("/api/badge/W1THDRAWN000", { now }), [404, { status: "withdrawn" }]);
  assert.deepEqual(answer("/api/badge/ZZZZZZZZZZZZ", { now }), [404, { status: "withdrawn" }]);
  assert.equal(answer("/api/badge/5T0RAGE503DN", { now })[0], 503);
});

// ---- certificates for a finished project (ADR 0022 in flisk-sh/learn) ----

const cert = list.certificates[0];
const withCert = (patch) => ({ badges: [], certificates: [{ ...cert, ...patch }] });

test("a certificate is read from its own list, and only the named fields are kept", () => {
  assert.deepEqual(parseList(withCert({})).badges, [
    { code: "N0DEREACT001", login: "ada-renamed", id: 101, badge: "node-react", passed: "2026-12-23T09:30:00Z", version: "1", repo: "job-tracker", host: "job-tracker-ada-renamed.app.flisk.si" },
  ]);
});

for (const [name, body] of [
  ["certificates is not a list", { badges: [], certificates: {} }],
  ["a repository with a slash", withCert({ repo: "../x" })],
  ["a repository with markup", withCert({ repo: "<b>" })],
  ["no repository", withCert({ repo: undefined })],
  ["an app at another address", withCert({ host: "evil.example" })],
  ["an app address that only starts right", withCert({ host: "x-ada.app.flisk.si.evil.example" })],
  ["no app address", withCert({ host: undefined })],
  ["an end date, which this page would hide", withCert({ validUntil: "2027-12-23T09:00:00Z" })],
  ["the same code in both lists", { badges: [{ ...good, code: cert.code }], certificates: [cert] }],
]) {
  test(`a malformed certificate stops the build: ${name}`, () => {
    assert.throws(() => parseList(body), LearnListError);
  });
}

test("an older Learn without certificates, and a newer one with a kind and fields nobody here knows, both build", () => {
  assert.equal(parseList({ badges: list.badges }).badges.length, 5);
  const future = { code: "FVTVRE000001", badge: "go-htmx", anything: { at: ["all"] } };
  for (const body of [{ badges: [future] }, { badges: [], certificates: [future] }]) {
    assert.deepEqual(parseList(body), { badges: [], skipped: ["FVTVRE000001 (go-htmx)"] });
  }
});

test("a certificate page has the name, the facts, the limits and the way to the course", () => {
  const page = site["learn/N0DEREACT001/index.html"];
  assert.match(page, /<title>ada-renamed deployed a Node\.js and React app<\/title>/);
  assert.match(page, /<meta property="og:title" content="ada-renamed deployed a Node\.js and React app">/);
  assert.match(page, /<meta property="og:description" content="Node\.js and React on Flisk\. Flisk Learn opened the live app and checked it on 23 Dec 2026\. Not supervised\.">/);
  assert.match(page, /<meta property="og:image" content="https:\/\/badges\.flisk\.si\/learn\/node-react\.png">/);
  assert.match(page, /<h1><bdi>ada-renamed<\/bdi> deployed a Node\.js and React app<\/h1>/);
  assert.match(page, /<dt>GitHub account<\/dt><dd><a href="https:\/\/github\.com\/ada-renamed">ada-renamed<\/a><\/dd>/);
  assert.match(page, /<a class="btn fill" href="https:\/\/github\.com\/ada-renamed\/job-tracker">See the code<\/a>/);
  assert.match(page, /<a class="btn" href="https:\/\/job-tracker-ada-renamed\.app\.flisk\.si\/">Open the app<\/a>/);
  assert.match(page, /<a class="btn fill" href="https:\/\/learn\.flisk\.si\/courses\/node-react">Build yours, free<\/a>/);
  assert.match(page, /Nobody watched it being built, and help from AI was allowed\./);
  assert.match(page, /It does not show who wrote each line\./);
  // Only what was checked: Learn sees an answer, not the app's settings, and it does not read the code.
  assert.match(page, /The app answers with a code that Flisk Learn made for this GitHub account only\./);
  assert.match(page, /Learn did not compare the app with the repository\./);
  assert.doesNotMatch(page, /own settings hold/);
  assert.match(page, /<code class="cert-id">N0DEREACT001<\/code>/);
  assert.match(page, /data-badge="node-react" [^>]*data-endless="yes"/);
  assert.ok(!/passed the exam|Expiry date|Valid until|noindex/.test(page));
  assert.ok(!JSON.stringify(site).includes('"score"'));
  assert.match(page, /ada-renamed-101\/">Flisk contributor page/);
});

test("a long GitHub name gets a smaller size, and a contributor page lists the certificate", () => {
  const nameSize = (login) => Number(/font-size="([\d.]+)"[^>]*>([^<]+)<\/text>\s*<rect x="1070" y="852"/.exec(certificatePage({ ...cert, login }, { updated: UPDATED }))[1]);
  assert.equal(nameSize("ada"), 168);
  assert.ok(nameSize("a-very-long-github-name-that-fills-it-x") < 90);
  const person = site["ada-renamed-101/index.html"];
  assert.match(person, /learn\/N0DEREACT001\/">Node\.js and React on Flisk<\/a>/);
  assert.match(person, /Valid, no end date/);
});

test("everything from a certificate is escaped", () => {
  const bad = 'x"><img src=x onerror=1>';
  // A name like this never gets past parseList; the page must hold on its own too.
  const page = certificatePage({ ...cert, login: bad, repo: bad, host: bad, version: bad, name: bad }, { updated: UPDATED });
  assert.ok(!page.includes("<img src=x"));
  assert.match(page, /<title>x&quot;&gt;&lt;img src=x onerror=1&gt; deployed/);
  assert.match(page, /<meta property="og:title" content="x&quot;&gt;&lt;img src=x onerror=1&gt; deployed/);
});

test("every kind has a 1200 x 627 PNG preview without a name, under 5 MB", () => {
  for (const [kind, { image }] of Object.entries(KINDS)) {
    const png = readFileSync(here(`../assets/learn-${kind}.png`));
    assert.equal(image, `${kind}.png`);
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 627]);
    assert.ok(png.length < 5 * 1024 * 1024);
  }
});

test("the script confirms a certificate only for a clear answer, and never without data-endless", () => {
  assert.match(status.words({ state: "unknown" }, UPDATED, true), /^Could not check right now\. This page shows only what was known/);
  const body = { status: "valid", badge: "node-react", passed: "2026-12-23T09:30:00Z" };
  const state = (code, b, endless = true) => status.classify(code, b, "node-react", NOW, endless).state;
  assert.equal(state(200, body), "valid");
  assert.equal(state(200, body, false), "unknown");
  assert.equal(state(200, { ...body, status: "expired" }), "unknown");
  assert.equal(state(200, { ...body, validUntil: "2026-01-01T00:00:00Z" }), "expired");
  assert.equal(state(200, { ...body, validUntil: null }), "unknown");
  assert.equal(state(200, { ...body, badge: "foundations" }), "unknown");
  assert.equal(state(404, { status: "withdrawn" }), "withdrawn");
  assert.equal(state(503, body), "unknown");
});

for (const [name, answered, state, text] of [
  ["confirmed", json(200, { status: "valid", badge: "node-react", passed: "2026-12-23T09:30:00Z" }), "valid", /^Confirmed by Flisk Learn$/],
  ["withdrawn", json(404, { status: "withdrawn" }), "withdrawn", /^Withdrawn\. This certificate is private/],
  ["could not check", json(503, {}), "unknown", /^Could not check/],
]) {
  test(`the script shows a certificate as ${name}`, async () => {
    const page = fakePage(answered, { "data-badge": "node-react", "data-endless": "yes" });
    page.run();
    await settle();
    assert.equal(page.pill.attrs["data-state"], state);
    assert.match(page.pill.textContent, text);
    assert.equal(page.secret.hidden, state === "withdrawn");
  });
}

// ---- the name on a certificate, and its drawing ----

const NAMED = "Олександра Христофоренко-Кучеренко";

test("a name on a certificate follows the rules of Learn", () => {
  for (const name of ["Ada Example", "Jo", "O'Brien", "D’Arcy St. John-Smith", NAMED, "José".normalize("NFC"), "李小龙", "محمد علي", "प्रिया शर्मा", "a".repeat(60)]) {
    assert.equal(goodName(name), true, name);
  }
  for (const name of [
    undefined, null, 5, {}, "", "A", "a".repeat(61), " Ada", "Ada ", "Ada  Example", "Ada\tExample", "Ada\nExample", "Ada\u00a0Example", "José".normalize("NFD"),
    "Ada 2", "evil.example/x", "a@b", "<b>Ada</b>", 'Ada "A"', "Ada & Bob", "Ada, CEO", "Ada 🎉", "Ada\u202eelpmaxE", "Ada\u200bExample", "Ada\u0000", "\u3164\u3164", "..", "- -", "\u0301Ada", `Z${"\u0335".repeat(5)}algo`,
    `Z${"\u0300\u0301\u0302\u0303\u0489".repeat(9)}`, `Z${"\u0300\u0301\u0302\u0303\u0903".repeat(9)}`, "A\u0302\u0303\u0302\u0302da".normalize("NFC"), "evil.com", "Ada www.evil.com", "x.co", "J.Smith",
  ]) {
    assert.equal(goodName(name), false, JSON.stringify(name));
  }
});

test("a certificate with a bad name is shown with the login, the build goes on and says which one", (t) => {
  const lines = [];
  const { badges: [row] } = parseList(withCert({ name: "<b>Ada</b>" }), { warn: (line) => lines.push(line) });
  assert.ok(!("name" in row));
  assert.deepEqual(lines, ["certificates[0].name (N0DEREACT001) breaks the rules for a name, so the page shows the GitHub login."]);
  assert.equal(parseList(withCert({ name: "Ada Example" }), { warn: assert.fail }).badges[0].name, "Ada Example");
  for (const name of [undefined, null]) assert.ok(!("name" in parseList(withCert({ name }), { warn: assert.fail }).badges[0]));

  const dir = scratch(t);
  writeFileSync(join(dir, "list.json"), JSON.stringify(withCert({ name: "Ada 🎉" })));
  const result = build([...FIX, "--learn-fixture", join(dir, "list.json"), "--out", "out"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /N0DEREACT001\) breaks the rules for a name/);
  const page = readFileSync(join(dir, "out/learn/N0DEREACT001/index.html"), "utf8");
  assert.match(page, /<title>ada-renamed deployed/);
  assert.ok(!page.includes("🎉"));
});

test("a page with a name shows it everywhere, with the GitHub account, and says who wrote it", () => {
  const page = site["learn/N0DEREACT002/index.html"];
  assert.ok(page.includes(`<title>${NAMED} deployed a Node.js and React app</title>`));
  assert.ok(page.includes(`<meta property="og:title" content="${NAMED} deployed a Node.js and React app">`));
  assert.match(page, /og:description" content="[^"]*Not supervised\. GitHub account: a-very-long-github-name-that-fills-it-x, whose holder wrote the name\."/);
  assert.ok(page.includes(`<dt>Name</dt><dd><bdi>${NAMED}</bdi><small>Written by the holder of the GitHub account. Flisk did not check the name.</small></dd>`));
  assert.ok(page.includes(">github.com/a-very-long-github-name-that-fills-it-x</text>"), "on the certificate itself");
  const without = site["learn/N0DEREACT001/index.html"];
  assert.ok(!/<dt>Name<\/dt>|wrote the name/.test(without));
});

test("a certificate for labs names only topics that a lab step checks", () => {
  // The labs of these courses install Flisk, make a project and add a service; and write a program and a web page.
  assert.equal(KINDS.run.skills, "Flisk CLI  ·  Project setup  ·  Services");
  assert.equal(KINDS["first-code"].skills, "Terminal  ·  JavaScript  ·  Web page");
  for (const kind of ["run", "first-code"]) assert.equal(KINDS[kind].uk.skills.split("·").length, 3, `${kind}: as many topics in Ukrainian`);
});

test("the page has the drawing of the certificate, in the order a hiring manager reads", () => {
  const page = site["learn/N0DEREACT001/index.html"];
  const url = "https://badges.flisk.si/learn/N0DEREACT001/";
  const { title, skills, emblem } = KINDS["node-react"];
  const drawing = sheet({ login: "ada-renamed", title, skills, date: "December 23, 2026", code: "N0DEREACT001", url, qr: qrModules(url), badge: emblem });
  assert.ok(page.includes(drawing.slice("<svg ".length)), "the same drawing as in Learn");
  const order = ['<svg id="sheet"', 'id="status"', "What this shows, and what it does not", "See the code", "What Flisk Learn checked", "Build yours, free"].map((words) => page.lastIndexOf(words)); // the button is above the certificate too
  assert.ok(order.every((at) => at > 0), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(page, /@page\{size:A4 landscape;margin:0\}/);
  assert.match(page, /id="print" type="button" hidden>Print or save as PDF</);
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(new Set(ids).size, ids.length, "no id twice");
});

test("the committed preview picture is what the tool draws now, and has no name", () => {
  for (const kind of Object.keys(KINDS).filter(isCertificate)) assert.equal(readFileSync(here(`../assets/learn-${kind}.svg`), "utf8"), previewSvg(kind), "run: node tools/preview-picture.mjs");
  const svg = readFileSync(here("../assets/learn-node-react.svg"), "utf8");
  for (const words of ["COURSE CERTIFICATE", "Node.js and React", "on Flisk", "PROJECT CHECKED", "Analytics"]) assert.ok(svg.includes(words), words);
  assert.doesNotMatch(svg, />github\.com/, "no account on it");
});

test("a certificate can be printed only when Learn confirms it, and a withdrawn one leaves the title of the tab", async () => {
  let reply = [200, { status: "valid", badge: "node-react", passed: "2026-12-23T09:30:00Z" }];
  const page = fakePage(async () => ({ status: reply[0], json: async () => reply[1] }), { "data-badge": "node-react", "data-endless": "yes" });
  const print = { hidden: true, disabled: false, listeners: [], addEventListener(_, f) { this.listeners.push(f); } };
  const find = page.doc.getElementById;
  page.doc.getElementById = (id) => (id === "print" ? print : find(id));
  page.doc.title = "Ada Example deployed";
  page.run();
  assert.equal(print.disabled, true, "not while it asks");
  await settle();
  assert.deepEqual([print.hidden, print.disabled, print.listeners.length, page.doc.title], [false, false, 1, "Ada Example deployed"]);
  reply = [503, {}];
  page.button.listeners[0]();
  await settle();
  assert.deepEqual([print.hidden, page.doc.title], [true, "Ada Example deployed"]);
  reply = [404, { status: "withdrawn" }];
  page.button.listeners[0]();
  await settle();
  assert.deepEqual([print.hidden, page.doc.title], [true, "Withdrawn · Flisk badges"]);
  reply = [200, { status: "valid", badge: "node-react", passed: "2026-12-23T09:30:00Z" }];
  page.button.listeners[0]();
  await settle();
  assert.deepEqual([print.hidden, page.doc.title], [false, "Ada Example deployed"]);
});

test("the sync tool compares, updates, and waits for a file that Learn does not have yet", async (t) => {
  const folder = pathToFileURL(`${scratch(t)}/`);
  const files = ["certificate-art.js", "qr.js"];
  for (const file of files) writeFileSync(new URL(file, folder), "old");
  const learn = (code, text) => async () => ({ status: code, ok: code === 200, text: async () => text });
  const run = (fetch, check) => sync({ fetch, check, folder, log: () => {} });
  assert.equal(await run(learn(404), true), true);
  await assert.rejects(run(learn(404), false), /answered 404/);
  await assert.rejects(run(learn(503), true), /answered 503/);
  assert.equal(await run(learn(200, "new"), true), false);
  for (const file of files) assert.equal(readFileSync(new URL(file, folder), "utf8"), "old");
  assert.equal(await run(learn(200, "new"), false), true);
  assert.equal(await run(learn(200, "new"), true), true);
});

test("PRIVACY.md says what a certificate page shows and how to take it down", () => {
  const text = readFileSync(here("../PRIVACY.md"), "utf8").replace(/\s+/g, " ");
  for (const must of ["Make public", "Make private", "the name of the repository", "the address of the app", "the name the person typed", "never a score", "withdrawn", "without cookies"]) assert.ok(text.includes(must), must);
  assert.match(readFileSync(here("../README.md"), "utf8"), /\(PRIVACY\.md\)/);
});

// ---- a certificate for the labs of a course (ADR 0031 in flisk-sh/learn) ----

const labs = list.certificates.find((c) => c.badge === "knowledge");
const withLabs = (patch) => ({ badges: [], certificates: [{ ...labs, ...patch }] });

test("a labs certificate has the numbers of steps in place of a repository and an app", () => {
  assert.deepEqual(parseList(withLabs({ repo: "x", host: "y" })).badges, [
    { code: "1ABSMXED0001", login: "ada-renamed", id: 101, badge: "knowledge", passed: "2026-12-26T09:30:00Z", version: "1", checked: 10, own: 10, name: "Ada Example" },
  ]);
  for (const patch of [{ checked: 0 }, { checked: undefined }, { checked: "10" }, { checked: 1.5 }, { checked: 1000 }, { own: -1 }, { own: undefined }, { own: "<b>" }, { validUntil: "2027-12-26T09:30:00Z" }]) {
    assert.throws(() => parseList(withLabs(patch)), LearnListError, JSON.stringify(patch));
  }
});

test("the page of a labs certificate says how many steps were checked and how many were not", () => {
  const mixed = site["learn/1ABSMXED0001/index.html"], all = site["learn/1ABSA110001X/index.html"];
  assert.match(mixed, /<title>Ada Example passed the checked lab steps of the course Knowledge for AI Assistants<\/title>/);
  assert.match(mixed, /10 of 20 lab steps were checked by a command\. The other 10 were not checked\. The work was not supervised\./);
  assert.match(mixed, /10 more lab steps run on the learner's own computer\. Flisk Learn cannot see them/);
  assert.match(mixed, /<a class="btn" href="https:\/\/learn\.flisk\.si\/courses\/knowledge">Open the course<\/a>/);
  assert.match(all, /All 19 lab steps were checked by a command\. The work was not supervised\./);
  assert.doesNotMatch(all, /not checked|own computer\./);
  for (const page of [mixed, all, site["learn/1ABSMXED0001/uk/index.html"]]) assert.doesNotMatch(page, /undefined|р\.\.|app\.flisk\.si|React|See the code/);
});

test("a course test has the pass mark, and never the number of right answers", () => {
  const row = list.certificates.find((c) => c.badge === "docker"), read = (patch) => parseList({ badges: [], certificates: [{ ...row, ...patch }] }).badges;
  assert.deepEqual(read({ right: 9 }), [{ code: "1ABTEST0001X", login: "ada-renamed", id: 101, badge: "docker", passed: "2026-12-26T11:30:00Z", version: "1", asked: 10, pass: 8 }]);
  for (const patch of [{ asked: undefined }, { pass: undefined }, { pass: 11 }, { pass: 0 }, { asked: "10" }, { asked: 1000 }]) assert.throws(() => read(patch), LearnListError, JSON.stringify(patch));
  const page = site["learn/1ABTEST0001X/index.html"];
  assert.match(page, /<title>ada-renamed passed the test of the course Docker Basics for Flisk<\/title>/);
  assert.match(page, /Course test: 8 of 10 right answers are needed to pass\. Open book\. Not supervised\./);
  for (const text of [page, site["learn/1ABTEST0001X/uk/index.html"]]) assert.doesNotMatch(text, /undefined|р\.\.|lab steps|React/);
});

test("every course certificate says that the certification is a separate exam", () => {
  for (const { code } of list.certificates) {
    assert.match(site[`learn/${code}/index.html`], /This is a course certificate\. The Flisk certification is a separate exam: <a href="https:\/\/learn\.flisk\.si\/certification">Flisk Foundations<\/a>/);
    assert.match(site[`learn/${code}/uk/index.html`], /Це сертифікат курсу\. Сертифікація Flisk: окремий іспит <a href="https:\/\/learn\.flisk\.si\/uk\/certification">/);
  }
});

// ---- a certificate in Ukrainian (ADR 0025 in flisk-sh/learn) ----

test("a certificate has a page in Ukrainian, and the two name each other", () => {
  const en = site["learn/N0DEREACT001/index.html"], uk = site["learn/N0DEREACT001/uk/index.html"];
  assert.match(uk, /<html lang="uk">/);
  assert.match(uk, /<link rel="canonical" href="https:\/\/badges\.flisk\.si\/learn\/N0DEREACT001\/uk\/">/);
  assert.match(uk, /<a href="https:\/\/badges\.flisk\.si\/learn\/N0DEREACT001\/" lang="en" hreflang="en">English<\/a>/);
  assert.match(en, /<a href="https:\/\/badges\.flisk\.si\/learn\/N0DEREACT001\/uk\/" lang="uk" hreflang="uk">Українська<\/a>/);
  for (const page of [en, uk]) assert.equal(page.match(/rel="alternate" hreflang/g).length, 3);
  assert.match(uk, /23 грудня 2026 р\./);
  assert.match(site["sitemap.txt"], /N0DEREACT001\/uk\/\n/);
});

test("the course is one click away above the certificate, in the language of the page", () => {
  for (const [path, link] of [["", '<a class="btn" href="https://learn.flisk.si/">All free courses</a>'], ["uk/", '<a class="btn" href="https://learn.flisk.si/uk">Усі безкоштовні курси</a>']]) {
    const page = site[`learn/N0DEREACT001/${path}index.html`];
    const at = page.indexOf(link);
    assert.ok(at > 0 && at < page.indexOf('<svg id="sheet"'), link);
    const course = page.indexOf(`<a class="btn fill" href="https://learn.flisk.si/${path}courses/node-react">`);
    assert.ok(course > 0 && course < at, "the button of this course comes first");
  }
});

test("the QR code and the address on the certificate are the same in both languages", () => {
  const en = site["learn/N0DEREACT001/index.html"], uk = site["learn/N0DEREACT001/uk/index.html"];
  const dots = (page) => page.match(/<path [^>]*d="M[^"]{900,}"/g)?.at(-1);
  assert.ok(uk.includes("badges.flisk.si/learn/N0DEREACT001/</text>"));
  assert.equal(dots(uk), dots(en));
});

test("nothing on the Ukrainian page is still in English", () => {
  const uk = ["N0DEREACT001", "1ABSMXED0001", "1ABSA110001X", "1ABTEST0001X"].map((code) => site[`learn/${code}/uk/index.html`]).join("");
  const texts = uk.split("<").filter((piece) => !/^(?:style|script)\b/i.test(piece)).map((piece) => piece.slice(piece.indexOf(">") + 1));
  assert.ok(texts.filter((text) => /[а-яіїєґ]{3,}/i.test(text)).length > 10);
  for (const text of texts) assert.doesNotMatch(text, /[A-Za-z]{3,} (?:[a-z]{2,}|[a-z] )/, text);
});

test("both languages have every sentence, and the script has Ukrainian words that never say too much", () => {
  assert.deepEqual(Object.keys(WORDS.uk), Object.keys(WORDS.en));
  assert.deepEqual(Object.keys(LABS.uk({ checked: 1, own: 1 })), Object.keys(LABS.en({ checked: 1, own: 1 })));
  assert.deepEqual(Object.keys(TEST.uk({ asked: 1, pass: 1 })), Object.keys(TEST.en({ asked: 1, pass: 1 })));
  assert.deepEqual(Object.keys(EXAM.uk({})), Object.keys(EXAM.en({})));
  const say = (state) => status.words({ state }, UPDATED, true, "uk");
  assert.equal(say("valid"), "Підтверджено Flisk Learn");
  assert.match(say("withdrawn"), /^Відкликано/);
  assert.match(say("unknown"), /^Зараз не вдалося перевірити/);
  // An answer that a certificate cannot have is not a confirmation.
  assert.match(status.words({ state: "expired", validUntil: "2026-01-01T00:00:00Z" }, UPDATED, true, "uk"), /^Зараз не вдалося перевірити/);
});

test("the script speaks the language of the page", async () => {
  const page = fakePage(json(200, { status: "valid", badge: "node-react", passed: "2026-12-23T09:30:00Z" }), { "data-badge": "node-react", "data-endless": "yes" });
  page.doc.documentElement = { lang: "uk" };
  page.run();
  await settle();
  assert.equal(page.pill.textContent, "Підтверджено Flisk Learn");
});

// ---- an exam badge in Ukrainian (ADR 0029 in flisk-sh/learn) ----

const BADGE = Object.keys(site).find((path) => /^learn\/[^/]+\/uk\/index\.html$/.test(path) && !path.includes("N0DEREACT"));

test("an exam badge has a page in Ukrainian, and the two name each other", () => {
  const code = BADGE.split("/")[1];
  const en = site[`learn/${code}/index.html`], uk = site[BADGE];
  assert.match(uk, /<html lang="uk">/);
  assert.ok(uk.includes(`<link rel="canonical" href="https://badges.flisk.si/learn/${code}/uk/">`));
  assert.ok(uk.includes(`<a href="https://badges.flisk.si/learn/${code}/" lang="en" hreflang="en">English</a>`));
  assert.ok(en.includes(`<a href="https://badges.flisk.si/learn/${code}/uk/" lang="uk" hreflang="uk">Українська</a>`));
  for (const page of [en, uk]) assert.equal(page.match(/rel="alternate" hreflang/g).length, 3);
  assert.ok(site["sitemap.txt"].includes(`/learn/${code}/uk/\n`));
  assert.match(uk, /без нагляду/);
});

test("nothing on the Ukrainian page of a badge is still in English", () => {
  const texts = site[BADGE].split("<").filter((piece) => !/^(?:style|script)\b/i.test(piece)).map((piece) => piece.slice(piece.indexOf(">") + 1));
  assert.ok(texts.filter((text) => /[а-яіїєґ]{3,}/i.test(text)).length > 10);
  for (const text of texts) assert.doesNotMatch(text, /[A-Za-z]{3,} (?:[a-z]{2,}|[a-z] )/, text);
  for (const [kind, about] of Object.entries(KINDS)) assert.ok(about.uk, kind);
});

test("the script says in Ukrainian until when a badge is good, and never says it when it could not check", () => {
  const say = (state) => status.words({ state, validUntil: "2027-12-23T09:30:00Z" }, UPDATED, false, "uk");
  assert.equal(say("valid"), "Дійсна до 23 грудня 2027 р.");
  assert.equal(say("expired"), "Термін дії минув 23 грудня 2027 р.");
  assert.match(say("withdrawn"), /^Відкликано\. Ця сертифікація/);
  assert.match(say("unknown"), /^Зараз не вдалося перевірити/);
});

// ---- the certification is not a course certificate (ADR 0030 in flisk-sh/learn) ----

test("only the certification is gold, has an end date and says certification", () => {
  const goldPart = /#c9a227"|class="pass gold"/;
  for (const lang of ["", "uk/"]) {
    const exam = site[`learn/K7QF3M9XH2TD/${lang}index.html`];
    assert.match(exam, goldPart);
    assert.match(exam, lang ? /СЕРТИФІКАЦІЯ/ : /CERTIFICATION/);
    assert.match(exam, lang ? /прохідний бал 70%/ : /pass mark 70%/);
    assert.doesNotMatch(exam, /COURSE CERTIFICATE|СЕРТИФІКАТ КУРСУ|data-endless/);
    for (const { code } of list.certificates) assert.doesNotMatch(site[`learn/${code}/${lang}index.html`], goldPart, code);
  }
});

test("an expired certification says so on the page, over the sheet too", () => {
  const page = site["learn/A1B2C3D4E5F6/index.html"];
  assert.match(page, /<body data-state="expired">/);
  assert.match(page, /<p class="stamp ended" aria-hidden="true">Expired<\/p>/);
});

test("the certification shows the name that the person typed, and the login when the name breaks the rules", () => {
  const draw = (name) => certificatePage(parseList(one({ name })).badges[0], { updated: UPDATED });
  assert.match(draw("Ada Example"), /<title>Ada Example passed Flisk Foundations<\/title>/);
  assert.match(draw("Ada Example"), /Flisk did not check the name/);
  assert.match(draw("evil.com"), new RegExp(`<title>${good.login} passed Flisk Foundations</title>`));
});

test("a certificate of the Claude Projects course is read from the list and gets its own page", () => {
  const row = { ...list.certificates.find((c) => c.badge === "docker"), badge: "claude-projects" };
  const [one, ...others] = parseList({ badges: [], certificates: [row] }).badges;
  assert.deepEqual([one.badge, others.length], ["claude-projects", 0]);
  const page = certificatePage(one, { updated: UPDATED });
  assert.match(page, /Working with Claude Projects/);
  assert.match(page, /<meta property="og:image" content="https:\/\/badges\.flisk\.si\/learn\/claude-projects\.png">/);
  assert.match(page, /https:\/\/learn\.flisk\.si\/courses\/claude-projects/);
  assert.doesNotMatch(page, /undefined/);
});
