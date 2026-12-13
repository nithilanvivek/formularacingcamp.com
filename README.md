# Formula Racing Camp Website

Static website workspace for the **Formula Racing Camp** book, an educational racing book for kids that blends Formula 1 with science, engineering, history, geography, mathematics, puzzles, and character-driven learning.

## Current Project State

The website has been converted from the original Canva AI Code exports into a standard static structure:

- `index.html` - page markup and content.
- `styles.css` - extracted site styles.
- `app.js` - mobile menu, contact form, and icon initialization.
- `assets/tab-title.js` - shared visibility handler that shows “🏎️ Race Back!” in background tabs and restores each page's original title on return.
- `puzzles.html` - Formula Racing Camp puzzles page, available at `/puzzles`.
- `puzzles.css` - extracted puzzles page styles.
- `puzzles.js` - crossword, Wordle-style game, and quiz behavior.
- `preview.html` - progressive WebP book preview with an optimized PDF fallback, available at `/preview`.
- `404.html` - custom error page with a built-in F1-themed collection game.
- `assets/` - local optimized images, including the book cover and character bio WebP files.
- `vercel.json` - static hosting rules, clean URLs, canonical redirect, and headers.
- `llms.txt` - concise AI-readable site guide following the llms.txt proposal.
- `llms-full.txt` - expanded book facts, chapter groups, characters, FAQs, and citation guidance.
- `robots.txt` - explicit search and AI crawler access policy.
- `sitemap.xml` - canonical discovery list for public pages and AI-readable guides.
- `privacy.html` and `terms.html` - clean-URL trust and legal pages.
- `legal.css` - shared styling for the legal pages.
- `.vercelignore` - excludes reference-only files from deployment.
- `formularacingcamp.html` - original Canva/Cocoa export kept as a reference source.

The current deployable entry point is `index.html`, with the puzzles page available through `/puzzles`. The retired launch-week game has been removed; `/game` and `/game.html` return 404. The leaderboard, submission endpoints, and current leaderboard data file have also been removed.

## Latest Session State

As of 2026-09-11:

- Production domain is `https://www.formularacingcamp.com`.
- `https://formularacingcamp.com` redirects to the `www` domain.
- The homepage title is "Formula Racing Camp Book for Kids | F1 STEM Learning". Public pages show “🏎️ Race Back!” while their tab is hidden, then restore their original titles when visible.
- The subscribe bar has been removed.
- Header navigation includes a "Get in Touch" link.
- Authors copy says the group is made up of middle school students from Bengaluru, Karnataka, India.
- The puzzles page is wired at `/puzzles`.
- The retired Launch Grand Prix page has been removed; its leaderboard, data file, and submission endpoints have also been removed.
- The Wordle-style puzzle now colors submitted row tiles as well as keyboard letters.
- Homepage bitmap images are served from local optimized assets.
- Homepage statistics cite official Formula 1 sources, and the authors section documents the student editorial approach.
- Open Graph locale/site metadata and `BreadcrumbList` structured data support answer-engine discovery.
- Privacy and Terms pages describe the contact form, Launch Grand Prix, leaderboard, third-party services, purchases, and fair-play rules.
- Vercel sends CSP, referrer, permissions, frame-protection, and MIME-sniffing security headers.
- Responsive image variants reduce downloads for large character artwork.
- The book preview uses 13 lazy-loaded WebP pages instead of immediately embedding the original 17.4 MB PDF.
- The fallback preview PDF is web-linearized and reduced to about 1.6 MB.
- The optimized preview is deployed to production at `https://www.formularacingcamp.com/preview`.
- The custom 404 page includes a responsive F1-car collection game with keyboard, touch-button, and swipe steering, themed pickups, local best-score storage, and collision-specific race-over messages.

## Site Content

The exported page includes:

- A ticker/banner noting that buying is not yet active.
- Navigation for About, Chapters, What's Inside, Characters, and Authors.
- Hero section with book cover, title, subtitle, description, progressive book-preview link, and CTAs.
- Local puzzles page linked from the hero CTA.
- About section explaining the learning focus.
- Table of contents with chapter/category cards.
- "What's Inside" section covering F1 history, cars, drivers, circuits, activities, and statistics.
- "Did You Know?" fact section.
- Character profile section.
- Authors section for the student author group.
- Turnstile-protected contact form that submits through `/api/contact-submit` and sends mail with Reply-To set to the visitor's submitted email.

## Dependencies

The page depends on remote/CDN resources:

- Tailwind CSS CDN.
- Google Fonts: Fredoka and Poppins.
- Lucide icons CDN.

Because the CSS, fonts, and icons are loaded externally, the page needs internet access for the full visual experience.

## Local Development

No build step is required. You can preview it with a simple local server:

```sh
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

### Local nithi.land contact security demo

The repository includes a localhost-only browser demonstration for the live `https://nithi.land/contact/` form. Each confirmed run launches Playwright's dedicated Chromium headless shell, rather than the installed macOS Chrome application. A headless flag on the full desktop browser did not prevent Dock icons in this environment; the standalone shell avoids launching that application. It fills the fixed Name, Email, Subject, and Message test values while leaving the honeypot empty, waits for Turnstile, and tries Send once. If Turnstile requests its checkbox, the bot clicks that checkbox once and records whether Cloudflare accepts the click; it does not read verification tokens or attempt further challenge-solving. After the attempt finishes, the control panel allows another sequential test. Starting each demo attempt can deliver one real email. Install the pinned development dependencies and matching headless shell before starting the demo. The former `FRC_BROWSER_PATH` override and desktop-browser fallbacks are no longer used. A missing shell produces an installation error instead of launching a desktop browser.

```sh
npm ci
npm run browsers:install
node security-demo/server.js
```

Then open `http://127.0.0.1:4173` to follow the live telemetry. The server binds only to loopback, accepts no custom target or message, requires a confirmation for every run, and prevents concurrent attempts. The Stop Attempt control cancels the active run immediately, ends its headless browser session, and leaves the dashboard ready for another attempt. `security-demo/` is excluded from Vercel deployments. Every completed, failed, or stopped attempt closes its browser session.

Run `npm run test:browser` for an offline shell smoke check that exercises navigation, input, clicks, screenshots, and cleanup without opening the live form or sending email. On macOS it also checks that the shell is not registered as a regular Dock application. `npm test` remains the browser-free Node test suite. Re-run `npm run browsers:install` after updating Playwright.

## File Structure

The project now uses:

```text
index.html
styles.css
app.js
preview.html
puzzles.html
puzzles.css
puzzles.js
api/
assets/
vercel.json
.vercelignore
README.md
session-notes.md
```

Homepage images are served from local optimized WebP files in `assets/site/` and `assets/characters/` to keep the page fast.

Nihira's bio artwork has the stylized F1 logos removed in both `assets/characters/nihira-penguin.webp` (512×640) and `assets/responsive/nihira-penguin-384.jpg` (384×480). Keep both versions in sync when changing the artwork. Its homepage URLs use `?v=2` to refresh cached images; bump that version when replacing these files because responsive images have immutable cache headers.

The preview reader serves its pages from `assets/site/preview-pages/`. Only the first page is requested eagerly; later pages lazy-load as the reader scrolls. `assets/site/formula-racing-camp-book-preview.pdf` remains available as a compact PDF alternative.

The full book download is available at `https://formularacingcamp.com/assets/latestpdf` (redirecting to the canonical `www` host). Vercel rewrites this stable URL to `assets/latestpdf.pdf` and sends an attachment header so it downloads as `Formula-Racing-Camp-5.5x8.5.pdf`. Replace that asset to update the download; the URL revalidates cached copies.

The sample chapters download is available at `https://www.formularacingcamp.com/assets/sample`. Vercel rewrites this URL to `assets/sample.pdf` and sends an attachment header so it downloads as `Formula Racing Camp Sample Chapters.pdf`. Replace that asset to update the sample; the URL revalidates cached copies.

## AI and Answer Engine Discovery

The site exposes a concise `/llms.txt` guide and an expanded `/llms-full.txt` reference. The home page also contains visible answer-focused FAQs with matching Schema.org `FAQPage` data, while the preview, puzzles, and game pages include page-specific JSON-LD.

`robots.txt` explicitly allows OpenAI, Anthropic, Perplexity, Google Extended, and general crawlers. The wildcard rule also permits other standards-compliant crawlers. Change the individual rules if the project later needs a different policy for search retrieval versus model training.

## Deployment Notes

For GitHub Pages or most static hosts, the main entry file should be named `index.html` at the repository root. The contact form requires its Vercel Functions and will not submit on a static-only host without an equivalent backend.

## Vercel Deployment

This repository is ready to import into Vercel as a static site.

Recommended Vercel settings:

- Framework Preset: Other
- Build Command: leave blank
- Output Directory: leave blank
- Install Command: leave blank

The `vercel.json` file enables clean URLs, canonical redirects, caching, and site-wide security headers. The `.vercelignore` file keeps reference-only files out of the deployed public output.

`/upi` serves the Camp Pay UPI QR Studio from `upi.html`. It generates payment QR codes locally in the browser, with optional INR amounts, notes, camp branding, a Full card / QR code only download choice, PNG/SVG exports, and a copyable UPI link. Full card is the default: it includes camp branding, the payee name, UPI ID, amount, note, and QR, with wrapped text and embedded images. QR code only keeps the square 1200-pixel export and its white scanning border. Files are named `camp-upi-card.png` / `.svg` or `camp-upi-qr.png` / `.svg`. Switching download content does not regenerate the payment link; changing payment details still requires generating a fresh QR. Its scripts and styles live in `assets/upi/`; the QR library retains its MIT license notice. Payment details are not sent to a server. Test the generated code with your UPI app and confirm the recipient before sharing.

Run `node --test tests/upi-browser.js` after installing the matching headless shell to check the studio under the production security headers, including input validation, clipboard copying, downloads, and mobile layout. The test starts and closes its own local server. Set `UPI_LIVE_BASE_URL=https://www.formularacingcamp.com` to run the same check against production; it generates only test QR codes and makes no payments. `UPI_QA_DIR` optionally selects the output folder for screenshots and downloaded QR images.

`/sales` serves Camp Sales, a sales recorder styled to match Camp Pay. The opening screen shows total sales/profit, an equal one-sixth profit share per author, and batch profit/stock/income per author. Batches record books ordered, total cost, and who paid. Batch sales record the batch, format, quantity, unit price, who received payment, optional buyer payment name, and server timestamp displayed in India time. Payer/recipient dropdowns use Tejas, Jaskirat, Nandana, Nithilan, Shaurya, and Nihira. Revenue is quantity multiplied by price per book; batch profit is its active revenue minus its full order cost. Batch income per author is batch profit divided by six.

`/race` serves Camp Race, a standalone book-price draw styled like Camp Pay and Camp Sales. Paperback cars are ₹299, ₹289, ₹279, ₹269, ₹259 (19% each), and Free (5%). Hardcover cars are ₹499, ₹509, ₹519, ₹529, ₹539 (19% each), and Free (5%). A secure, unbiased 600-ticket draw selects the result once when Race is clicked. The selected car starts behind the pack, closes smoothly over the final four seconds, takes a narrow lead around the last half-second, and reveals the price after ten seconds. Layered exhaust, detuned engine harmonics, gear changes, a launch thump/whoosh, and stronger finish cues begin only after a user gesture; discount/Free results add a short victory fanfare. A compressor controls overlapping peaks, and the header Sound button mutes or restores the mix. Audio stops when the app is hidden. Camp Race uses a side-on 2D grandstand view. Confetti appears only below the poster price (₹279 paperback, ₹519 hardcover) or for Free; prices at or above those amounts have a quiet reveal. Edition controls lock during races. The expandable draw explanation discloses the odds and animated outcome. Each paid result shows a plain black-and-white UPI QR requesting that exact amount at `srilatha.tirumale@oksbi`, with the book edition in the payment note. Free results show no payment QR, and starting another race or switching editions clears the old QR. Camp Race does not record sales or confirm payments. It remains outside the sitemap with HTML and HTTP noindex directives.

CampRace is also an offline PWA. Install `/race` on Android phones/tablets, iPhone/iPad, Windows, macOS, Linux, or ChromeOS using a supporting browser, then open the installed icon once online and wait for “Ready offline”. The same icon launches races and generates payment QRs without a connection. CampRace detects the OS and browser from available client hints/user-agent information, including iPad desktop-mode detection, and shows the result beside the offline status. Chrome/Edge keep a visible Install app action; it enables after the browser supplies its native install event and the worker verifies a saved offline app. Its click handler immediately calls that event’s prompt, opening the browser-owned installation dialog, and never substitutes installation help for that action. It handles acceptance, cancellation, failures, appinstalled, and standalone launches. Browsers control eligibility and may require a short visit/interaction before offering installation. Chrome/Edge hide the separate Install help control. Browsers without a native install flow show How to install, with only the instructions matching the detected device/browser; unknown devices retain all options. Unsupported offline-mode messages are device-neutral. The manifest allows either orientation, and standalone layouts respect safe areas. `/race.webmanifest` provides the standalone identity; `/race-sw.js` controls only the `/race` prefix and precaches a fixed allowlist of race assets, the local QR library, and the HTML download. It never caches sales/contact/API responses. Asset or worker-template changes generate a new cache version. Activation keeps the current cache and one previous CampRace recovery copy, removing older CampRace versions without touching other caches. The worker revalidates on installation/update; other tools keep their existing network behavior. Explicit offline navigation handles `/race`, `/race/`, `/race.html`, `/race/index.html`, and query strings. If the regular shell is incomplete, it serves a cached self-contained edition with attachment headers removed, including a previous recovery copy if needed. Worker messages verify that a runnable app is saved before displaying Ready offline, and can refill an empty cache when online. Registration alone no longer counts as offline readiness. The race uses local system font fallbacks and a compatible canvas path instead of `roundRect`, with an immediate initial draw and resize-observer fallback. A startup failure shows a readable message instead of leaving an enabled, inert button.

The colorful rupee-car/F1 Camp icon was composed and exported with Xcode Icon Composer. Editable layers are tracked in `design/CampRace.icon` (excluded from deployment); exported 192/512px PWA icons and the 180px Apple touch icon live in `assets/race/icons/`. Re-export these sizes with Icon Composer after changing the artwork, then rebuild.

Download HTML still saves a self-contained `CampRace.html` for browsers that execute local HTML files. The icon, styles, QR library, model, renderer, and sounds are embedded with zero startup network requests. Use the installed PWA on iPad rather than a downloaded file preview. Rebuild both the tracked HTML download and service worker with `npm run race:build-offline` after any race page, script, style, manifest, icon, or QR-library change. `assets/race/base.css` is generated from the shared studio stylesheet with complete remote font imports removed.

Run `npm test` for exact odds, race ordering, smooth close-chase timing, bundled-script parsing, and PWA asset checks. Run `npm run test:race-browser` for real ten-second races, edition locking, discount-only confetti, payment QR cleanup, sound controls, responsive layouts, HTML downloads, file-URL offline replay, and reduced motion. Run `npm run test:race-pwa` for Chromium installability checks, a simulated browser install-event handoff with real user activation (no OS installation), phone/tablet/desktop layouts in portrait/landscape, and an offline touch flow with canvas `roundRect` removed, service-worker setup, a browser-cache-cleared reload, a full race, running Web Audio, and the paid QR. Run `npm run test:race-cold` for an isolated persistent profile, a complete browser restart, offline navigations/reloads with the local origin server stopped, and a paid race/QR after deliberately deleting a cached stylesheet. The shared browser helper supports isolated persistent profiles and context-wide offline mode; normal security-demo behavior stays unchanged. All checks use the dedicated Chromium headless shell and close their servers/sessions; native OS install dialogs and physical Safari devices have not been exercised here.

The December 9 promotional poster uses ₹279 paperback, ₹519 hardcover, and “Or race to try for a discount” in place of the signed-copy banner. The final print files are in `/Users/nithilan/Documents/Formula Racing Camp/`: `Formula Racing Camp poster.pdf` is A4 portrait with purple margins, and `Formula Racing Camp flyer.pdf` contains two identical portrait flyers on one landscape A4 sheet. The flyer has doubled information text, smaller illustrations, and two larger QR codes linking to `https://www.formularacingcamp.com`; it does not mention CampRace or the discount offer. The accepted layout is retained. Source artwork, PDF copies, and the local flyer build scripts remain under `output/`, which is untracked and excluded from deployment; the poster PNG source is `output/Formula-Racing-Camp-poster-discount.png`.

Set `RACE_LIVE_BASE_URL=https://www.formularacingcamp.com` when running the race browser check to verify the published page, both editions, and its downloadable offline file without creating sales or payments. The offline export removes complete Google Fonts imports, including semicolons inside font URLs, to preserve the following colour variables; browser checks verify that the Race button is visible before hover.

New online stall sales are retired in both the UI and API. Historical online sales remain readable, editable, and included in totals; a batch sale cannot be changed into a new online sale. Batch 001 is initialized to 40 books and Tejas as payer, as confirmed by the team, only where those fields are missing. Other old payers/recipients remain unknown until assigned. The server rejects overselling and batch counts below books sold. Record Editor edits batches, sales, and expenses while retaining IDs, numbers, and original timestamps. Only sales have deletion controls; previously cancelled sales remain excluded from totals.

“Add Extra Costs” covers taxes, delivery, merchandise, and other expenses paid by the team rather than buyers. Each has a description, decimal INR amount, payer, and automatic timestamp. There is no separate merchandise purchase action. Extra costs reduce total profit and author shares while leaving individual batch profit and stock unchanged. Displayed income/profit shares are rounded to paise.

The Author transactions dashboard generates separate reimbursement/income obligations for each cash flow. The five other authors owe their sixth of a batch order or extra cost to its payer; a sale recipient owes each of the other five authors their share of the gross sale revenue. Expenses are split separately, avoiding double deductions. Splits use integer paise and distribute remainders in the fixed dropdown order; shares can differ by one paise. Unknown holders are flagged and excluded until assigned through Record Editor. Each obligation can be marked paid, with a dated payment record, or marked unpaid to correct an error. Paid, unpaid, and reversed history is retained. The 15 author-pair balances net both directions and subtract recorded payments; author settlements do not affect sales profit. Editing or deleting a source preserves payments already recorded and derives the remaining adjustment or refund, including payer/recipient changes.

In “Total owing · 15 author pairs”, choose “Partial payment” to enter an amount below the displayed balance and preview the remainder. Each payment reduces the payer’s oldest outstanding shares toward that recipient first. Repeat as needed or choose “Mark paid” to settle the entire remaining balance in both directions. The server checks the current amount and direction regardless of filters. Zero balances show “Settled”. Under “Paid only”, expand “Included transactions” to review the shares or choose “Mark unpaid” to reverse a single partial or full payment. Excel lists the shares in a separate column under the same payment ID so the payment is counted once.

Author transactions opens with “Unpaid only” and all six authors checked. The Authors involved checkboxes support multiple selections and show transactions where any checked author is the sender or recipient; clearing every checkbox shows no transactions. Author selections combine with the status dropdown, and the shown/unpaid/paid counts follow the selected authors. Selections remain during refreshes and payment updates; reloading the page restores the defaults. Author-pair balances, overview totals, and Excel export continue to include all authors.

The Vercel API at `/api/sales-data` stores records in the existing Upstash Redis database under `frc:sales:v1:ledger`, using `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` or their `KV_REST_API_*` equivalents. Atomic compare-and-save operations preserve concurrent updates; per-record versions reject stale edits and deletions. Request receipts prevent duplicate edits/deletions on retries; deletion tombstones contain only opaque sale IDs, preventing an old create retry from restoring a deleted sale. Order numbers are not reused after deletion. The recorder never falls back to browser storage or temporary Vercel files. Refresh loads the shared server records. Export Excel downloads an `.xlsx` snapshot with Summary, Batch profits, Batches, Sales, Extra costs, Author transactions, Author balances, and Attribution needed sheets, sortable India-time dates, numeric INR amounts, quantities and remaining stock, formulas with cached results, frozen headers, and filters. Export always includes all remaining records, legacy cancellations, and author-payment history regardless of on-page filters. Deleted sales are absent from Sales; earlier payments tied to them remain in author history. Author balance formulas link to the exported transaction statuses. Exports are snapshots; edits in Excel do not update server records.

As requested, the sales recorder has no login: anyone with its URL can complete a single page-level bot check and then read records, including payment names, and submit changes. The page check reuses the existing `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` with the `sales` action; the server verifies the action and hostname, then issues an eight-hour signed, HttpOnly, Secure, SameSite cookie. The API requires that session for both reads and writes. Refreshing, exporting, editing, saving, and deleting do not repeat the check. An expired session returns to the page gate while preserving the unfinished form. Both `/sales` and `/upi` have HTML and HTTP `noindex` directives and remain absent from the sitemap. Crawlers are allowed to fetch these routes so they can read those directives.

Record filters combine sales/batches/extra costs, historical online stall/batch sale channel, Paperback/Hardcover, an optional recorded-date checkbox and date field in India time, and batch number when batches are selected. Record Editor has the same filters and can edit batches, sales, and extra costs, including legacy cancelled records. Filtering does not change the overview totals.

Run `npm test` for the sales model/API checks and `node --test tests/sales-browser.js` for record creation and editing, sale-only deletion, profit calculations, payment names, persistence across reloads, failure recovery, the single verification session, combined filters, multi-book sales, stock updates and oversell rejection, payer/recipient attribution, author-paid marking and reversal, all 15 owing balances, Excel download, and desktop/mobile layout. The browser test uses isolated in-memory fixtures and a stub Turnstile widget, and writes no production records. It reuses the dedicated headless-shell session helper and closes its browser and local server in `finally`.

Vercel Web Analytics is loaded directly from `/_vercel/insights/script.js` on every public HTML page. This static site does not require the `@vercel/analytics` npm package or a JavaScript build step. The unused local package files are excluded by both `.gitignore` and `.vercelignore`; if the project later adopts the package API, remove those exclusions and add an intentional bundling workflow.

With clean URLs enabled, `puzzles.html` is served at:

```text
https://www.formularacingcamp.com/puzzles
```

The retired `/game` and `/game.html` routes return 404.

### Tracked short links

The header and hero buy buttons use `/amazon` (print), `/kindle`, `/flipkart`,
and `/np` (Notion Press). YouTube channel buttons use `/youtube`, which targets
`https://www.youtube.com/channel/UCc3B36TlwmCiu8Plzc66_3g`. Vercel rewrites these links to
one shared function with an allowlist of fixed destinations. It records a daily
Redis counter before returning a non-cached 302 redirect. Shared links and
website clicks use the same counters.

`/analytics` shows the five short-link totals for the selected date range.
They count GET requests, including repeat requests and bots, rather than unique
people or purchases; HEAD checks do not count. Counting starts with this
deployment of each link. The old retailer-selection and YouTube-open counters
and `/go/book` and `/go/youtube` page statistics are excluded from the dashboard.
Older transition links still continue through the corresponding short link.
A counter outage or a 1.5-second timeout does not block the redirect.

The launch-week game, leaderboard, and submission APIs are retired. Game-specific Redis duplicate-submission keys and daily submission counters are removed; shared sales, contact protection, and other analytics data are retained. Historical Git commits are not rewritten.

The homepage contact form also uses Resend through `/api/contact-submit`. It sends messages to `CONTACT_TO`, falling back to `LAUNCH_GAME_REPLY_TO` and then `authors@formularacingcamp.com`, with `reply_to` set to the visitor's email.

The contact form is protected by a Cloudflare Turnstile Managed widget. Create a Turnstile widget restricted to `www.formularacingcamp.com`, then configure both values in every Vercel environment that should accept contact submissions:

- `TURNSTILE_SITE_KEY` - public widget site key returned by `/api/contact-config`
- `TURNSTILE_SECRET_KEY` - server-only secret used by `/api/contact-submit`

The API fails closed when Turnstile or rate-limit storage is unavailable, validates every token with Cloudflare before sending email, and checks the verified hostname and `contact` action. Turnstile tokens are single-use, so the browser resets the widget after every submission attempt.

Successful contact messages are limited to five per rolling 24 hours by both public IP address and normalized email address. The limiter stores only HMAC-protected identifiers in the existing Upstash Redis/Vercel KV database, so deleting browser history or cookies does not reset it. Configure the existing `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` variables (or the legacy `KV_REST_API_URL` and `KV_REST_API_TOKEN` aliases). `CONTACT_RATE_LIMIT_SECRET` is optional; when omitted, the server-only Turnstile secret is used to protect the identifiers. Failed Resend deliveries are removed from the count.

## Near-Term Tasks

1. Confirm remaining CTA destinations: buy link, puzzles, YouTube, and contact email.
2. Consider replacing the Tailwind CDN with a build step if the project grows.

## Unlisted public analytics

`/analytics` and `/api/analytics-data` are accessible without a password. Vercel
and Redis credentials remain server-side. Responses publish only fixed public
page paths and selected aggregate metrics, with unknown paths and upstream
metadata excluded. The page, direct HTML handler, and JSON API retain `noindex`
and `no-store`; none are in the sitemap. Crawlers may fetch them to read noindex.
