# Security Policy / Política de Segurança

`fotos.lucafchala.com` is a single Cloudflare Worker — a public photo gallery
with an admin dashboard and LGPD photo-removal / image-use-consent flows. We
take the security and privacy of visitors' data seriously and welcome
responsible disclosure.

## Reporting a vulnerability / Como reportar

- **Email:** security@lucafchala.com
- **PGP:** [`48E7 3F6F A287 1E7B 86EF EA64 8EC4 329A 369B 7B33`](https://keys.openpgp.org/vks/v1/by-fingerprint/48E73F6FA2871E7B86EFEA648EC4329A369B7B33) — please encrypt sensitive reports.
- **Languages:** English, Português (pt-BR)

This policy is also published in machine-readable form at
[`/.well-known/security.txt`](https://fotos.lucafchala.com/.well-known/security.txt) (RFC 9116).

Please include a description of the issue and its impact, steps to reproduce
(a proof of concept, the affected URL/endpoint), and any logs, requests, or
screenshots that help. **Do not open a public GitHub issue for security
problems — email first**, and please give us a reasonable window to fix the
issue before any public disclosure.

> **PT-BR:** Encontrou uma falha de segurança ou um possível vazamento de dados
> pessoais (LGPD)? Envie um e-mail para **security@lucafchala.com** (de
> preferência cifrado com a chave PGP acima). **Não abra issue pública.**
> Inclua descrição, impacto e passos para reproduzir.

## Scope / Escopo

**In scope:**

- The production site `https://fotos.lucafchala.com`, the album domain
  `https://entrenos2026.com` (same Worker) and its `*.workers.dev` deployment.
- The Worker code in this repository (`src/`): the admin dashboard
  (`/dashboard`), the public APIs (`/api/*`), the LGPD removal/consent
  flows, and the gallery (`/galeria/*`).

**Out of scope / known by design:**

- **Google Drive links are shareable.** Photos are delivered via Google Drive
  links. Once a legitimate visitor passes the consent gate, the link can be
  reshared — that is inherent to Drive sharing, not a vulnerability.
- **No COEP header.** `Cross-Origin-Embedder-Policy: require-corp` would blank
  the gallery: covers fall back to `lh3.googleusercontent.com`, which does not
  send CORP. Its absence is a decision, not an oversight.
- **HSTS is not `preload`ed.** `max-age` is two years with `includeSubDomains`,
  but submitting the domain to the preload list is a near-irreversible
  commitment covering the whole apex domain — that is the owner's call, not a
  side effect of a commit.
- **`'unsafe-inline'` stays in `style-src`.** Scripts no longer accept it (see
  "CSP: one policy, the strict one" below), but inline `style="…"` attributes
  and `<style>` blocks are used on every page. CSS cannot run script under this
  policy, so what is left is CSS injection (appearance and, in theory, leaking an
  attribute value through a selector plus a background image, limited to the
  `img-src` origins). It is a decision, not an oversight: a nonce on `style-src`
  would make the browser discard the `'unsafe-inline'` the pages still depend on.
- **The ad-blocker fallback path is intentionally weaker.** The Drive gate
  (`POST /api/drive-link`) fail-closes on a real Turnstile token: a
  missing/invalid token returns 403 and the link is never included in the
  response. When the Turnstile script itself is blocked client-side (ad-blocker
  or JS disabled), the client falls back to a `turnstileToken: "noscript"`
  value — still a real POST per event, rate-limited on its own (tighter)
  key, and logged with `turnstile_ok=0` — instead of failing delivery
  outright for that audience. This is a conscious accessibility/delivery
  trade-off, not an oversight — but a wording correction from an earlier
  version of this document: an external assessment (2026-09) showed the
  `driveNonce` this path also accepts is minted server-side but shipped in the
  page's plain HTML, not held secret by a real browser, so a scripted client
  that has loaded the event page once can walk this path with **zero**
  CAPTCHA interaction — at 10 req/hr/IP when that was written, and since
  2026-10 at a token-bucket rate of 300 burst / 300 per hour per IP
  (`DRIVE_GATE_NOSCRIPT_BUCKET` in `src/config.js`). The raise was deliberate:
  an event audience shares ONE public IP (the venue's NAT), and the ad-blocker
  fraction of 750 people did not fit in 10/hr. The cost, stated plainly: one
  IP can now enumerate this site's whole public catalog in minutes instead of
  hours — and IP rotation removed even the old ceiling anyway. The sweep alert
  below is what watches this path, not the rate. Calling that "not a bypass anyone can silently rely on for bulk
  scraping" overstated what the rate limit and the `turnstile_ok=0` audit row
  actually stop: they slow and log the harvesting, they don't prevent it.
  `private`/`family` events are additionally excluded from `sitemap.xml` and
  served `X-Robots-Tag: noindex` (next bullet) so this path can't be reached
  by discovering the slug through search first — but the same noscript
  bypass still works against a restricted slug obtained any other way (direct
  link, backlink).
- **The owner's decision for `private`/`family` albums (#146, 2026-10):
  consent, not confidentiality.** The declaration records how the visitor
  agreed to use the photos; it is not an access barrier, and the album's Drive
  link is anyone-with-the-link once released. So the noscript path stays —
  but for a restricted album, and only on that path (the one with no
  challenge), it is tightened:
  - **a name is required** (2+ characters, at least one letter —
    `nomeDeConsentimento()` in `src/termos.js`), so the consent record of an
    unverified grant is not anonymous. It is not verified and can be made up;
    what it changes is that a scripted grant now carries a declaration in
    somebody's name. The page opens the field by itself and only asks for the
    link once the name is there (`exigeNome()` in `src/ui/event.js`);
  - **one IP opens at most 3 _distinct_ restricted albums in 24 h** this way
    (`NOSCRIPT_RESTRITOS_POR_IP` in `src/config.js`), counted in D1 by the
    same function the sweep alert uses (`concessoesSemTurnstile()`), IPv6 per
    /64. It counts albums, not requests: the same album opens as often as
    needed, so an event audience behind one venue NAT never gets near it. Past
    the cap the answer is a 403 with `usarEmail`, and the page opens the
    e-mail code straight away — that path proves a mailbox and is not capped
    here. Known limits: IP rotation splits the count; two simultaneous
    requests can both pass the check; with D1 down (or not configured) the
    cap fails open and says so in `/api/healthz`.
  - **the declarations were reworded** so they don't read as a password to a
    lay guest: "Este é um álbum de família: reconheço que as imagens são de
    uso estritamente particular e doméstico." instead of "Declaro ser membro
    da família…". Each consent row keeps the exact text the person saw.
  With Turnstile, or with the e-mail code, nothing changes: the name stays
  optional and the cap doesn't apply. To close an album for real, the owner
  turns on per-project access control (#136: password, e-mail code or
  approval; see Controls).
- **A sweep through the noscript path now raises an alert — it does not
  block (#147).** After each noscript grant is logged, the Worker counts how
  many *distinct* projects that IP opened without Turnstile in the last 24 h;
  at 5 or more, the owner gets an e-mail with the IP, the number of grants and
  how many of the projects are `family`/`private` — at most one every 6 h for
  all IPs together, so IP rotation can't turn it into an e-mail flood or burn
  the KV write quota. Volume on a single project is deliberately *not*
  alerted: a school or event behind one NAT, everyone with an ad-blocker,
  looks exactly like that. IPv6 is counted per /64, like the rate limits
  (#200): one client holds a whole /64, so rotating the interface part no
  longer splits a sweep. Known limits: rotation across networks still splits
  a sweep below the threshold; while the
  cooldown holds, a second sweeper only shows up in the consent export; and a
  D1 outage silences the check (reported in `/api/healthz`, never in the
  response that delivers the photos). Thresholds live in `src/config.js`.
- **The Drive gate has a last-resort e-mail code (`POST /api/drive-code`).**
  For people whose Turnstile *loads but fails* (a flagged VPN, a blocker that
  breaks the challenge without blocking the script) or who ran out of retries
  at a peak. The visitor types an e-mail; the Worker sends a 6-digit code and
  returns an HMAC token over `(slug, code, expiry 15 min)` that does **not**
  contain the code — nothing is stored, no KV write. `POST /api/drive-link`
  with `turnstileToken: "email"` + token + code then grants exactly like the
  Turnstile path (same nonce, same consent), logged with `turnstile_ok = 2`.
  Its strength is above the noscript path's (it needs a mailbox), so it opens
  nothing new. The page offers it only when access is actually blocked
  (Turnstile error/timeout, or a 403/429/5xx/network failure after the
  retries) — the endpoint itself doesn't know that, and doesn't need to.
  What it can be abused for is mailing a third party: capped per
  IP (token bucket), per address (3/h, keyed by the SHA-256 of the address,
  never the address — and of its *canonical* form: `+tag` aliases are
  refused outright, and Gmail dots / `googlemail.com` collapse into one key,
  so `ana+1@`, `a.n.a@` and `ana@googlemail.com` can't each get their own
  quota against the same inbox; `emailCanonico()` in `src/email.js`), per IP per
  day (15 — `EMAIL_CODE_PER_IP_PER_DAY`) and per day for the whole account (40 —
  `EMAIL_CODE_DAILY_CAP`; the entry code of access-controlled projects has its
  own 40, spent only by addresses on the owner's list), which protects the Resend quota shared with the
  removal and support forms. When the daily cap is hit, the path answers 503
  with the WhatsApp fallback and `/api/healthz` reports it in `problems`.
  Guessing a code: 1 in a million per try, 120 tries/hour/IP.
- **Unlisted ≠ private.** A project toggled off ("Ocultar") leaves the gallery,
  the sitemap and the self-test, and is served with `X-Robots-Tag: noindex`,
  but **still opens on a direct link** — that is what keeps a preview link sent
  to a client working. An album with its own domain is the exception: unlisted,
  it is closed (`albumAbertoAoPublico()`). To make any other project
  inaccessible, turn on its access control (#136) or set an end date (#441).
- **`private`/`family` events are excluded from `sitemap.xml` and served
  `X-Robots-Tag: noindex`**, same as an unlisted one — the album is meant
  for the family or the event's participants (the declaration records that
  use; it doesn't enforce it, see the #146 bullet above), so the page being
  search-indexable would work against that even though it's a consent gate,
  not a confidentiality ACL. The event still opens on a direct
  link and appears in the gallery/self-test like any other visible event;
  only search-engine discovery is affected (`isRestrictedAccess()` in
  `src/termos.js`).
- Counters (`views`, `drive_clicks`) are **atomic** since they moved from KV to
  Durable Objects: one object holds every counter, and the runtime serializes
  calls to it. The undercounting-under-load caveat that used to live here no
  longer applies.
- The public, crowd-facing limits (Drive gate, noscript, Drive click, e-mail
  code sends) are **token buckets** (`RateLimiter.take()` in
  `src/counters.js`): they absorb a burst up to the bucket's capacity and
  refill continuously, and a refusal is a 429 with `Retry-After` in *seconds*
  that the page honours (bounded: at most 5 automatic waits). The login and
  form limits stay fixed-window (`check()`), where a hard stop is the point.
- Rate limits are abuse-mitigation, not a hard guarantee. In particular they
  **stop counting when the store refuses a write** — see "Rate limits fail open
  when they cannot be recorded" below. They are not, however, optional: see the
  same section for why `/api/track-drive` keeps its per-IP limit even with an
  atomic counter behind it. "Per IP" means per IPv4 address or per IPv6 **/64**
  (`ipParaLimite()` in `src/limites.js`): a client gets a whole /64 from its ISP,
  so counting full IPv6 addresses gave anyone unlimited buckets.
- Automated-scanner output with no demonstrated impact, "best-practice" header
  nitpicks already covered by our CSP/HSTS, volumetric DoS, and
  social-engineering reports.

## Controls / Controles

A map of what protects what. Every item is pinned by a test — `tests/security.test.js`,
`tests/drive-gate.test.js`, and the session revocation marker by
`tests/sessoes-corte.test.js` and `tests/workers/sessoes.workers.test.js`; the
policy itself lives in one place, `src/security.js`.

| Control | Where | What it stops |
| --- | --- | --- |
| Same-origin gate on every write, **before routing** | `src/index.js` dispatcher | CSRF, including the same-site case a `SameSite=Strict` cookie still allows |
| Strict CSP, **enforced**: per-request nonce, no `'unsafe-inline'` in `script-src`; violations reported to `/api/csp-report` | `contentSecurityPolicy()`, `htmlSecurityHeaders()` | A missed escape turning into code that runs on our origin: a `<script>` without the nonce, an `onclick="…"` attribute and a `javascript:` URL do not execute |
| Signed page nonce (HMAC, slug-bound, 2 h) | `/api/drive-link` | Sweeping every slug with one valid Turnstile token |
| Per-project access control (#136): password (PBKDF2, only wrong guesses spend the per-IP and per-project limits), e-mail code (6 digits, 10 min, 5 tries per code, same answer whether or not the address is on the owner's list, no address stored), approval (the Entre Nós flow); per-project signed cookie (HttpOnly, Secure, SameSite=Lax) tied to the project id, revoked by a password change, a shrinking list or "end all entries" | `src/controle.js`, `portaoDoProjeto()` in `src/rota-entrada.js` | Guessing, address enumeration, one project's cookie opening another, a leftover cookie after a password change |
| Gallery expiry (#441): after the owner's date the public gets a "gallery ended" page (410); photos, downloads, Drive link and searches answer 404/403; nothing is deleted | `validadeDaGaleria()`, `portaoDoProjeto()` | A finished gallery staying reachable; the owner always passes |
| Token-bucket limits with `Retry-After` | `RateLimiter.take()`, `takeToken()` | A flood on the crowd-facing endpoints — without locking out an event audience that shares one venue IP |
| Stateless e-mail code (HMAC over slug + code + expiry) + per-IP/address/day caps | `/api/drive-code`, `handleDriveCode()` | A Turnstile failure (VPN, blocker) locking a real person out of the photos; the code path being used to mail-bomb a third party |
| Signed form token (7 days, so a gallery left open still works; 2 h for the camera access request, which carries its challenge) + honeypot | Public forms | Bots posting straight at the endpoints. The lifetime stops nothing by itself: a bot can fetch the page again, and Turnstile plus the per-IP limits hold it |
| `__Host-` session cookie | `sessionCookie()` | A neighbouring host on `lucafchala.com` planting a session |
| Session idle timeout + client binding | `verifySession()` | A stolen cookie staying useful for a full 24 h |
| Session revocation marker `admin_sessions_corte` (TTL 25 h) | `encerraOutrasSessoes()`, checked by `verifySession()` | The window KV's eventual consistency leaves after a delete: a revoked device still passes for up to 30 s elsewhere, and a `lastSeen` renewal landing inside it resurrects the record for another 24 h. "Sair dos outros aparelhos" (`POST /api/sessions/revoke-others`) and the password sweep write the cutoff first; `verifySession` refuses any session created before it except the requester's own |
| Second factor on the panel: Cloudflare Access in front of `/dashboard*` on the site's domain; on `workers.dev`, which Access does not cover, the panel never opens and the right password gets the wrong-password answer | `semSegundoFator()` | A leaked or guessed password |
| Layered login rate limit + e-mail alert | `handleLogin()` | Silent brute force |
| Turnstile on the panel login | `handleLogin()`, `checkTurnstile()` | Password guessing spread across many IPs, which the per-IP limit never sees |
| Password policy (12+, classes, weak patterns) | `validatePassword()` | An offline attack against a leaked hash |
| CSV formula-injection guard | `csvCell()` | `=HYPERLINK(...)` in a visitor-supplied field executing in the admin's spreadsheet |
| EXIF/GPS stripping on uploads | `stripImageMetadata()` | A removal request handing us the GPS coordinates of the photo |
| `no-store` on every data response | `dataSecurityHeaders()` | Personal data sitting in a disk or intermediary cache |
| Restore sanitisation | `sanitizeRestoredRequest()`, `mergeRestore()` | A hand-edited backup planting junk shapes, `javascript:` URLs, a slug that turns the gallery card into `href="//other-host"`, or a non-string title that 500s the public gallery |
| Attachment filename sanitisation | `sanitizeFilename()` | Path traversal and CRLF in the MIME attachment header |
| Escape-before-format markdown rendering | `src/ui/markdown.js` | HTML in a compliance document becoming markup on the page |
| Link allowlist in rendered documents | `resolveDocHref()` | Dead links, `javascript:` targets, and any link off to GitHub |
| Gallery access decided by album access: **public** albums open to everyone with no gate, **family**/private require the Drive gate's signed pass (cookie `galeria`, 12 h, bound to the `/galeria/<slug>` path): without it the gallery and its chapters, existing or not, answer 302 to the project page, where the gate is (that page already answers anyone who has the link), and files answer 403. "Coming soon" keeps the **same 404** as an unknown route. Only public, listed galleries are indexable (`galeriaIndexavel()`): family/private keep `noindex` + `no-store`, and only indexable ones appear in the sitemaps; downloads are `Disallow`ed in `robots.txt` and sent with `X-Robots-Tag: noindex` | `podeVerGaleria()`, `galeriaIndexavel()`, `/galeria/*`, `/sitemap-galeria-*.xml` | Family and private galleries being reachable without the pass the Drive gate issues after the access declaration, or being found through search or a sitemap; "coming soon" remaining closed; crawlers pulling originals through the Worker on our Drive quota |
| One answer to "can the public see this album?" for the whole site: an album with its own domain is closed while it is "coming soon" **or** unlisted; a regular project is closed only while "coming soon" (unlisted still opens on a direct link) | `albumAbertoAoPublico()` in `src/albuns.js`, used by the gallery, the album domain root, the home page, `/api/recentes`, the sitemaps, the Drive gate and `/f/` | Routes disagreeing about a not-yet-launched album: the domain root saying "coming soon" while `/galeria/<slug>` opened the whole album, or its title showing on the home page |
| Photos served by the site (`/f/<id>/<width>`) are bound to the site's albums: the address carries `k=<album>.<signature>` (short HMAC over album + photo, issued only by the pages, for the photos they list), and the route checks — before reading the cache, R2 or Google — the signature, that the album is open to the public, and that the photo is not hidden. Otherwise: 404, nothing fetched, nothing stored | `handleFoto()`, `assinadorDeFotos()` (`src/foto-rota.js`), `assinaCurta()` | The route acting as an open proxy for any public Drive image (our domain in front, a permanent copy in R2, unbounded cost); a hidden or removed photo, or a photo of an album not yet public, still being served to anyone holding its address |
| Hiding or removing a photo deletes its copies from R2 (thumbnails and original) and takes it off every public cover and link preview; the browser and edge cache keep a photo for 4 hours | `apagaCopiasDaFoto()`, `apagaCopiasDasOcultadas()`, `comCapasVisiveis()`, `FOTO_CACHE_S` | A removed photo living on in our own storage after the owner — or a removal request — took it down |
| The face-search indexer runs in the Actions of a **public** repository: its log carries counts only (never an album, an event name, a photo id or a raw error message), and its state lives in KV behind the indexer token, not in the Actions cache | `scripts/rosto-indexa.mjs` (`tipoDoErro`), `/api/busca/estado` | A public CI log, or a cache a fork's pull request can restore, exposing an album before its launch |
| Leaving the face search holds for photos added later: the opted-out face is a marker inside the album index, the indexer deletes look-alike faces right after indexing, and a search that matches the marker returns nothing (at the search's lowest threshold). The site never stores which photos the person was in | `MARCA_SAIU`, `confereSaida`, `limpaRostosDeQuemSaiu` in `src/rosto.js`; `scripts/rosto-indexa.mjs`; `tests/rosto-saida.test.js` | A person who opted out being found again in new photos |
| Opt-out abuse (anyone can submit any face): site-wide daily cap with one owner alert, and an owner-only list (date and count, no photo) with undo | `ROSTO_SAIR_POR_DIA`, `src/saidas.js`, `/api/rosto/saidas`, `/api/rosto/desfazer` | Someone removing other people from the search unnoticed |
| Push subscriptions do not outlive the album: they expire on their own and go with the project. The biometric index is the declared exception: the site never deletes an album's Rekognition collection (`ROSTO_APAGA_INDICE = false`, the controller's decision). Deleting the project or turning the face search off stops the search and the face indexing and leaves a mark the daily cron only counts; deleting the index is a manual action in AWS. Individual faces do leave it: people who opt out, hidden photos (indexer's next run) and photos gone from the album for 30 days | `apagaIndiceDoAlbum`, `apagaIndicesVencidos` (`src/saidas.js`); `scripts/rosto-indexa.mjs`; `apagaInscricoes`, `AVISO_INSCRICAO_TTL_S` (`src/aviso.js`) | Push endpoints kept with no retention limit. Residual risk, declared in the RIPD: face vectors have no automatic expiry |
| One fixed daily window caps every e-mail the site sends, with slots reserved for owner alerts | `cotaDeEmail`, `EMAIL_TETO_DIA`, `EMAIL_RESERVA_ALERTAS`; `tests/email-teto.test.js` | Mail abuse exhausting the provider quota and silencing removal confirmations and alerts |
| Download proxy serves only files listed in **that project's** folder | `handleGaleriaBaixar()`, `achaFoto()` | The proxy turning into an open relay for any public Drive file, on our API key and quota |
| Drive API key used only server-side | `src/drive.js` | The key reaching a browser: the page's data island carries neither the key nor resource keys, originals go through the proxy, and error messages never include the request URL (which carries the key) |
| Third-party code vendored, byte-exact and hash-named | `vendor/`, `src/content/vendor.js`, `/vendor/*` | A CDN or package swap changing the code that runs on our origin: PhotoSwipe is the npm tarball verified against its registry integrity, served from our origin under its content hash, and the suite fails if a byte differs |

### CSP: one policy, the strict one

Every HTML response carries a single `Content-Security-Policy`, built by
`contentSecurityPolicy()` — the strict one since #126. (Until then there were
two: an enforced policy with `'unsafe-inline'` and the strict one in
`Content-Security-Policy-Report-Only`, run side by side while the inline
handlers were removed. The report-only header is gone: sending both would repeat
every report and every console message.)

- `script-src` is `'self'`, the per-request `'nonce-…'`, and the two origins the
  site loads on purpose (Cloudflare Turnstile, and the Web Analytics beacon, by
  host). No `'unsafe-inline'`, no `'strict-dynamic'`: a `<script>` without the
  nonce, an `onclick="…"` attribute and a `javascript:` URL do not execute. Every
  inline `<script>` carries `nonce="…"`, and events are wired by delegation
  (`data-onclick`, `data-action`).
- **A nonce makes the browser discard `'unsafe-inline'`** (CSP Level 3):
  `'unsafe-inline' 'nonce-abc'` is just `'nonce-abc'`. So putting
  `'unsafe-inline'` back "to unblock a page" does nothing except make the policy's
  text lie. A script that does not run gets fixed by giving it the nonce; a
  handler, by turning it into a delegated listener. The mirror image holds for
  styles: `style-src` keeps `'unsafe-inline'` and must **never** get a nonce, or
  every `style="…"` dies. This class of defect has already shipped with the whole
  suite green — a nonce on a policy that still relied on `'unsafe-inline'` killed
  ~63 handlers — because a unit test asserting the policy *string* cannot see what
  the browser does with it.
- The enforced policy **keeps reporting**: `report-uri /api/csp-report` and
  `report-to csp` (with `Reporting-Endpoints`). A violation in production — a
  script that slipped past the nonce, or a visitor's browser extension, which is
  known noise — reaches the log as `csp-violation` (sampled at 20%).

How we know it holds: `tests/rendered-pages.test.js` fails on any `on…=`
attribute, `javascript:` URL or `<script>` without the nonce in **every**
rendered page; `tests/security.test.js` pins the policy (and that there is exactly
one header); and the browser scripts (`npm run verifica:painel`, `:galeria`,
`:evento`, `:previa`, `:navegador`, `:envio`, `:novidades`) serve each page with
the real headers and fail on **any** CSP message in the console
(`scripts/vigia-csp.mjs`; all but `:novidades` start with a canary page that proves
the watcher sees a violation and that the policy blocks it). CI rejects a `<script>` without a nonce in the source
(`.github/workflows/security.yml`), and the deploy smoke test rejects a
`script-src` that has `'unsafe-inline'` or no nonce (`scripts/smoke.sh`).

### Rate limits fail open when they cannot be recorded

`checkRateLimit()` calls a Durable Object that checks and increments a
fixed-window counter in one serialized step. Any failure of that call — the
object unreachable, a daily Durable Objects limit spent, a bad deploy leaving
the binding unset — arrives as a thrown exception.

This used to be a KV read-modify-write, and the failure was routine rather than
exceptional: the free tier allows **1000 KV writes per day for the whole
account**, and a single day of real traffic reached that ceiling on its own.
That is no longer the common case — the Durable Objects free tier allows 100,000
rows written per day — but the handling stays, because the reason was never the
quota.
Since 2026-11-07 the site runs on the Workers Paid plan, where a spent quota is
billed instead of refused; the handling still covers the other failures above
(unreachable object, unset binding). The free-tier numbers in this file are kept as history.

Left unhandled, that exception propagated out of `checkRateLimit()` into the
top-level `fetch()` catch and became a **500 on `/api/drive-link`** — photo
delivery down for everyone, on the busiest day of the site's life — and a 500 on
`/dashboard/login`, locking the owner out at exactly the moment they would go
looking for the cause. Neither error said anything about the cause.

So the counter write is isolated, and a request whose limit check already passed
is allowed through when only the bookkeeping fails. This is a deliberate fail
**open**, in the same direction as `SIGNING_SECRET`: refusing every visitor's
photos in order not to let one extra request through is the worse side of the
trade, and rate limits here are abuse-mitigation rather than a guarantee. Two
things bound it:

- **A limit already exceeded still blocks.** Reads are unaffected by a spent
  write quota, so a counter that has passed the limit keeps refusing — the
  fail-open covers the request that was going to be allowed anyway, not a
  blanket bypass. Pinned by `tests/kv.test.js`.
- **It is never silent**, and that is a property of the whole system rather than
  of this one control. Anything that degrades calls `noteDegraded(label, detail)`,
  and `/api/healthz` reports every entry in `problems` until 30 minutes pass
  without a repeat. Since v3.11.0 the entries also survive an isolate change:
  at the end of each request (and cron run) new ones are copied to a Durable
  Object instance (`degradacoes`, no KV write, at most once per label every
  5 minutes per isolate), and the healthz merges that copy with its own — so the status dashboard goes red while the site is quietly
  serving on with counters and limiters switched off. This matters more here than
  in a system that simply falls over: **everything below is designed to keep
  delivering photos while pieces fail, which means "the site is up" is not
  evidence that anything is fine.** The alarm is what closes that gap.

  It is one recorder on purpose. It began as two — one for KV, one for the events
  fallback — and the third case (the consent log) was about to be a third. Three
  places to remember to raise an alarm is how an alarm gets forgotten; with one,
  a new degradation anywhere in the code appears on the dashboard without anyone
  editing `auditSite()`. `noteKvFailure()` is a thin wrapper that records **which
  operation** failed, because the message names a cause: a failed *read* logged
  as a write made healthz assert "probably out of daily write quota" for a fault
  with nothing to do with the write quota, sending whoever investigates to the
  wrong place mid-incident. The record is isolate-local and costs nothing:
  persisting it would need the very write that was just refused.

The other half is not spending the quota in the first place, and that is a
question of shape rather than of tuning: a counter written once per visitor
makes the site's cost grow with its audience, against a ceiling that does not
move. Three changes take that out:

- **Counters live in a Durable Object — one object for all of them.** `views:`
  and `drive_clicks:` go through `bumpCounter()`, which calls `increment(key)` on
  the single `Counter` object. The runtime serializes calls to a single object,
  so the increment is atomic and the count is exact under any traffic shape. (It
  was one object per key at first; that broke the metrics panel, because every
  Durable Object call is a subrequest — 50 per invocation on the Free plan — and
  the panel read two counters per project. See `src/counters.js`.)
  This replaced an in-memory coalescing scheme (pending map, one-second per-key
  floor, flush lock, scheduled drain) that existed only because KV has no atomic
  increment and refuses more than one write per second per key — a limit the
  paid plan does not lift either. That scheme was correct in the end, but it got
  there through two silent count-losing defects, and none of the machinery has a
  reason to exist once the storage primitive is the right one.

  The move also raised the ceiling: Durable Objects on the Workers Free plan
  allow 100,000 rows written per day, against KV's 1,000 writes per day for the
  whole account. Existing counts were not reset — an object seeds itself from
  its old KV value the first time it is touched.
- **`/api/track-drive` keeps its per-IP rate limit**, and an attempt to drop it
  is worth recording as a mistake. The reasoning was "the counter is the bound
  now, so a flood adds no writes." It did not hold then and does not hold now:
  a counter that absorbs bursts lowers the cost per request, not the cost per
  hour, and the cost per hour is what an attacker controls. Moving to Durable
  Objects raised the write ceiling by ~100× but did not remove it. Without a
  per-IP limit the public endpoint is still the cheapest way to drain it, and
  leaves
  `drive_clicks` forgeable by curl, since the CSRF gate deliberately passes
  clients that send no browser headers. Since 2026-10 the limit is a token
  bucket (`DRIVE_CLICK_BUCKET`: 1,000 burst, 200/hour): a whole event behind
  one venue IP fits the burst, while the sustained rate an attacker controls
  stays low.
- **Validation that costs nothing runs first.** `/api/track-drive` used to call
  `checkRateLimit()` before parsing the body, so junk POSTs burned quota while
  counting nothing. That reorder is the real saving, and it is intact: junk
  POSTs now cost zero writes. Same reasoning already applied to `handleLogin()`,
  which deliberately does not count an attempt the burst limiter already refused.

### The consent log fails loudly now

`POST /api/drive-link` writes one row per acceptance to D1, and that row is the
non-repudiation evidence behind the whole LGPD posture: which Terms text, which
version, which declaration, when, by whom. The write is `ctx.waitUntil` and
best-effort by design — refusing a visitor their photos because *our* audit log
is down punishes the wrong person — but "best-effort" had come to mean "and
nobody finds out". A failed insert logged one line to `console.error` and the
site carried on looking perfect.

That is the worst failure mode in the system: the photos are delivered, the
consent that authorised delivering them is not recorded, and nothing anywhere
says so. It now fails on both channels — `sendErrorAlert()` emails the owner
(globally throttled to one per 15 minutes, and it never throws) and
`noteDegraded()` puts it on `/api/healthz`, which the status dashboard turns
into an alert. Pinned by `tests/drive-gate.test.js`, verified failing against
the previous `console.error`.

### Logout says so when it does not actually revoke

`POST /dashboard/logout` deletes the session record from KV. That delete is not
housekeeping — **it is the revocation**. The cookie is cleared in the browser
either way, so someone who clicks "sair" lands on the login screen and believes
they are out, while the token stays accepted by the server until its 24-hour TTL
runs out. Anyone holding a copy taken before the logout keeps the panel.

The timing is the sharp part: a KV **delete spends write quota** like a `put`
does, so the day of heavy traffic — the day the 1000/day account ceiling is
actually reached — is the day logging out can quietly stop revoking. And the
`Clear-Site-Data` header it answers with names the scenario the handler has in
mind: a borrowed computer.

Failing here must not interrupt the logout (leaving the admin signed in *in the
browser* is the worse outcome), so the redirect and both cookie clears happen
regardless. What changed is that it is no longer a `console.error` nobody reads:
the failure goes to `noteDegraded()` — so `/api/healthz` reports it and the
status dashboard goes red — and to `sendErrorAlert()`. Pinned by
`tests/kv.test.js`, verified failing against the previous code.

Even a successful delete has a tail, and it is why logout alone is not a full
answer. KV is **eventually consistent**: the delete reaches another region only
after that region's cache expires. Inside that window the revoked token is still
accepted — and if the `lastSeen` renewal lands there, the `put` in
`verifySession` **resurrects** the deleted record, old `createdAt` and all, for
another 24 hours. Bulk revocation therefore refuses *by creation time*, instead
of trusting deletes: it first writes a marker, `admin_sessions_corte` —
`{antes: <now>, exceto: <sha256 of the current token>}`, TTL 25 h (past the
24-hour cap there is nothing left to cut) — and `verifySession` reads it
alongside the session record and rejects any session created *before* `antes`
that does not hash to `exceto`. The check runs deliberately **before** the
renewal, so nothing resurrects under it. That is what "Sair dos outros
aparelhos" does (`POST /api/sessions/revoke-others`, Ajustes → Conta; on another
region the change can take up to 30 s to land), and the window it closes is the
KV cache's own: from "up to 24 h" down to the 30 s `cacheTtl` both reads use.
Pinned by `tests/sessoes-corte.test.js`, which models the propagation window,
and by `tests/workers/sessoes.workers.test.js` against real KV.

The same reasoning applies to the **session sweep after a password change**
(`PUT /api/settings/password`). Changing the password is what you do when you
believe it has leaked, and the sweep of the other sessions is what evicts
whoever is already inside. The sweep is deliberately best-effort — a KV hiccup
must not undo a password change that already succeeded — but its `Promise.all`
rejects on the first delete that fails, so the sweep can also be *partial*. The
sweep is now `encerraOutrasSessoes()`, the single implementation it shares with
"Sair dos outros aparelhos" — and the marker it writes *first* (above) carries
the revocation even when the deletes are partial: what a failure can still cost
is the marker write itself. The admin who used to get a plain `ok: true` while
old sessions stayed open for up to 24 hours now gets a degradation on
`/api/healthz` and an email.

### A support message that was never sent no longer shows a success screen

`/suporte` is the site's contact channel, and unlike a removal request — which
is stored in KV and read back by the dashboard — a support message exists **only
inside the email**. There is no copy anywhere. So a refused send is not a
delayed message, it is a lost one.

The handler used to return the success screen regardless of whether the send
worked, which sent the visitor away believing their message had arrived. That
is the same trade `getEvents()` already resolves in the other direction when it
rethrows instead of returning an empty list: **claiming to have the data is
worse than admitting the failure.** A failed send now returns the form with an
error, the submitted values still filled in (resending must not cost retyping)
and the direct address to write to instead — and it records a degradation and
emails the owner, because a contact form that is silently swallowing messages is
exactly the kind of outage nobody reports, since the only people who can see it
are the ones whose message vanished. Pinned by `tests/kv.test.js`.

### A removal request is no longer lost when KV is down

A removal request is a data subject exercising a right under the LGPD, with a
statutory clock running. It used to be written to KV first, and every step after
that — the admin notification, the confirmation to the requester — happened only
if that write succeeded. A KV outage therefore propagated to the router's
`catch` and returned the generic 500 page: the request vanished, nobody was
notified, and the person was told nothing more than "something went wrong".

The request is now recorded by **two independent channels**, and only the first
depends on KV:

1. **KV** (`removal_request:<id>`, one key per request since v2.0 — #198) —
   what the dashboard lists.
2. **Email** — the admin notification and the requester's confirmation, which is
   what actually makes someone act inside the deadline.

Persisting is best-effort, so the emails go out either way. The response tells
the truth about which channels held:

| KV | email | response |
| --- | --- | --- |
| ok | — | `200 {ok:true}` — unchanged |
| down | sent | `200 {ok:true, stored:false}` — the request reached the owner and the requester has a confirmation; failing here would only make them retype everything |
| down | not sent | `503` with the direct address to write to (`privacidade@lucafchala.com`) and a note that the deadline runs from that email |

The `503` is the one case where the request genuinely exists nowhere, and it is
the same trade the support form resolves the same way: **claiming to have the
request is worse than admitting the failure.** Every degraded path calls
`noteDegraded()`, so `/api/healthz` and the status panel show that a request is
outstanding and *not* in the dashboard — an outage whose only witness would
otherwise be the person whose request disappeared. Pinned by
`tests/removal-request.test.js`, which asserts the failure modes against a KV
that refuses both reads and writes.

### The event list survives KV being unavailable

KV is the only hard dependency on the critical path: without the event list
there is no slug, no event, and no Drive link. A KV **read** outage used to take
the gallery, the project pages and the Drive gate down together, with a 500 —
the site's one promise, delivering photos, broken by an outage in a store it
consults only to find the right folder URL.

`getEvents()` now degrades in three steps, newest data first:

1. **The isolate's own cache, even expired.** It was previously discarded once
   past its 30 s TTL, so an isolate holding a perfectly good list answered 500
   the moment KV faltered. Thirty seconds stale is still the right list.
2. **A copy in the Cache API.** Free, no write quota, and — unlike module state
   — it lives in the colo rather than the isolate, which is what covers a *cold*
   isolate. That is the common case in an outage: new traffic lands on new
   isolates with nothing in memory.
3. **Rethrow.** With no cache and no copy there is nothing to serve. Returning
   an empty list here would turn an outage into "the site exists and has no
   projects" — 404 everywhere, `ok:true` on healthz, nothing red on the
   dashboard. Lying about having no data is worse than admitting the failure.

The copy is written only when the stored value changes, and only after KV has
accepted the write, so it can never contradict the source.

**What this costs, stated plainly.** While serving from the copy, the visitor
may see a list that is out of date: a project hidden, corrected, or deleted
*during the outage* still appears. In practice the window is the outage itself —
the copy is refreshed on any successful read of a changed value — and it is
bounded further by the fact that a KV that cannot be read usually cannot be
written either, so there is no new state to miss. The trade is deliberate:
delivering photos from a possibly-minutes-old list beats delivering nothing.

**The fallback is for visitors only.** `getEvents(env, true)` — the `fresh` read
used by every admin path and every read-modify-write — never falls back; it
propagates. Serving a stale list there is not graceful degradation, it is a
staged data loss: the `saveEvents` that follows would write the old list back
over the new one, deleting every project changed since the copy was taken.
Failing costs the owner an error message; the alternative costs the projects.

**Two writes at once (v6.19.10, #494).** The whole project list is one KV value,
so every change is read-all, edit, write-all, and KV has no compare-and-swap.
Each Cloudflare location also keeps its own copy for up to 30 s. Two changes a
few seconds apart, from two people or two devices, used to end with only the
second one stored and "saved" on both screens. The case that matters here: a
photo hidden to honour a removal request could come back because someone saved
another project right after. `saveEvents()` now asks a Durable Object for its
turn, naming the version it started from (`src/gravacao.js`). A write that
started from an old version is refused before anything is stored, and the Worker
runs the request again on top of the new one. The ledger (`contas`) goes through
the same path. If the object is unreachable the write goes ahead unchecked, as
before, and healthz says so: a panel that can't hide a photo is the worse failure.

### The panel and the support form in a KV outage — opposite answers on purpose

Outside the photo path, two routes still answered a KV outage with the generic
500 (and an "error on the site" email per attempt). They get opposite
treatments, because they protect opposite things:

- **Support form: fail open on the dedupe.** The only KV access on its critical
  path was the read of the "same message from the same IP in the last hour"
  marker — a convenience, not a control. The message itself travels by email,
  which does not touch KV. With KV down the read is skipped (and reported to
  `noteDegraded`), so the worst case is one duplicate email; the old worst case
  was the message being thrown away.
- **Panel: fail closed, but say so.** The password hash and the session record
  both live in KV, and there is deliberately **no** surviving copy of either:
  authenticating against a cached hash would accept a password the owner has
  already changed, and a cached session would outlive its revocation. So with
  KV down there is no way in — but the answer is a `503` that explains the
  outage (`/dashboard`), a JSON `503` for authenticated API calls (a `401` would
  make the panel think the session expired and bounce the owner to a login that
  cannot work), and on the login form a notice that **the password was not
  refused**. The login used to reuse the "wrong password" screen when KV refused
  to store a correct login's session; on the day the quota ran out, that told
  the owner to distrust the one thing that was right.

One write in the panel path is allowed to fail open: seeding the hash from the
`ADMIN_PASSWORD` secret into an empty namespace. If KV refuses it, the freshly
computed hash still authenticates *this* request and the next one retries the
seed — refusing the login over a convenience write would lock the owner out on
exactly the day the quota is exhausted. Pinned by `tests/queda-kv.test.js`.

### Turnstile on the login: closed for the client, open for Cloudflare

The panel login requires a Turnstile token since #167 (the original #20 was
merged into a branch that had already shipped and never reached `main`).
`checkTurnstile()` returns three answers instead of a boolean: `ok`,
`recusado` (token missing, invalid, expired or replayed — what the **client**
controls) and `indisponivel` (no secret, siteverify down or answering 5xx, or
Cloudflare rejecting **our** key — what the client does not control).

- The public forms (support, removal, Drive gate) keep failing closed on both
  non-`ok` answers, through `verifyTurnstile()`.
- The login fails closed on `recusado` and **continues** on `indisponivel`,
  with rate limit, PBKDF2 and the e-mail alert still in place, and the outage
  recorded in `/api/healthz`. Turnstile is an extra layer there; a Cloudflare
  outage must not lock the owner out of the only place the site is run from.
- The token is checked **after** PBKDF2, on purpose: the deploy smoke posts a
  wrong password without a token to prove the hash fits the CPU budget, and a
  token check first would silence that canary. A refused token answers the
  same (`?error=ts`) whether the password was right or wrong, and writes
  nothing to KV — only an attempt that passed the challenge is counted by
  `noteFailedLogin`.

A blocked Turnstile script (ad-blocker) means the owner cannot log in from that
browser — deliberately, since there is no bypass path here as there is for the
Drive gate; the login page says so after 5 s. Pinned by
`tests/login-turnstile.test.js`.

Two things that are **not** relaxed while degraded, both pinned by
`tests/drive-gate.test.js`: the Drive gate refuses exactly what it refuses
normally (missing consent, failed Turnstile, `comingSoon`, unknown slug), and
`/api/healthz` reports `kv:false` and flips `ok:false`. The site staying up must
never make the dashboard look green. Because healthz reads with `fresh`, that
`kv` flag is measured by its own read rather than inferred: an earlier version
compared a module-global fallback counter before and after, and since that state
is shared by every request in the isolate, one *concurrent* visitor falling back
made healthz answer 503 and fail the deploy smoke test while its own read had
succeeded. The visitor-side degradation is still reported, as an advisory line in
`problems` with a time window — which is all module state can honestly claim.

### Outbound links: one exception only

Every legal and compliance document is served **from this site**, at
`/legal/<slug>`. The only link on the whole site that points to GitHub is the
footer's "Código-fonte". This is enforced in CI
(`.github/workflows/security.yml`), and the markdown renderer independently
demotes *any* `github.com` link found in a document to plain text
(`resolveDocHref` in `src/ui/markdown.js`) — so the rule holds even if someone
pastes one into a document later.

Why it matters here rather than being a style preference: sending a visitor to
a third-party service to read the policy that governs their own data is the
opposite of transparency, and an external link is a failure point outside our
control on the one page whose entire promise is being accurate.

### Rendering documents safely

`src/ui/markdown.js` is a purpose-built subset renderer, not a dependency. Its
security contract is one rule: **escape first, format second.** Every piece of
text goes through `escape()` before any formatting regex runs, so a `<script>`
in a document is already `&lt;script&gt;` by the time inline rules act and none
of them can reconstruct a tag. Doing it the other way round — format, then try
to clean up — is how markdown sanitizers usually fail. Pinned by
`tests/security.test.js`.

The document text itself is generated into `src/content/legal-docs.js` from the
markdown; CI regenerates and diffs it, so a published page can never drift from
the document it claims to reproduce.

Two link-handling rules inside the renderer are worth stating explicitly,
because they look inconsistent and are not:

- **Recognising this site's own host uses `new URL()` and compares `host`.** A
  `startsWith()` on the site URL would accept
  `https://fotos.lucafchala.com.example.com/` and
  `https://fotos.lucafchala.com@example.com/` — third-party hosts that merely
  begin with our name — and hand back the sliced remainder, which a browser
  reads as a relative path. Comparing a URL as a string is the same mistake
  that becomes an open redirect elsewhere.
- **Blocking `github.com` stays a substring match, deliberately.** The two
  checks have opposite signs: recognising our own host is a *permission*, where
  over-reach admits someone else's host; blocking GitHub is a *denial*, where
  over-reach at worst demotes a link to text. Failing safe points in a
  different direction in each case.

The link target is also unescaped in a **single pass**. Chained `replace` calls
(`&amp;` → `&`, then `&quot;` → `"`) strip two layers off `&amp;quot;` and
produce a real double quote — the character that closes the `href` attribute.
The emission-time `escape()` would still contain it, but a control that depends
only on the last step breaks the day someone edits the last step. All three
issues were found by CodeQL, not by manual review, and each is pinned by a
regression test verified to fail against the previous code.

## Two controls that failed silently, and how they were found

Both were found by code review over the whole change, then confirmed by
**driving the running site** — neither was visible in a green test suite.

**A sibling host could take the admin panel down.** `verifySession` matched
`(?:__Host-)?session=` in a single pattern, and `match()` returns the *first*
occurrence — so a plain `session=` cookie won over `__Host-session`. Any host
under `lucafchala.com` can write a domain cookie but **cannot** write a
`__Host-` one; that asymmetry is the entire point of the prefix. Writing 64
arbitrary hex characters was enough to lock the owner out. Confirmed against
the running panel: `/api/metrics` returned **401** under the hostile cookie
before the fix, **200** after. The `__Host-` cookie now takes precedence, and
login clears the legacy one.

**The same fix reached only one of the three readers.** A later review found
that `verifySession()` had been corrected while `handleLogout()` and
`handleChangePassword()` still carried the original `(?:__Host-)?session=`
pattern — so under `session=<planted>; __Host-session=<real>` the three
disagreed about which token the request was presenting. Logout then deleted the
*wrong* KV record: the browser cookie was cleared, the admin saw the login
screen, and the real token stayed accepted for the rest of its 24-hour TTL —
the exact failure the section above describes, reintroduced through the back
door. The password sweep had the mirror bug: it preserved the token named by
the planted cookie and deleted the admin's own.

The repair is structural, not another regex: `sessionTokenFromCookie()` in
`src/sessao.js` is now the single reader, and all three call sites go through
it. **Never re-derive the session token from the `Cookie` header at a call
site** — precedence between the two names *is* the control, and a duplicated
pattern is how it was lost twice.

Since #197 there is no precedence left to get wrong: the reader accepts
**only** `__Host-session`. The legacy `session=` fallback and the legacy
`"valid"` KV value (which skipped the idle, fingerprint and absolute-age
checks) were removed once no session in either format could still be alive
under the 24-hour cap. Login and logout keep expiring a stray `session=`
cookie (`Max-Age=0`) for one more release.

**A removal request could email the requester's GPS coordinates.**
`isLikelyImage()` accepted HEIC, AVIF and GIF; `stripImageMetadata()` only
strips JPEG, PNG and WebP. Two lists, drifting apart in silence — and HEIC is
the iPhone default, so this was the common path, not the exotic one. Someone
asking to be *removed* from a photo was handing over where it was taken, while
the published privacy policy stated without qualification that metadata is
erased.

The fix is not a third list. The gate is now **the strip itself**: if
`stripImageMetadata` does not confirm a clean result, the attachment is refused.
Teaching the stripper HEIC later opens the gate on its own, with nobody having
to remember.

**And it did.** The stripper now handles HEIC/AVIF and GIF, so the iPhone path
goes through cleaned instead of refused — no second list was touched. HEIC and
AVIF are not pruned like the other formats: EXIF and XMP live in `mdat`,
addressed by *absolute* offsets in the `meta/iloc` table, so deleting those
bytes would shift everything after them and invalidate the offsets that point
at the image itself. The bytes are **zeroed in place** — same file length, every
offset still valid — with a valid empty TIFF header left where the EXIF was, so
a reader that asks for metadata gets "none" instead of garbage. Anything the
parser does not understand end to end still returns "not cleaned", and the gate
refuses it.

The last line of defence is a sweep of the *result*: if an EXIF or XMP signature
survives the strip, there was a copy no table declared, and the file is refused
rather than attached. The sweep skips exactly one box, `iinf`, because item
*names* live there — an EXIF item is literally named `Exif`, and the `\0` ending
that name followed by the next box's size byte spells `Exif\0\0` in a file with
no EXIF left at all. **The synthetic test fixture never showed this; a file
written by a real encoder did, on the first try.** A fixture you wrote yourself
agrees with the parser you wrote yourself — the same lesson the Durable Object
counter taught, in a different costume. The suite now carries real
encoder output for HEIC and GIF alongside the hand-built ones.

## Required secrets

`ADMIN_PASSWORD`, `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `ADMIN_EMAIL` and
**`SIGNING_SECRET`** — see `wrangler.toml` for what each does.

`GOOGLE_DRIVE_API_KEY` is optional: it only powers the gallery. Restrict it to
the Drive API in Google Cloud. An API key can only read
what is already shared as "anyone with the link", so a leaked key exposes
nothing private — its cost would be quota, which is why it never leaves the
server.

Also optional: `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (face search),
`ROSTO_INDEXADOR_TOKEN` (the indexer's access to the site), `GH_ACTIONS_TOKEN`
(lets the cron start the indexer workflow), `KUMA_PUSH_URL` and
`CF_ANALYTICS_TOKEN`.

`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and
`GOOGLE_OAUTH_REFRESH_TOKEN` are optional and turn on uploads from the album
page (v4.0.0, `docs/ENVIO.md`). Unlike the API key, the refresh token is
**write access to the owner's Drive**: it never leaves the server (not to the
page, not to logs, not to PR previews). The resumable-upload session URL is
itself a credential, so it reaches the browser only sealed (AES-GCM, key
derived from `SIGNING_SECRET`, 6-day expiry). Without a valid
`SIGNING_SECRET` uploads stay **off** (fail closed, unlike the rest of the
site). Every upload goes only to a folder from the server's own list, with
extension and magic bytes checked, per-IP buckets, per-album daily caps and a
free-space margin.

`SIGNING_SECRET` deserves a note: unlike the others, its absence **breaks
nothing**. The Drive page nonce and the form tokens simply stop being required,
and the site keeps serving as if it were protected. That is a deliberate
trade-off (a missing secret is a deploy error, and failing closed here would
take the whole photo delivery down over an *additional* layer), made safe by
never being silent: `auditSite()` flags it, and it shows up in `/api/healthz`
and on the status dashboard until someone runs:

```bash
npx wrangler secret put SIGNING_SECRET
```

## Invariants for contributors / Invariantes ao mexer no código

Three guards are easy to half-apply. All are pinned by tests (`tests/drive-gate.test.js`,
`tests/utils.test.js`, `tests/galeria.test.js`) — if you change one, expect a red suite.

- **`safeUrl()` is a scheme allowlist, not an HTML escaper.** It strips
  `javascript:`/`data:` and upgrades `http:` — it does *not* escape quotes, so
  `https://x/" onload="…` passes through intact. Interpolating into an HTML
  attribute needs both: `escape(safeUrl(v))`. Assigning to a DOM property in the
  client (`el.href = v`) needs only `safeUrl()`, because no HTML is parsed.
  Neither function alone covers both attacks.
- **The gallery proxy checks membership before fetching.** Any new route that
  fetches a Drive file by id must first find that id in the project's own
  listing (`achaFoto()`); `tests/galeria.test.js` fails if the check is removed.
- **KV counters go through `toCount()`.** Counters are stored as plain strings;
  a corrupted value read back with a bare `parseInt` yields `NaN`, and
  `String(NaN)` written back poisons the counter permanently. `toCount()`
  accepts only a non-negative integer and falls back to `0` — it deliberately
  rejects partial garbage (`"12abc"`) rather than salvaging a prefix.

## Monitoring / alerting

The top-level `fetch()` handler catches any unhandled exception from any
route, returns a generic 500 to the visitor (with a link back to the gallery
and to `/suporte`, never a stack trace), and fires a best-effort email to
`ADMIN_EMAIL` via Resend (`sendErrorAlert()` in `src/email.js`) — a tripwire
so an outage or regression is noticed without watching logs. The alert
contains only the error message, a truncated stack, and the route — never
request bodies, headers, or visitor IP — and is throttled by a single global
15-minute cooldown so a repeating failure can't flood the inbox. The cooldown
has two layers since 2026-10: an in-isolate timestamp checked first, then the
KV key. The KV key alone did not hold under a burst — a `get` that returned
`null` is cached at the colo for up to 60 s, so during a wave of 500s every
request saw "no cooldown", wrote to KV (1,000 writes/day for the account) and
sent an e-mail (the Resend quota the forms share). Alerting
itself is fully isolated: `sendErrorAlert()` never throws, and the response
already sent to the visitor never waits on it (`ctx.waitUntil`, best-effort).
No `RESEND_API_KEY`/`ADMIN_EMAIL` configured means alerting silently no-ops —
the site keeps working, you just won't be emailed.

Server-side features that depend on an optional integration (e-mail
notifications, Web Analytics) already fail closed to "not available" rather
than breaking the page they're on — see the `sendXEmail()` helpers in
`src/email.js`, all of which catch their own errors and return `null`/`false`
instead of throwing into the caller.

The 03:00 UTC run of the cron (`scheduled()` in `src/index.js`; it fires every
5 minutes) sends the same `sendErrorAlert()` when the removal-request or the
consent prune fails, not just `console.error`; the other daily tasks report
through `/api/healthz`. A retention bug is as much a
"you should know about this" event as a request-path exception, and used to
be visible only in Cloudflare's logs or, indirectly, once the cron heartbeat
(`/api/healthz`'s `cron.stale`) aged past a day.

## Response / Prazo de resposta

This is a personal project maintained by one person. We aim to **acknowledge
reports within 5 business days** and to fix confirmed, high-impact issues as
quickly as is reasonable. We'll keep you updated and are happy to credit you if
you'd like.

## Personal data (LGPD)

The site processes personal data for image-use consent and photo-removal
requests. The privacy policy is at
[`/privacidade`](https://fotos.lucafchala.com/privacidade); data-subject and
removal requests can be made through
[`/suporte`](https://fotos.lucafchala.com/suporte) or the contact above.

A public trust center is published at
[`/legal`](https://fotos.lucafchala.com/legal) (also `/compliance`), bringing
together the privacy policy, the terms, this policy, a plain-language summary of
what is done with each piece of data, the contact channels and the
machine-readable endpoints.

The full compliance pack — records of processing (ROPA), the data-protection
impact assessment (RIPD), the legitimate interest assessment (LIA), the
retention policy, the international-transfer mapping, the data-subject
request procedure, the incident response plan, and image-authorization
templates — is published at [`/legal`](https://fotos.lucafchala.com/legal).

**If you are reporting a personal-data incident**, follow
[`docs/legal/plano-resposta-incidentes.md`](./docs/legal/plano-resposta-incidentes.md)
— the ANPD notification window is **3 business days** from the moment the
controller becomes aware.
