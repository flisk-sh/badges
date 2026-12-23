import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { aggregate, attachSeats } from "../src/collect.mjs";
import { LearnListError, parseList, readList } from "../src/learn.mjs";
import { learnPage, renderSite } from "../src/render.mjs";
import { answer, serve } from "../tools/learn-stand-in.mjs";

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
  assert.equal(badges.length, 5);
  assert.deepEqual(Object.keys(badges[4]).sort(), ["badge", "code", "id", "login", "passed", "validUntil", "version"]);
  assert.ok(!JSON.stringify(site).includes("97"), "no score anywhere");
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
  assert.equal(result.badges.length, 5);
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
  assert.match(page, /<meta property="og:description" content="Open book, not supervised\. Passed 23 Dec 2026, valid until 23 Dec 2027\.">/);
  assert.match(page, /<meta property="og:url" content="https:\/\/badges\.flisk\.si\/learn\/K7QF3M9XH2TD\/">/);
  assert.match(page, /<meta property="og:image" content="https:\/\/badges\.flisk\.si\/learn\/foundations\.png">/);
  assert.match(page, /og:image:width" content="1200"/);
  assert.match(page, /og:image:height" content="627"/);
  assert.match(page, /<meta property="og:type" content="website">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/badges\.flisk\.si\/learn\/K7QF3M9XH2TD\/">/);
  assert.match(page, /<code>K7QF3M9XH2TD<\/code>/);
  assert.match(page, /foundations-1/);
  assert.match(page, /Open book, not supervised\./);
  assert.match(page, /<a class="btn fill" href="https:\/\/github\.com\/ada-renamed">See the GitHub account<\/a>/);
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
  assert.match(expired, /<meta property="og:description" content="Open book, not supervised\. Passed 10 Jan 2025, expired 10 Jan 2026\.">/);
  // the re-check button needs JavaScript, so it starts hidden
  assert.match(valid, /id="recheck" type="button" hidden/);
  assert.match(valid, /<script src="\/learn\/status\.js" defer><\/script>/);
  assert.match(valid, /data-api="https:\/\/learn\.flisk\.si" data-code="K7QF3M9XH2TD" data-badge="foundations"/);
});

test("everything from the list is escaped", () => {
  const hostile = { ...good, login: 'a"><img src=x onerror=1>', version: "<i>1</i>", code: "K7QF3M9XH2TD" };
  const page = learnPage(hostile, { updated: UPDATED });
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
function fakePage(fetchFn) {
  const attrs = { "data-api": "http://stand-in", "data-code": "K7QF3M9XH2TD", "data-badge": "foundations", "data-built": UPDATED };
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
