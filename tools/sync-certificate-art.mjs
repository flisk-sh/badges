// src/certificate-art.js and src/qr.js are exact copies of web/certificate-art.js and web/qr.js in flisk-sh/learn, so the certificate looks
// the same in both places. Never edit them here.
//   node tools/sync-certificate-art.mjs           takes the current versions
//   node tools/sync-certificate-art.mjs --check   fails when a copy differs
// A file that is not in learn's main yet is not a difference: the check says so and passes. An update stops and changes nothing.
import { readFile, writeFile } from "node:fs/promises";

const FILES = ["certificate-art.js", "qr.js"];
const SOURCE = "https://raw.githubusercontent.com/flisk-sh/learn/main/web/";
const FOLDER = new URL("../src/", import.meta.url);

export async function sync({ check = false, fetch = globalThis.fetch, folder = FOLDER, log = console.log } = {}) {
  const sources = await Promise.all(
    FILES.map(async (file) => {
      const response = await fetch(SOURCE + file, { signal: AbortSignal.timeout(20000) });
      if (check && response.status === 404) return null;
      if (!response.ok) throw new Error(`flisk-sh/learn answered ${response.status} for web/${file}. Nothing was changed.`);
      return response.text();
    }),
  );
  let same = true;
  for (const [i, file] of FILES.entries()) {
    if (!check) {
      await writeFile(new URL(file, folder), sources[i]);
      log(`src/${file} is up to date`);
    } else if (sources[i] === null) {
      log(`src/${file}: not in the main branch of flisk-sh/learn yet, so there is nothing to compare`);
    } else if ((await readFile(new URL(file, folder), "utf8")) === sources[i]) {
      log(`src/${file} matches flisk-sh/learn`);
    } else {
      same = false;
      log(`src/${file} differs from flisk-sh/learn. Run: node tools/sync-certificate-art.mjs`);
    }
  }
  return same;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!(await sync({ check: process.argv.includes("--check") }))) process.exit(1);
}
