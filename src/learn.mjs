// Reads the public list of Flisk Learn badges and certificates (ADR 0014 and 0022 in flisk-sh/learn) and checks its shape.
// Only badges whose owner pressed "Make public" are in the list. It never carries a score.
// A failed or malformed read throws LearnListError, so the build stops and the last published site stays up.

export const LEARN_ORIGIN = "https://learn.flisk.si";

// One entry per kind. A kind with a `course` is a certificate for a finished project: it has a repository and an app, and no end date.
export const KINDS = {
  foundations: {
    title: "Flisk Foundations",
    summary: "Passed the exam on the whole Flisk ecosystem",
    image: "foundations.png",
    // For /learn/<code>/uk/ (ADR 0029 in flisk-sh/learn). The title is a name, so it stays.
    uk: { summary: "складено іспит про всю екосистему Flisk" },
  },
  "node-react": {
    title: "Node.js and React on Flisk",
    summary: "Deployed a working app: an API, a React page, a password, analytics",
    image: "node-react.png",
    course: "https://learn.flisk.si/courses/node-react",
    // What the course teaches and what stands on the emblem. The same words as in flisk-sh/learn, so both draw the same certificate.
    skills: "Node.js  ·  Express  ·  React  ·  REST API  ·  Testing  ·  Deployment  ·  Analytics",
    emblem: { lines: ["Node.js", "and React"], ribbon: "VERIFIED PROJECT" },
    // The same in Ukrainian (ADR 0025 there), for /learn/<code>/uk/.
    uk: {
      title: "Node.js і React на Flisk",
      course: "https://learn.flisk.si/uk/courses/node-react",
      skills: "Node.js  ·  Express  ·  React  ·  REST API  ·  Тестування  ·  Деплой  ·  Аналітика",
      emblem: { lines: ["Node.js", "і React"], ribbon: "ПЕРЕВІРЕНИЙ ПРОЄКТ" },
    },
  },
};

export class LearnListError extends Error {}

const CODE = /^[0-9A-HJKMNP-TV-Z]{12}$/; // Crockford base32: no I, L, O or U
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const VERSION = /^[A-Za-z0-9._-]{1,64}$/;
const REPO = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;
const HOST = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]\.app\.flisk\.si$/; // only an address Flisk Ship gives out

// The name a person typed for the certificate. Learn checks it with the same rules before it saves it (web/certificate-name.js there):
// Unicode NFC, 2 to 60 characters, letters and marks of any script, single spaces, and . ' ’ - . It has a letter, no letter that nobody
// can see (such as U+3164), no web address such as evil.com, and no pile of marks that would run over the lines above and below.
export function goodName(name) {
  if (typeof name !== "string" || name.length > 240 || name !== name.normalize("NFC")) return false;
  const length = [...name].length;
  if (/[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{4}/.test(name.normalize("NFD"))) return false;
  return length >= 2 && length <= 60 && /^[\p{L}\p{M}.'’-]+(?: [\p{L}\p{M}.'’-]+)*$/u.test(name) && /\p{L}/u.test(name) && !/\p{Default_Ignorable_Code_Point}|^\p{M}|\.\p{L}\p{M}*\p{L}|(?:[\p{Mn}\p{Me}]\p{Mc}*){5}/u.test(name);
}

export const isCertificate = (kind) => Boolean(KINDS[kind]?.course);

const isPlain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const time = (value) => (typeof value === "string" && STAMP.test(value) ? Date.parse(value) : Number.NaN);

// Returns the entries this build can show. Throws on anything malformed.
// A kind this build does not know is skipped and named in `skipped`; the page for it needs a code change. Only its code and its kind
// are checked, because a new kind can have other fields.
// Certificates come in a list of their own, `certificates`, which Learn leaves out when it is empty. An older Learn never sends it.
// A certificate with a name that breaks the rules is shown with the GitHub login: a name must not stop the page of everybody else.
export function parseList(body, { warn = () => {} } = {}) {
  if (!isPlain(body) || !Array.isArray(body.badges)) {
    throw new LearnListError('the answer is not {"badges": [...]}');
  }
  if (body.certificates !== undefined && !Array.isArray(body.certificates)) throw new LearnListError("certificates is not a list");
  const seen = new Set();
  const badges = [];
  const skipped = [];
  const read = (list) => (entry, index) => {
    const where = `${list}[${index}]`;
    if (!isPlain(entry)) throw new LearnListError(`${where} is not an object`);
    const { code, login, id, badge, passed, validUntil, version, repo, host, name } = entry;
    if (typeof code !== "string" || !CODE.test(code)) throw new LearnListError(`${where}.code is not 12 Crockford base32 characters`);
    if (seen.has(code)) throw new LearnListError(`${where}.code ${code} appears twice`);
    seen.add(code);
    if (typeof badge !== "string" || !/^[a-z0-9-]{1,40}$/.test(badge)) throw new LearnListError(`${where}.badge (${code}) is not a badge kind`);
    if (!Object.hasOwn(KINDS, badge)) {
      skipped.push(`${code} (${badge})`);
      return;
    }
    if (typeof login !== "string" || !LOGIN.test(login)) throw new LearnListError(`${where}.login (${code}) is not a GitHub login`);
    if (!Number.isSafeInteger(id) || id < 1) throw new LearnListError(`${where}.id (${code}) is not a GitHub number`);
    if (!(time(passed) > 0)) throw new LearnListError(`${where}.passed (${code}) is not an ISO 8601 UTC time`);
    if (typeof version !== "string" || !VERSION.test(version)) throw new LearnListError(`${where}.version (${code}) is not an exam version`);
    // Only the fields named here are kept. Anything else Learn adds is dropped, so it can never reach a page.
    if (isCertificate(badge)) {
      if (validUntil !== undefined) throw new LearnListError(`${where}.validUntil (${code}) is there, but a certificate has no end date`);
      if (typeof repo !== "string" || !REPO.test(repo)) throw new LearnListError(`${where}.repo (${code}) is not a repository name`);
      if (typeof host !== "string" || !HOST.test(host)) throw new LearnListError(`${where}.host (${code}) is not an address under app.flisk.si`);
      const named = goodName(name);
      if (name !== undefined && name !== null && !named) warn(`${where}.name (${code}) breaks the rules for a name, so the page shows the GitHub login.`);
      badges.push({ code, login, id, badge, passed, version, repo, host, ...(named && { name }) });
      return;
    }
    if (!(time(validUntil) > time(passed))) throw new LearnListError(`${where}.validUntil (${code}) is not an ISO 8601 UTC time after passed`);
    badges.push({ code, login, id, badge, passed, validUntil, version });
  };
  body.badges.forEach(read("badges"));
  (body.certificates ?? []).forEach(read("certificates"));
  return { badges, skipped };
}

// Reads the list from `${origin}/api/badges/public.json`. `fetch` can be replaced in tests.
export async function readList({ origin = LEARN_ORIGIN, fetch = globalThis.fetch, timeoutMs = 20000, tries = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), warn } = {}) {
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
      return parseList(body, { warn });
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

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const UK_MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
// "December 23, 2026" or "23 грудня 2026 р.", in UTC, as it stands on the certificate.
export function issueDay(iso, lang = "en") {
  const d = new Date(iso);
  if (lang === "uk") return `${d.getUTCDate()} ${UK_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} р.`;
  return `${FULL_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
