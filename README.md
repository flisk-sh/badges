# Flisk contributor badges

A public page for every person outside the Flisk team who has had a pull request merged into a public [flisk-sh](https://github.com/flisk-sh) repository: their level, belt, founding seat and badges they can embed in a profile README.

Live at **https://badges.flisk.si**. Each person has a page at `https://badges.flisk.si/<login>-<id>/`.

## What a page shows

- **Level**, from merged PRs: Contributor (1), Regular (5), Core (15), Veteran (30), Elite (50), Legend (100), Mythic (250), Titan (500), Immortal (1000). These are the same tiers as the Flisk Discord roles.
- **Belt**, from the hardest `rank: N kyu` or `rank: N dan` label on an issue the person's PRs fixed.
- **Founding seat**, the numbered seat claimed in the Flisk Discord. The first 100 people get one; the page shows how to claim yours.
- **Badges** to embed: `card.svg`, `plate.svg` and `medal.svg`, with copy-ready Markdown.

## Flisk Learn badges

People who pass the Flisk Foundations exam at [learn.flisk.si](https://learn.flisk.si) can press "Make public". Each public badge gets a page at `https://badges.flisk.si/learn/<code>/` (design: ADR 0014 in flisk-sh/learn). If the person also has a contributor page, it gets a "Flisk Learn" section that links to the badge.

- **Where it comes from.** The build reads `https://learn.flisk.si/api/badges/public.json`, the list of badges whose owner made them public. It has no score and never will.
- **Fixed preview picture.** `assets/learn-foundations.png` (1200 x 627) is made once from our own `assets/learn-foundations.svg` with `rsvg-convert -w 1200 -h 627 assets/learn-foundations.svg -o assets/learn-foundations.png` and committed. It carries no name, so it is the same for everyone. The page has the Open Graph tags for it (`og:title`, `og:description`, `og:url`, `og:image`, `og:type`).
- **Live status.** `web/status.js` asks `https://learn.flisk.si/api/badge/<code>` when the page opens and shows **valid**, **expired**, **withdrawn** or **could not check**. It shows "valid" only for a clear valid answer: a 503, a network error, an unreadable answer or an unknown status all give "could not check". A withdrawn badge also hides the name and facts on the page. Without JavaScript the page shows what the build knew, with the words "as of <build time>".
- **Certificates.** A certificate for a finished project, such as `node-react` (ADR 0022 in flisk-sh/learn), uses the same code, address and status check. A certificate for the labs of a course, such as `knowledge` (ADR 0031 there), has `work: "labs"` in `KINDS`, and how many lab steps were checked (`checked`) and not checked (`own`) in place of the repository and the app. A certificate for a short course test, such as `docker` (ADR 0032 there), has `work: "test"`, the number of questions (`asked`) and the pass mark (`pass`), and never the result. Every course certificate is silver and says that the certification is a separate exam (ADR 0030 there). It comes in the list `certificates` of the same answer, has a repository and an app address in place of an end date, and gets its own page (`certificatePage`). Learn leaves the list out when it is empty, and a build from before certificates does not read it, so the two repositories can be merged in any order.
- **The certificate itself.** The page shows the A4 certificate as an SVG with real text (`sheet` in `src/certificate-art.js`), and a phone form of it on a narrow screen. "Print or save as PDF" prints only the certificate, on one A4 page. When Learn does not confirm it, the page puts "Not confirmed" across it and hides that button; when it is withdrawn, the certificate is not shown at all.
- **In Ukrainian.** Every badge and certificate also has a page at `/learn/<code>/uk/`, with links between the two (ADR 0025 and 0029 in flisk-sh/learn). Its words are in `src/badge-words.mjs`, `src/certificate-words.mjs`, `KINDS[kind].uk` and `web/status.js`. The QR code and the preview picture are the same in both languages, and the QR code opens the English page. A test fails when a sentence has only one language.
- **The name.** A row can have a `name` that the person typed in Learn. The build checks it again with Learn's rules (`goodName` in `src/learn.mjs`). A row with a name that breaks them is shown with the GitHub login, with a warning, and the build goes on. The page always shows the GitHub account too, and says that its holder wrote the name.
- **Two files are shared with Learn.** `src/certificate-art.js` and `src/qr.js` are exact copies of the files in `web/` of flisk-sh/learn. Never edit them here: change them in Learn, then run `node tools/sync-certificate-art.mjs`. With `--check` it changes nothing and fails when a copy differs; a file that Learn's main does not have yet passes. It needs the network, so it is not a part of `node --test` or CI.
- **Its preview picture.** `assets/learn-<kind>.svg` and `.png` of each certificate (1200 x 627, no name) are made by `node tools/preview-picture.mjs`, with Chromium and the real typeface. Run it again after a change of the drawing or the skills; a test fails until you do. It needs Playwright, which is not a dependency: `npm install --no-save playwright && npx playwright install chromium`.
- **Checked list.** Every entry is checked (12-character Crockford code, GitHub login and number, ISO 8601 UTC dates, exam version) and escaped on output. An empty list is normal and builds. A list that cannot be read, or has a bad shape, stops the build with a message that starts "Build stopped." and nothing is written, so the last published site stays up. A kind this build has no page for is skipped with a warning, whatever its other fields are.
- **Leaving the list.** Someone in `optout.json` has no contributor page, as before. A Learn badge that the same person made public in Learn is their own later choice, so its page is still built, until they press "Make private" in Learn. Its page is marked `noindex`, is not in `sitemap.txt` and does not link to a contributor page. To remove it, make the badge private in Learn; the page leaves this site within about a few hours and shows "withdrawn" at once to anyone who opens it.
- **Merge order.** Learn's two routes must be live before this is merged. Until `/api/badges/public.json` answers 200, every build stops (and the site stays as it is).

## How it is built

`build.mjs` reads GitHub's public merge record with the GitHub API and writes a static site. No model is involved, and the same data always gives the same pages. A workflow rebuilds the site about every 6 hours and publishes it to GitHub Pages.

Counted: merged PRs by people, not bots, whose author is not an owner of the org and is not a maintainer named in `config.json`.

## The saved record

The `flisk-sh/flisk` repository can no longer be read, so `records/2026-11-24.json` keeps the site as last published (its `data.json`). A build adds only PRs merged after that record's build time to it, so nothing is counted twice. Repositories in `skipRepos` are not read. Old merges in the blocked repository stay listed, though their links no longer open. PRs merged there after the record was built are not counted.

`registry.issue` in `config.json` is the seat list issue in `flisk-sh/flisk-cli`. A list that cannot be read, or that lacks a saved seat, stops the build and the last published site stays up. If you revoke a seat, keep its number in the list.

## Privacy

What a page loads, sends and shows: [PRIVACY.md](PRIVACY.md).

## Run it locally

```bash
node --test
```

```bash
GITHUB_TOKEN=$(gh auth token) node build.mjs --out _site
```

```bash
node build.mjs --fixture test/fixtures/prs.json --seats test/fixtures/seats.json --out _site
```

The last command builds from saved data with no network. Add `--learn-fixture test/fixtures/learn.json` to include Learn badges (without it, `--fixture` builds an empty list and does not ask Learn).

To look at the Learn pages before Learn's routes are live, run the stand-in and point the build at it:

```bash
node tools/learn-stand-in.mjs 8788
```

```bash
node build.mjs --fixture test/fixtures/prs.json --learn-fixture test/fixtures/learn.json --learn-origin http://127.0.0.1:8788 --out _site
```

The stand-in answers valid, expired, withdrawn (404) and storage down (503) by badge code, as in the contract with Learn.

## Leave the list

Open an issue or a pull request that adds `{"id": <your GitHub account id>, "login": "<your login>"}` to `optout.json`, and your page and leaderboard row are removed on the next build. This does not remove a Learn badge you made public yourself: make it private in Learn.

## License

MIT
