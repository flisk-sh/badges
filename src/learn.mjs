// Reads the public list of Flisk Learn badges and certificates (ADR 0014 and 0022 in flisk-sh/learn) and checks its shape.
// Only badges whose owner pressed "Make public" are in the list. It never carries a score.
// A failed or malformed read throws LearnListError, so the build stops and the last published site stays up.

export const LEARN_ORIGIN = "https://learn.flisk.si";

// For the picture of a link, which cannot know how many steps were checked for one person.
const LABS_SUMMARY = { en: "Passed the lab steps that Flisk Learn checks with a command", uk: "виконано кроки лаб, які Flisk Learn перевіряє командою" };

// One entry per kind. A kind with a `course` is a course certificate, which has no end date. By default it is for a finished project and
// has a repository and an app. With `work: "labs"` (ADR 0031 in flisk-sh/learn) it is for lab steps, and has how many were checked and how
// many were not. The words are the same as in flisk-sh/learn (LOOK in web/certificate.js), so both draw the same certificate.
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
    // What the course teaches and what stands on the emblem.
    skills: "Node.js  ·  Express  ·  React  ·  REST API  ·  Testing  ·  Deployment  ·  Analytics",
    emblem: { lines: ["Node.js", "and React"], ribbon: "PROJECT CHECKED" },
    // The same in Ukrainian (ADR 0025 there), for /learn/<code>/uk/.
    uk: {
      title: "Node.js і React на Flisk",
      course: "https://learn.flisk.si/uk/courses/node-react",
      skills: "Node.js  ·  Express  ·  React  ·  REST API  ·  Тестування  ·  Деплой  ·  Аналітика",
      emblem: { lines: ["Node.js", "і React"], ribbon: "ПРОЄКТ ПЕРЕВІРЕНО" },
    },
  },
  "first-code": {
    work: "labs",
    title: "First Program in JavaScript",
    summary: LABS_SUMMARY.en,
    image: "first-code.png",
    course: "https://learn.flisk.si/courses/first-code",
    skills: "Terminal  ·  JavaScript  ·  Web page  ·  Checking AI answers",
    emblem: { lines: ["First", "program"], ribbon: "LABS PASSED" },
    uk: {
      title: "Перша програма на JavaScript",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/first-code",
      skills: "Термінал  ·  JavaScript  ·  Вебсторінка  ·  Перевірка відповідей AI",
      emblem: { lines: ["Перша", "програма"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  run: {
    work: "labs",
    title: "Run an App with Flisk",
    summary: LABS_SUMMARY.en,
    image: "run.png",
    course: "https://learn.flisk.si/courses/run",
    skills: "Flisk CLI  ·  Project setup  ·  Services  ·  Logs  ·  Restarts",
    emblem: { lines: ["Run an app", "with Flisk"], ribbon: "LABS PASSED" },
    uk: {
      title: "Запуск застосунку з Flisk",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/run",
      skills: "Flisk CLI  ·  Створення проєкту  ·  Сервіси  ·  Логи  ·  Перезапуск",
      emblem: { lines: ["Запуск", "з Flisk"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  platform: {
    work: "labs",
    title: "A Client Website on Flisk",
    summary: LABS_SUMMARY.en,
    image: "platform.png",
    course: "https://learn.flisk.si/courses/platform",
    skills: "Website  ·  Node.js  ·  AI receptionist  ·  Deployment  ·  Launch",
    emblem: { lines: ["Client", "website"], ribbon: "LABS PASSED" },
    uk: {
      title: "Сайт для клієнта на Flisk",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/platform",
      skills: "Вебсайт  ·  Node.js  ·  AI-адміністратор  ·  Деплой  ·  Запуск",
      emblem: { lines: ["Сайт для", "клієнта"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  sandboxes: {
    work: "labs",
    title: "Sandboxes for Agents",
    summary: LABS_SUMMARY.en,
    image: "sandboxes.png",
    course: "https://learn.flisk.si/courses/sandboxes",
    skills: "Sandboxes  ·  E2B  ·  Fleet providers  ·  Host",
    emblem: { lines: ["Agent", "sandboxes"], ribbon: "LABS PASSED" },
    uk: {
      title: "Пісочниці для агентів",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/sandboxes",
      skills: "Пісочниці  ·  E2B  ·  Провайдери Fleet  ·  Host",
      emblem: { lines: ["Пісочниці", "для агентів"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  models: {
    work: "labs",
    title: "Working with AI Models",
    summary: LABS_SUMMARY.en,
    image: "models.png",
    course: "https://learn.flisk.si/courses/models",
    skills: "Local models  ·  Chat API  ·  Model comparison  ·  Tool calls  ·  Structured output",
    emblem: { lines: ["AI", "models"], ribbon: "LABS PASSED" },
    uk: {
      title: "Робота з моделями AI",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/models",
      skills: "Локальні моделі  ·  Chat API  ·  Порівняння моделей  ·  Виклик інструментів  ·  Структуровані відповіді",
      emblem: { lines: ["Моделі", "AI"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  knowledge: {
    work: "labs",
    title: "Knowledge for AI Assistants",
    summary: LABS_SUMMARY.en,
    image: "knowledge.png",
    course: "https://learn.flisk.si/courses/knowledge",
    skills: "Embeddings  ·  RAG  ·  Evals  ·  Datasets  ·  Fine-tuning",
    emblem: { lines: ["AI", "knowledge"], ribbon: "LABS PASSED" },
    uk: {
      title: "Знання для AI-асистентів",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/knowledge",
      skills: "Ембединги  ·  RAG  ·  Оцінювання  ·  Набори даних  ·  Донавчання",
      emblem: { lines: ["Знання", "для AI"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  harness: {
    work: "labs",
    title: "The Agent Harness",
    summary: LABS_SUMMARY.en,
    image: "harness.png",
    course: "https://learn.flisk.si/courses/harness",
    skills: "Permissions  ·  Budgets  ·  MCP servers  ·  Hardening  ·  Open-weight models",
    emblem: { lines: ["Agent", "harness"], ribbon: "LABS PASSED" },
    uk: {
      title: "Обв’язка для агента",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/harness",
      skills: "Дозволи  ·  Бюджети  ·  Сервери MCP  ·  Захист  ·  Відкриті моделі",
      emblem: { lines: ["Обв’язка", "агента"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  reliable: {
    work: "labs",
    title: "Reliable AI Systems",
    summary: LABS_SUMMARY.en,
    image: "reliable.png",
    course: "https://learn.flisk.si/courses/reliable",
    skills: "LLM judges  ·  Tracing  ·  Memory  ·  Durable flows  ·  Parallel work",
    emblem: { lines: ["Reliable", "AI"], ribbon: "LABS PASSED" },
    uk: {
      title: "Надійні AI-системи",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/reliable",
      skills: "LLM-судді  ·  Трасування  ·  Пам’ять  ·  Стійкі процеси  ·  Паралельна робота",
      emblem: { lines: ["Надійний", "AI"], ribbon: "ЛАБИ ПРОЙДЕНО" },
    },
  },
  deliver: {
    work: "labs",
    title: "AI for a Customer",
    summary: LABS_SUMMARY.en,
    image: "deliver.png",
    course: "https://learn.flisk.si/courses/deliver",
    skills: "Discovery  ·  Security  ·  Tool policy  ·  Deployment  ·  Handover",
    emblem: { lines: ["AI for a", "customer"], ribbon: "LABS PASSED" },
    uk: {
      title: "AI для замовника",
      summary: LABS_SUMMARY.uk,
      course: "https://learn.flisk.si/uk/courses/deliver",
      skills: "Аналіз потреб  ·  Безпека  ·  Правила для інструментів  ·  Деплой  ·  Передача",
      emblem: { lines: ["AI для", "замовника"], ribbon: "ЛАБИ ПРОЙДЕНО" },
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

// How many lab steps a certificate can name. No course has near as many.
const COUNT = (n, least) => Number.isSafeInteger(n) && n >= least && n <= 999;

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
    const { code, login, id, badge, passed, validUntil, version, repo, host, checked, own, name } = entry;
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
      const labs = KINDS[badge].work === "labs";
      if (labs && !COUNT(checked, 1)) throw new LearnListError(`${where}.checked (${code}) is not a number of lab steps`);
      if (labs && !COUNT(own, 0)) throw new LearnListError(`${where}.own (${code}) is not a number of lab steps`);
      if (!labs && (typeof repo !== "string" || !REPO.test(repo))) throw new LearnListError(`${where}.repo (${code}) is not a repository name`);
      if (!labs && (typeof host !== "string" || !HOST.test(host))) throw new LearnListError(`${where}.host (${code}) is not an address under app.flisk.si`);
      const named = goodName(name);
      if (name !== undefined && name !== null && !named) warn(`${where}.name (${code}) breaks the rules for a name, so the page shows the GitHub login.`);
      badges.push({ code, login, id, badge, passed, version, ...(labs ? { checked, own } : { repo, host }), ...(named && { name }) });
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
