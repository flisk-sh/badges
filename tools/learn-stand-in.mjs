// A local stand-in for Flisk Learn's two public routes, for looking at the pages before Learn's own routes are live.
//   node tools/learn-stand-in.mjs [port]      default port 8788
// Answers by code: the one in the fixture that is valid, the expired one, 404 for W1THDRAWN000 and 503 for 5T0RAGE503DN.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const list = JSON.parse(readFileSync(new URL("../test/fixtures/learn.json", import.meta.url), "utf8"));

export function answer(path, { now = Date.now() } = {}) {
  if (path === "/api/badges/public.json") return [200, { badges: list.badges, certificates: list.certificates }];
  const code = /^\/api\/badge\/([^/]+)$/.exec(path)?.[1];
  if (code === "5T0RAGE503DN") return [503, { error: "storage" }];
  const badge = [...list.badges, ...list.certificates].find((b) => b.code === code && b.code !== "W1THDRAWN000");
  if (!badge) return [404, { status: "withdrawn" }];
  if (!badge.validUntil) return [200, { status: "valid", badge: badge.badge, passed: badge.passed }];
  const status = Date.parse(badge.validUntil) > now ? "valid" : "expired";
  return [200, { status, badge: badge.badge, passed: badge.passed, validUntil: badge.validUntil }];
}

export function serve(port = 0) {
  const server = createServer((request, response) => {
    const [code, body] = answer(new URL(request.url, "http://x").pathname);
    response.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*" });
    response.end(JSON.stringify(body));
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = await serve(Number(process.argv[2] ?? 8788));
  console.log(`Learn stand-in on http://127.0.0.1:${server.address().port}`);
}
