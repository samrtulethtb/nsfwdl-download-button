// Browser-level checks for nsfwdl-download-button.user.js 2.0 (in-page
// downloads). Every page and every NSFWDL API answer is answered in-process:
// no adult site and no NSFWDL endpoint is contacted. GM_xmlhttpRequest comes
// from a small polyfill on top of the intercepted network.
//
// Run (Playwright for Node from anywhere, plus a Chrome binary):
//   NODE_PATH=/path/to/node_modules CHROME_BIN=/usr/bin/google-chrome node tools/userscript/browser.test.cjs
"use strict";

const fs = require("fs");
const path = require("path");
const {chromium} = require("playwright");

const SCRIPT = fs.readFileSync(path.join(__dirname, "..", "nsfwdl-download-button.user.js"), "utf8");
let passed = 0;
let failed = 0;
const markedFileLinks = [];

function check(name, condition, detail) {
  if (condition) { console.log("[PASS] " + name); passed += 1; }
  else { console.log("[FAIL] " + name + (detail === undefined ? "" : "  (" + JSON.stringify(detail) + ")")); failed += 1; }
}

const GM_POLYFILL = (store) => `
  window.GM_xmlhttpRequest = function (opts) {
    fetch(opts.url, {method: opts.method || "GET", headers: opts.headers || {}, body: opts.data})
      .then(async (r) => opts.onload({status: r.status, responseText: await r.text()}))
      .catch(() => opts.onerror && opts.onerror({}));
  };
  window.__gmStore = ${JSON.stringify(store || {})};
  window.GM_getValue = (k, d) => (k in window.__gmStore ? window.__gmStore[k] : d);
  window.GM_setValue = (k, v) => { window.__gmStore[k] = v; };
  window.__menu = [];
  window.GM_registerMenuCommand = (name, fn) => window.__menu.push({name, fn});
  window.__notes = [];
  window.GM_notification = (details) => window.__notes.push(details);
`;

const VIDEO_PAGE = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main>Mock video page</main></body></html>';
const LISTING_PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
  <a id="thumb1" href="/view_video.php?viewkey=listing1" style="display:inline-block;margin:40px"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="320" height="180" alt=""></a>
  <a id="small" href="/view_video.php?viewkey=tiny" style="display:inline-block"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" alt=""></a>
  <div id="xv" style="position:relative;display:inline-block;margin:40px"><a href="/view_video.php?viewkey=overlay1"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="320" height="180" alt=""></a><a id="xv-overlay" href="/view_video.php?viewkey=overlay1" style="position:absolute;left:0;right:0;bottom:0;height:90px;display:block"></a></div>
  <a id="model" href="/model/someone"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="320" height="180" alt=""></a>
</body></html>`;

const DOWNLOAD_ID = "kwFOj2X8oRpt9g0Ei36Oe7jKC88Szjwz";
const EXTRACT = {
  request_id: "r1", source: "pornhub", title: "Fixture <img src=x onerror=alert(1)> title", duration: 212,
  formats: [
    {format_ref: "ref-240-aaaaaaaaaaaaaaaa", quality_label: "240p", height: 240, estimated_size_bytes: 3_700_000, size_kind: "estimated", access: "free", has_video: true},
    {format_ref: "ref-720-aaaaaaaaaaaaaaaa", quality_label: "720p", height: 720, estimated_size_bytes: 110_000_000, size_kind: "estimated", access: "free", has_video: true, recommended: true},
    {format_ref: "ref-1080-aaaaaaaaaaaaaaa", quality_label: "1080p", height: 1080, fps: 60, estimated_size_bytes: 220_000_000, size_kind: "exact", access: "free", has_video: true},
    {format_ref: "ref-2160-aaaaaaaaaaaaaaa", quality_label: "2160p", height: 2160, estimated_size_bytes: 900_000_000, size_kind: "estimated", access: "supporter", has_video: true},
  ],
};

const PLUS_LIMITS = {provider: "ko-fi", supporter_limit_bytes: 2_000_000_000, plus_limit_bytes: 3_000_000_000, pass_cents: 900, pass_days: 30};

const CHECKOUT_OFFERS = {
  standard: [
    {days: 15, price: "$3", price_cents: 300, url: "https://ko-fi.com/s/std15", plan: "standard", provider: "ko-fi"},
    {days: 60, price: "$10", price_cents: 1000, url: "https://ko-fi.com/s/std60", plan: "standard", provider: "ko-fi"},
  ],
  plus: [
    {days: 30, price: "$9", price_cents: 900, url: "https://ko-fi.com/s/plus30", plan: "plus", provider: "ko-fi"},
    {days: 60, price: "$15", price_cents: 1500, url: "https://ko-fi.com/s/plus60", plan: "plus", provider: "ko-fi"},
  ],
  fair_use_standard: "Fair use: 30 GB a day at full speed, then 3 MB/s.",
  fair_use_plus: "Fair use: 60 GB a day at full speed, then 3 MB/s.",
  supporter_url: "https://nsfwdl.com/supporter",
};

async function checkPassPanel(page, scope, plan, reason) {
  const panel = widget(page, scope);
  const plus = plan === "plus";
  const href = `https://nsfwdl.com/supporter?from=${reason}#passes`;
  const links = await panel.locator("a").evaluateAll((nodes) => nodes.map((node) => ({
    url: node.href, target: node.target, rel: node.rel, referrer: node.referrerPolicy,
  })));
  check(`${reason}: ${plan} purchase opens only first-party checkout`,
    JSON.stringify(links) === JSON.stringify([{url: href, target: "_blank", rel: "noopener noreferrer", referrer: "no-referrer"}]), links);
  const copy = await panel.textContent();
  check(`${reason}: server prices, durations and fair use`, CHECKOUT_OFFERS[plan].every((item) => copy.includes(`${item.price} / ${item.days} days`))
    && copy.includes(CHECKOUT_OFFERS[`fair_use_${plan}`]));
  check(`${reason}: ${plus ? "new pass terms" : "Plus availability"}`,
    (plus ? /new pass at the listed price/ : /Plus passes with higher limits/).test(copy));
}

function json(route, body, status) {
  return route.fulfill({status: status || 200, contentType: "application/json", body: JSON.stringify(body)});
}

// Several downloads: each POST /api/download gets its own id; a job stays
// "preparing" until window-side release (gate.open) and, when asked, the
// first hand-over of one id is refused for the active-download limit.
function multiApi({formats, refuseFirst} = {}) {
  let next = 0;
  const jobs = new Map();
  const gate = {open: false};
  const handler = async (route, url, calls) => {
    if (url.pathname === "/api/supporter/status") return json(route, {tier: "free"});
    if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
    if (url.pathname === "/api/extract") return json(route, Object.assign({}, EXTRACT, {formats: formats || EXTRACT.formats}));
    if (url.pathname === "/api/download") {
      next += 1;
      const id = ("job" + next).padEnd(24, "x");
      jobs.set(id, {refused: false, n: next});
      return json(route, {download_id: id, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
    }
    const status = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
    if (status) {
      const id = status[1];
      const job = jobs.get(id);
      if (!gate.open) return json(route, {download_id: id, state: "preparing", bytes_prepared: 1_000_000, handoff: "waiting"});
      const fetched = calls.some((c) => c === `/d/${id}`);
      if (refuseFirst && job.n === 1 && fetched && !job.refused) { job.refused = true; return json(route, {download_id: id, state: "failed", error_kind: "rate_limited_active_downloads", handoff: "waiting"}); }
      if (job.refused) return json(route, {download_id: id, state: "failed", error_kind: "rate_limited_active_downloads", handoff: "waiting"});
      return json(route, {download_id: id, state: "ready", bytes_prepared: 2_000_000, handoff: fetched ? "delivered" : "waiting"});
    }
    if (url.pathname.startsWith("/d/")) return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="v.mp4"'}, body: "x"});
    return route.fulfill({status: 404, body: ""});
  };
  return {handler, gate};
}

const SIX_FORMATS = [2160, 1440, 1080, 720, 480, 360].map((h) => ({format_ref: `ref-${h}`.padEnd(24, "a"), quality_label: h + "p", height: h, estimated_size_bytes: h * 10000, size_kind: "estimated", access: "free", has_video: true}));

// Default API: route → extract → download (queued) → preparing → ready →
// browser receiving → delivered.
function defaultApi(overrides) {
  let polls = 0;
  return async (route, url, calls) => {
    const o = overrides || {};
    if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
    if (url.pathname === "/api/extract") return o.extract ? o.extract(route) : json(route, EXTRACT);
    if (url.pathname === "/api/download") return json(route, {download_id: DOWNLOAD_ID, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${DOWNLOAD_ID}`, expires_in: 3600});
    if (url.pathname === `/api/download/${DOWNLOAD_ID}/status`) {
      polls += 1;
      const delivered = calls.some((c) => c.startsWith("/d/")) && polls > 3;
      if (polls === 1) return json(route, {download_id: DOWNLOAD_ID, state: "preparing", mode: "prepared_temp_artifact", bytes_prepared: 55_000_000, handoff: "waiting"});
      return json(route, {download_id: DOWNLOAD_ID, state: "ready", mode: "prepared_temp_artifact", bytes_prepared: 110_000_000, handoff: delivered ? "delivered" : calls.some((c) => c.startsWith("/d/")) ? "receiving" : "waiting"});
    }
    if (url.pathname === `/d/${DOWNLOAD_ID}`) {
      return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="video.mp4"'}, body: "x".repeat(2048)});
    }
    return route.fulfill({status: 404, body: ""});
  };
}

async function setup(browser, {viewport, pageHtml, api, hasTouch, userAgent}) {
  const context = await browser.newContext({viewport: viewport || {width: 1280, height: 800}, acceptDownloads: true, hasTouch: Boolean(hasTouch), isMobile: Boolean(hasTouch), ...(userAgent ? {userAgent} : {})});
  const calls = [];
  const bodies = [];
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === "nsfwdl.com" || url.hostname === "dl.nsfwdl.com") {
      // File links carry "handoff=userscript" (204 on a failed hand-off);
      // the mocks match them by path, so record them without it.
      if (url.pathname.startsWith("/d/")) {
        markedFileLinks.push(url.searchParams.get("handoff") === "userscript");
        url.searchParams.delete("handoff");
      }
      calls.push(url.pathname + url.search);
      if (request.postData()) bodies.push(JSON.parse(request.postData()));
      return api(route, url, calls);
    }
    if (request.isNavigationRequest()) return route.fulfill({contentType: "text/html", body: pageHtml || VIDEO_PAGE});
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  return {context, page, calls, bodies, errors};
}

async function inject(page, {gm = true, store} = {}) {
  if (gm) await page.addScriptTag({content: GM_POLYFILL(store)});
  await page.addScriptTag({content: SCRIPT});
  await page.waitForTimeout(150);
}

const widget = (page, selector) => page.locator("#nsfwdl-download-widget").locator(selector);

// Bulk select (2.7.0): a listing with six videos, and an API whose
// /api/supporter/status sends the bulk limits. Jobs stay "preparing" until
// gate.open; busyFirst refuses the first start as "server_busy".
const BULK_LISTING = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' +
  [1, 2, 3, 4, 5, 6].map((n) => `<a id="t${n}" href="/view_video.php?viewkey=v${n}" title="Clip ${n}" style="display:inline-block;margin:8px"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="240" height="135" alt=""></a>`).join("") +
  "</body></html>";

function bulkApi({status, busyFirst} = {}) {
  let next = 0;
  const gate = {open: false};
  const stats = {downloads: 0, busy: 0};
  const handler = async (route, url, calls) => {
    if (url.pathname === "/api/supporter/status") return json(route, status);
    if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
    if (url.pathname === "/api/extract") return json(route, EXTRACT);
    if (url.pathname === "/api/download") {
      if (busyFirst && stats.busy === 0) {
        stats.busy += 1;
        return json(route, {error_kind: "server_busy", message: "NSFWDL is very busy with this site right now.", transient: true, retry_after_seconds: 1}, 503);
      }
      next += 1;
      stats.downloads += 1;
      const id = ("bulk" + next).padEnd(24, "x");
      return json(route, {download_id: id, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
    }
    const polled = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
    if (polled) {
      const id = polled[1];
      if (!gate.open) return json(route, {download_id: id, state: "preparing", bytes_prepared: 1_000_000, handoff: "waiting"});
      const fetched = calls.some((c) => c === `/d/${id}`);
      return json(route, {download_id: id, state: "ready", bytes_prepared: 2_000_000, handoff: fetched ? "delivered" : "waiting"});
    }
    if (url.pathname.startsWith("/d/")) return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="v.mp4"'}, body: "x"});
    return route.fulfill({status: 404, body: ""});
  };
  return {handler, gate, stats};
}

const bulkHeading = (page) => page.evaluate(() => {
  const node = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk h4");
  return node ? node.textContent : "";
});
const SUPPORTER_STORE = {supporter: {token: "tok".padEnd(30, "x"), expiresAt: 4102444800}};

async function main() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined, headless: true});
  try {
    // 1. Pick a format, follow the job, save the file.
    {
      const serve = defaultApi();
      let startVersion;
      const {context, page, calls, bodies, errors} = await setup(browser, {api: (route, url, calls) => {
        if (url.pathname === "/api/download") startVersion = route.request().headers()["x-nsfwdl-client-version"];
        return serve(route, url, calls);
      }});
      const dialogs = [];
      page.on("dialog", (dialog) => { dialogs.push(dialog.type()); dialog.accept().catch(() => {}); });
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await page.evaluate(() => { window.GM_info = {script: {version: "2.11.2"}}; });
      await inject(page);
      check("dock appears on a video page", await widget(page, ".dock").isVisible());
      check("nothing is requested before the panel opens", calls.length === 0, calls);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      const labels = await widget(page, ".card .q").allTextContents();
      check("formats are listed best first", JSON.stringify(labels) === JSON.stringify(["2160p", "1080p", "720p", "240p"]), labels);
      check("the 4K format is locked for a free session", await widget(page, ".card.locked").count() === 1);
      const title = await widget(page, ".title").textContent();
      check("the title is rendered as text", title.includes("<img src=x onerror=alert(1)>"), title);
      // The Supporter site check ({client: "userscript"}) starts no download, so it carries no marker.
      const marked = bodies.filter((b) => b.client !== "userscript");
      check("API calls carry the /userscript marker", marked.length >= 1 && marked.every((b) => b.page_path === "/userscript"), bodies);
      const downloadPromise = page.waitForEvent("download", {timeout: 15000});
      await widget(page, ".card", ).filter({hasText: "1080p"}).click();
      await widget(page, ".job").waitFor();
      const firstLine = await widget(page, ".job .line").textContent();
      check("the job row shows a starting or queued state", /Starting|Waiting|Preparing/.test(firstLine), firstLine);
      await page.waitForFunction(() => {
        const root = document.querySelector("#nsfwdl-download-widget").shadowRoot;
        const line = root.querySelector(".job .line");
        return line && /Preparing \d+%/.test(line.textContent);
      }, null, {timeout: 6000}).then(() => check("measured preparing percentage is shown", true), () => check("measured preparing percentage is shown", false));
      const download = await downloadPromise.catch(() => null);
      check("download start sends the installed userscript version", startVersion === "2.11.2");
      check("the finished file is handed to the browser's downloads", Boolean(download));
      check("the page itself stays in place", page.url().startsWith("https://www.pornhub.com/view_video.php"));
      await page.waitForFunction(() => /Saved/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line").textContent), null, {timeout: 12000})
        .then(() => check("the job ends as saved once the server sees the file delivered", true), () => check("the job ends as saved once the server sees the file delivered", false));
      check("the dock says Saved", (await widget(page, ".dock .btn-primary").textContent()).includes("Saved"));
      check("the reserved sponsor slot never shows anything", await widget(page, ".sponsor-slot:not([hidden])").count() === 0);
      check("handing the file to the browser raises no leave warning", dialogs.length === 0, dialogs);
      check("the stay-on-page note goes once the file is saved", await widget(page, ".keep-open").count() === 0);
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=other");
      check("leaving after the file was saved raises no leave warning", dialogs.length === 0, dialogs);
      check("no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 1b. Leaving the page while a file is still prepared would drop the
    // job (nobody fetches it): the browser asks first, and the panel says so.
    {
      const {handler} = multiApi();
      const {context, page, errors} = await setup(browser, {api: handler});
      const dialogs = [];
      page.on("dialog", (dialog) => { dialogs.push(dialog.type()); dialog.dismiss().catch(() => {}); });
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => /Preparing/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line").textContent), null, {timeout: 8000}).catch(() => {});
      check("while a file is prepared the panel asks to stay on the page", await widget(page, ".keep-open").count() === 1);
      await page.close({runBeforeUnload: true});
      await new Promise((resolve) => setTimeout(resolve, 500));   // the page may be gone
      check("leaving while a file is prepared raises the leave warning", dialogs.includes("beforeunload"), dialogs);
      check("no page errors while preparing", errors.length === 0, errors);
      await context.close();
    }

    // 2. Preferred quality: one click starts it.
    {
      const {context, page, bodies} = await setup(browser, {api: defaultApi()});
      await page.goto("https://www.pornhub.com/shorties/68f81075af02c");
      await inject(page, {store: {settings: {quality: "720", position: "left", thumbs: true}}});
      check("Shorties pages get the button", await widget(page, ".dock").isVisible());
      const box = await page.locator("#nsfwdl-download-widget").boundingBox();
      check("the left position setting is applied", box && box.x < 100, box);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".job").waitFor({timeout: 8000});
      const started = bodies.find((b) => b.format_ref);
      check("one click starts the preferred quality", started && started.format_ref === "ref-720-aaaaaaaaaaaaaaaa", started);
      await context.close();
    }

    // 2.14.1: cached targets and a one-click intent while a manual retry loads.
    {
      let releaseExtract;
      let extractStarted;
      const loading = new Promise((resolve) => { extractStarted = resolve; });
      let extracts = 0;
      const {handler} = multiApi();
      const {context, page, calls, bodies} = await setup(browser, {api: async (route, url, seen) => {
        if (url.pathname === "/api/extract") {
          extracts += 1;
          if (extracts === 1) return json(route, {message: "Try again", transient: true}, 503);
          await new Promise((resolve) => { releaseExtract = resolve; extractStarted(); });
        }
        return handler(route, url, seen);
      }});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=oneclick");
      await inject(page, {store: {settings: {quality: "720"}}});
      await widget(page, ".dock .btn-primary").click();
      const retryRequest = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/extract", {timeout: 8000});
      await widget(page, "button").filter({hasText: "Try again"}).click();
      await retryRequest;
      await loading;
      await widget(page, "[aria-label=Close]").click();
      await widget(page, ".dock .btn-primary").click();
      const firstStart = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/download", {timeout: 8000}).catch(() => null);
      releaseExtract();
      await firstStart;
      await page.waitForTimeout(150);
      check("2.14.1: one-click during loading starts the preferred format", bodies.some((b) => b.format_ref === "ref-720-aaaaaaaaaaaaaaaa"));
      await widget(page, "[aria-label=Close]").click();
      await widget(page, ".dock .btn-primary").click();
      await page.waitForTimeout(300);
      check("2.14.1: cached one-click does not duplicate a running job", calls.filter((c) => c === "/api/download").length === 1);
      // A different preference can start another quality directly from cache.
      await widget(page, "text=⚙ Settings").click();
      await widget(page, "select[aria-label='Preferred quality']").selectOption("smallest");
      await widget(page, "[aria-label=Close]").click();
      const cachedStart = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/download", {timeout: 8000}).catch(() => null);
      await widget(page, ".dock .btn-primary").click();
      await cachedStart;
      await page.waitForTimeout(150);
      check("2.14.1: cached one-click starts the newly preferred format without extracting", extracts === 2 && bodies.some((b) => b.format_ref === "ref-240-aaaaaaaaaaaaaaaa"));
      await context.close();
    }

    // 2.14.1: a failed cross-site handoff leaves the tab and shows a retry.
    // An expired token cannot prove the file failed, so it remains unconfirmed.
    for (const expired of [false, true]) {
      let fetched = false;
      const {context, page} = await setup(browser, {api: async (route, url) => {
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {download_id: DOWNLOAD_ID, state: "ready", download_url: `https://dl.nsfwdl.com/d/${DOWNLOAD_ID}`});
        if (url.pathname === `/d/${DOWNLOAD_ID}`) {
          fetched = true;
          return route.fulfill({status: 204});
        }
        if (url.pathname.endsWith("/status")) return fetched
          ? (expired ? json(route, {error_kind: "invalid_download_ref"}, 404)
            : json(route, {state: "failed", error_kind: "upstream_download_failed", handoff: "waiting"}))
          : json(route, {state: "ready", handoff: "waiting"});
        return json(route, {});
      }});
      const original = "https://www.pornhub.com/view_video.php?viewkey=handofffail";
      await page.goto(original);
      await inject(page, {store: {settings: {quality: "720"}}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".job .line").first().waitFor();
      const retry = widget(page, ".job button").filter({hasText: expired ? "Start over" : "Try again"});
      await retry.waitFor({timeout: 8000}).catch(() => {});
      check(`2.14.1: ${expired ? "expired" : "failed"} handoff keeps the video tab`, fetched && page.url() === original);
      const line = await widget(page, ".job .line").first().textContent();
      check(`2.14.1: ${expired ? "expired" : "failed"} handoff has a retry row`, await retry.count() === 1 && (expired ? /Download not confirmed/.test(line) : /couldn't deliver/.test(line)));
      await context.close();
    }

    // 2.14.1: more than twelve active jobs survive navigation, and a
    // start whose response has not arrived is never submitted again.
    {
      const {handler, gate} = multiApi({formats: SIX_FORMATS});
      let heldStart;
      const {context, page, calls, bodies} = await setup(browser, {api: async (route, url, seen) => {
        if (url.pathname === "/api/download" && seen.filter((c) => c === "/api/download").length === 3) {
          await new Promise((resolve) => { heldStart = resolve; });
          // Simulate an interrupted request, with no server ID to restore.
          return route.abort().catch(() => {});
        }
        return handler(route, url, seen);
      }});
      page.on("dialog", (dialog) => dialog.accept());
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=queue-a");
      await inject(page);
      for (const key of ["queue-a", "queue-b", "queue-c"]) {
        if (key !== "queue-a") {
          await widget(page, "[aria-label=Close]").click();
          await page.evaluate((k) => history.pushState({}, "", "/view_video.php?viewkey=" + k), key);
          await page.waitForTimeout(1200);
        }
        await widget(page, ".dock .btn-primary").click();
        await widget(page, ".card").first().waitFor();
        for (const card of await widget(page, ".card").all()) await card.click();
      }
      await page.waitForTimeout(500);
      const before = await page.evaluate(() => window.__gmStore.activeJobs || []);
      check("2.14.1: all 15 waiting jobs and 2 confirmed jobs persist above the old cap", before.filter((j) => j.phase === "waiting").length === 15 && before.length === 17, before.length);
      check("2.14.1: leave warning mentions a start can be lost", /still starting may be lost/.test(await widget(page, ".keep-open").textContent()));
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      const shared = await page.evaluate(() => window.__gmStore);
      await page.goto("https://www.pornhub.com/other-page");
      if (heldStart) heldStart();
      await inject(page, {store: shared});
      await widget(page, ".dock .btn-primary").click();
      await page.waitForTimeout(1000);
      check("2.14.1: only one restored waiting job can start with two confirmed jobs running", calls.filter((c) => c === "/api/download").length === 4);
      check("2.14.1: first restored job uses the original queued quality", bodies.filter((b) => b.format_ref)[3]?.format_ref === "ref-720".padEnd(24, "a"));
      gate.open = true;
      await page.waitForFunction(() => window.__gmStore.activeJobs?.length === 0, null, {timeout: 65000});
      check("2.14.1: all queued and confirmed jobs finish, without resubmitting the interrupted start", calls.filter((c) => c === "/api/download").length === 18 && await page.evaluate(() => window.__gmStore.savedCount) === 17);
      await context.close();
    }

    // A cached page must not restart a waiting job adopted by another page.
    {
      const {handler} = multiApi({formats: SIX_FORMATS});
      const {context, page, calls} = await setup(browser, {api: handler});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=bfcache-queue");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      for (const card of (await widget(page, ".card").all()).slice(0, 4)) await card.click();
      await page.waitForTimeout(500);
      await page.evaluate(() => {
        window.dispatchEvent(new Event("pagehide"));
        const entries = window.__gmStore.activeJobs;
        const finished = entries.find((j) => j.phase !== "waiting");
        window.__gmStore.finishedActiveJobs = {[finished.id]: {at: Date.now(), outcome: "saved"}};
        window.__gmStore.activeJobs = entries.filter((j) => j.phase !== "waiting" && j.id !== finished.id);
        window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true}));
      });
      await page.waitForTimeout(500);
      check("2.14.1: bfcache return never restarts a queue entry already adopted elsewhere", calls.filter((c) => c === "/api/download").length === 3 && await widget(page, ".job").count() === 3);
      await context.close();
    }

    // 2.14.1: paused bulk queue keeps the preset and the server's one-slot limit.
    {
      const {handler, gate, stats} = bulkApi({status: {tier: "free", bulk: {parallel: 1, max_items: 5, start_gap_ms: 500}}});
      const {context, page, bodies} = await setup(browser, {api: handler, pageHtml: BULK_LISTING});
      page.on("dialog", (dialog) => dialog.accept());
      await page.goto("https://www.pornhub.com/video");
      await inject(page, {store: {settings: {quality: "720"}}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").click();
      await widget(page, "text=Download 5 videos").click();
      await page.waitForTimeout(600);
      await widget(page, "button").filter({hasText: /^Pause$/}).click();
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      const shared = await page.evaluate(() => window.__gmStore);
      check("2.14.1: waiting bulk jobs persist their preset and paused state", shared.activeJobs?.filter((j) => j.phase === "waiting" && j.bulk && j.preset === "720" && j.bulkPaused).length === 4);
      await page.goto("https://www.pornhub.com/other-page");
      shared.settings.quality = "smallest";
      await inject(page, {store: shared});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "button").filter({hasText: /^Resume$/}).click();
      await page.waitForTimeout(600);
      check("2.14.1: restored bulk queue respects the existing one-job limit", stats.downloads === 1);
      gate.open = true;
      // A job between "waiting" and its server id ("starting") is not stored,
      // so an empty activeJobs alone can come before the last start.
      for (let waited = 0; stats.downloads < 5 && waited < 40000; waited += 200) await page.waitForTimeout(200);
      await page.waitForFunction(() => window.__gmStore.activeJobs?.length === 0, null, {timeout: 40000});
      check("2.14.1: bulk queue finishes using its original preset", stats.downloads === 5 && bodies.filter((b) => b.format_ref).every((b) => b.format_ref === "ref-720-aaaaaaaaaaaaaaaa"));
      await context.close();
    }

    // Restoring an old queue must obey a disabled bulk limit and cancellation.
    {
      const {handler, stats} = bulkApi({status: {tier: "free", bulk: {parallel: 0, max_items: 5, start_gap_ms: 500}}});
      const {context, page} = await setup(browser, {api: handler});
      await page.goto("https://www.pornhub.com/other-page");
      await inject(page, {store: {activeJobs: [{
        id: "queue-oldtab-000000000001", phase: "waiting", bulk: true, preset: "720", siteId: "pornhub",
        url: "https://www.pornhub.com/view_video.php?viewkey=queued", title: "Queued clip",
        savedAt: Date.now(), heartbeatAt: 0, tabId: "old-tab",
      }]}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Bulk downloads are unavailable").waitFor({timeout: 8000});
      check("2.14.1: disabled bulk queue stays paused", stats.downloads === 0);
      await widget(page, "text=Cancel the rest").click();
      check("2.14.1: cancellation removes waiting entries from storage", await page.evaluate(() => window.__gmStore.activeJobs.length === 0));
      await context.close();
    }

    // 3. A deterministic error: clear message, no retry.
    {
      const api = defaultApi({extract: (route) => json(route, {error_kind: "geo_blocked", message: "The site blocks this video in the country NSFWDL's server is in, so it can't be downloaded here.", transient: false, category: "source"}, 403)});
      const {context, page} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".error").waitFor();
      check("the server's message is shown", (await widget(page, ".error").textContent()).includes("blocks this video"));
      check("no Try again for a permanent error", await widget(page, "text=Try again").count() === 0);
      await context.close();
    }

    // 4. Thumbnails on a listing page.
    {
      const {context, page, bodies, errors} = await setup(browser, {api: defaultApi(), pageHtml: LISTING_PAGE});
      await page.goto("https://www.pornhub.com/video");
      await inject(page);
      check("no dock on a listing page", !(await page.locator("#nsfwdl-download-widget").isVisible().catch(() => false)));
      await page.hover("#thumb1 img");
      await page.waitForTimeout(100);
      const thumb = page.locator("#nsfwdl-thumb-button");
      check("a thumbnail gets the download button on hover", await thumb.isVisible());
      check("nothing is requested on hover", bodies.length === 0, bodies);
      await page.hover("#xv img", {position: {x: 160, y: 30}});
      await page.waitForTimeout(100);
      await page.mouse.move(page.viewportSize().width, 0);
      const xvBox = await page.locator("#xv").boundingBox();
      await page.mouse.move(xvBox.x + 160, xvBox.y + 30);
      await page.mouse.move(xvBox.x + 160, xvBox.y + 150, {steps: 4});
      await page.waitForTimeout(400);
      check("a second link laid over the thumbnail keeps the button (XVideos/XNXX)", await thumb.isVisible());
      await page.hover("#model img");
      await page.waitForTimeout(400);
      check("a non-video link gets no button", !(await thumb.isVisible()));
      await page.hover("#small img");
      await page.waitForTimeout(400);
      check("a tiny image gets no button", !(await thumb.isVisible()));
      await page.hover("#thumb1 img");
      await page.waitForTimeout(100);
      await thumb.locator("button").click();
      await widget(page, ".card").first().waitFor({timeout: 8000});
      check("the panel opens for the thumbnail's video", bodies.some((b) => b.url === "https://www.pornhub.com/view_video.php?viewkey=listing1"), bodies);
      check("the click did not navigate", page.url() === "https://www.pornhub.com/video");
      check("no page errors on the listing", errors.length === 0, errors);
      await context.close();
    }

    // 4b. The page's own player gets the same button; a related thumbnail
    // below it keeps its own video.
    {
      const pageHtml = `<!doctype html><html><body style="margin:0">
        <div id="player" style="position:absolute;left:20px;top:20px;width:640px;height:360px;background:#000"><video style="width:640px;height:360px"></video></div>
        <a id="rel" href="/view_video.php?viewkey=related1" style="position:absolute;left:20px;top:420px;display:block"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="320" height="180" alt=""></a>
      </body></html>`;
      const {context, page, bodies, errors} = await setup(browser, {api: defaultApi(), pageHtml});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      const thumb = page.locator("#nsfwdl-thumb-button");
      await page.mouse.move(300, 200);
      await page.mouse.move(320, 210, {steps: 3});
      await page.waitForTimeout(150);
      check("the player gets the download button on hover", await thumb.isVisible());
      const box = await thumb.boundingBox();
      check("it sits at the player's top-left corner", box && Math.abs(box.x - 28) <= 2 && Math.abs(box.y - 28) <= 2, box);
      check("hovering the player requests nothing", bodies.length === 0, bodies);
      await page.mouse.move(900, 700);
      await page.waitForTimeout(400);
      check("leaving the player hides it", !(await thumb.isVisible()));
      await page.hover("#rel img");
      await page.waitForTimeout(100);
      await thumb.locator("button").click();
      await widget(page, ".card").first().waitFor({timeout: 8000});
      check("a related thumbnail still opens its own video", bodies.some((b) => b.url === "https://www.pornhub.com/view_video.php?viewkey=related1"), bodies);
      await widget(page, ".head .btn-icon").click();
      await page.mouse.move(300, 200);
      await page.mouse.move(320, 210, {steps: 3});
      await page.waitForTimeout(150);
      await thumb.locator("button").click();
      await page.waitForFunction(() => document.getElementById("nsfwdl-download-widget").shadowRoot.querySelector(".card"));
      check("the player's button opens this page's video", bodies.some((b) => b.url === "https://www.pornhub.com/view_video.php?viewkey=abc123"), bodies);
      check("no page errors with the player button", errors.length === 0, errors);
      await context.close();
    }

    // 5. No GM_xmlhttpRequest: version 1's link.
    {
      const {context, page} = await setup(browser, {api: defaultApi()});
      await page.goto("https://xhamster.com/videos/some-title-123456");
      await inject(page, {gm: false});
      const href = await widget(page, ".dock a.btn-primary").getAttribute("href");
      check("without GM the button opens NSFWDL with the link filled in", href === "https://nsfwdl.com/xhamster-downloader?ref=userscript#url=" + encodeURIComponent("https://xhamster.com/videos/some-title-123456"), href);
      await context.close();
    }

    // 6. Phone width, shortcut, minimize, settings.
    {
      const {context, page} = await setup(browser, {api: defaultApi(), viewport: {width: 360, height: 740}, hasTouch: true});
      await page.goto("https://www.xvideos.com/video.abcdef123/some_title");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      const panelBox = await widget(page, ".panel").boundingBox();
      check("the panel fits a 360 px screen", panelBox && panelBox.x >= 0 && panelBox.x + panelBox.width <= 360, panelBox);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      check("no horizontal scroll on a phone", !overflow);
      await widget(page, "text=⚙ Settings").click();
      await widget(page, "select").first().selectOption("best");
      const stored = await page.evaluate(() => window.__gmStore.settings);
      check("settings are saved in the userscript manager", stored && stored.quality === "best", stored);
      await widget(page, "[aria-label=Close]").click();
      await widget(page, "[aria-label='Minimize the NSFWDL button']").click();
      check("minimize leaves a round button", await widget(page, ".pill").isVisible());
      check("the minimized state is remembered", await page.evaluate(() => window.__gmStore.collapsed === true));
      await page.keyboard.press("Alt+Shift+D");
      await page.waitForTimeout(300);
      check("Alt+Shift+D opens the downloader", await widget(page, ".panel").isVisible());
      await context.close();
    }

    // 7. Queue: never more than 3 downloads at once (Free); the rest wait in line.
    {
      const {handler, gate} = multiApi({formats: SIX_FORMATS});
      const {context, page, calls, errors} = await setup(browser, {api: handler});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      await page.evaluate(() => { document.title = "Mock video"; });
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      for (const card of await widget(page, ".card").all()) await card.click();
      await page.waitForTimeout(1500);
      const starts = calls.filter((c) => c === "/api/download").length;
      check("only 3 of 6 downloads start at once", starts === 3, starts);
      const waiting = await widget(page, ".job .line").allTextContents();
      check("the others say they wait their turn", waiting.filter((t) => /Waiting its turn/.test(t)).length === 3, waiting);
      check("the tab title shows the downloads running", (await page.title()) === "⬇ 6 running · Mock video", await page.title());
      await page.evaluate(() => Object.defineProperty(document, "hidden", {configurable: true, get: () => true}));
      gate.open = true;
      await page.waitForFunction(() => [...document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelectorAll(".job .line")].filter((l) => /Saved/.test(l.textContent)).length === 6, null, {timeout: 30000})
        .then(() => check("all six finish, the waiting ones once a slot frees up", true), () => check("all six finish, the waiting ones once a slot frees up", false));
      check("each was started exactly once", calls.filter((c) => c === "/api/download").length === 6);
      check("the title is restored when nothing runs", (await page.title()) === "Mock video", await page.title());
      const notes = await page.evaluate(() => window.__notes.map((n) => n.text));
      check("a background tab gets a notification per saved file", notes.filter((t) => t.startsWith("Saved: ")).length === 6, notes);
      const history = await page.evaluate(() => Object.keys(window.__gmStore.history || {}));
      check("the saved video is remembered by its viewkey", JSON.stringify(history) === JSON.stringify(["pornhub:abc123"]), history);
      check("no page errors with the queue", errors.length === 0, errors);
      await context.close();
    }

    // A held-back file needs a manual save, even when other jobs are running.
    for (const width of [360, 390, 430]) {
      const {handler} = multiApi();
      const multiple = width === 430;
      const minimized = width === 390;
      const firstStatus = "/api/download/" + "job1".padEnd(24, "x") + "/status";
      let handoff = "waiting";
      const {context, page, calls} = await setup(browser, {
        viewport: {width, height: 740}, hasTouch: true,
        api: (route, url, requests) => {
          if (/^\/api\/download\/[^/]+\/status$/.test(url.pathname)) {
            return json(route, {state: "ready", handoff: url.pathname === firstStatus ? handoff : "receiving", bytes_sent: 0});
          }
          return handler(route, url, requests);
        },
      });
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await page.evaluate(() => {
        document.title = "Mock video";
        const main = document.querySelector("main");
        main.tabIndex = 0;
        window.__fileClicks = [];
        document.addEventListener("click", (event) => {
          const link = event.composedPath()[0];
          if (link instanceof HTMLAnchorElement && link.hostname === "dl.nsfwdl.com") {
            window.__fileClicks.push(link.search);
            event.preventDefault();
          }
        });
      });
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      if (multiple) await widget(page, ".card").filter({hasText: "240p"}).click();
      const count = multiple ? 2 : 1;
      await page.waitForFunction((count) => window.__fileClicks.length === count, count);
      await widget(page, minimized ? "[aria-label='Minimize the NSFWDL button']" : "[aria-label=Close]").click();
      await page.locator("main").focus();
      handoff = "stalled";
      const save = widget(page, ".job a").filter({hasText: "Save the file"});
      await save.waitFor({timeout: 8000});
      check(width + " px: a stalled single job reopens the panel without moving focus",
        await page.evaluate(() => document.activeElement === document.querySelector("main")));
      check(width + " px: tab and dock ask to save",
        (await page.title()) === "⬇ Save · Mock video" && (await widget(page, ".dock .btn-primary").textContent()) === "⬇ Save");
      const panelBox = await widget(page, ".panel").boundingBox();
      const dockBox = await widget(page, ".dock").boundingBox();
      check(width + " px: panel and dock fit the screen",
        [panelBox, dockBox].every((box) => box && box.x >= 0 && box.x + box.width <= width));
      await widget(page, "[aria-label=Close]").click();
      const polls = calls.filter((path) => path === firstStatus).length;
      await page.waitForResponse((response) =>
        new URL(response.url()).pathname === firstStatus && calls.filter((path) => path === firstStatus).length >= polls + 2);
      check(width + " px: repeat polls leave the panel closed", await widget(page, ".panel").isHidden());
      check(width + " px: no second automatic save", await page.evaluate((count) => window.__fileClicks.length === count, count));
      await widget(page, ".dock .btn-primary").click();
      await save.click();
      check(width + " px: manual save uses the existing file", await page.evaluate((count) =>
        window.__fileClicks.length === count + 1 && window.__fileClicks.at(-1) === "?via=tap&handoff=userscript", count));
      handoff = "delivered";
      await page.waitForFunction(() => !document.title.startsWith("⬇ Save"));
      check(width + " px: save labels clear once the file is delivered",
        (await page.title()) === (multiple ? "⬇ … · Mock video" : "Mock video") &&
        (await widget(page, ".dock .btn-primary").textContent()) === (multiple ? "…" : "✓ Saved"));
      await context.close();
    }

    // A manager aborts one status request without calling onerror or ontimeout.
    {
      const serve = defaultApi();
      const {context, page, calls} = await setup(browser, {api: serve});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await page.addScriptTag({content: GM_POLYFILL()});
      await page.evaluate(() => {
        const send = window.GM_xmlhttpRequest;
        window.__abortedPolls = 0;
        window.GM_xmlhttpRequest = (opts) => {
          if (opts.url.endsWith("/status") && opts.url.includes("/api/download/") && !window.__abortedPolls) {
            window.__abortedPolls += 1;
            queueMicrotask(() => opts.onabort?.({}));
          } else {
            send(opts);
          }
        };
      });
      await inject(page, {gm: false});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".job .line").filter({hasText: /^Saved/}).waitFor({timeout: 16000})
        .then(() => check("an aborted status poll is retried and the file is saved", true),
          () => check("an aborted status poll is retried and the file is saved", false));
      check("the aborted status poll does not restart the download",
        await page.evaluate(() => window.__abortedPolls === 1) &&
        calls.filter((path) => path === "/api/download").length === 1 &&
        calls.filter((path) => path === "/d/" + DOWNLOAD_ID).length === 1);
      await context.close();
    }

    // 8. The active-download limit refuses a hand-over: retried, not failed.
    {
      const {handler, gate} = multiApi({refuseFirst: true});
      gate.open = true;
      const {context, page, calls} = await setup(browser, {api: handler});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => /Free runs 3 downloads at once — waiting for one to finish/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line").textContent), null, {timeout: 8000})
        .then(() => check("a refused hand-over goes back in line", true), () => check("a refused hand-over goes back in line", false));
      // The offer follows the server's answer about the tier.
      await widget(page, ".active-slot-offer").waitFor({timeout: 5000}).catch(() => {});
      check("active-slot refusal offers one first-party link while waiting", await widget(page, 'a[href="https://nsfwdl.com/supporter?from=userscript-active#passes"]').count() === 1);
      await page.waitForFunction(() => /Saved/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line").textContent), null, {timeout: 20000})
        .then(() => check("and finishes on the next try", true), () => check("and finishes on the next try", false));
      check("it was started again once", calls.filter((c) => c === "/api/download").length === 2);
      check("successful retry removes the active-slot offer", await widget(page, 'a[href*="from=userscript-active"]').count() === 0);
      check("one row, not a failed one plus a new one", await widget(page, ".job").count() === 1);
      await context.close();
    }

    // 9. Downloaded marks: thumbnail outline, hover label, dock, clearing.
    {
      const store = {history: {"pornhub:listing1": 20000, "pornhub:abc123": 20000}};
      const {context, page, errors} = await setup(browser, {api: defaultApi(), pageHtml: LISTING_PAGE});
      await page.goto("https://www.pornhub.com/video");
      await inject(page, {store});
      await page.waitForTimeout(700);
      check("a downloaded video's thumbnail is marked", await page.locator("#thumb1 img[data-nsfwdl-saved]").count() === 1);
      check("other thumbnails are not", await page.locator("#xv img[data-nsfwdl-saved]").count() === 0);
      const outline = await page.locator("#thumb1 img").evaluate((img) => getComputedStyle(img).outlineStyle);
      check("the mark is an outline (no layout change)", outline === "solid", outline);
      await page.hover("#thumb1 img");
      await page.waitForTimeout(100);
      check("the hover button says it was downloaded", (await page.locator("#nsfwdl-thumb-button button").textContent()).includes("Again"));
      await page.evaluate(() => { const a = document.createElement("a"); a.id = "late"; a.href = "/view_video.php?viewkey=listing1"; a.innerHTML = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="320" height="180">'; document.body.append(a); });
      await page.waitForTimeout(1800);
      check("thumbnails loaded later are marked too", await page.locator("#late img[data-nsfwdl-saved]").count() === 1);
      check("no page errors with marks", errors.length === 0, errors);
      await context.close();

      const video = await setup(browser, {api: defaultApi()});
      await video.page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(video.page, {store});
      check("the dock says the video was downloaded before", (await widget(video.page, ".brand small").textContent()).includes("Downloaded"));
      await widget(video.page, ".dock .btn-primary").click();
      await widget(video.page, "text=⚙ Settings").click();
      await widget(video.page, "text=Clear the list").click();
      check("clearing empties the stored list", await video.page.evaluate(() => Object.keys(window.__gmStore.history).length === 0));
      check("and the dock forgets it", !(await widget(video.page, ".brand small").textContent()).includes("Downloaded"));
      await video.context.close();
    }

    // 10. An xHamster mirror's video page gets the button and uses /api/route.
    {
      const {context, page, bodies, calls} = await setup(browser, {api: defaultApi()});
      await page.goto("https://xhspot.com/videos/some-title-9357877");
      await inject(page);
      check("a mirror video page gets the button", await widget(page, ".dock").isVisible());
      check("the dock names xHamster", (await widget(page, ".brand small").textContent()) === "xHamster");
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      check("the mirror link is sent as is (NSFWDL rewrites it)", bodies.some((b) => b.url === "https://xhspot.com/videos/some-title-9357877"), bodies);
      check("P1: mirror domain still calls /api/route", calls.includes("/api/route"), calls);
      await context.close();
    }

    // 11. Supporter key: entered on nsfwdl.com (2.15.0); the session token kept
    // for the script unlocks the large formats and travels in its own header.
    {
      const TOKEN = "session-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
      const EXPIRES = Math.floor(Date.now() / 1000) + 15 * 86400;
      const seen = [];
      const base = defaultApi();
      const api = async (route, url, calls) => {
        const header = route.request().headers()["x-nsfwdl-supporter"] || "";
        seen.push({path: url.pathname, header});
        if (url.pathname === "/api/supporter/status") {
          if (header === TOKEN) return json(route, {tier: "supporter", expires_at: EXPIRES});
          if (header) return json(route, {error_kind: "supporter_session_expired", message: "This supporter session has expired.", transient: false}, 401);
          return json(route, {tier: "free", expires_at: null, offers: CHECKOUT_OFFERS, plus: PLUS_LIMITS});
        }
        if (url.pathname === "/api/supporter/logout") return json(route, {tier: "free", expires_at: null});
        return base(route, url, calls);
      };
      const {context, page, bodies, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      check("free: the 4K format is locked", await widget(page, ".card.locked").count() === 1);
      check("free: public offer status requested without a session token", seen.some((c) => c.path === "/api/supporter/status" && !c.header));
      await checkPassPanel(page, ".pass-offers", "standard", "userscript-size");
      await widget(page, "text=Open key settings").click();
      check("2.15: no key field on a video site, only a link to nsfwdl.com", await widget(page, ".panel input:not([type=checkbox])").count() === 0);
      const keyLink = widget(page, "a", ).filter({hasText: "Enter your key on nsfwdl.com"});
      check("2.15: the link opens the activation form", await keyLink.getAttribute("href") === "https://nsfwdl.com/supporter?from=userscript#activation-form");
      const [tab] = await Promise.all([context.waitForEvent("page"), keyLink.click()]);
      await tab.close();
      // The Supporter page stored the script's session (see "connects" below).
      await page.evaluate(([token, expiresAt]) => { window.__gmStore.supporter = {token, expiresAt}; document.dispatchEvent(new Event("visibilitychange")); }, [TOKEN, EXPIRES]);
      await widget(page, "text=Supporter active until").waitFor({timeout: 5000});
      check("2.15: coming back unlocks the open panel", true);
      const mark = seen.length;
      await widget(page, "text=⚙ Settings").click();
      check("the 4K format is unlocked", await widget(page, ".card.locked").count() === 0);
      await widget(page, ".card", {hasText: "2160p"}).first().click();
      await page.waitForTimeout(400);
      check("the 4K download carries the session header", seen.some((c) => c.path === "/api/download" && c.header === TOKEN), seen.filter((c) => c.path === "/api/download"));
      const afterActivation = seen.slice(mark).filter((c) => c.path.startsWith("/api/"));
      check("every API call after activation carries it", afterActivation.length > 0 && afterActivation.every((c) => c.header === TOKEN), afterActivation);
      check("the video page has no key input, token in the DOM or token in page storage", await page.evaluate((token) => {
        const root = document.querySelector("#nsfwdl-download-widget").shadowRoot;
        return !root.querySelector('input[type="password"], input[name="key"]') && !root.innerHTML.includes(token)
          && !document.documentElement.outerHTML.includes(token) && !JSON.stringify(localStorage).includes(token)
          && !JSON.stringify(sessionStorage).includes(token);
      }, TOKEN));
      await widget(page, "text=⚙ Settings").click();
      await widget(page, "text=Remove from this browser").click();
      await widget(page, "text=Enter your key on nsfwdl.com").waitFor({timeout: 5000});
      check("removing logs the session out on nsfwdl.com", seen.some((c) => c.path === "/api/supporter/logout" && c.header === TOKEN));
      check("and forgets it locally", await page.evaluate(() => !window.__gmStore.supporter));
      check("no page errors in the Supporter flow", errors.length === 0, errors);
      await context.close();

      // A stored session the server no longer accepts is dropped before the formats load.
      const stale = await setup(browser, {api});
      await stale.page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(stale.page, {store: {supporter: {token: "revoked-token", expiresAt: EXPIRES}}});
      await widget(stale.page, ".dock .btn-primary").click();
      await widget(stale.page, ".card").first().waitFor();
      check("a revoked session is dropped", await stale.page.evaluate(() => !window.__gmStore.supporter));
      check("and the 4K format stays locked", await widget(stale.page, ".card.locked").count() === 1);
      await stale.context.close();

      // A stored session that is still valid unlocks straight away.
      const kept = await setup(browser, {api});
      await kept.page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(kept.page, {store: {supporter: {token: TOKEN, expiresAt: EXPIRES}}});
      await widget(kept.page, ".dock .btn-primary").click();
      await widget(kept.page, ".card").first().waitFor();
      check("a stored valid session unlocks the 4K format", await widget(kept.page, ".card.locked").count() === 0);
      await kept.context.close();

      // 2.7.1: a key activated on nsfwdl.com in this browser (the manager
      // sends the site cookie) is picked up without typing it again.
      const LINKED = "linked-token-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
      let siteKey = false;
      const linkSeen = [];
      const linkApi = async (route, url, calls) => {
        const header = route.request().headers()["x-nsfwdl-supporter"] || "";
        linkSeen.push({path: url.pathname, header});
        if (url.pathname === "/api/supporter/link") {
          return json(route, siteKey && !header ? {tier: "supporter", expires_at: EXPIRES, session_token: LINKED} : {tier: "free"});
        }
        if (url.pathname === "/api/supporter/status" && header === LINKED) return json(route, {tier: "supporter", expires_at: EXPIRES});
        if (url.pathname === "/api/supporter/logout") return json(route, {tier: "free", expires_at: null});
        return api(route, url, calls);
      };
      const linked = await setup(browser, {api: linkApi});
      await linked.page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(linked.page);
      await widget(linked.page, ".dock .btn-primary").click();
      await widget(linked.page, ".card").first().waitFor();
      check("site link: without a site key the 4K format stays locked", await widget(linked.page, ".card.locked").count() === 1);
      check("site link: the script asked nsfwdl.com once", linkSeen.filter((c) => c.path === "/api/supporter/link").length === 1, linkSeen);
      // The key is bought in another tab; the panel is still open when the visitor comes back.
      siteKey = true;
      await linked.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await linked.page.waitForFunction(() => window.__gmStore.supporter && window.__gmStore.supporter.token, null, {timeout: 5000});
      check("site link: coming back stores the script's own session", await linked.page.evaluate((t) => window.__gmStore.supporter.token === t, LINKED));
      await linked.page.waitForTimeout(200);
      check("site link: the open panel unlocks the 4K format", await widget(linked.page, ".card.locked").count() === 0);
      await widget(linked.page, ".card", {hasText: "2160p"}).first().click();
      await linked.page.waitForTimeout(400);
      check("site link: the download carries the linked session", linkSeen.some((c) => c.path === "/api/download" && c.header === LINKED), linkSeen.filter((c) => c.path === "/api/download"));
      await widget(linked.page, "text=⚙ Settings").click();
      await widget(linked.page, "text=Remove from this browser").click();
      await widget(linked.page, "text=Enter your key on nsfwdl.com").waitFor({timeout: 5000});
      check("site link: Remove turns it off", await linked.page.evaluate(() => window.__gmStore.siteLink === false && !window.__gmStore.supporter));
      const before = linkSeen.filter((c) => c.path === "/api/supporter/link").length;
      await linked.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await linked.page.waitForTimeout(300);
      check("site link: after Remove the script stops asking", linkSeen.filter((c) => c.path === "/api/supporter/link").length === before);
      check("site link: no page errors", linked.errors.length === 0, linked.errors);
      await linked.context.close();

      // A site key that already exists unlocks on the first open.
      const ready = await setup(browser, {api: linkApi});
      await ready.page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(ready.page);
      await widget(ready.page, ".dock .btn-primary").click();
      await widget(ready.page, ".card").first().waitFor();
      check("site link: an existing site key unlocks on the first open", await widget(ready.page, ".card.locked").count() === 0);
      await ready.context.close();
    }

    // 11b. If the source estimate is within the plan but the real prepared
    // file exceeds it, offer a fitting quality as an explicit next action.
    {
      const TOKEN = SUPPORTER_STORE.supporter.token;
      const starts = [];
      const api = async (route, url, calls) => {
        const header = route.request().headers()["x-nsfwdl-supporter"] || "";
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", plan: "supporter", size_limit_bytes: 500_000_000, offers: CHECKOUT_OFFERS});
        if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
        if (url.pathname === "/api/extract") return json(route, {title: "Large clip", formats: [
          {format_ref: "size-4k-estimate", quality_label: "2160p", height: 2160, estimated_size_bytes: 480_000_000, size_kind: "estimated", access: "supporter", has_video: true},
          {format_ref: "size-fit-1080", quality_label: "1080p", height: 1080, estimated_size_bytes: 300_000_000, size_kind: "exact", access: "supporter", has_video: true},
        ]});
        if (url.pathname === "/api/download") {
          const body = JSON.parse(route.request().postData());
          starts.push(body.format_ref);
          const id = ("sizejob" + starts.length).padEnd(24, "x");
          return json(route, {download_id: id, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
        }
        const status = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
        if (status) {
          if (starts.length === 1) return json(route, {state: "failed", error_kind: "file_exceeded_supporter_safety_ceiling"});
          return json(route, {state: "ready", handoff: calls.some((call) => call.startsWith("/d/")) ? "delivered" : "waiting"});
        }
        if (url.pathname.startsWith("/d/")) return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="small.mp4"'}, body: "x"});
        if (header !== TOKEN) return json(route, {error_kind: "supporter_session_expired"}, 401);
        return json(route, {});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=large-clip");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      await widget(page, ".card").filter({hasText: "2160p"}).click();
      await widget(page, "text=Download 1080p instead").waitFor({timeout: 8000});
      check("actual Supporter size refusal offers a smaller format", starts.length === 1 && starts[0] === "size-4k-estimate", starts);
      await checkPassPanel(page, ".job .pass-offers", "plus", "userscript-plus");
      await widget(page, ".job .row button").filter({hasText: "Download 1080p instead"}).click();
      await page.waitForFunction(() => {
        const root = document.querySelector("#nsfwdl-download-widget").shadowRoot;
        return root.querySelectorAll(".job").length > 1;
      }, null, {timeout: 5000}).catch(() => {});
      await page.waitForFunction(() => {
        const root = document.querySelector("#nsfwdl-download-widget").shadowRoot;
        return root.querySelector(".job .line")?.textContent.includes("Saved");
      }, null, {timeout: 5000}).catch(() => {});
      check("the alternative starts only after the explicit click", starts.length === 2 && starts[1] === "size-fit-1080", starts);
      check("the refused format stays unavailable in this format list", await widget(page, ".card[disabled]").count() === 1 && !await widget(page, ".card").filter({hasText: "2160p"}).isEnabled());
      check("size recovery has no browser errors", errors.length === 0, errors);
      await context.close();
    }

    // 12. RedGifs feed: one URL while clips scroll by; the active clip decides.
    {
      const FEED_PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div class="previewFeed">
        <div class="GifPreview GifPreview_isActive GifPreview_isVideo" data-feed-item-id="firstclipone"><video muted></video></div>
        <div class="GifPreview GifPreview_isVideo" data-feed-item-id="secondcliptwo"></div>
        <div class="GifPreview" data-feed-item-id="aphotothree"></div>
      </div></body></html>`;
      const activate = (page, id) => page.evaluate((id) => {
        document.querySelectorAll(".GifPreview").forEach((g) => g.classList.toggle("GifPreview_isActive", g.dataset.feedItemId === id));
        const active = document.querySelector(".GifPreview_isActive");
        if (active.classList.contains("GifPreview_isVideo")) active.append(document.querySelector("video"));
        else document.querySelector("video").remove();
      }, id);
      const {context, page, bodies, errors} = await setup(browser, {api: defaultApi(), pageHtml: FEED_PAGE});
      await page.goto("https://www.redgifs.com/");
      await inject(page);
      check("RedGifs feed: the dock shows on the home feed", await widget(page, ".dock").isVisible());
      await activate(page, "secondcliptwo");
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      const extracted = bodies.filter((b) => b.url && b.mode).map((b) => b.url);
      check("RedGifs feed: the clip on screen is the one sent", extracted[extracted.length - 1] === "https://www.redgifs.com/watch/secondcliptwo", extracted);
      await activate(page, "firstclipone");
      await widget(page, "text=Show the clip on screen now").waitFor({timeout: 3000});
      check("RedGifs feed: the open panel says the clip changed", true);
      await widget(page, "text=Show the clip on screen now").click();
      await widget(page, ".card").first().waitFor();
      const again = bodies.filter((b) => b.url && b.mode).map((b) => b.url);
      check("RedGifs feed: and loads the new clip on request", again[again.length - 1] === "https://www.redgifs.com/watch/firstclipone", again);
      await widget(page, ".btn-icon[aria-label=Close]").click();
      await activate(page, "aphotothree");
      await page.waitForTimeout(1300);
      check("RedGifs feed: no button while a photo is on screen", !(await page.locator("#nsfwdl-download-widget").isVisible().catch(() => false)));
      check("RedGifs feed: no page errors", errors.length === 0, errors);
      await context.close();

      const watch = await setup(browser, {api: defaultApi(), pageHtml: FEED_PAGE});
      await watch.page.goto("https://www.redgifs.com/watch/firstclipone");
      await inject(watch.page);
      await activate(watch.page, "secondcliptwo");
      await watch.page.waitForTimeout(1200);
      await widget(watch.page, ".dock .btn-primary").click();
      await widget(watch.page, ".card").first().waitFor();
      const sent = watch.bodies.filter((b) => b.url && b.mode).map((b) => b.url);
      check("RedGifs /watch/ page scrolled down: the clip on screen, not the URL's", sent[sent.length - 1] === "https://www.redgifs.com/watch/secondcliptwo", sent);
      await watch.context.close();
    }

    // 13. xHamster Shorts: /shorts/<slug>-xh<id> is a video page; the bare
    // /shorts feed offers its first clip only while that clip is on screen.
    {
      const SHORTS_PAGE = `<!doctype html><html><body style="margin:0">
        <script>window.initials={"layoutPage":{"firstMomentProps":{"id":28535282,"landing":{"link":"https:\\/\\/xhamster.com\\/creators\\/steany\\/shorts"},"title":"x","pageURL":"https:\\/\\/xhamster.com\\/shorts\\/handle-view-close-xh4yTcl"}}};</script>
        <div data-id="28535282" style="position:absolute;top:0;left:0;width:400px;height:700px"><video muted></video></div>
        <div data-id="30156109" style="position:absolute;top:2000px;left:0;width:400px;height:700px"></div>
      </body></html>`;
      const {context, page, bodies, errors} = await setup(browser, {api: defaultApi(), pageHtml: SHORTS_PAGE});
      await page.goto("https://xhamster.com/shorts");
      await inject(page);
      check("xHamster /shorts: the dock shows for the first clip", await widget(page, ".dock").isVisible());
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      const sent = bodies.filter((b) => b.url && b.mode).map((b) => b.url);
      check("xHamster /shorts: the first clip's own page is sent", sent[sent.length - 1] === "https://xhamster.com/shorts/handle-view-close-xh4yTcl", sent);
      await widget(page, ".btn-icon[aria-label=Close]").click();
      await page.evaluate(() => { document.querySelector('[data-id="28535282"]').style.top = "3000px"; document.querySelector('[data-id="30156109"]').style.top = "0px"; });
      await page.waitForTimeout(1300);
      check("xHamster /shorts: no button while another clip is on screen", !(await page.locator("#nsfwdl-download-widget").isVisible().catch(() => false)));
      check("xHamster /shorts: no page errors", errors.length === 0, errors);
      await context.close();

      const clip = await setup(browser, {api: defaultApi()});
      await clip.page.goto("https://xhamster.com/shorts/creampie-xhTPnJY");
      await inject(clip.page);
      await widget(clip.page, ".dock .btn-primary").click();
      await widget(clip.page, ".card").first().waitFor();
      check("xHamster Shorts clip page: its own link is sent", clip.bodies.some((b) => b.url === "https://xhamster.com/shorts/creampie-xhTPnJY"), clip.bodies);
      await clip.context.close();
    }

    // 14. A throwing sync() does not stop the SPA sync chain.
    {
      const {context, page, errors} = await setup(browser, {api: defaultApi()});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page);
      await widget(page, ".dock").waitFor();
      // Break the next renderDock once, then move to another video so the
      // 1 s chain has real sync work to throw on.
      await page.evaluate(() => {
        window.__breakSyncOnce = true;
        const orig = Element.prototype.replaceChildren;
        Element.prototype.replaceChildren = function (...args) {
          if (window.__breakSyncOnce) { window.__breakSyncOnce = false; throw new Error("boom"); }
          return orig.apply(this, args);
        };
      });
      await page.evaluate(() => history.pushState({}, "", "/view_video.php?viewkey=xyz789"));
      await page.waitForTimeout(1500);
      check("the throwing sync surfaced exactly once", errors.filter((e) => /boom/.test(e)).length === 1, errors);
      // A later sync still runs: leaving video pages removes the widget.
      await page.evaluate(() => history.pushState({}, "", "/"));
      await page.waitForFunction(() => !document.querySelector("#nsfwdl-download-widget"), null, {timeout: 8000})
        .then(() => check("the chain kept running after the throw", true), () => check("the chain kept running after the throw", false));
      await context.close();
    }

    // 15. Bulk select, Supporter: marks thumbnails, skips one saved before,
    // runs three at a time with the bulk marker, saves all five.
    {
      const {handler, gate, stats} = bulkApi({status: {tier: "supporter", expires_at: 4102444800, bulk: {parallel: 3, max_items: 100, start_gap_ms: 300}, downloads_left_today: 300}});
      const {context, page, calls, bodies, errors} = await setup(browser, {api: handler, pageHtml: BULK_LISTING});
      const downloads = [];
      page.on("download", (download) => downloads.push(download));
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page, {store: Object.assign({history: {"pornhub:v3": 20000}}, SUPPORTER_STORE)});
      await widget(page, ".dock").waitFor({timeout: 5000});
      check("bulk: a listing page gets the Select videos button", (await widget(page, ".dock .btn-primary").textContent()).includes("Select videos"));
      check("bulk: nothing is requested before selecting", calls.length === 0, calls);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").waitFor({timeout: 5000});
      const marks = await page.evaluate(() => Array.from(document.querySelectorAll("[data-nsfwdl-pick]")).map((node) => node.getAttribute("data-nsfwdl-pick")).sort());
      check("bulk: thumbnails are marked, the one saved before is skipped", JSON.stringify(marks) === JSON.stringify(["0", "0", "0", "0", "0", "skip"]), marks);
      await page.click("#t1 img");
      check("bulk: clicking a thumbnail picks it instead of opening it", page.url().endsWith("/video?o=mr") && (await page.getAttribute("#t1 img", "data-nsfwdl-pick")) === "1");
      await page.click("#t3 img");
      check("bulk: a video saved before can't be picked", (await page.getAttribute("#t3 img", "data-nsfwdl-pick")) === "skip");
      await widget(page, "text=Select all on this page").click();
      check("bulk: select all picks every video not saved before", (await widget(page, ".count").textContent()).startsWith("5 selected"));
      check("bulk: Supporter sees no Free note", await widget(page, "a[href*='from=userscript-bulk']").count() === 0);
      await widget(page, "text=Download 5 videos").click();
      await page.waitForTimeout(2500);
      check("bulk: three run at a time", stats.downloads === 3, stats);
      check("bulk: every request carries the bulk marker", bodies.length > 0 && bodies.every((body) => body.page_path === "/userscript/bulk"), bodies);
      check("bulk: the page marks go once the batch starts", await page.locator("[data-nsfwdl-pick]").count() === 0);
      check("bulk: the dock counts the batch", /\d\/5/.test(await widget(page, ".dock .btn-primary").textContent()));
      gate.open = true;
      await page.waitForFunction(() => {
        const node = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk h4");
        return node && /5 of 5/.test(node.textContent);
      }, null, {timeout: 40000}).then(() => check("bulk: all five end saved", true), () => check("bulk: all five end saved", false));
      check("bulk: five files reach the browser", downloads.length === 5, downloads.length);
      check("bulk: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 16. Bulk select, Free: one at a time, cut to the downloads left today,
    // with a quiet Supporter note.
    {
      const {handler, gate, stats} = bulkApi({status: {tier: "free", bulk: {parallel: 1, max_items: 5, start_gap_ms: 300}, downloads_left_today: 3, offers: CHECKOUT_OFFERS}});
      const {context, page, errors} = await setup(browser, {api: handler, pageHtml: BULK_LISTING});
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page (6)").click();
      check("bulk Free: the batch is cut to the downloads left today", await widget(page, "text=Download 3 videos").count() === 1);
      check("bulk Free: it says why", (await widget(page, ".body").textContent()).includes("left of today's downloads"));
      check("bulk Free: Supporter note links with its own source", await widget(page, "a[href*='from=userscript-bulk']").count() === 1);
      await checkPassPanel(page, ".pass-offers", "standard", "userscript-bulk");
      await widget(page, "text=Download 3 videos").click();
      await page.waitForTimeout(2000);
      check("bulk Free: one at a time", stats.downloads === 1, stats);
      gate.open = true;
      await page.waitForFunction(() => {
        const node = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk h4");
        return node && /3 of 3/.test(node.textContent);
      }, null, {timeout: 40000}).then(() => check("bulk Free: all three end saved", true), () => check("bulk Free: all three end saved", false));
      check("bulk Free: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // A held-back bulk file still pauses its batch and leaves the panel closed.
    {
      const {handler} = bulkApi({status: {tier: "free", bulk: {parallel: 1, max_items: 5, start_gap_ms: 300}, downloads_left_today: 3}});
      let stalled = false;
      const {context, page, calls} = await setup(browser, {
        pageHtml: BULK_LISTING,
        api: (route, url, requests) => {
          if (/^\/api\/download\/[^/]+\/status$/.test(url.pathname)) {
            return json(route, {state: "ready", handoff: stalled ? "stalled" : "waiting", bytes_sent: 0});
          }
          return handler(route, url, requests);
        },
      });
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page (6)").click();
      await widget(page, "text=Download 3 videos").click();
      await widget(page, "[aria-label=Close]").click();
      stalled = true;
      const dock = widget(page, ".dock .btn-primary");
      await dock.filter({hasText: "⏸ 0/3"}).waitFor({timeout: 10000});
      check("a stalled bulk job pauses its batch and leaves the panel closed",
        await widget(page, ".panel").isHidden() && (await page.title()).startsWith("⬇ 0/3") &&
        calls.filter((path) => path === "/api/download").length === 1);
      await context.close();
    }

    // 17. Kill switch: parallel 0 from NSFWDL turns bulk off.
    {
      const {handler, stats} = bulkApi({status: {tier: "free", bulk: {parallel: 0, max_items: 5, start_gap_ms: 300}, downloads_left_today: 30}});
      const {context, page, errors} = await setup(browser, {api: handler, pageHtml: BULK_LISTING});
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=switched off").waitFor({timeout: 5000}).then(() => check("bulk off: the panel says so", true), () => check("bulk off: the panel says so", false));
      check("bulk off: no download button", await widget(page, "text=/Download \\d+ video/").count() === 0);
      check("bulk off: nothing started", stats.downloads === 0, stats);
      await widget(page, "button[aria-label='Close']").click();
      check("bulk off: closing the panel clears the page marks", await page.locator("[data-nsfwdl-pick]").count() === 0);
      check("bulk off: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 18. A busy site makes a bulk video wait, not fail.
    {
      const {handler, gate, stats} = bulkApi({busyFirst: true, status: {tier: "supporter", expires_at: 4102444800, bulk: {parallel: 3, max_items: 100, start_gap_ms: 300}, downloads_left_today: 300}});
      gate.open = true;
      const {context, page, errors} = await setup(browser, {api: handler, pageHtml: BULK_LISTING});
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").waitFor({timeout: 5000});
      for (const id of ["#t2", "#t4", "#t5"]) await page.click(id + " img");
      await widget(page, "text=Download 3 videos").click();
      await page.waitForTimeout(2500);
      check("bulk busy: the video waits instead of failing", /busy/i.test(await widget(page, ".bulk").textContent()) && !/failed/.test(await bulkHeading(page) + await widget(page, ".bulk .line").first().textContent()), await widget(page, ".bulk").textContent());
      check("bulk busy: the rest of the batch waits too (no burst of requests)", stats.busy === 1 && stats.downloads === 0, stats);
      await page.waitForFunction(() => {
        const node = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk h4");
        return node && /3 of 3/.test(node.textContent);
      }, null, {timeout: 50000}).then(() => check("bulk busy: they are saved once the site has room", true), () => check("bulk busy: they are saved once the site has room", false));
      check("bulk busy: each started once after the refusal", stats.busy === 1 && stats.downloads === 3, stats);
      check("bulk busy: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 19. Paused mid-way transfer (bytes_sent > 0, resumable_until), Start over
    // re-saving the ready file (H2), maintenance banner (M1 + L5), and daily limit copy (L2).
    {
      const nowSec = Math.floor(Date.now() / 1000);
      const maintAt = nowSec + 15 * 60;
      const resumableUntil = nowSec + 30 * 60;
      let statusPolls = 0;
      let starts = 0;
      let tapSaves = 0;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") {
          return json(route, {
            tier: "supporter",
            expires_at: 4102444800,
            size_limit_bytes: 2_304_770_048,
            daily_limit: 300,
            downloads_left_today: 288,
            bulk: {parallel: 3, max_items: 100, start_gap_ms: 300},
            maintenance: {at: maintAt, seconds: 60},
          });
        }
        if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") {
          starts += 1;
          const id = ("pausejob" + starts).padEnd(24, "a");
          return json(route, {download_id: id, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
        }
        if (url.pathname.match(/^\/api\/download\/[^/]+\/status$/)) {
          statusPolls += 1;
          if (tapSaves >= 1) {
            return json(route, {download_id: "pausejob1", state: "ready", mode: "prepared_temp_artifact", handoff: "delivered", bytes_sent: 1_444_000_000, total_bytes: 1_444_000_000});
          }
          if (statusPolls === 1) {
            return json(route, {
              download_id: "pausejob1", state: "ready", mode: "prepared_temp_artifact",
              handoff: "receiving", bytes_sent: 400_000_000, total_bytes: 1_444_000_000,
              resumable_until: resumableUntil, maintenance: {at: maintAt, seconds: 60},
            });
          }
          return json(route, {
            download_id: "pausejob1", state: "ready", mode: "prepared_temp_artifact",
            handoff: "stalled", bytes_sent: 650_000_000, total_bytes: 1_444_000_000,
            resumable_until: resumableUntil, maintenance: {at: maintAt, seconds: 60},
          });
        }
        if (url.pathname.startsWith("/d/")) {
          if (url.searchParams.get("via") === "tap") tapSaves += 1;
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="paused.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=pause1");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      check("maintenance: hidden before any download starts", await widget(page, ".maint").count() === 0);
      await widget(page, ".card").filter({hasText: "2160p"}).click();
      await widget(page, ".maint").waitFor({timeout: 8000});
      // L5: record persistent .maint node before poll 1 updates it
      await page.evaluate(() => {
        window.__maintNode = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".maint");
      });
      // Wait for poll 1 (receiving with resumable_until) to upgrade banner to 30-min resume copy
      await page.waitForFunction(() => {
        const p = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".maint p");
        return p && /your file stays ready for 30 minutes\./.test(p.textContent);
      }, null, {timeout: 8000});
      const maintText = await widget(page, ".maint p").textContent();
      check("maintenance: shows local refresh time and 30-min resume note once resumable_until arrives", /Daily network refresh at .+ your time \(about 1 minute\)\. If a download stops, press Resume in your browser; your file stays ready for 30 minutes\./.test(maintText), maintText);
      const sameMaintNode = await page.evaluate(() => document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".maint") === window.__maintNode);
      check("L5: maintenance banner DOM node persists across renders (not rebuilt)", sameMaintNode);
      const dismissBox = await widget(page, ".maint button[aria-label='Dismiss notice']").boundingBox();
      check("L5: maintenance dismiss button is at least 44x44 px", Boolean(dismissBox && dismissBox.width >= 44 && dismissBox.height >= 44), dismissBox);
      await widget(page, ".maint button[aria-label='Dismiss notice']").click();
      check("maintenance: dismisses for this refresh", await widget(page, ".maint").count() === 0);
      const focusedAfterDismiss = await page.evaluate(() => {
        const active = document.querySelector("#nsfwdl-download-widget").shadowRoot.activeElement;
        return active ? active.getAttribute("aria-label") : null;
      });
      check("L5: dismissing maintenance banner moves focus to Close button", focusedAfterDismiss === "Close", focusedAfterDismiss);
      await page.waitForFunction(() => {
        const line = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line");
        return line && /Download paused at 45%/.test(line.textContent);
      }, null, {timeout: 10000}).then(() => check("paused: shows 45% and resume instruction (not didn't start)", true), () => check("paused: shows 45% and resume instruction (not didn't start)", false));
      const pausedText = await widget(page, ".job .line").textContent();
      check("paused: includes size and resumable_until local time", /650 MB of 1\.44 GB/.test(pausedText) && /this file stays ready until /.test(pausedText) && !/didn't start/i.test(pausedText), pausedText);
      check("paused: offers secondary Start over button, not Save the file", await widget(page, ".job button.btn-ghost", {hasText: "Start over"}).count() === 1 && await widget(page, ".job a", {hasText: "Save the file"}).count() === 0);
      check("maintenance: stays dismissed after poll", await widget(page, ".maint").count() === 0);
      // Settings copy states real daily limit, not "1080p without a daily limit"
      await widget(page, "text=⚙ Settings").click();
      const settingsText = await widget(page, ".body").textContent();
      check("settings: states real daily limit (300) and omits 'without a daily limit'", /Up to 300 downloads a day/.test(settingsText) && !/without a daily limit/i.test(settingsText), settingsText);
      await widget(page, "text=⚙ Settings").click();
      // H2: Clicking Start over while the file is ready re-saves the same fileUrl?via=tap with NO new job
      await widget(page, ".job button", {hasText: "Start over"}).click();
      await page.waitForFunction(() => {
        const line = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line");
        return line && /Saved/.test(line.textContent);
      }, null, {timeout: 10000}).then(
        () => check("H2: Start over while ready re-saves same file (?via=tap) with no new job", starts === 1 && tapSaves === 1, {starts, tapSaves}),
        () => check("H2: Start over while ready re-saves same file (?via=tap) with no new job", false, {starts, tapSaves}),
      );
      check("paused + maintenance: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 19b. H2 (after file is gone -> 404): Start over starts a new job; M1 Free banner & L2 old backend.
    {
      const nowSec = Math.floor(Date.now() / 1000);
      const maintAt = nowSec + 15 * 60;
      let starts = 0;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") {
          // Old backend shape: no daily_limit, only downloads_left_today, and no resumable_until
          return json(route, {
            tier: "supporter",
            expires_at: 4102444800,
            size_limit_bytes: 2_304_770_048,
            downloads_left_today: 17,
            maintenance: {at: maintAt, seconds: 60},
          });
        }
        if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") {
          starts += 1;
          const id = ("gonejob" + starts).padEnd(24, "g");
          return json(route, {download_id: id, state: "ready", mode: "direct_proxy_stream", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
        }
        if (url.pathname.match(/^\/api\/download\/[^/]+\/status$/)) {
          if (starts === 1) {
            return json(route, {error_kind: "invalid_download_ref", message: "Expired", transient: false}, 404);
          }
          return json(route, {download_id: "gonejob2", state: "ready", mode: "direct_proxy_stream", handoff: "delivered", bytes_sent: 100_000_000, total_bytes: 100_000_000, maintenance: {at: maintAt, seconds: 60}});
        }
        if (url.pathname.startsWith("/d/")) {
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="g.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=gone1");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      // L2: old backend without daily_limit falls back to 300, never downloads_left_today (17)
      await widget(page, "text=⚙ Settings").click();
      const oldSettingsText = await widget(page, ".body").textContent();
      check("L2: old backend without daily_limit shows 300, not downloads_left_today", /Up to 300 downloads a day/.test(oldSettingsText) && !/Up to 17/.test(oldSettingsText), oldSettingsText);
      await widget(page, "text=⚙ Settings").click();
      await widget(page, ".card").filter({hasText: "2160p"}).click();
      await widget(page, ".maint").waitFor({timeout: 8000});
      const nonResumableMaint = await widget(page, ".maint p").textContent();
      check("M1: without resumable_until, maintenance notice says start again after HH:MM (never 30 minutes)", /If a download stops, start it again after /.test(nonResumableMaint) && !/30 minutes/.test(nonResumableMaint), nonResumableMaint);
      // Job 1 expires (404) -> unconfirmed with Start over button -> clicking it starts job 2!
      await widget(page, ".job button", {hasText: "Start over"}).waitFor({timeout: 10000});
      await widget(page, ".job button", {hasText: "Start over"}).click();
      await page.waitForFunction(() => {
        const line = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line");
        return line && /Saved/.test(line.textContent);
      }, null, {timeout: 10000}).then(() => check("H2: after file is gone (404), Start over starts a new job and saves", starts === 2, {starts}), () => check("H2: after file is gone (404), Start over starts a new job and saves", false, {starts}));
      check("19b: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 20. Bulk: mid-way paused job does NOT pause the batch and keeps its slot;
    // M4 shows paused separately from downloading; unknown-size 2160p skipped note;
    // unconfirmed job counted separately and never marked in downloaded history.
    {
      const nowSec = Math.floor(Date.now() / 1000);
      const resumableUntil = nowSec + 30 * 60;
      let next = 0;
      const jobs = new Map();
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") {
          return json(route, {
            tier: "supporter", expires_at: 4102444800, size_limit_bytes: 2_304_770_048,
            daily_limit: 300, downloads_left_today: 300,
            bulk: {parallel: 2, max_items: 100, start_gap_ms: 200},
          });
        }
        if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
        if (url.pathname === "/api/extract") {
          return json(route, {
            request_id: "r", source: "pornhub", title: "Bulk Video", duration: 600,
            formats: [
              {format_ref: "unk-2160-aaaaaaaaaaaaaaa", quality_label: "2160p", height: 2160, access: "supporter", has_video: true},
              {format_ref: "fit-1080-aaaaaaaaaaaaaaa", quality_label: "1080p", height: 1080, estimated_size_bytes: 900_000_000, size_kind: "exact", access: "supporter", has_video: true},
            ],
          });
        }
        if (url.pathname === "/api/download") {
          next += 1;
          const id = ("bulkjob" + next).padEnd(24, "b");
          jobs.set(id, {n: next, polls: 0});
          return json(route, {download_id: id, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
        }
        const m = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
        if (m) {
          const j = jobs.get(m[1]);
          j.polls += 1;
          if (j.n === 1) {
            // Job 1: drops mid-way (resumable), holds slot without pausing batch!
            return json(route, {download_id: m[1], state: "ready", mode: "prepared_temp_artifact", handoff: "stalled", bytes_sent: 500_000_000, total_bytes: 1_000_000_000, resumable_until: resumableUntil});
          }
          if (j.n === 2) {
            // Job 2: delivered cleanly
            return json(route, {download_id: m[1], state: "ready", mode: "prepared_temp_artifact", handoff: "delivered", bytes_sent: 900_000_000, total_bytes: 900_000_000});
          }
          // Job 3: expires (404) before delivered -> unconfirmed!
          return json(route, {error_kind: "invalid_download_ref", message: "Expired", transient: false}, 404);
        }
        if (url.pathname.startsWith("/d/")) {
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="b.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING});
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").waitFor({timeout: 5000});
      for (const id of ["#t1", "#t2", "#t4"]) await page.click(id + " img");
      await widget(page, "text=Download 3 videos").click();
      await page.waitForFunction(() => {
        const bulk = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk");
        return bulk && /1 saved, 1 unconfirmed/.test(bulk.textContent);
      }, null, {timeout: 15000}).then(() => check("bulk 2.12: shows '1 saved, 1 unconfirmed' and did not pause on mid-way drop", true), () => check("bulk 2.12: shows '1 saved, 1 unconfirmed' and did not pause on mid-way drop", false));
      const bulkLine = await widget(page, ".bulk > .line").textContent();
      check("M4: bulk summary shows paused separately with resume hint and omits 'downloading'", /1 paused · press Resume in your browser's downloads/.test(bulkLine) && !/downloading/.test(bulkLine), bulkLine);
      const bulkText = await widget(page, ".bulk").textContent();
      check("bulk 2.12: no false 'Allow multiple downloads' pause on mid-way drop", !/Allow multiple downloads/i.test(bulkText), bulkText);
      check("bulk 2.12: skipped unknown-size 2160p note shown on row", /2160p skipped: size unknown; pick it manually/.test(bulkText), bulkText);
      check("bulk 2.12: only the delivered video is recorded in downloaded history", await page.evaluate(() => Object.keys(window.__gmStore.history || {}).length === 1));
      check("bulk 2.12: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 21. H1: transient poll errors (> 5 in a row: 503 drain, 502, network error)
    // never mark a job unconfirmed or free its bulk slot; backs off and recovers.
    {
      let starts = 0;
      let j1Polls = 0;
      let startedSecondDuringErrors = false;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") {
          return json(route, {
            tier: "supporter", expires_at: 4102444800, size_limit_bytes: 2_304_770_048,
            daily_limit: 300, downloads_left_today: 300,
            bulk: {parallel: 1, max_items: 100, start_gap_ms: 200},
          });
        }
        if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") {
          starts += 1;
          if (starts === 2 && j1Polls <= 7) startedSecondDuringErrors = true;
          const id = ("trjob" + starts).padEnd(24, "t");
          return json(route, {download_id: id, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
        }
        const m = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
        if (m) {
          if (m[1].startsWith("trjob1")) {
            j1Polls += 1;
            if (j1Polls === 1) return json(route, {download_id: m[1], state: "ready", mode: "prepared_temp_artifact", handoff: "receiving", bytes_sent: 100_000_000, total_bytes: 1_000_000_000, resumable_until: Math.floor(Date.now() / 1000) + 1800});
            if (j1Polls === 2 || j1Polls === 5 || j1Polls === 7) return json(route, {error_kind: "server_busy", message: "Restarting", transient: true}, 503);
            if (j1Polls === 3 || j1Polls === 6) return json(route, {}, 502);
            if (j1Polls === 4) return route.abort("failed");
            return json(route, {download_id: m[1], state: "ready", mode: "prepared_temp_artifact", handoff: "delivered", bytes_sent: 1_000_000_000, total_bytes: 1_000_000_000});
          }
          return json(route, {download_id: m[1], state: "ready", mode: "prepared_temp_artifact", handoff: "delivered", bytes_sent: 500_000_000, total_bytes: 500_000_000});
        }
        if (url.pathname.startsWith("/d/")) {
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="t.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING});
      // Speed up sleep/backoff timers by 25x in this isolated test so 6 consecutive errors + 30s cap complete in ~4s
      await page.addInitScript(() => {
        const origSetTimeout = window.setTimeout;
        window.setTimeout = (fn, ms, ...args) => origSetTimeout(fn, typeof ms === "number" && ms >= 500 ? Math.max(40, Math.round(ms / 25)) : ms, ...args);
      });
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").waitFor({timeout: 5000});
      for (const id of ["#t1", "#t2"]) await page.click(id + " img");
      await widget(page, "text=Download 2 videos").click();
      await page.waitForFunction(() => {
        const node = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk h4");
        return node && /2 of 2/.test(node.textContent);
      }, null, {timeout: 20000}).then(() => check("H1: bulk survives 6 transient poll errors (503/502/network) and saves both", true), () => check("H1: bulk survives 6 transient poll errors (503/502/network) and saves both", false));
      const summary = await widget(page, ".bulk > .line").textContent();
      check("H1: job 1 kept its slot during transient errors and ended saved (never unconfirmed)", !startedSecondDuringErrors && /2 saved/.test(summary) && !/unconfirmed/.test(summary), {startedSecondDuringErrors, summary, j1Polls, starts});
      check("H1: both saved videos recorded in downloaded history", await page.evaluate(() => Object.keys(window.__gmStore.history || {}).length === 2));
      check("H1: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 22. M3: non-resumable paused job releases its bulk slot after 30 s and pumps the next waiting job.
    {
      let starts = 0;
      let j1Polls = 0;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") {
          return json(route, {
            tier: "free",
            bulk: {parallel: 1, max_items: 5, start_gap_ms: 200},
            downloads_left_today: 10,
          });
        }
        if (url.pathname === "/api/route") return json(route, {route: "/pornhub-downloader", source: "pornhub", mode: "validated"});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") {
          starts += 1;
          const id = ("m3job" + starts).padEnd(24, "m");
          return json(route, {download_id: id, state: "ready", mode: "direct_proxy_stream", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600});
        }
        const m = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
        if (m) {
          if (m[1].startsWith("m3job1")) {
            j1Polls += 1;
            // Free / non-resumable job drops mid-way without resumable_until
            return json(route, {download_id: m[1], state: "ready", mode: "direct_proxy_stream", handoff: "stalled", bytes_sent: 100_000_000, total_bytes: 400_000_000, resumable_until: null});
          }
          return json(route, {download_id: m[1], state: "ready", mode: "direct_proxy_stream", handoff: "delivered", bytes_sent: 400_000_000, total_bytes: 400_000_000});
        }
        if (url.pathname.startsWith("/d/")) {
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="m3.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING});
      await page.addInitScript(() => {
        window.__timeOffset = 0;
        const origNow = Date.now;
        Date.now = () => origNow() + window.__timeOffset;
      });
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").waitFor({timeout: 5000});
      for (const id of ["#t1", "#t2"]) await page.click(id + " img");
      await widget(page, "text=Download 2 videos").click();
      await page.waitForFunction(() => {
        const line = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk .job .line");
        return line && /Download stopped at 25%/.test(line.textContent);
      }, null, {timeout: 10000});
      // L3: text agrees with Start over button
      const stoppedLine = await widget(page, ".bulk .job .line").textContent();
      check("L3: non-resumable paused text says Press Start over below and button says Start over", /Press Start over below\./.test(stoppedLine) && await widget(page, ".bulk .job button", {hasText: "Start over"}).count() === 1, stoppedLine);
      check("M3: inside 30s grace, job 2 has not started yet", starts === 1, {starts});
      // Advance clock past 30s grace; next poll immediately triggers pump() and starts job 2!
      await page.evaluate(() => { window.__timeOffset += 31_000; });
      await page.waitForFunction(() => {
        const line = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk > .line");
        return line && /1 saved/.test(line.textContent);
      }, null, {timeout: 10000}).then(() => check("M3: after 30s grace expires, pump() starts the next waiting bulk job", starts === 2, {starts}), () => check("M3: after 30s grace expires, pump() starts the next waiting bulk job", false, {starts}));
      check("M3: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 2.13.0: the app for this device is mentioned once, quietly.
    const AGENTS = {
      android: "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
      windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      linux: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    };
    for (const [kind, userAgent] of Object.entries(AGENTS)) {
      const mobile = kind === "android" || kind === "iphone";
      const {context, page, errors} = await setup(browser, {userAgent, api: defaultApi(), hasTouch: mobile, viewport: mobile ? {width: 360, height: 740} : undefined});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=apphint");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await page.waitForTimeout(500);
      const hint = widget(page, ".app-hint");
      if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + "/hint-" + kind + ".png"});
      if (kind === "linux" || kind === "iphone") {
        check("2.13: no app line on " + kind, await hint.count() === 0);
      } else {
        const expected = kind === "android" ? ["NSFWDL for Android is also available.", "#android"] : ["NSFWDL for Windows (beta) is also available.", "#windows"];
        check("2.13: one app line on " + kind, await hint.count() === 1 && (await hint.textContent()).startsWith(expected[0]));
        const href = await hint.locator("a").getAttribute("href");
        check("2.13: app link on " + kind, href === "https://nsfwdl.com/apps?ref=userscript" + expected[1], href);
        await hint.locator("button", {hasText: "Hide"}).click();
        check("2.13: Hide removes the line on " + kind, await hint.count() === 0);
        await widget(page, ".panel .btn-icon").click();
        await widget(page, ".dock .btn-primary").click();
        await page.waitForTimeout(300);
        check("2.13: the line stays hidden on " + kind, await hint.count() === 0);
      }
      await widget(page, ".foot button", ).first().click();
      const links = await widget(page, '.panel a[href^="https://nsfwdl.com/apps?ref=userscript"]').count();
      check("2.13: Settings links both apps on " + kind, links === 2, links);
      if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + "/settings-" + kind + ".png"});
      check("2.13: no page errors on " + kind, errors.length === 0, errors);
      await context.close();
    }

    // 23. 2.14.0 B1 (resumeBulk restarts followHandoff + ?via=tap without immediate re-stall)
    {
      let tapSeen = false;
      let waitingPollsAfterTap = 0;
      const {handler} = bulkApi({status: {tier: "free", bulk: {parallel: 1, max_items: 5, start_gap_ms: 200}, downloads_left_today: 5}});
      const api = async (route, url, calls) => {
        if (url.pathname === "/api/download") {
          return json(route, {download_id: "b1job".padEnd(24, "x"), state: "ready", mode: "prepared_temp_artifact", download_url: "https://dl.nsfwdl.com/d/" + "b1job".padEnd(24, "x")});
        }
        if (/^\/api\/download\/[^/]+\/status$/.test(url.pathname)) {
          if (!tapSeen) return json(route, {state: "ready", handoff: "stalled", bytes_sent: 0});
          waitingPollsAfterTap += 1;
          if (waitingPollsAfterTap === 1) return json(route, {state: "ready", handoff: "waiting", bytes_sent: 0});
          return json(route, {state: "ready", handoff: "delivered", bytes_sent: 1000, total_bytes: 1000});
        }
        if (url.pathname.startsWith("/d/")) {
          if (url.searchParams.get("via") === "tap") tapSeen = true;
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="b1.mp4"'}, body: "x"});
        }
        return handler(route, url, calls);
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING});
      await page.addInitScript(() => {
        window.__timeOffset = 0;
        const origNow = Date.now;
        Date.now = () => origNow() + window.__timeOffset;
      });
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page").waitFor({timeout: 5000});
      await page.click("#t1 img");
      await widget(page, "text=Download 1 video").click();
      await widget(page, ".bulk button").filter({hasText: "Resume"}).waitFor({timeout: 8000});
      // Advance clock > 10 s so old followHandoff would immediately re-stall if not replaced
      await page.evaluate(() => { window.__timeOffset += 12000; });
      await widget(page, ".bulk button").filter({hasText: "Resume"}).click();
      await page.waitForFunction(() => {
        const b = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".bulk");
        return b && /1 saved/.test(b.textContent);
      }, null, {timeout: 12000}).then(() => check("2.14 B1: bulk Resume sends ?via=tap and completes without re-stalling", tapSeen && waitingPollsAfterTap >= 2, {tapSeen, waitingPollsAfterTap}), () => check("2.14 B1: bulk Resume sends ?via=tap and completes without re-stalling", false, {tapSeen, waitingPollsAfterTap}));
      check("2.14 B1: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 24. 2.14.0 B2 + P1: Direct host skips /api/route; 2 s progress polls update in-place
    // and keep Settings Supporter input value + focus intact; bulk <details> stays open.
    {
      let prepBytes = 20_000_000;
      const api = async (route, url) => {
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {download_id: DOWNLOAD_ID, state: "preparing", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${DOWNLOAD_ID}`});
        if (url.pathname === `/api/download/${DOWNLOAD_ID}/status`) {
          prepBytes += 25_000_000;
          return json(route, {download_id: DOWNLOAD_ID, state: "preparing", bytes_prepared: prepBytes, handoff: "waiting"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, calls, bodies, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=b2test");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      check("2.14 P1: direct host skips /api/route and sends expected_source", !calls.includes("/api/route") && bodies.some((b) => b.expected_source === "pornhub"), {calls, bodies});
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => /Preparing/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line")?.textContent || ""), null, {timeout: 6000});
      const firstLine = await widget(page, ".job .line").textContent();
      await page.evaluate(() => { window.__jobRowNode = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job"); });
      await page.waitForFunction((prev) => {
        const txt = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line")?.textContent || "";
        return /Preparing/.test(txt) && txt !== prev;
      }, firstLine, {timeout: 6000});
      const sameJobNode = await page.evaluate(() => document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job") === window.__jobRowNode);
      check("2.14 B2: progress poll updates job row in-place without rebuilding DOM", sameJobNode);
      await widget(page, "text=⚙ Settings").click();
      const choice = widget(page, ".setting select").first();
      await choice.selectOption("720");
      await choice.focus();
      await page.evaluate(() => { window.__select = document.querySelector("#nsfwdl-download-widget").shadowRoot.activeElement; });
      await page.waitForTimeout(2600); // spans at least one 2 s poll
      const survived = await page.evaluate(() => {
        const sr = document.querySelector("#nsfwdl-download-widget").shadowRoot;
        const node = sr.querySelector(".setting select");
        return {val: node ? node.value : "", focused: Boolean(node) && sr.activeElement === node && node === window.__select};
      });
      check("2.14 B2: Settings fields keep their value and focus during active download polls", survived.val === "720" && survived.focused, survived);
      check("2.14 B2: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 25. 2.14.0 B3 + B4 + B5: supporter_required CTA, expired_format_ref single retry, unconfirmed Save restarts followHandoff
    {
      let extractCount = 0;
      let downloadAttempts = 0;
      let unconfirmedTap = false;
      const api = async (route, url) => {
        if (url.pathname === "/api/extract") {
          extractCount += 1;
          return json(route, {
            request_id: "r" + extractCount,
            source: "pornhub",
            title: "Retry Clip",
            duration: 120,
            formats: [
              {format_ref: `ref-1080-v${extractCount}`.padEnd(24, "a"), quality_label: "1080p", height: 1080, estimated_size_bytes: 200_000_000, size_kind: "exact", access: "free", has_video: true},
              {format_ref: `ref-720-v${extractCount}`.padEnd(24, "a"), quality_label: "720p", height: 720, estimated_size_bytes: 100_000_000, size_kind: "exact", access: "free", has_video: true},
            ],
          });
        }
        if (url.pathname === "/api/download") {
          const body = JSON.parse(route.request().postData());
          downloadAttempts += 1;
          if (body.format_ref.startsWith("ref-1080")) {
            return json(route, {error_kind: "supporter_required", message: "720p max in your region.", transient: false}, 403);
          }
          if (body.format_ref.startsWith("ref-720-v1")) {
            return json(route, {error_kind: "expired_format_ref", message: "Format expired.", transient: false}, 400);
          }
          const id = "b5job".padEnd(24, "x");
          return json(route, {download_id: id, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`});
        }
        if (/^\/api\/download\/[^/]+\/status$/.test(url.pathname)) {
          return json(route, {state: "ready", handoff: unconfirmedTap ? "delivered" : "stalled", bytes_sent: 0});
        }
        if (url.pathname.startsWith("/d/")) {
          if (url.searchParams.get("via") === "tap") unconfirmedTap = true;
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="ok.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=b345");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      // B3: 1080p returns supporter_required -> Supporter options link with from=userscript-quality
      await widget(page, ".card").filter({hasText: "1080p"}).click();
      await widget(page, 'a[href*="from=userscript-quality"]').waitFor({timeout: 5000});
      check("2.14 B3: supporter_required shows Supporter options CTA (from=userscript-quality)", await widget(page, 'a[href*="from=userscript-quality"]').filter({hasText: "Supporter options"}).count() === 1);
      // B4: 720p v1 returns expired_format_ref -> auto-refreshes to v2 -> succeeds
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".job a").filter({hasText: "Save the file"}).waitFor({timeout: 8000});
      check("2.14 B4: single expired_format_ref auto-refreshes and starts v2", extractCount === 2 && downloadAttempts >= 3, {extractCount, downloadAttempts});
      // Keep fileUrl on job even after unconfirmed by forcing a ready-file unconfirmed? Wait: 404 clears fileUrl!
      check("2.14 B3-4: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 25b. 2.14.0 B5: unconfirmed (timeout with fileUrl kept) -> clicking Save the file restarts followHandoff -> Saved
    {
      let tapSeen = false;
      const api = async (route, url) => {
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") {
          const id = "b5keep".padEnd(24, "x");
          return json(route, {download_id: id, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`});
        }
        if (/^\/api\/download\/[^/]+\/status$/.test(url.pathname)) {
          return json(route, {state: "ready", handoff: tapSeen ? "delivered" : "stalled", bytes_sent: 0, total_bytes: 1000});
        }
        if (url.pathname.startsWith("/d/")) {
          if (url.searchParams.get("via") === "tap") tapSeen = true;
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="b5.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.addInitScript(() => {
        window.__timeOffset = 0;
        const origNow = Date.now;
        Date.now = () => origNow() + window.__timeOffset;
      });
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=b5only");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".job a").filter({hasText: "Save the file"}).waitFor({timeout: 8000});
      // Advance past HANDOFF_DEADLINE_MS so followHandoff stops as unconfirmed (keeping fileUrl)
      await page.evaluate(() => { window.__timeOffset += 11 * 60 * 1000; });
      await page.waitForFunction(() => /Download not confirmed/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line")?.textContent || ""), null, {timeout: 8000});
      await widget(page, ".job a").filter({hasText: "Save the file"}).click();
      await page.waitForFunction(() => /Saved/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line")?.textContent || ""), null, {timeout: 8000})
        .then(() => check("2.14 B5: Save the file on unconfirmed restarts polling and marks Saved", tapSeen), () => check("2.14 B5: Save the file on unconfirmed restarts polling and marks Saved", false));
      check("2.14 B5: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 26. 2.14.0 B6: checkSupporter awaits linkFromSite BEFORE /api/extract; removeSupporter clears cached Supporter formats
    {
      const TOKEN = "linked-first-aaaaaaaaaaaaaaaaaaaaaaaaaaaa";
      const EXPIRES = Math.floor(Date.now() / 1000) + 15 * 86400;
      const extractHeaders = [];
      const api = async (route, url) => {
        const hdr = route.request().headers()["x-nsfwdl-supporter"] || "";
        if (url.pathname === "/api/supporter/link") {
          await new Promise((r) => setTimeout(r, 150));
          return json(route, {tier: "supporter", expires_at: EXPIRES, session_token: TOKEN});
        }
        if (url.pathname === "/api/supporter/status") {
          return json(route, hdr === TOKEN ? {tier: "supporter", expires_at: EXPIRES} : {tier: "free"});
        }
        if (url.pathname === "/api/supporter/logout") return json(route, {tier: "free"});
        if (url.pathname === "/api/extract") {
          extractHeaders.push(hdr);
          if (hdr === TOKEN) {
            return json(route, {title: "Supporter Extract", formats: [
              {format_ref: "s-4k-aaaaaaaaaaaaaaaaaaa", quality_label: "2160p", height: 2160, access: "free", has_video: true},
            ]});
          }
          return json(route, EXTRACT);
        }
        return json(route, {});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=b6race");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      check("2.14 B6: /api/extract waited for linkFromSite and sent X-NSFWDL-Supporter", extractHeaders[0] === TOKEN, extractHeaders);
      check("2.14 B6: 4K unlocked on very first extract", await widget(page, ".card.locked").count() === 0);
      await widget(page, "text=⚙ Settings").click();
      await widget(page, "text=Remove from this browser").click();
      await widget(page, "text=Enter your key on nsfwdl.com").waitFor({timeout: 5000});
      await widget(page, "text=⚙ Settings").click();
      await widget(page, ".card.locked").waitFor({timeout: 5000});
      check("2.14 B6: returning after Remove reloads Free formats with lock restored", extractHeaders.length === 2 && extractHeaders[1] === "" && await widget(page, ".card.locked").count() === 1, extractHeaders);
      check("2.14 B6: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 27. 2.14.0 Cross-page resume: active job persisted on page A resumes on page B and drops 404 silently
    {
      let polls = 0;
      let fileFetched = false;
      const liveId = "crossjob1".padEnd(24, "c");
      const deadId = "deadjob404".padEnd(24, "d");
      const api = async (route, url) => {
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") {
          return json(route, {download_id: liveId, state: "preparing", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${liveId}`});
        }
        if (url.pathname === `/api/download/${liveId}/status`) {
          polls += 1;
          if (polls <= 3) return json(route, {download_id: liveId, state: "preparing", bytes_prepared: 40_000_000, handoff: "waiting"});
          return json(route, {download_id: liveId, state: "ready", bytes_prepared: 110_000_000, handoff: fileFetched ? "delivered" : "waiting"});
        }
        if (url.pathname === `/api/download/${deadId}/status`) {
          return json(route, {error_kind: "invalid_download_ref", message: "Expired"}, 404);
        }
        if (url.pathname === `/d/${liveId}`) {
          fileFetched = true;
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="cross.mp4"'}, body: "x"});
        }
        return route.fulfill({status: 404, body: ""});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=page-a");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => /Preparing/.test(document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line")?.textContent || ""), null, {timeout: 6000});
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      const sharedStore = await page.evaluate((deadId) => {
        const s = window.__gmStore;
        s.activeJobs.push({
          id: deadId,
          fileUrl: "https://dl.nsfwdl.com/d/" + deadId,
          siteId: "pornhub",
          url: "https://www.pornhub.com/view_video.php?viewkey=gone",
          title: "Dead Job",
          label: "720p",
          phase: "preparing",
          savedAt: Date.now() - 5000,
          heartbeatAt: 0,
          tabId: "dead-tab",
        });
        return s;
      }, deadId);
      check("2.14 cross-page: activeJobs saved on pagehide", Array.isArray(sharedStore.activeJobs) && sharedStore.activeJobs.length === 2);

      // Navigate to a different PornHub page (listing or another video) and inject with shared store
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=page-b");
      await inject(page, {store: sharedStore});
      await widget(page, ".dock .btn-primary").click();
      await page.waitForFunction(() => {
        const sr = document.querySelector("#nsfwdl-download-widget")?.shadowRoot;
        if (!sr) return false;
        return [...sr.querySelectorAll(".job .line")].some((n) => /Saved/.test(n.textContent));
      }, null, {timeout: 15000}).then(() => check("2.14 cross-page: restored job finishes as Saved on page B", true), () => check("2.14 cross-page: restored job finishes as Saved on page B", false));
      const finalStore = await page.evaluate(() => window.__gmStore);
      check("2.14 cross-page: finished and 404 jobs are removed from activeJobs", Array.isArray(finalStore.activeJobs) && finalStore.activeJobs.length === 0, finalStore.activeJobs);
      check("2.14 cross-page: 404 restored job was dropped silently (only 1 job row)", await widget(page, ".job").count() === 1);
      check("2.14 cross-page: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 28. Audit fixes: restored Try again, supporter expires_at:null, mid-transfer fair_use_notice,
    // bfcache pageshow savedCount dedupe, dynamic <a><img> marking, fast SPA listing update
    {
      const oldId = "restoredfail".padEnd(24, "r");
      const retryId = "retriedok".padEnd(24, "n");
      let downloadedRef = "";
      let fileFetched = false;
      const api = async (route, url, _calls, body) => {
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/supporter/link") return json(route, {tier: "free"});
        if (url.pathname === `/api/download/${oldId}/status`) {
          return json(route, {download_id: oldId, state: "failed", error_kind: "upstream_download_failed"});
        }
        if (url.pathname === "/api/download") {
          return json(route, {download_id: retryId, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${retryId}`});
        }
        if (url.pathname === `/api/download/${retryId}/status`) {
          return json(route, {download_id: retryId, state: "ready", handoff: fileFetched ? "delivered" : "waiting", total_bytes: 1000});
        }
        if (url.pathname === `/d/${retryId}`) {
          fileFetched = true;
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="r.mp4"'}, body: "x"});
        }
        return json(route, {});
      };
      const {context, page, bodies, errors} = await setup(browser, {
        api: async (route, url, calls) => api(route, url, calls),
      });
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=rtry");
      await inject(page, {
        store: {
          activeJobs: [{
            id: oldId, fileUrl: "https://dl.nsfwdl.com/d/" + oldId, siteId: "pornhub",
            url: "https://www.pornhub.com/view_video.php?viewkey=rtry", title: "Retry clip",
            label: "720p", height: 720, fps: 0, phase: "preparing", savedAt: Date.now() - 3000, heartbeatAt: 0, tabId: "old-tab",
          }],
        },
      });
      await widget(page, "button").filter({hasText: "Try again"}).waitFor({timeout: 8000});
      await widget(page, "button").filter({hasText: "Try again"}).click();
      await page.waitForFunction(() => /Saved/.test(document.querySelector("#nsfwdl-download-widget")?.shadowRoot?.querySelector(".job .line")?.textContent || ""), null, {timeout: 12000});
      downloadedRef = (bodies.find((b) => b.format_ref) || {}).format_ref || "";
      check("2.14 audit: restored Try again re-extracts same 720p quality and saves", downloadedRef.startsWith("ref-720-"));
      check("2.14 audit: restored Try again produces no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 29. linkFromSite with expires_at:null and no-op GM_setValue do not deadlock checkSupporter()
    {
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/link") return json(route, {tier: "supporter", session_token: "sess_noexp", expires_at: null});
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", expires_at: null, daily_limit: 300, size_limit_bytes: 2_147_483_648});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        return json(route, {});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=noexp");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor({timeout: 4000});
      check("2.14 audit: expires_at:null linkFromSite resolves without deadlock", await widget(page, ".card").count() === 4);
      check("2.14 audit: expires_at:null no page errors", errors.length === 0, errors);
      await context.close();
    }
    {
      const future = Math.floor(Date.now() / 1000) + 86400;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/link") return json(route, {tier: "supporter", session_token: "sess_noop", expires_at: future});
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", expires_at: future, daily_limit: 300, size_limit_bytes: 2_147_483_648});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        return json(route, {});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=noopset");
      await page.addScriptTag({content: GM_POLYFILL() + "\nwindow.GM_setValue = () => {};"});
      await page.addScriptTag({content: SCRIPT});
      await page.waitForTimeout(150);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor({timeout: 4000});
      check("2.14 audit: no-op GM_setValue linkFromSite resolves without deadlock and unlocks 4K", await widget(page, ".card.locked").count() === 0);
      check("2.14 audit: no-op GM_setValue no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 30. Mid-transfer fair_use_notice appears without losing Settings input focus; pageshow avoids double count
    {
      let polls = 0;
      const fuId = "fairusejob".padEnd(24, "f");
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", plan: "supporter", offers: CHECKOUT_OFFERS});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {download_id: fuId, state: "ready", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${fuId}`});
        if (url.pathname === `/api/download/${fuId}/status`) {
          polls += 1;
          if (polls === 1) return json(route, {download_id: fuId, state: "ready", handoff: "receiving", bytes_sent: 1000, total_bytes: 10000});
          if (polls <= 3) return json(route, {download_id: fuId, state: "ready", handoff: "receiving", bytes_sent: 5000, total_bytes: 10000, fair_use_notice: "Fair use cap active"});
          return json(route, {download_id: fuId, state: "ready", handoff: "delivered", bytes_sent: 10000, total_bytes: 10000, fair_use_notice: "Fair use cap active"});
        }
        if (url.pathname === `/d/${fuId}`) return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="fu.mp4"'}, body: "x"});
        return json(route, {});
      };
      const {context, page, errors} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=fucheck");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").first().waitFor();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => polls >= 1, null, {timeout: 6000}).catch(() => {});
      await widget(page, "text=⚙ Settings").click();
      const input = widget(page, ".setting select").first();
      await input.selectOption("720");
      await input.focus();
      await page.waitForFunction(() => /Saved/.test(document.querySelector("#nsfwdl-download-widget")?.shadowRoot?.querySelector(".dock")?.textContent || ""), null, {timeout: 12000});
      const stillFocusedAndVal = await page.evaluate(() => {
        const sr = document.querySelector("#nsfwdl-download-widget").shadowRoot;
        const node = sr.querySelector(".setting select");
        return Boolean(node) && node.value === "720" && sr.activeElement === node;
      });
      check("2.14 audit: Settings input stays focused across fairUseNotice + phase transitions", stillFocusedAndVal);
      await widget(page, "text=⚙ Settings").click();
      await widget(page, ".job-note").filter({hasText: "Fair use cap active"}).waitFor({timeout: 4000});
      check("2.14 audit: mid-transfer fair_use_notice is displayed in job row", await widget(page, ".job-note").filter({hasText: "Fair use cap active"}).count() === 1);
      await checkPassPanel(page, ".job .pass-offers", "plus", "userscript-plus");
      // Simulate bfcache pagehide -> pageshow when already finished: savedCount stays 1
      await page.evaluate((id) => {
        window.dispatchEvent(new Event("pagehide"));
        window.__gmStore.finishedActiveJobs = {[id]: Date.now()};
        window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true}));
      }, fuId);
      const countAfterBFCache = await page.evaluate(() => window.__gmStore.savedCount);
      check("2.14 audit: pageshow bfcache return does not double-count savedCount", countAfterBFCache === 1, countAfterBFCache);
      check("2.14 audit: fair-use & bfcache test no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 31. Dynamic <img> inside existing <a> gets marked; fast SPA listing -> video updates bulk dock
    {
      const dynamicHtml = '<!doctype html><html><body>' +
        [1, 2, 3, 4].map((n) => `<a id="d${n}" href="/view_video.php?viewkey=dyn${n}"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="320" height="180" alt=""></a>`).join("") +
        '<a id="lazy-a" href="/view_video.php?viewkey=laterimg"></a>' +
        "</body></html>";
      const {context, page, errors} = await setup(browser, {pageHtml: dynamicHtml, api: async (route) => json(route, {})});
      await page.goto("https://www.pornhub.com/video");
      await inject(page, {store: {history: {"pornhub:laterimg": 20400}}});
      check("2.14 audit: Select videos button appears on listing", await widget(page, "button").filter({hasText: "Select videos"}).count() === 1);
      await page.evaluate(() => {
        const img = document.createElement("img");
        img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
        img.width = 320;
        img.height = 180;
        document.getElementById("lazy-a").appendChild(img);
      });
      await page.waitForFunction(() => Boolean(document.querySelector("#lazy-a img[data-nsfwdl-saved]")), null, {timeout: 3000})
        .then(() => check("2.14 audit: dynamically appended <img> inside existing <a> is marked", true),
          () => check("2.14 audit: dynamically appended <img> inside existing <a> is marked", false));
      // Fast SPA navigation to single video clearing thumbnails immediately updates listing state
      await page.evaluate(() => {
        history.pushState({}, "", "/view_video.php?viewkey=spa1");
        for (const a of document.querySelectorAll("a[href]")) a.remove();
      });
      await page.waitForFunction(() => {
        const sr = document.querySelector("#nsfwdl-download-widget")?.shadowRoot;
        return sr && ![...sr.querySelectorAll("button")].some((b) => /Select videos/.test(b.textContent));
      }, null, {timeout: 2000})
        .then(() => check("2.14 audit: fast SPA navigation drops listing bulk button quickly", true),
          () => check("2.14 audit: fast SPA navigation drops listing bulk button quickly", false));
      check("2.14 audit: dynamic mark & SPA listing test no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 32. 2.15.0: two files ready at once. A second link followed before the
    // first one's headers arrive cancels it in the browser.
    {
      const ids = [1, 2].map((n) => ("turn" + n).padEnd(24, "t"));
      const fetchedAt = {};
      const answeredAt = {};
      const api = async (route, url) => {
        const polled = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
        if (polled) return json(route, {download_id: polled[1], state: "ready", handoff: answeredAt[polled[1]] ? "delivered" : "waiting", bytes_sent: 0});
        if (url.pathname.startsWith("/d/")) {
          const id = url.pathname.slice(3);
          fetchedAt[id] = Date.now();
          await new Promise((resolve) => setTimeout(resolve, 1500));
          answeredAt[id] = Date.now();
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": `attachment; filename="${id}.mp4"`}, body: "x"}).catch(() => {});
        }
        return json(route, {});
      };
      const {context, page, errors} = await setup(browser, {api});
      const files = [];
      page.on("download", (download) => files.push(download.suggestedFilename()));
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=turns");
      await inject(page, {store: {activeJobs: ids.map((id, n) => ({id, fileUrl: "https://dl.nsfwdl.com/d/" + id, siteId: "pornhub", url: "https://www.pornhub.com/view_video.php?viewkey=r" + n, title: "Ready " + n, phase: "preparing", handoffStarted: false, savedAt: Date.now(), heartbeatAt: 0, tabId: "old"}))}});
      for (let i = 0; i < 60 && files.length < 2; i += 1) await page.waitForTimeout(250);
      check("2.15: both files reach the browser when two are ready at once", files.length === 2, files);
      check("2.15: the second link waits for the first answer", Math.max(...Object.values(fetchedAt)) >= Math.min(...Object.values(answeredAt)), {fetchedAt, answeredAt});
      check("2.15: hand-off turns, no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 33. 2.15.0: files the browser held back are saved again one after another.
    {
      const at = [];
      const api = async (route, url) => {
        const polled = url.pathname.match(/^\/api\/download\/([^/]+)\/status$/);
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "free", downloads_left_today: 20, bulk: {parallel: 2, max_items: 5, start_gap_ms: 500}});
        if (polled) return json(route, {download_id: polled[1], state: "ready", handoff: at.some((x) => x.id === polled[1]) ? "receiving" : "stalled", bytes_sent: at.some((x) => x.id === polled[1]) ? 10 : 0, total_bytes: 100});
        if (url.pathname.startsWith("/d/")) {
          at.push({id: url.pathname.slice(3), t: Date.now()});
          return route.fulfill({status: 200, headers: {"Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="v.mp4"'}, body: "x"});
        }
        return json(route, {});
      };
      const held = [1, 2].map((n) => ({id: ("held" + n).padEnd(24, "h"), fileUrl: "https://dl.nsfwdl.com/d/" + ("held" + n).padEnd(24, "h"), bulk: true, bulkPaused: true, bulkPauseReason: "stalled", siteId: "pornhub", url: "https://www.pornhub.com/view_video.php?viewkey=h" + n, title: "Held " + n, phase: "stalled", handoffStarted: true, savedAt: Date.now(), heartbeatAt: 0, tabId: "old"}));
      const {context, page} = await setup(browser, {api});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=held");
      await inject(page, {store: {activeJobs: held}});
      await page.waitForTimeout(600);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "button").filter({hasText: /^Resume$/}).click();
      for (let i = 0; i < 40 && at.length < 2; i += 1) await page.waitForTimeout(200);
      check("2.15: Resume saves every held file, not all in one moment", at.length === 2 && at[1].t - at[0].t >= 1000, at);
      await context.close();
    }

    // 34. 2.15.0: leaving while a queued video's formats are being read.
    {
      const stats = {extracts: 0, starts: 0};
      const id = "readlater".padEnd(24, "r");
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "free", downloads_left_today: 20, bulk: {parallel: 1, max_items: 5, start_gap_ms: 500}});
        if (url.pathname === "/api/extract") {
          stats.extracts += 1;
          if (stats.extracts === 1) await new Promise((resolve) => setTimeout(resolve, 5000));
          return json(route, EXTRACT).catch(() => {});
        }
        if (url.pathname === "/api/download") { stats.starts += 1; return json(route, {download_id: id, state: "preparing", download_url: `https://dl.nsfwdl.com/d/${id}`}); }
        return json(route, {download_id: id, state: "preparing", handoff: "waiting"});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING});
      page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
      await page.goto("https://www.pornhub.com/video");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await page.locator("#t1").click();
      await widget(page, "text=Download 1 video").click();
      for (let i = 0; i < 20 && !stats.extracts; i += 1) await page.waitForTimeout(100);
      const kept = await page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); return window.__gmStore.activeJobs; });
      check("2.15: a video still reading its formats is kept as waiting", kept.length === 1 && kept[0].phase === "waiting" && stats.starts === 0, kept);
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=next");
      await inject(page, {store: {activeJobs: kept}});
      for (let i = 0; i < 40 && !stats.starts; i += 1) await page.waitForTimeout(150);
      await page.waitForTimeout(500);
      check("2.15: the next page starts it, once", stats.starts === 1 && stats.extracts === 2, stats);
      check("2.15: reading-formats restore, no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 35. 2.15.0: scripts of the video page can't press the script's buttons.
    {
      const {context, page, calls} = await setup(browser, {api: defaultApi(), pageHtml: LISTING_PAGE});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=abc123");
      await inject(page, {store: {settings: {quality: "720"}}});
      await page.mouse.move(150, 150);
      await page.waitForTimeout(200);
      await page.evaluate(() => {
        document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".dock .btn-primary").click();
        document.querySelector("#nsfwdl-thumb-button").shadowRoot.querySelector("button").click();
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "D", code: "KeyD", altKey: true, shiftKey: true, bubbles: true}));
      });
      await page.waitForTimeout(500);
      check("2.15: synthetic clicks and keys send nothing", calls.length === 0 && await widget(page, ".panel").isHidden(), calls);
      await page.keyboard.press("Alt+Shift+D");
      await page.waitForTimeout(500);
      check("2.15: the real shortcut still works", calls.includes("/api/extract"), calls);
      await context.close();
    }

    // 36. 2.15.0: two tabs pick up the same waiting video; only the owner starts it.
    {
      const stats = {starts: 0};
      const api = async (route, url) => {
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") { stats.starts += 1; return json(route, {download_id: DOWNLOAD_ID, state: "preparing", download_url: `https://dl.nsfwdl.com/d/${DOWNLOAD_ID}`}); }
        return json(route, {tier: "free", state: "preparing", handoff: "waiting"});
      };
      const entry = {id: "queue-closed-0000000000000001", phase: "waiting", bulk: false, label: "720p", height: 720, siteId: "pornhub", url: "https://www.pornhub.com/view_video.php?viewkey=q1", title: "Queued", queuedAt: Date.now(), savedAt: Date.now(), heartbeatAt: 0, tabId: "closed"};
      for (const other of [true, false]) {
        stats.starts = 0;
        const {context, page} = await setup(browser, {api});
        await page.goto("https://www.pornhub.com/view_video.php?viewkey=claim");
        await page.addScriptTag({content: GM_POLYFILL({activeJobs: [entry]})});
        await page.evaluate(([script, taken]) => {
          const node = document.createElement("script");
          node.textContent = script;
          document.head.append(node);
          // The other tab's claim lands just after this one's.
          if (taken) window.__gmStore.activeJobs = window.__gmStore.activeJobs.map((item) => ({...item, tabId: "other", heartbeatAt: Date.now()}));
        }, [SCRIPT, other]);
        await page.waitForTimeout(1500);
        check(other ? "2.15: a video another tab claimed is not started twice" : "2.15: an unclaimed waiting video starts", stats.starts === (other ? 0 : 1), stats);
        await context.close();
      }
    }

    // 37. 2.15.0: Supporter session across tabs: a late "expired" answer for
    // the old session leaves the new one, and a removed one stays removed.
    {
      const EXPIRES = Math.floor(Date.now() / 1000) + 15 * 86400;
      for (const removed of [false, true]) {
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        let asked = false;
        const api = async (route, url) => {
          const header = route.request().headers()["x-nsfwdl-supporter"] || "";
          if (url.pathname === "/api/supporter/status" && header === "old-token") {
            asked = true;
            await held;
            return removed ? json(route, {tier: "supporter", expires_at: EXPIRES}) : json(route, {error_kind: "supporter_session_expired", message: "Expired", transient: false}, 401);
          }
          if (url.pathname === "/api/supporter/status") return json(route, {tier: header === "new-token" ? "supporter" : "free", expires_at: EXPIRES});
          if (url.pathname === "/api/supporter/link") return json(route, {tier: "free"});
          if (url.pathname === "/api/extract") return json(route, EXTRACT);
          return json(route, {});
        };
        const {context, page, errors} = await setup(browser, {api});
        await page.goto("https://www.pornhub.com/view_video.php?viewkey=tabs");
        await inject(page, {store: {supporter: {token: "old-token", expiresAt: EXPIRES}}});
        await widget(page, ".dock .btn-primary").click();
        for (let i = 0; i < 20 && !asked; i += 1) await page.waitForTimeout(50);
        await page.evaluate(([gone, expiresAt]) => { window.__gmStore.supporter = gone ? null : {token: "new-token", expiresAt}; }, [removed, EXPIRES]);
        release();
        await widget(page, ".card").first().waitFor();
        const stored = await page.evaluate(() => window.__gmStore.supporter);
        if (removed) check("2.15: a session removed in another tab is not written back", !stored && await widget(page, ".card.locked").count() === 1, stored);
        else check("2.15: a late expiry keeps the newer session and unlocks with it", stored?.token === "new-token" && await widget(page, ".card.locked").count() === 0, stored);
        check("2.15: session race, no page errors", errors.length === 0, errors);
        await context.close();
      }
    }

    // 38. 2.15.0: nsfwdl.com/supporter connects the script once a pass is active there.
    {
      const EXPIRES = Math.floor(Date.now() / 1000) + 15 * 86400;
      const supporterPage = '<!doctype html><body><form id="activation-form"><input id="supporter-key" type="password"></form><button id="supporter-logout" hidden>Log out</button></body>';
      for (const off of [false, true]) {
        const links = [];
        const context = await browser.newContext();
        await context.route("**/*", (route) => {
          const request = route.request();
          const url = new URL(request.url());
          if (url.pathname === "/api/supporter/link") { links.push({body: request.postDataJSON(), headers: request.headers()}); return json(route, {tier: "supporter", expires_at: EXPIRES, session_token: "site-linked-token"}); }
          if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", expires_at: EXPIRES, maintenance: {at: 4102444800, seconds: 60}});
          return route.fulfill({contentType: "text/html", body: supporterPage});
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await page.goto("https://nsfwdl.com/supporter");
        await inject(page, {store: off ? {siteLink: false} : {}});
        await page.fill("#supporter-key", "NSFW-DLAB-CD12-EF34");
        await page.evaluate(() => {
          window.__keyReads = 0;
          Object.defineProperty(document.getElementById("supporter-key"), "value", {get() { window.__keyReads += 1; throw new Error("Script must not read the key"); }});
        });
        await page.waitForTimeout(2300);
        check("2.15: Supporter page: nothing is asked without an active pass, and no button is drawn", links.length === 0 && await page.locator("#nsfwdl-download-widget").count() === 0, links);
        await page.evaluate(() => { document.getElementById("supporter-logout").hidden = false; });
        await page.waitForTimeout(2600);
        const stored = await page.evaluate(() => window.__gmStore);
        if (off) check("2.15: Supporter page: stays off after Remove", links.length === 0 && !stored.supporter, links);
        else {
          check("2.15: Supporter page: an active pass gives the script its own session", links.length === 1 && links[0].body.client === "userscript" && stored.supporter?.token === "site-linked-token", {links, stored});
          check("2.15: Supporter page: says so, and the key is not stored", /active in your NSFWDL userscript/.test(await page.locator("form + p").textContent()) && !JSON.stringify(stored).includes("NSFW-DLAB"));
        }
        check("2.15: linking never accesses the activation key field", await page.evaluate(() => window.__keyReads) === 0);
        check("2.15: Supporter page, no page errors", errors.length === 0, errors);
        await context.close();
      }
    }

    // 39. 2.15.0: managers with GM.getValue / GM.setValue only (Greasemonkey 4,
    // Userscripts for Safari) keep the settings, the browser ID and the queue.
    {
      const ids = [];
      const serve = defaultApi();
      const {context, page, errors} = await setup(browser, {api: (route, url, calls) => {
        ids.push(route.request().headers()["x-nsfwdl-client"]);
        return serve(route, url, calls);
      }});
      const gm4 = (store) => GM_POLYFILL(store) + `
        delete window.GM_getValue; delete window.GM_setValue;
        window.GM = {xmlHttpRequest: window.GM_xmlhttpRequest,
          getValue: async (k, d) => (k in window.__gmStore ? window.__gmStore[k] : d),
          setValue: async (k, v) => { window.__gmStore[k] = v; }};`;
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=gm4");
      await page.addScriptTag({content: gm4({settings: {quality: "720", position: "left"}})});
      await page.addScriptTag({content: SCRIPT});
      await page.waitForTimeout(300);
      check("2.15: GM.* storage: saved settings are used", await page.evaluate(() => document.querySelector("#nsfwdl-download-widget").style.left === "16px"));
      await widget(page, ".dock .btn-primary").click();
      await page.waitForFunction(() => (window.__gmStore.activeJobs || []).length === 1, null, {timeout: 5000}).catch(() => {});
      const store = await page.evaluate(() => window.__gmStore);
      check("2.15: GM.* storage: one browser ID for every request, and kept", new Set(ids).size === 1 && ids[0] && store.client === ids[0], {n: new Set(ids).size, client: Boolean(store.client)});
      check("2.15: GM.* storage: a running download is kept", (store.activeJobs || []).length === 1);
      check("2.15: GM.* storage, no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 40. 2.15.0: a listing with 2,000 links: picking a video and a page that
    // keeps changing don't read all the links again.
    {
      const big = '<!doctype html><html><body><ul id="l">' + Array.from({length: 1000}, (_, i) =>
        `<li style="display:inline-block;width:250px;height:180px"><a href="/view_video.php?viewkey=n${i}"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="display:block;width:240px;height:135px" alt="N${i}"></a><a href="/view_video.php?viewkey=n${i}">Title ${i}</a></li>`).join("") + '</ul><div id="clock"></div></body></html>';
      const api = async (route) => json(route, {tier: "free", downloads_left_today: 20, bulk: {parallel: 1, max_items: 5, start_gap_ms: 500}});
      const {context, page, errors} = await setup(browser, {api, pageHtml: big});
      await page.goto("https://www.pornhub.com/video");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page (1000)").waitFor();
      await page.waitForTimeout(900);
      await page.evaluate(() => {
        window.__reads = 0;
        const read = Element.prototype.getAttribute;
        Element.prototype.getAttribute = function (name) { if (name === "href") window.__reads += 1; return read.call(this, name); };
      });
      await page.mouse.click(100, 60);
      await page.waitForTimeout(100);
      check("2.15: a pick reads its own link only (2,000 on the page)", await page.evaluate(() => window.__reads) <= 4 && await page.locator('[data-nsfwdl-pick="1"]').count() === 1, await page.evaluate(() => window.__reads));
      await page.evaluate(async () => {
        window.__reads = 0;
        for (let i = 0; i < 5; i += 1) { const b = document.createElement("b"); b.textContent = i; document.getElementById("clock").replaceChildren(b); await new Promise((r) => setTimeout(r, 200)); }
      });
      await page.waitForTimeout(800);
      check("2.15: a clock on the page triggers no new look at the links", await page.evaluate(() => window.__reads) <= 8, await page.evaluate(() => window.__reads));
      await page.evaluate(() => { const li = document.querySelector("li").cloneNode(true); for (const a of li.querySelectorAll("a")) { a.setAttribute("href", "/view_video.php?viewkey=fresh"); } li.querySelector("img").removeAttribute("data-nsfwdl-pick"); document.getElementById("l").append(li); });
      await widget(page, "text=Select all on this page (1001)").waitFor({timeout: 4000}).then(() => check("2.15: new thumbnails are still picked up", true), () => check("2.15: new thumbnails are still picked up", false));
      await page.evaluate(() => { document.querySelectorAll("li")[5].querySelector("img").style.display = "none"; window.scrollBy(0, 300); });
      await widget(page, "text=Select all on this page (1000)").waitFor({timeout: 4000}).then(() => check("2.15: a thumbnail hidden by the page is not selectable", true), () => check("2.15: a thumbnail hidden by the page is not selectable", false));
      check("2.15: big listing, no page errors", errors.length === 0, errors);
      await context.close();
    }
    // A new Plus key activated on the Supporter page replaces an older valid Standard session.
    for (const alreadyLinked of [false, true]) {
      const standardExpiry = Math.floor(Date.now() / 1000) + 15 * 86400;
      const plusExpiry = standardExpiry + 30 * 86400;
      let newPass = false;
      let links = 0;
      const context = await browser.newContext();
      await context.route("**/*", (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname === "/api/supporter/status") {
          const token = request.headers()["x-nsfwdl-supporter"];
          const plus = token === "new-plus-token" || (!token && newPass);
          return json(route, {tier: "supporter", plan: plus ? "plus" : "supporter", expires_at: plus ? plusExpiry : standardExpiry});
        }
        if (url.pathname === "/api/supporter/link") {
          links += 1;
          return json(route, {tier: "supporter", plan: "plus", expires_at: plusExpiry, session_token: "new-plus-token"});
        }
        return route.fulfill({contentType: "text/html", body: '<!doctype html><body><p id="supporter-status">Supporter active</p><p id="supporter-expiry">Standard expiry</p><form id="activation-form"><input id="supporter-key" type="password"></form><button id="supporter-logout">Log out</button></body>'});
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto("https://nsfwdl.com/supporter");
      await inject(page, {store: {supporter: {token: "old-standard-token", expiresAt: standardExpiry}}});
      await page.locator("form + p").waitFor();
      check("2.15: an already linked Standard pass needs no new session", links === 0);
      newPass = true;
      await page.evaluate(([linked, expiresAt]) => {
        if (linked) window.__gmStore.supporter = {token: "new-plus-token", expiresAt};
        document.getElementById("supporter-status").textContent = "Supporter Plus active";
        document.getElementById("supporter-expiry").textContent = "New Plus expiry";
      }, [alreadyLinked, plusExpiry]);
      await page.waitForFunction(() => window.__gmStore.supporter?.token === "new-plus-token");
      await page.waitForTimeout(2600);
      check(alreadyLinked ? "2.15: a Plus session already linked elsewhere is reused" : "2.15: claiming Plus replaces the old Standard script session once",
        links === (alreadyLinked ? 0 : 1) && await page.evaluate(() => window.__gmStore.supporter.expiresAt) === plusExpiry);
      check("2.15: switching passes has no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 41. First-party checkout offers in failed jobs, old API fallback and unsafe URLs.
    for (const [kind, reason, offers, plan, width] of [
      ["rate_limited_daily_downloads", "userscript-cap", CHECKOUT_OFFERS, "free", 360],
      ["file_too_large_free", "userscript-size", CHECKOUT_OFFERS, "free", 390],
      ["supporter_required", "userscript-quality", CHECKOUT_OFFERS, "free", 430],
      ["rate_limited_daily_downloads", "userscript-cap", undefined, "free", 360],
      ["rate_limited_daily_downloads", "userscript-cap", {...CHECKOUT_OFFERS,
        standard: [{...CHECKOUT_OFFERS.standard[0], url: "https://ko-fi.com.evil.example/s/std15"}, CHECKOUT_OFFERS.standard[1]],
        supporter_url: "https://nsfwdl.com.evil.example/supporter"}, "free", 390],
      ["file_too_large_supporter", "userscript-plus", CHECKOUT_OFFERS, "supporter", 430],
      ["file_too_large_supporter", "userscript-plus", undefined, "supporter", 390],
      ["file_too_large_supporter", "userscript-plus", CHECKOUT_OFFERS, "plus", 360],
      ["file_too_large_supporter", "userscript-plus", {...CHECKOUT_OFFERS, plus: []}, "supporter", 390],
    ]) {
      const plusOff = Array.isArray(offers?.plus) && offers.plus.length === 0;
      const legacyPlus = offers === undefined && plan === "supporter"
        ? {provider: "ko-fi", supporter_limit_bytes: 2_000_000_000, plus_limit_bytes: 3_000_000_000, pass_cents: 900, pass_days: 30}
        : undefined;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: plan === "free" ? "free" : "supporter", plan, plus: plusOff ? null : legacyPlus, offers});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {error_kind: kind, message: "Limit reached", transient: false}, 403);
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=checkout-offers");
      await inject(page, {store: plan === "free" ? undefined : SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".job .line.error").waitFor();
      if (offers === CHECKOUT_OFFERS && plan !== "plus") {
        await checkPassPanel(page, ".job .pass-offers", plan === "free" ? "standard" : "plus", reason);
        check(`${width}px: pass buttons stay inside the panel`, await widget(page, ".job .pass-offers").evaluate((panel) => {
          const box = panel.getBoundingClientRect();
          return Array.from(panel.querySelectorAll(".btn")).every((button) => {
            const rect = button.getBoundingClientRect();
            return rect.left >= box.left && rect.right <= box.right + 1 && rect.height >= 44;
          });
        }));
      } else {
        const hideAll = plan === "plus" || plusOff;
        const fallback = `https://nsfwdl.com/supporter?from=${reason}#passes`;
        check(`${reason}: ${hideAll ? (plusOff ? "plus switch off" : "already Plus") : "missing or unsafe offers"} hides checkout buttons`, await widget(page, '.job a[href*="ko-fi"]').count() === 0);
        check(`${reason}: ${hideAll ? "no" : "safe"} fallback claim link`, await widget(page, `.job a[href="${fallback}"]`).count() === (hideAll ? 0 : 1));
        check("no unsafe checkout links in panel", await widget(page, '.panel a[href*="evil.example"]').count() === 0);
      }
      check("checkout offers: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 42. Standard Supporter hitting an exact-size overPlanLimit format in pickSection gets Plus offers.
    {
      const bigExtract = {
        ...EXTRACT,
        formats: [
          {...EXTRACT.formats[0], height: 2160, quality_label: "2160p", estimated_size_bytes: 2_600_000_000, size_kind: "exact", access: "supporter"},
          {...EXTRACT.formats[1], estimated_size_bytes: 400_000_000, size_kind: "exact", access: "free"},
        ],
      };
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", plan: "standard", size_limit_bytes: 2_000_000_000, plus: {provider: "ko-fi", supporter_limit_bytes: 2_000_000_000, plus_limit_bytes: 3_000_000_000, pass_cents: 900, pass_days: 30}, offers: CHECKOUT_OFFERS});
        if (url.pathname === "/api/extract") return json(route, bigExtract);
        return json(route, {tier: "supporter"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=over-plan-plus");
      await inject(page, {store: SUPPORTER_STORE});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".pass-offers").waitFor();
      await checkPassPanel(page, ".pass-offers", "plus", "userscript-plus");
      check("overPlanLimit Plus offer: no page errors", errors.length === 0, errors);
      await context.close();
    }
    // 43. Locked cards route by refusal reason. Compare plans when the size
    // is unknown, estimated above Standard, or Plus is unavailable.
    for (const [width, plus] of [[360, PLUS_LIMITS], [390, PLUS_LIMITS], [430, null]]) {
      const formats = [
        [2160, 2_600_000_000, "exact", "file_size"],
        [1440, 2_600_000_000, "estimated", "quality"],
        [1080, 640_000_000, "exact", "hd_allowance"],
        [720, 640_000_000, "estimated", "file_size"],
        [480, null, "unknown", "quality"],
      ].map(([height, size, size_kind, limit_reason]) => ({format_ref: `ref-${height}`.padEnd(24, "a"), quality_label: height + "p", height, estimated_size_bytes: size, size_kind, limit_reason, access: "supporter", has_video: true}));
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "free", plus, offers: {...CHECKOUT_OFFERS, plus: plus ? CHECKOUT_OFFERS.plus : []}});
        if (url.pathname === "/api/extract") return json(route, {...EXTRACT, formats});
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=locked-plans");
      await page.evaluate(() => { window.__opened = []; window.open = (...args) => { window.__opened.push(args); }; });
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card.locked").first().waitFor();
      const cards = await widget(page, ".card.locked").evaluateAll((nodes) => nodes.map((node) => ({label: node.getAttribute("aria-label"), sub: node.querySelector(".s").textContent, fits: node.scrollWidth <= node.clientWidth + 1})));
      check(`${width}px: exact, estimated and unknown locked sizes are legible and accessible`, cards.length === 5 && cards.every((c) => c.fits && c.label.includes(c.sub.slice(3).replace(/^~/, "estimated "))) && cards[2].sub.includes("640 MB · Supporter") && cards[3].sub.includes("~640 MB · Supporter") && cards[4].sub.includes("Size unknown"), cards);
      check(`${width}px: Plus eligibility reflects current plan information`, plus ? cards[0].sub.includes("Plus required") && cards[1].sub.includes("Plus may be needed") : cards[0].sub.includes("check pass limits") && !cards.some((c) => c.sub.includes("Plus required")), cards);
      check("mixed locks have a generic comparison CTA", await widget(page, 'a[href="https://nsfwdl.com/supporter?from=userscript#passes"]').filter({hasText: "Compare passes"}).count() === 1);
      for (const card of await widget(page, ".card.locked").all()) await card.click();
      const opened = await page.evaluate(() => window.__opened);
      check(`${width}px: locked cards open only the correctly attributed NSFWDL page`, JSON.stringify(opened) === JSON.stringify(["size", "quality", "quality", "size", "quality"].map((reason) => [`https://nsfwdl.com/supporter?from=userscript-${reason}#passes`, "_blank", "noopener,noreferrer"])), opened);
      check("locked cards: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // A real bulk start refusal should offer Supporter only for an active
    // slot limit, and cancelling the queue should remove it.
    for (const kind of ["rate_limited_active_downloads", "server_busy"]) {
      const status = {tier: "free", bulk: {parallel: 1, max_items: 5, start_gap_ms: 300}, downloads_left_today: 5};
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, status);
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {error_kind: kind, message: "Waiting", transient: true, retry_after_seconds: 1}, kind === "server_busy" ? 503 : 429);
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/video?o=mr");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Select all on this page (6)").click();
      await widget(page, "text=Download 5 videos").click();
      await page.waitForFunction(() => window.__gmStore.activeJobs.some((job) => job.slotWaitSince > 0), null, {timeout: 5000});
      check(`${kind}: bulk shows one contextual Free slot CTA only after an active-slot refusal`, await widget(page, 'a[href="https://nsfwdl.com/supporter?from=userscript-active#passes"]').count() === (kind === "rate_limited_active_downloads" ? 1 : 0));
      await widget(page, "text=Cancel the rest").click();
      check(`${kind}: cancellation removes the slot offer`, await widget(page, 'a[href*="from=userscript-active"]').count() === 0);
      check(`${kind}: bulk wait has no page errors`, errors.length === 0, errors);
      await context.close();
    }

    // 44. Restored Free waits and terminal refusals share one compact action.
    // The old retry timestamp makes the next real mock refusal terminal.
    for (const paid of [false, true]) {
      const now = Date.now();
      const store = {...(paid ? SUPPORTER_STORE : {}), activeJobs: [1, 2].map((n) => ({
        id: `queue-slot-${n}`.padEnd(24, "x"), siteId: "pornhub", tabId: "old-tab", heartbeatAt: 0,
        savedAt: now, queuedAt: now, notBefore: now + 3500, attempts: 12, slotWaitSince: now - 31 * 60 * 1000,
        activeSlotWait: true, phase: "waiting", url: `https://www.pornhub.com/view_video.php?viewkey=wait${n}`,
        choice: {ref: `ref-wait-${n}`.padEnd(24, "a"), height: 720, label: "720p"}, title: `Waiting ${n}`, label: "720p",
      }))};
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: paid ? "supporter" : "free", offers: CHECKOUT_OFFERS});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {error_kind: "rate_limited_active_downloads", message: "Active limit reached", transient: true, retry_after_seconds: 1}, 429);
        return json(route, {tier: "free"});
      };
      const {context, page, calls, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=restore-slots");
      await inject(page, {store});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".job").first().waitFor();
      check("restored waits: one Free prompt, none for paid", await widget(page, '.active-slot-offer[data-slot-offer="waiting"] a').count() === (paid ? 0 : 1));
      await widget(page, ".job .line.error").nth(1).waitFor({timeout: 10000});
      check("both expired waits retry before failing", calls.filter((c) => c === "/api/download").length === 2);
      check("terminal slot refusals: one Free fallback, none for paid", await widget(page, '.active-slot-offer[data-slot-offer="failed"] a[href="https://nsfwdl.com/supporter?from=userscript-active#passes"]').count() === (paid ? 0 : 1) && await widget(page, '.job a[href*="from=userscript-active"]').count() === 0);
      check("terminal slot refusal preserves manual retry", await widget(page, '.job button').filter({hasText: "Try again"}).count() === 2);
      check("terminal slot refusal: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 45. A valid website pass cookie counts for purchase prompts even when
    // linking is opted out and the script has no session of its own.
    {
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "supporter", plan: "supporter", expires_at: 4102444800, offers: CHECKOUT_OFFERS});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {error_kind: "rate_limited_active_downloads", message: "Too many downloads are already running on this Supporter pass.", transient: true, retry_after_seconds: 30}, 429);
        return json(route, {tier: "free"});
      };
      const {context, page, calls, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=paid-cookie");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => (window.__gmStore.activeJobs || []).some((job) => job.slotWaitSince > 0), null, {timeout: 8000});
      await page.waitForTimeout(300);
      check("paid website cookie without linking: no slot offer", await widget(page, ".active-slot-offer").count() === 0);
      check("paid website cookie without linking: opt-out is respected", !calls.includes("/api/supporter/link"));
      check("paid website cookie without linking: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 45b. Every other offer follows the same rule, also when only the refusal
    // says there is a pass (status still Free, or never asked).
    for (const [kind, message, tier] of [
      ["rate_limited_daily_downloads", "You've used today's 300 downloads on this Supporter pass.", "free"],
      ["file_too_large_supporter", "This file exceeds your Supporter size limit.", "free"],
      ["rate_limited_active_downloads", "Too many downloads are already running on this Supporter pass.", "free"],
      ["rate_limited_daily_downloads", "You've used today's free downloads from this connection.", "supporter"],
    ]) {
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier, offers: CHECKOUT_OFFERS, plus: PLUS_LIMITS});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {error_kind: kind, message, category: kind.startsWith("file_") ? "size" : "rate_limit", transient: kind.includes("active"), retry_after_seconds: 30}, 429);
        return json(route, {tier});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=paid-refusal");
      await page.evaluate(() => { window.__opened = []; window.open = (...args) => { window.__opened.push(args); }; });
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card.locked").waitFor();
      if (tier === "supporter") {
        check("pass on the site: locked formats show no pass offer", await widget(page, ".pass-offers").count() === 0);
        await widget(page, ".card.locked").click();
        check("pass on the site: settings do not sell a key", await widget(page, "text=Get a key").count() === 0 && await widget(page, "text=Enter your key on nsfwdl.com").count() === 1);
        check("pass on the site: a locked format opens key settings, not the shop", await widget(page, "text=Preferred quality").count() > 0 && await page.evaluate(() => window.__opened.length) === 0);
        await widget(page, ".dock .btn-primary").click();
        await widget(page, ".dock .btn-primary").click();
      }
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".job").waitFor();
      await page.waitForFunction(() => { const text = document.querySelector("#nsfwdl-download-widget").shadowRoot.querySelector(".job .line")?.textContent || ""; return text && !/Starting/.test(text); }, null, {timeout: 8000});
      await page.waitForTimeout(300);
      check(`${kind} (${tier} status): a paid refusal shows no offer`, await widget(page, ".job .pass-offers, .job a[href*='/supporter'], .active-slot-offer").count() === 0, await widget(page, ".job").textContent());
      check(`${kind} (${tier} status): no page errors`, errors.length === 0, errors);
      await context.close();
    }

    // 45c. Bulk: no Free wording or offer for a pass known by the cookie.
    // 45d. A restored wait asks no status first; the refusal is enough.
    for (const restored of [false, true]) {
      const now = Date.now();
      const store = restored ? {siteLink: false, activeJobs: [{
        id: "queue-paid-1".padEnd(24, "x"), siteId: "pornhub", tabId: "old-tab", heartbeatAt: 0, savedAt: now, queuedAt: now,
        notBefore: now + 6000, attempts: 12, slotWaitSince: now - 31 * 60 * 1000, activeSlotWait: false, phase: "waiting",
        url: "https://www.pornhub.com/view_video.php?viewkey=wait1", choice: {ref: "ref-wait-1".padEnd(24, "a"), height: 720, label: "720p"}, title: "Waiting", label: "720p",
      }]} : {siteLink: false};
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return restored ? json(route, {error_kind: "server_busy", message: "Busy", transient: true}, 503)
          : json(route, {tier: "supporter", offers: CHECKOUT_OFFERS, bulk: {parallel: 3, max_items: 100, start_gap_ms: 300}, downloads_left_today: 250});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") return json(route, {error_kind: "rate_limited_active_downloads", message: "Too many downloads are already running on this Supporter pass.", transient: true, retry_after_seconds: 1}, 429);
        return json(route, {tier: "supporter"});
      };
      const {context, page, errors} = await setup(browser, {api, ...(restored ? {} : {pageHtml: BULK_LISTING}), viewport: {width: 390, height: 900}});
      await page.goto(restored ? "https://www.pornhub.com/view_video.php?viewkey=paid-restore" : "https://www.pornhub.com/video?o=mr");
      await inject(page, {store});
      await widget(page, ".dock .btn-primary").click();
      if (restored) await widget(page, ".job .line.error").first().waitFor({timeout: 15000});
      else await widget(page, "text=Select all on this page (6)").waitFor();
      await page.waitForTimeout(300);
      const copy = await widget(page, ".panel").textContent();
      check(restored ? "restored paid wait: no slot offer" : "bulk with a site pass: no Free wording or offer",
        restored ? await widget(page, ".active-slot-offer").count() === 0 : !/Free: |\$3/.test(copy) && await widget(page, ".pass-offers").count() === 0, copy);
      check("site pass, no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 45e. A refusal read from the download's status names no tier: ask first,
    // and offer nothing when the answer is a pass or does not come.
    for (const answer of ["free", "supporter", "none"]) {
      let started = false;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") {
          if (!started) return json(route, {tier: "free", offers: CHECKOUT_OFFERS});
          return answer === "none" ? json(route, {error_kind: "server_busy", message: "Busy", transient: true}, 503) : json(route, {tier: answer, offers: CHECKOUT_OFFERS});
        }
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") { started = true; return json(route, {download_id: DOWNLOAD_ID, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${DOWNLOAD_ID}`, expires_in: 3600}); }
        if (url.pathname.endsWith("/status")) return json(route, {download_id: DOWNLOAD_ID, state: "failed", error_kind: "rate_limited_active_downloads", handoff: "waiting"});
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=paid-polled");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => (window.__gmStore.activeJobs || []).some((job) => job.slotWaitSince > 0), null, {timeout: 15000});
      await page.waitForTimeout(300);
      check(`polled slot refusal, tier answer ${answer}: offer only for Free`, await widget(page, ".active-slot-offer").count() === (answer === "free" ? 1 : 0));
      check(`polled slot refusal, tier answer ${answer}: no page errors`, errors.length === 0, errors);
      await context.close();
    }

    // 45g. While the tier is being asked, the job already waits: nothing can
    // save it and start it again. Two refusals together both count.
    {
      let next = 0;
      let release;
      const held = new Promise((resolve) => { release = resolve; });
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") { if (next) await held; return json(route, {tier: "free", offers: CHECKOUT_OFFERS}); }
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") { next += 1; const id = ("twin" + next).padEnd(24, "x"); return json(route, {download_id: id, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${id}`, expires_in: 3600}); }
        if (url.pathname.endsWith("/status")) return json(route, {download_id: url.pathname.split("/")[3], state: "failed", error_kind: "rate_limited_active_downloads", handoff: "waiting"});
        return json(route, {tier: "free"});
      };
      const {context, page, calls, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=paid-twins");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".card").filter({hasText: "240p"}).click();
      await page.waitForFunction(() => (window.__gmStore.activeJobs || []).filter((job) => job.slotWaitSince > 0).length === 2, null, {timeout: 15000});
      check("tier being asked: both jobs wait, no save link, no offer yet", await widget(page, '.job a[href*="/d/"]').count() === 0 && await widget(page, ".active-slot-offer").count() === 0);
      release();
      await widget(page, ".active-slot-offer").waitFor({timeout: 5000}).catch(() => {});
      check("two refusals together: Free still gets one offer", await widget(page, ".active-slot-offer").count() === 1);
      check("two refusals together: one status request, no extra start", calls.filter((c) => c === "/api/supporter/status").length === 2 && calls.filter((c) => c === "/api/download").length === 2, calls);
      check("two refusals together: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 45h. A pass seen on returning to the tab updates open Settings and the
    // open bulk panel.
    for (const view of ["settings", "bulk"]) {
      let tier = "free";
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier, offers: CHECKOUT_OFFERS, bulk: tier === "free" ? {parallel: 1, max_items: 3, start_gap_ms: 300} : {parallel: 3, max_items: 100, start_gap_ms: 300}, downloads_left_today: tier === "free" ? 5 : 250});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        return json(route, {tier});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: view === "bulk" ? BULK_LISTING : undefined, viewport: {width: 390, height: 900}});
      await page.goto(view === "bulk" ? "https://www.pornhub.com/video?o=mr" : "https://www.pornhub.com/view_video.php?viewkey=paid-settings");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      if (view === "bulk") { await widget(page, "text=Select all on this page (6)").click(); await widget(page, "text=Download 3 videos").waitFor(); }
      else { await widget(page, "text=Open key settings").click(); await widget(page, "text=Get a key").waitFor(); }
      tier = "supporter";
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForTimeout(800);
      const copy = await widget(page, ".panel").textContent();
      check(`${view}: a pass bought meanwhile ends the offer and Free limits`, view === "bulk" ? copy.includes("Download 6 videos") && !copy.includes("Free: ") : !copy.includes("Get a key"), copy);
      check(`${view}: no page errors`, errors.length === 0, errors);
      await context.close();
    }

    // 45i. A late Free answer does not undo a newer Supporter one in bulk, and
    // the first answer after a failed one updates an open panel.
    {
      let asked = 0;
      let release;
      const held = new Promise((resolve) => { release = resolve; });
      const free = {tier: "free", offers: CHECKOUT_OFFERS, bulk: {parallel: 1, max_items: 3, start_gap_ms: 300}, downloads_left_today: 5};
      const paid = {tier: "supporter", offers: CHECKOUT_OFFERS, bulk: {parallel: 3, max_items: 100, start_gap_ms: 300}, downloads_left_today: 250};
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") { asked += 1; if (asked === 1) { await held; return json(route, free); } return json(route, paid); }
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, pageHtml: BULK_LISTING, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/video?o=paid-late");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await page.waitForTimeout(300);
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForTimeout(500);
      release();
      await widget(page, "text=Select all on this page (6)").click();
      await page.waitForTimeout(500);
      const copy = await widget(page, ".panel").textContent();
      check("late Free answer: bulk keeps the Supporter limits", copy.includes("Download 6 videos") && !copy.includes("Free: "), copy);
      check("late Free answer: no request loop", asked <= 4, asked);
      check("late Free answer: no page errors", errors.length === 0, errors);
      await context.close();
    }
    {
      let up = false;
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return up ? json(route, {tier: "supporter", offers: CHECKOUT_OFFERS}) : json(route, {error_kind: "server_busy", message: "Busy", transient: true}, 503);
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") { up = true; return json(route, {download_id: DOWNLOAD_ID, state: "queued", mode: "prepared_temp_artifact", download_url: `https://dl.nsfwdl.com/d/${DOWNLOAD_ID}`, expires_in: 3600}); }
        if (url.pathname.endsWith("/status")) return json(route, {download_id: DOWNLOAD_ID, state: "failed", error_kind: "rate_limited_active_downloads", handoff: "waiting"});
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=paid-after-503");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, "text=Compare passes").first().waitFor();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await page.waitForFunction(() => (window.__gmStore.activeJobs || []).some((job) => job.slotWaitSince > 0), null, {timeout: 15000});
      await page.waitForTimeout(500);
      check("Supporter known after a failed status: the open panel drops the offers", await widget(page, "text=Compare passes").count() === 0 && await widget(page, ".active-slot-offer").count() === 0);
      check("Supporter known after a failed status: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 45f. The pass ended after the last status: once the server says Free,
    // the daily-limit row gets its offer back.
    {
      let tier = "supporter";
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier, offers: CHECKOUT_OFFERS});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        if (url.pathname === "/api/download") { tier = "free"; return json(route, {error_kind: "rate_limited_daily_downloads", message: "You've used today's free downloads from this connection.", category: "rate_limit", transient: false}, 429); }
        return json(route, {tier});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=paid-expired");
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card").filter({hasText: "720p"}).click();
      await widget(page, ".job .line.error").waitFor();
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await widget(page, ".job .pass-offers").waitFor({timeout: 5000}).catch(() => {});
      check("expired site pass: the daily limit offers passes again", await widget(page, ".job .pass-offers").count() === 1);
      check("expired site pass: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 46. Ending the last Plus sale updates cached cards, although the paired
    // offers stay the same.
    {
      let plus = PLUS_LIMITS;
      const locked = {...EXTRACT.formats[3], size_kind: "exact", estimated_size_bytes: 2_600_000_000, limit_reason: "file_size"};
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "free", plus, offers: {...CHECKOUT_OFFERS, plus: []}});
        if (url.pathname === "/api/extract") return json(route, {...EXTRACT, formats: [locked]});
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=stale-plus");
      await page.evaluate(() => { const original = Date.now.bind(Date); window.__clockOffset = 0; Date.now = () => original() + window.__clockOffset; });
      await inject(page, {store: {siteLink: false}});
      await widget(page, ".dock .btn-primary").click();
      const card = widget(page, ".card.locked .s");
      await card.waitFor();
      check("Plus on sale: the large file asks for Plus", (await card.textContent()).includes("Plus required"));
      await widget(page, ".dock .btn-primary").click();
      plus = null;
      await page.evaluate(() => { window.__clockOffset = 31000; });
      await widget(page, ".dock .btn-primary").click();
      await page.waitForTimeout(700);
      const after = await widget(page, ".panel").textContent();
      check("Plus sale ended: the open panel stops offering Plus", !/Plus required/.test(after) && /check pass limits/.test(after), after);
      check("Plus sale ended: no page errors", errors.length === 0, errors);
      await context.close();
    }

    // 47. When the pass page has no Ko-fi buttons, the panel promises no
    // Ko-fi price and still links to the page.
    {
      const api = async (route, url) => {
        if (url.pathname === "/api/supporter/status") return json(route, {tier: "free", plus: PLUS_LIMITS, offers: CHECKOUT_OFFERS, kofi_checkout_on_page: false});
        if (url.pathname === "/api/extract") return json(route, EXTRACT);
        return json(route, {tier: "free"});
      };
      const {context, page, errors} = await setup(browser, {api, viewport: {width: 390, height: 900}});
      await page.goto("https://www.pornhub.com/view_video.php?viewkey=no-kofi");
      await inject(page);
      await widget(page, ".dock .btn-primary").click();
      await widget(page, ".card.locked").first().waitFor();
      const copy = await widget(page, ".panel").textContent();
      check("no Ko-fi on the pass page: no Ko-fi price in the panel", !/\$\d+ \/ \d+ days/.test(copy), copy);
      check("no Ko-fi on the pass page: the first-party link stays", await widget(page, '.panel a[href^="https://nsfwdl.com/supporter?from=userscript"]').count() > 0);
      check("no Ko-fi on the pass page: no page errors", errors.length === 0, errors);
      await context.close();
    }
  } finally {
    await browser.close();
  }
  check("2.14.1: every file link asks for the 204 hand-off (handoff=userscript)", markedFileLinks.length > 0 && markedFileLinks.every(Boolean), markedFileLinks.filter((m) => !m).length);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((error) => { console.error(error); process.exit(1); });
