#!/usr/bin/env node
// Builds the badge site into a folder.
//   node build.mjs                       live data from GitHub (GITHUB_TOKEN or GH_TOKEN)
//   node build.mjs --fixture prs.json [--seats seats.json]   saved data, no network
//   node build.mjs --out _site --org flisk-sh
// Flisk Learn's public badge list is read with the live build. Other sources:
//   --learn-fixture learn.json           saved list, no network
//   --learn-origin http://127.0.0.1:8788 another server, for a local stand-in
//   --learn-tries 1                      how many times to try the read (default 3)
// With --fixture and neither of those, the list is empty and Learn is not asked.

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { aggregate, attachSeats, collect, githubClient } from "./src/collect.mjs";
import { isCertificate, KINDS, LEARN_ORIGIN, LearnListError, parseList, readList } from "./src/learn.mjs";
import { renderSite } from "./src/render.mjs";

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!key.startsWith("--")) throw new Error(`Unknown argument ${key}`);
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${key}`);
    out[key.slice(2)] = value;
    i++;
  }
  return out;
}

const readJson = async (file) => JSON.parse(await readFile(new URL(file, import.meta.url), "utf8"));

const opts = args(process.argv.slice(2));
const config = await readJson("./config.json");
const optout = await readJson("./optout.json");
const org = opts.org ?? config.org;
const outDir = opts.out ?? "_site";
const settings = { maintainers: config.maintainers, optout: optout.map((entry) => entry.id) };

// Learn is read first and before anything is written: a bad answer stops the build with the old site untouched.
let learn;
const warn = (line) => console.warn(`Learn list: ${line}`);
try {
  if (opts["learn-fixture"]) {
    learn = parseList(JSON.parse(await readFile(opts["learn-fixture"], "utf8")), { warn });
  } else if (opts.fixture && !opts["learn-origin"]) {
    learn = { badges: [], skipped: [] };
  } else {
    learn = await readList({ origin: opts["learn-origin"] ?? LEARN_ORIGIN, tries: Number(opts["learn-tries"] ?? 3), warn });
  }
} catch (error) {
  if (!(error instanceof LearnListError) && !(error instanceof SyntaxError)) throw error;
  console.error(`Build stopped. ${String(error.message).replace(/[\r\n]+/g, " ")}`);
  process.exit(1);
}
for (const entry of learn.skipped) console.warn(`Skipped Learn badge ${String(entry).replace(/[\r\n]+/g, " ")}: this build has no page for that kind.`);

let result;
if (opts.fixture) {
  const prs = JSON.parse(await readFile(opts.fixture, "utf8"));
  const seats = opts.seats ? JSON.parse(await readFile(opts.seats, "utf8")) : [];
  result = {
    repos: [...new Set(prs.map((pr) => pr.repo))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    seats,
    people: attachSeats(aggregate(prs, settings), seats),
  };
} else {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (!token) throw new Error("Set GITHUB_TOKEN (GraphQL needs a token, even for public data).");
  result = await collect({
    client: githubClient({ token }),
    org,
    ...settings,
    registry: config.registry,
    record: await readJson(config.record),
    skipRepos: config.skipRepos,
    log: (line) => console.log(line),
  });
}

const updated = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
const learnOrigin = opts["learn-origin"] ?? LEARN_ORIGIN;
const files = renderSite({ ...result, updated, totalSeats: config.registry.seats, learn: learn.badges, optout: settings.optout, learnOrigin });
// Files that are not text: the fixed preview picture, and the script that asks Learn for the status.
const asset = (file) => readFile(new URL(file, import.meta.url));
for (const kind of Object.keys(KINDS)) files[`learn/${KINDS[kind].image}`] = await asset(`./assets/learn-${kind}.png`);
files["og.png"] = await asset("./assets/og.png");
files["learn/status.js"] = await asset("./web/status.js");
await rm(outDir, { recursive: true, force: true });
for (const [path, contents] of Object.entries(files)) {
  const target = join(outDir, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}
const certificates = learn.badges.filter((b) => isCertificate(b.badge)).length;
console.log(`${result.people.length} people, ${learn.badges.length - certificates} Learn badges, ${certificates} certificates, ${Object.keys(files).length} files in ${outDir}`);
