// Reads the public list of Flisk Learn badges (ADR 0014 in flisk-sh/learn) and checks its shape.
// Only badges whose owner pressed "Make public" are in the list. It never carries a score.
// A failed or malformed read throws LearnListError, so the build stops and the last published site stays up.

export const LEARN_ORIGIN = "https://learn.flisk.si";

// One entry per kind of badge. Learn's first version has only Foundations.
export const KINDS = {
  foundations: {
    title: "Flisk Foundations",
    summary: "Passed the exam on the whole Flisk ecosystem",
    image: "foundations.png",
  },
};

export class LearnListError extends Error {}

const CODE = /^[0-9A-HJKMNP-TV-Z]{12}$/; // Crockford base32: no I, L, O or U
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const VERSION = /^[A-Za-z0-9._-]{1,64}$/;

const isPlain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const time = (value) => (typeof value === "string" && STAMP.test(value) ? Date.parse(value) : Number.NaN);

// Returns the entries this build can show. Throws on anything malformed.
// A kind this build does not know is skipped and named in `skipped`; the page for it needs a code change.
export function parseList(body) {
  if (!isPlain(body) || !Array.isArray(body.badges)) {
    throw new LearnListError('the answer is not {"badges": [...]}');
  }
  const seen = new Set();
  const badges = [];
  const skipped = [];
  body.badges.forEach((entry, index) => {
    const where = `badges[${index}]`;
    if (!isPlain(entry)) throw new LearnListError(`${where} is not an object`);
    const { code, login, id, badge, passed, validUntil, version } = entry;
    if (typeof code !== "string" || !CODE.test(code)) throw new LearnListError(`${where}.code is not 12 Crockford base32 characters`);
    if (seen.has(code)) throw new LearnListError(`${where}.code ${code} appears twice`);
    seen.add(code);
    if (typeof login !== "string" || !LOGIN.test(login)) throw new LearnListError(`${where}.login (${code}) is not a GitHub login`);
    if (!Number.isSafeInteger(id) || id < 1) throw new LearnListError(`${where}.id (${code}) is not a GitHub number`);
    if (typeof badge !== "string" || !/^[a-z0-9-]{1,40}$/.test(badge)) throw new LearnListError(`${where}.badge (${code}) is not a badge kind`);
    if (!(time(passed) > 0)) throw new LearnListError(`${where}.passed (${code}) is not an ISO 8601 UTC time`);
    if (!(time(validUntil) > time(passed))) throw new LearnListError(`${where}.validUntil (${code}) is not an ISO 8601 UTC time after passed`);
    if (typeof version !== "string" || !VERSION.test(version)) throw new LearnListError(`${where}.version (${code}) is not an exam version`);
    if (!Object.hasOwn(KINDS, badge)) {
      skipped.push(`${code} (${badge})`);
      return;
    }
    // Only these seven fields are kept. Anything else Learn adds is dropped, so it can never reach a page.
    badges.push({ code, login, id, badge, passed, validUntil, version });
  });
  return { badges, skipped };
}

// Reads the list from `${origin}/api/badges/public.json`. `fetch` can be replaced in tests.
export async function readList({ origin = LEARN_ORIGIN, fetch = globalThis.fetch, timeoutMs = 20000, tries = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const url = `${origin}/api/badges/public.json`;
  let last;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
      if (response.status !== 200) {
        const error = new LearnListError(`answered HTTP ${response.status}`);
        error.retry = response.status === 429 || response.status >= 500;
        throw error;
      }
      let body;
      try {
        body = JSON.parse(await response.text());
      } catch {
        throw new LearnListError("the answer is not JSON");
      }
      return parseList(body);
    } catch (error) {
      last = error instanceof LearnListError ? error : new LearnListError(`no answer (${error.cause?.code ?? error.message})`);
      const retry = last === error ? error.retry === true : true;
      if (!retry || attempt >= tries) break;
      await sleep(attempt * 3000);
    }
  }
  throw new LearnListError(
    `Could not read the public Learn badge list at ${url}: ${last.message}. ` +
      "The build stops here on purpose, so the last published site stays up. " +
      "Nothing on badges.flisk.si is wrong; Learn did not give a list this build can trust. Try the run again later.",
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "23 Dec 2026", in UTC.
export function longDay(iso) {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
