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
- **Checked list.** Every entry is checked (12-character Crockford code, GitHub login and number, ISO 8601 UTC dates, exam version) and escaped on output. An empty list is normal and builds. A list that cannot be read, or has a bad shape, stops the build with a message that starts "Build stopped." and nothing is written, so the last published site stays up. A badge kind this build has no page for is skipped with a warning.
- **Leaving the list.** Someone in `optout.json` has no contributor page, as before. A Learn badge that the same person made public in Learn is their own later choice, so its page is still built, until they press "Make private" in Learn. Its page is marked `noindex`, is not in `sitemap.txt` and does not link to a contributor page. To remove it, make the badge private in Learn; the page leaves this site within about a few hours and shows "withdrawn" at once to anyone who opens it.
- **Merge order.** Learn's two routes must be live before this is merged. Until `/api/badges/public.json` answers 200, every build stops (and the site stays as it is).

## How it is built

`build.mjs` reads GitHub's public merge record with the GitHub API and writes a static site. No model is involved, and the same data always gives the same pages. A workflow rebuilds the site about every 6 hours and publishes it to GitHub Pages.

Counted: merged PRs by people, not bots, whose author is not an owner of the org and is not a maintainer named in `config.json`.

## The saved record

The `flisk-sh/flisk` repository can no longer be read, so `records/2026-11-24.json` keeps the site as last published (its `data.json`). A build adds only PRs merged after that record's build time to it, so nothing is counted twice. Repositories in `skipRepos` are not read. Old merges in the blocked repository stay listed, though their links no longer open. PRs merged there after the record was built are not counted.

`registry.issue` in `config.json` is the seat list issue in `flisk-sh/flisk-cli`. A list that cannot be read, or that lacks a saved seat, stops the build and the last published site stays up. If you revoke a seat, keep its number in the list.

## Privacy

The pages use the typeface Flisk Sans. The stylesheet comes from flisk.si and the font files from GitHub (raw.githubusercontent.com), so GitHub receives the visitor's IP address when a page loads. The SVG badges load nothing.

A Learn badge page makes one more request: the status check to learn.flisk.si, sent without cookies, so Learn receives the visitor's IP address and the badge code. The page sets no cookies, keeps nothing in the browser and has no analytics beyond the Flisk bar that other pages load. A badge is public only because its owner pressed "Make public" in Learn: the page shows their GitHub login, the dates, the exam version and the code, and never a score. After "Make private" or "Delete my results" the page can stay in this site's static copy for a few hours, sometimes longer, plus caches at GitHub Pages and LinkedIn that Flisk cannot clear; during that time the page itself says "withdrawn" when opened with JavaScript.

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
