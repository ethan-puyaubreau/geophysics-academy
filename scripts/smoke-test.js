#!/usr/bin/env node
/* Earth Mechanics Academy: browser smoke test (Playwright, Chromium).
 *
 * Serves the site locally, opens every route in light and dark mode at
 * 1280 px and 390 px, and checks the behaviours of docs/SPEC.md (§ 1, § 3, § 4.1, § 4.2).
 *
 *   node scripts/smoke-test.js                 serve the repository root
 *   node scripts/smoke-test.js --root _site    serve a built site (scripts/build-pages.sh)
 *   node scripts/smoke-test.js --quick         one sweep (light, 1280 px) instead of four
 *   node scripts/smoke-test.js --json          machine-readable report
 *   PORT=8812 node scripts/smoke-test.js       fixed port (default: first free port in 8800-8899)
 *   node scripts/smoke-test.js --base http://127.0.0.1:8951   test an external server (e.g. python3 -m http.server),
 *                                              which serves index.html as is, without the doctype wrapper
 *
 * Setup: npm install && npx playwright install chromium
 * Exit code: 0 if every check passes, 1 if one fails, 2 if Playwright is missing.
 */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

let chromium;
try { ({chromium} = require("playwright")); }
catch (e) { console.error("Playwright is not installed. Run: npm install && npx playwright install chromium"); process.exit(2); }

const argv = process.argv.slice(2);
const opt = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const ROOT = path.resolve(opt("--root") || path.join(__dirname, ".."));
const QUICK = argv.includes("--quick"), JSON_OUT = argv.includes("--json");
const EXT_BASE = (opt("--base") || "").replace(/\/+$/, "");
const BLANK = EXT_BASE ? "/app.js" : "/__blank";   // any same-origin page to set localStorage before boot
const SITE = "Earth Mechanics Academy";

/* ------------------------------------------------------------------ server */
const MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8"};
/* index.html is authored without <!doctype>; wrap it the way scripts/build-pages.sh does. */
function wrapIndex(src){
  if (/^\s*<!doctype/i.test(src)) return src;
  const lines = src.split("\n"), k = lines.findIndex(l => /^<header/.test(l));
  if (k < 0) return "<!doctype html>\n" + src;
  const vp = /name="viewport"/.test(src) ? [] : ['<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'];
  return ['<!doctype html>', '<html lang="en">', '<head>', ...vp,
    ...lines.slice(0, k), '</head>', '<body>', ...lines.slice(k), '</body>', '</html>'].join("\n");
}
function serve(){
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/__blank") { res.writeHead(200, {"content-type": "text/html; charset=utf-8"}); return res.end("<!doctype html><title>blank</title>"); }
    if (p === "/") p = "/index.html";
    const f = path.join(ROOT, path.normalize(p).replace(/^([/\\])+/, ""));
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (err, buf) => {
      if (err) { res.writeHead(404, {"content-type": "text/plain"}); return res.end("not found"); }
      const ext = path.extname(f);
      if (p === "/index.html") buf = Buffer.from(wrapIndex(buf.toString("utf8")));
      res.writeHead(200, {"content-type": MIME[ext] || "application/octet-stream", "cache-control": "no-store"});
      res.end(buf);
    });
  });
  const ports = process.env.PORT ? [Number(process.env.PORT)] : Array.from({length: 100}, (_, i) => 8800 + i);
  return new Promise((resolve, reject) => {
    const tryNext = () => {
      const port = ports.shift();
      if (port == null) return reject(new Error("no free port in 8800-8899"));
      srv.once("error", tryNext);
      srv.listen(port, "127.0.0.1", () => { srv.removeAllListeners("error"); resolve({srv, port}); });
    };
    tryNext();
  });
}

/* ------------------------------------------------------------------ report */
const results = [];
function record(name, ok, detail){ results.push({name, ok: !!ok, detail: detail || ""}); if (!JSON_OUT) console.log((ok ? "  pass  " : "  FAIL  ") + name + (detail && !ok ? "\n        " + String(detail).split("\n").slice(0, 12).join("\n        ") : "")); }
const notes = [];
function note(s){ notes.push(s); if (!JSON_OUT) console.log("  note  " + s); }

/* Console and page errors. Failures to fetch third-party assets (fonts, CDN)
 * are reported as notes: they depend on the network, not on our code. */
function watch(page, base){
  const errs = [], ext = [];
  page.on("pageerror", e => errs.push("pageerror: " + (e.stack || e.message).split("\n")[0]));
  page.on("console", m => {
    if (m.type() !== "error") return;
    const url = (m.location() && m.location().url) || "";
    if (/Failed to load resource/i.test(m.text()) && url && !url.startsWith(base)) ext.push(url);
    else errs.push("console.error: " + m.text().slice(0, 300) + (url ? " (" + url.replace(base, "") + ")" : ""));
  });
  page.on("requestfailed", r => { if (!r.url().startsWith(base)) ext.push(r.url()); });
  return {errs, ext, take(){ const e = errs.splice(0); return e; }};
}
let loads = 0;
async function boot(page, base, hash = "#home"){
  await page.goto(base + "/?load=" + (++loads) + hash, {waitUntil: "load"});         // the query forces a real reload
  await page.waitForFunction(() => window.EMA && document.querySelector("#view h1"), null, {timeout: 15000});
}
const go = (page, hash) => page.evaluate(h => new Promise(res => {
  if (location.hash === h) return res();
  window.addEventListener("hashchange", () => requestAnimationFrame(() => setTimeout(res, 20)), {once: true});
  location.hash = h;
}), hash);

/* ------------------------------------------------------------------ sweeps */
const SPEC_OVERFLOW = ["#home", "#les-stress", "#les-tsunami", "#practice-defm", "#drill", "#progress", "#formulas"];
async function sweep(browser, base, {dark, width}){
  const label = (dark ? "dark" : "light") + " " + width + " px";
  const ctx = await browser.newContext({viewport: {width, height: width < 600 ? 844 : 900}, isMobile: width < 600, hasTouch: width < 600,
    colorScheme: dark ? "dark" : "light", deviceScaleFactor: 1});
  const page = await ctx.newPage(), w = watch(page, base);
  await boot(page, base);
  const routes = await page.evaluate(() => {
    const C = window.COURSE, r = ["#home"];
    C.modules.forEach(m => { r.push("#mod-" + m.id); m.lessons.forEach(l => r.push("#les-" + l.id)); r.push("#practice-" + m.id); });
    return r.concat(["#practice-mixed", "#practice-due", "#drill", "#progress", "#formulas", "#nope-not-a-route"]);
  });
  const katexLoaded = await page.evaluate(() => !!window.katex);
  if (!katexLoaded) note(label + ": KaTeX did not load (offline?); math falls back to code text");
  const bad = {errors: [], empty: [], title: [], focus: [], katex: [], overflow: [], widget: []};
  let prevTitle = await page.title();
  for (const r of routes) {
    if (r !== "#home") await go(page, r); else { await go(page, "#drill"); await go(page, "#home"); }
    const s = await page.evaluate(() => {
      const v = document.getElementById("view"), a = document.activeElement;
      const wd = [...v.querySelectorAll(".widget")].filter(x => /failed to load/i.test(x.textContent)).length;
      return {title: document.title, h1: !!v.querySelector("h1"), text: v.textContent.trim().length, focusH1: !!(a && a.tagName === "H1" && v.contains(a)),
        katexErr: v.querySelectorAll(".katex-error").length, katexErrText: [...v.querySelectorAll(".katex-error")].slice(0, 2).map(x => x.getAttribute("title") || x.textContent).join(" | "),
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth, wd,
        culprit: (() => { const W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth <= W + 1) return "";
          const e = [...v.querySelectorAll("*")].reverse().find(x => x.getBoundingClientRect().right > W + 1 && x.getClientRects().length);
          return e ? e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : "") : ""; })()};
    });
    const e = w.take(); if (e.length) bad.errors.push(r + ": " + e.join(" ; "));
    if (!s.h1 || s.text < 20) bad.empty.push(r);
    if (!s.title.endsWith(" · " + SITE) || (s.title === prevTitle && r !== "#home")) bad.title.push(r + " → " + s.title);
    if (!s.focusH1) bad.focus.push(r);
    if (s.katexErr) bad.katex.push(r + " (" + s.katexErr + "): " + s.katexErrText.slice(0, 160));
    if (s.over > 1) bad.overflow.push(r + " (+" + s.over + " px" + (s.culprit ? ", " + s.culprit : "") + ")");
    if (s.wd) bad.widget.push(r);
    prevTitle = s.title;
  }
  record(`[${label}] ${routes.length} routes: no console error or page error`, !bad.errors.length, bad.errors.join("\n"));
  record(`[${label}] every route renders a heading and content`, !bad.empty.length, bad.empty.join(", "));
  record(`[${label}] document.title changes per route ("<title> · ${SITE}")`, !bad.title.length, bad.title.join("\n"));
  record(`[${label}] focus moves to the page h1 after each route change`, !bad.focus.length, bad.focus.join(", "));
  if (katexLoaded) record(`[${label}] KaTeX renders without .katex-error`, !bad.katex.length, bad.katex.join("\n"));
  record(`[${label}] widgets mount without failure`, !bad.widget.length, bad.widget.join(", "));
  if (width < 600) {
    const spec = bad.overflow.filter(x => SPEC_OVERFLOW.some(r => x.startsWith(r + " ")));
    record(`[${label}] no horizontal overflow on the § 4.2 routes`, !spec.length, spec.join(", "));
    record(`[${label}] no horizontal overflow on any route (O17)`, !bad.overflow.length, bad.overflow.join(", "));
  }
  const nf = await (async () => { await go(page, "#nope"); return page.evaluate(() => { const n = document.querySelector("#view .notfound"); return !!n && /Page not found/.test(n.textContent); }); })();
  record(`[${label}] unknown route #nope shows "Page not found"`, nf);
  if (dark) {
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const m = bg.match(/\d+(\.\d+)?/g) || [255, 255, 255], lum = (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
    record(`[${label}] dark colour scheme gives a dark page background`, lum < 0.35, "body background " + bg);
  }
  if (w.ext.length) note(label + ": " + new Set(w.ext).size + " third-party request(s) failed: " + [...new Set(w.ext)].slice(0, 3).join(", "));
  await ctx.close();
}

/* ------------------------------------------------------------------ targeted checks */
async function engineChecks(browser, base){
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await ctx.newPage(), w = watch(page, base);
  await boot(page, base);

  // § 3.3 input table on window.EMA.parseNum
  const table = await page.evaluate(() => {
    const P = {}; window.COURSE.modules.forEach(m => (m.problems || []).forEach(p => { P[p.id] = p; }));
    const d17 = P.d17 || {unit: "×10⁶ m³", scale: 6};
    const rows = [["264,6", 264.6, null], ["-0,45", -0.45, null], ["−0.45", -0.45, null], ["2.646×10²", 264.6, null], ["2.646 x 10^2", 264.6, null],
      ["5.6e-8", 5.6e-8, null], ["5.6·10⁻⁸", 5.6e-8, null], ["1.81e7 m³", 1.81e7, d17], ["1,234.5", 1234.5, null], ["1,2,3", null, null],
      ["264.6", 264.6, null], ["2.646 × 10²", 264.6, null], ["5,540", null, null], ["5,540 kg/m³", null, P.f9 || null], ["12,5", 12.5, null],
      ["0.1/yr", 0.1, P.i14 || {unit: "1/yr"}], ["2.1/yr", 2.1, P.i14 || {unit: "1/yr"}], ["0.38 1/yr", 0.38, P.i14 || {unit: "1/yr"}],
      ["3.2 µW/m³", 3.2, {unit: "μW/m³"}]];
    return rows.map(([s, want, p]) => { let got; try { got = window.EMA.parseNum(s, p); } catch (e) { got = "throws " + e.message; }
      const ok = want === null ? got === null : typeof got === "number" && Math.abs(got - want) <= 1e-9 * Math.abs(want);
      return {s, want, got, ok}; });
  });
  const fails = table.filter(r => !r.ok);
  record("§ 3.3 input table: " + (table.length - fails.length) + "/" + table.length + " rows parse as specified", !fails.length,
    fails.map(r => JSON.stringify(r.s) + " → " + r.got + " (want " + r.want + ")").join("\n"));

  // § 3.5 scale: every problem with a scale accepts the displayed number and the full value
  // (d17, d23, w10 and t9 at least).
  const scale = await page.evaluate(() => {
    const P = window.COURSE.modules.flatMap(m => m.problems || []).filter(p => p.type === "num" && Number.isInteger(p.scale) && p.scale !== 0);
    const out = [];
    for (const p of P) for (const s of [String(p.ans), (p.ans * Math.pow(10, p.scale)).toPrecision(4)]) {
      const v = window.EMA.parseNum(s, p), g = v == null ? null : window.EMA.grade(p, v);
      out.push({id: p.id, s, ok: !!(g && g.ok), why: "parsed " + v + ", ans " + p.ans + ", scale " + p.scale});
    }
    return out;
  });
  const sf = scale.filter(c => !c.ok), sIds = [...new Set(scale.map(c => c.id))];
  const sMissing = ["d17", "d23", "w10", "t9"].filter(id => !sIds.includes(id));
  record("§ 3.5 scale: " + sIds.length + " problems with scale accept both the displayed number and the full value", !sf.length && scale.length > 0, sf.map(c => c.id + " " + c.s + ": " + c.why).join("\n"));
  record("§ 3.5 d17, d23, w10 and t9 carry scale", !sMissing.length, "missing: " + sMissing.join(", "));

  // MC: find a module whose first problem is mc; its practice page shows that card first.
  const mc = await page.evaluate(() => { for (const m of window.COURSE.modules) { const p = (m.problems || [])[0]; if (p && p.type === "mc") return {mod: m.id, id: p.id, ans: p.ans, n: p.choices.length}; } return null; });
  if (!mc) record("MC checks: a module that starts with an mc problem", false, "none found");
  else {
    const positions = new Set();
    for (let i = 0; i < 20; i++) {
      await go(page, "#home"); await go(page, "#practice-" + mc.mod);
      const pos = await page.evaluate(a => [...document.querySelectorAll("#view .prob .choice")].findIndex(b => Number(b.dataset.ci) === a), mc.ans);
      positions.add(pos);
    }
    record(`MC shuffle: over 20 displays of ${mc.id}, the right answer takes ≥ 2 positions`, positions.size >= 2 && !positions.has(-1), "positions seen: " + [...positions].join(", "));

    // A miss then a right answer must not give "solved".
    await page.evaluate(() => { localStorage.clear(); });
    await boot(page, base, "#practice-" + mc.mod);
    await page.evaluate(a => { const bs = [...document.querySelectorAll("#view .prob .choice")]; bs.find(b => Number(b.dataset.ci) !== a).click(); }, mc.ans);
    await page.click("#view .prob .btns .btn.pri");
    const afterMiss = await page.evaluate(() => ({wrong: !!document.querySelector("#view .prob .choice.wrong"), fb: !!document.querySelector("#view .prob .fb.no"), why: !!document.querySelector("#view .prob .fb.no .why")}));
    await page.evaluate(a => { [...document.querySelectorAll("#view .prob .choice")].find(b => Number(b.dataset.ci) === a).click(); }, mc.ans);
    await page.click("#view .prob .btns .btn.pri");
    const rec = await page.evaluate(id => (window.EMA.getState().p || {})[id] || null, mc.id);
    record(`MC miss then right answer: ${mc.id} is not "solved" (c false, box 1)`, rec && rec.c === false && rec.a === 2 && rec.box === 1, JSON.stringify(rec));
    record("MC miss marks the choice .choice.wrong and shows .fb.no", afterMiss.wrong && afterMiss.fb, JSON.stringify(afterMiss));
    const why = await page.evaluate(id => { const p = window.COURSE.modules.flatMap(m => m.problems).find(q => q.id === id); return Array.isArray(p.why); }, mc.id);
    if (why) record("MC miss shows the explanation of the chosen distractor (.why)", afterMiss.why);

    // Arrow keys move the selection in the radiogroup.
    await go(page, "#home"); await go(page, "#practice-" + mc.mod);
    await page.focus("#view .prob .choice");
    await page.keyboard.press("ArrowDown");
    const arrow = await page.evaluate(() => { const bs = [...document.querySelectorAll("#view .prob .choice")]; return bs.indexOf(document.activeElement) === 1 && bs[1].getAttribute("aria-checked") === "true"; });
    record("MC radiogroup: ArrowDown moves focus and selection", arrow);
  }

  // Tides readout keeps lower-case symbols (§ 4.2).
  await go(page, "#les-tides");
  const tides = await page.evaluate(() => { const r = document.querySelector("#view .widget .readout"); return r ? r.innerText : null; });
  record('Tides widget readout shows "c = √(gH)" in lower case', tides != null && /c\s*=\s*√\(gH\)/.test(tides), tides ? tides.slice(0, 200) : "no readout");

  // Tsunami Play advances time by ≥ 1 min in 2 s.
  await go(page, "#les-tsunami");
  const t0 = await page.evaluate(() => { const i = document.querySelector("#ts-t"); return i ? Number(i.value) : null; });
  if (t0 == null) record("Tsunami Play button advances time", false, "no #ts-t slider");
  else {
    await page.click("#view .play");
    await page.waitForTimeout(2000);
    const t1 = await page.evaluate(() => Number(document.querySelector("#ts-t").value));
    record("Tsunami Play advances the time slider by ≥ 1 min in 2 s", t1 - t0 >= 1, "from " + t0 + " to " + t1 + " min");
    await go(page, "#home");                                  // leaving must stop the animation
    await page.waitForTimeout(300);
  }

  // Export then import gives an equal state (§ 3.11).
  const seed = {v: 2, created: "2026-11-01T10:00:00.000Z", updated: "2026-12-01T10:00:00.000Z",
    p: {s4: {a: 3, c: true, s: ["2026-11-28", "2026-12-01"], box: 2, due: "2026-12-04", last: "2026-12-01"}, f1: {a: 1, c: false, s: [], box: 1, due: "2026-12-02", last: "2026-12-01"}},
    l: {source: "2026-12-01"}, d: {d20: {r: "s", box: 2, due: "2026-12-04", last: "2026-12-01", k: 2, notes: "u = GR^2/8mu"}},
    o: {s12: {at: "2026-12-01", ok: 4, n: 5}}, log: {"2026-12-01": {a: 4, ok: 3}}, last: "source"};
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem("ema-progress-v2", JSON.stringify(s)); }, seed);
  await boot(page, base, "#progress");
  const rt = await page.evaluate(() => {
    const pick = s => JSON.stringify(["p", "l", "d", "o", "log", "last"].map(k => s[k]));
    const before = window.EMA.getState(), env = window.EMA.exportData();
    localStorage.setItem("ema-progress-v2", JSON.stringify({v: 2, p: {}, l: {}, d: {}, o: {}, log: {}, last: null}));
    const ok = window.EMA.importText(JSON.stringify(env)), after = window.EMA.getState();
    return {ok, same: pick(before) === pick(after), env: env.app === "earth-mechanics-academy" && env.kind === "progress" && env.v === 2, counts: env.counts};
  });
  record("Export then import restores an equal state (p, l, d, o, log, last)", rt.ok && rt.same && rt.env, JSON.stringify(rt));
  const kept = await page.evaluate(() => { const s = window.EMA.getState(); return {s4: s.p.s4 || null, d20: s.d.d20 || null}; });
  record("Imported state keeps mastery days and drill notes", kept.s4 && kept.s4.s.length === 2 && kept.d20 && kept.d20.notes === "u = GR^2/8mu", JSON.stringify(kept));
  await go(page, "#home"); await go(page, "#progress");
  const exp = page.locator("#view button", {hasText: /Export my progress/i}).first();
  if (await exp.count()) {
    const [dl] = await Promise.all([page.waitForEvent("download", {timeout: 5000}).catch(() => null), exp.click()]);
    record('"Export my progress" downloads ema-progress-YYYY-MM-DD.json', dl && /^ema-progress-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), dl ? dl.suggestedFilename() : "no download");
  } else record('"Export my progress" button on #progress', false, "button not found");
  const imp = await page.evaluate(() => { const i = document.querySelector('#view input[type="file"]'); return i ? i.getAttribute("accept") : null; });
  record('"Import progress" file input accepts JSON', !!imp && /json/.test(imp), "accept=" + imp);
  record("Reset button uses .btn.danger", await page.evaluate(() => !!document.querySelector("#view .btn.danger")));

  // Invalid import changes nothing.
  const inval = await page.evaluate(() => { const b = JSON.stringify(window.EMA.getState().p); const r = window.EMA.importText('{"hello":1}'); return !r && JSON.stringify(window.EMA.getState().p) === b; });
  record("Importing a non-progress file is refused and changes nothing", inval);

  const e = w.take(); record("Engine checks ran without console errors", !e.length, e.join("\n"));
  await ctx.close();
}

async function storageChecks(browser, base){
  // § 4.1: corrupted storage never gives a blank page or a console error.
  const cases = [["ema-progress-v1", '{"p":null,"l":5}'], ["ema-progress-v1", "{"], ["ema-progress-v1", "[]"], ["ema-progress-v1", "null"],
    ["ema-progress-v2", '{"v":2,"p":{"s4":{"box":99}}}'], ["ema-progress-v2", "{"], ["ema-progress-v2", '{"v":2,"p":[],"l":null,"d":"x","log":7}']];
  const fails = [];
  for (const [k, v] of cases) {
    const ctx = await browser.newContext(), page = await ctx.newPage(), w = watch(page, base);
    await page.goto(base + BLANK);
    await page.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }, [k, v]);
    try { await boot(page, base); } catch (e) { fails.push(k + "=" + v + ": no heading after load"); }
    const s = await page.evaluate(() => ({cards: document.querySelectorAll("#view .mod-card").length, h1: !!document.querySelector("#view h1")}));
    if (!s.h1 || !s.cards) fails.push(k + "=" + v + ": home did not render (" + JSON.stringify(s) + ")");
    if (k === "ema-progress-v2" && v.includes("99")) { const b = await page.evaluate(() => (window.EMA.getState().p.s4 || {}).box); if (!(b >= 0 && b <= 5)) fails.push("box 99 not clamped (got " + b + ")"); }
    const e = w.take(); if (e.length) fails.push(k + "=" + v + ": " + e.join(" ; "));
    await ctx.close();
  }
  record("Corrupted storage (" + cases.length + " cases): home renders, no console error", !fails.length, fails.join("\n"));

  // Unreadable JSON is quarantined and a banner is shown.
  {
    const ctx = await browser.newContext(), page = await ctx.newPage();
    await page.goto(base + BLANK);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ema-progress-v2", "{oops"); });
    await boot(page, base);
    const s = await page.evaluate(() => ({banner: !!document.querySelector(".banner.warn"), kept: localStorage.getItem("ema-progress-corrupt")}));
    record('Unreadable JSON: copied to ema-progress-corrupt and a .banner.warn is shown', s.banner && s.kept === "{oops", JSON.stringify(s));
    await ctx.close();
  }

  // v1 migration keeps the v1 key intact.
  {
    const v1 = JSON.stringify({p: {s4: {c: true, a: 2}, f1: {c: false, a: 1}}, l: {source: true}, d: {d20: "s", d1: "n"}, last: "source"});
    const ctx = await browser.newContext(), page = await ctx.newPage(), w = watch(page, base);
    await page.goto(base + BLANK);
    await page.evaluate(v => { localStorage.clear(); localStorage.setItem("ema-progress-v1", v); }, v1);
    await boot(page, base);
    const s = await page.evaluate(() => ({v1: localStorage.getItem("ema-progress-v1"), v2: localStorage.getItem("ema-progress-v2"), st: window.EMA.getState()}));
    let v2 = null; try { v2 = JSON.parse(s.v2); } catch (e) {}
    const ok = s.v1 === v1 && v2 && v2.v === 2 && v2.p.s4 && v2.p.s4.c === true && Array.isArray(v2.p.s4.s) && v2.p.s4.s.length === 0
      && typeof v2.l.source === "string" && v2.d.d20 && v2.d.d20.r === "s" && v2.d.d1.box === 2 && v2.last === "source";
    record("v1 progress migrates to ema-progress-v2 and ema-progress-v1 stays intact", ok, JSON.stringify({v1same: s.v1 === v1, v2}).slice(0, 600));
    const e = w.take(); record("Migration runs without console errors", !e.length, e.join("\n"));
    await ctx.close();
  }
}

async function a11yChecks(browser, base){
  // Skip link: first Tab, then Enter lands in #view.
  {
    const ctx = await browser.newContext({viewport: {width: 1280, height: 900}}), page = await ctx.newPage();
    await boot(page, base, "#les-stress");
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.focus(); });
    await page.keyboard.press("Tab");
    const first = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains("skip-link"));
    record("First Tab focuses .skip-link", first);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const inView = await page.evaluate(() => { const a = document.activeElement, v = document.getElementById("view"); return !!a && (a === v || v.contains(a)) && location.hash === "#les-stress"; });
    record("Enter on the skip link moves focus into #view and keeps the route", inView);
    const live = await page.evaluate(() => { const l = document.getElementById("live"); return !!l && l.getAttribute("aria-live") === "polite"; });
    record("#live region exists with aria-live=polite", live);
    await ctx.close();
  }
  // Mobile: menu closes on Escape, targets ≥ 24 px.
  {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}), page = await ctx.newPage(), w = watch(page, base);
    await boot(page, base);
    const btn = page.locator("#menuBtn");
    if (await btn.isVisible()) {
      await btn.click();
      const open = await page.evaluate(() => document.body.classList.contains("nav-open"));
      await page.keyboard.press("Escape");
      const closed = await page.evaluate(() => !document.body.classList.contains("nav-open") && document.activeElement && document.activeElement.id === "menuBtn");
      record("Mobile menu opens, Escape closes it and returns focus to #menuBtn", open && closed, JSON.stringify({open, closed}));
    } else record("Mobile menu button visible at 390 px", false);
    const small = [];
    for (const r of ["#mod-found", "#practice-found", "#drill"]) {
      await go(page, r);
      const s = await page.evaluate(() => [...document.querySelectorAll("#view .sq, #view .choice, #view button")].filter(e => {
        const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== "none" && cs.visibility !== "hidden" && b.width > 0 && (b.width < 24 || b.height < 24);
      }).slice(0, 5).map(e => (e.className || e.tagName) + " " + Math.round(e.getBoundingClientRect().width) + "×" + Math.round(e.getBoundingClientRect().height)));
      s.forEach(x => small.push(r + ": " + x));
    }
    record("Targets (.sq, .choice, buttons) are at least 24 × 24 px at 390 px", !small.length, small.join("\n"));
    const mstat = await page.evaluate(() => [...document.querySelectorAll('[data-stat="solved"]')].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"));
    record('A [data-stat="solved"] counter is visible at 390 px', mstat);
    const inputs = await page.evaluate(() => { location.hash = "#drill"; return new Promise(r => setTimeout(() => r([...document.querySelectorAll("textarea, input[type=text]")].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length), 200)); });
    record("Text inputs and textareas use a font size of at least 16 px (no iOS zoom)", inputs === 0, inputs + " small field(s)");
    const e = w.take(); record("Mobile checks ran without console errors", !e.length, e.join("\n"));
    await ctx.close();
  }
}

async function drillChecks(browser, base){
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}}), page = await ctx.newPage(), w = watch(page, base);
  await boot(page, base, "#drill");
  const s = await page.evaluate(() => {
    const t = document.getElementById("view").textContent, D = window.COURSE.drill || [];
    return {hertz: D.filter(d => d.cat === "Hertz").length, hertzFilter: /Hertz/.test(t), due: /\bDue\b/.test(t), missed: /Missed\s*\+\s*Shaky/.test(t), never: /Never seen/.test(t), mock: /Mock exam/i.test(t)};
  });
  record('Drill shows the filters "Due", "Missed + Shaky", "Never seen"', s.due && s.missed && s.never, JSON.stringify(s));
  record("Drill offers a Mock exam mode", s.mock);
  if (s.hertz) record("Drill lists the Hertz category", s.hertzFilter);
  else note("no Hertz items in content yet; Hertz filter not checked");
  const e = w.take(); record("Drill checks ran without console errors", !e.length, e.join("\n"));
  await ctx.close();
}

/* ------------------------------------------------------------------ v2.1 review findings (regressions) */
async function reviewChecks(browser, base){
  // Drill rating: re-clicking a rating changes it, it never stacks promotions.
  {
    const ctx = await browser.newContext({viewport: {width: 1280, height: 900}}), page = await ctx.newPage(), w = watch(page, base);
    await page.goto(base + BLANK); await page.evaluate(() => localStorage.clear());
    await boot(page, base, "#drill");
    await page.locator(".drill-card .rev").first().click();
    const nailed = page.locator(".rate button", {hasText: "Nailed it"}).first();
    for (let k = 0; k < 5; k++) await nailed.click();
    await page.locator(".rate button", {hasText: "Shaky"}).first().click();
    await nailed.click();
    const d = await page.evaluate(() => Object.values(window.EMA.getState().d).filter(r => r.r));
    record("Drill: 5 × Nailed, Shaky, Nailed on one card gives box 1 and k 1 (no stacking)", d.length === 1 && d[0].box === 1 && d[0].k === 1, JSON.stringify(d));
    // Problem card: after a right answer, further clicks change nothing.
    await boot(page, base, "#practice-found");
    const info = await page.evaluate(() => { const p = window.COURSE.modules.find(m => m.id === "found").problems[0]; return {id: p.id, type: p.type, ans: p.ans}; });
    if (info.type === "mc") {
      const card = page.locator(".prob").first();
      await card.locator('.choice[data-ci="' + info.ans + '"]').click();
      await card.locator("button", {hasText: /^Check$/}).click();
      const a1 = await page.evaluate(id => window.EMA.getState().p[id].a, info.id);
      await card.locator(".choice").first().click({force: true});
      await card.locator("button", {hasText: /^Check$/}).click({force: true}).catch(() => {});
      const a2 = await page.evaluate(id => window.EMA.getState().p[id].a, info.id);
      record("Problem card: Check is disabled after a right answer and extra clicks add no attempt", a1 === a2 && await card.locator("button", {hasText: /^Check$/}).isDisabled(), "a " + a1 + " → " + a2);
      await go(page, "#progress");
      const txt = await page.evaluate(() => document.getElementById("view").textContent);
      record('A first-try success is not listed as "a recent miss" on #progress', !/recent miss/.test(txt));
    } else record("Problem card checks: found starts with an mc problem", false, info.type);
    const cnt = await page.evaluate(() => { const P = window.COURSE.modules.flatMap(m => m.problems || []); return {t: (document.getElementById("topSolved") || {}).textContent || "", n: P.filter(p => p.type === "num" || p.type === "mc").length}; });
    record("Header counter counts num and mc problems only (no orals)", cnt.t.trim().endsWith("/ " + cnt.n), JSON.stringify(cnt));
    await go(page, "#les-glaciers");
    record("Display math is wrapped in .katex-display", await page.evaluate(() => document.querySelectorAll("#view .katex-display").length > 0));
    const e = w.take(); record("Review regression checks ran without console errors", !e.length, e.join("\n"));
    await ctx.close();
  }
  // Unreadable v2 with a valid v1: the banner offers to recover v1.
  {
    const ctx = await browser.newContext(), page = await ctx.newPage();
    await page.goto(base + BLANK);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ema-progress-v2", "{bad"); localStorage.setItem("ema-progress-v1", JSON.stringify({p: {f1: {c: true, a: 2}}, l: {structure: true}, d: {d1: "n"}, last: "structure"})); });
    await boot(page, base);
    const btn = page.locator(".banner.warn .v1");
    const shown = await btn.count() === 1;
    if (shown) await btn.click();
    const st = await page.evaluate(() => window.EMA.getState());
    record("Unreadable v2 + valid v1: 'Recover from the previous version (v1)' restores it", shown && st.p.f1 && st.p.f1.c === true && st.p.f1.a === 2 && !!st.l.structure && st.d.d1 && st.d.d1.r === "n", JSON.stringify(st.p));
    await ctx.close();
  }
  // Mobile menu open, then the window grows past 920 px: #view must not stay inert.
  {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}}), page = await ctx.newPage();
    await page.goto(base + BLANK); await page.evaluate(() => localStorage.clear());
    await boot(page, base);
    await page.click("#menuBtn");
    const open = await page.evaluate(() => document.getElementById("view").inert === true);
    await page.setViewportSize({width: 1280, height: 900}); await page.waitForTimeout(150);
    const after = await page.evaluate(() => ({inert: document.getElementById("view").inert, open: document.body.classList.contains("nav-open")}));
    record("Menu open at 390 px, then resize to 1280 px releases inert on #view", open && !after.inert && !after.open, JSON.stringify(after));
    await ctx.close();
  }
}

/* ------------------------------------------------------------------ main */
(async () => {
  const t0 = Date.now();
  const {srv, port} = EXT_BASE ? {srv: {close(){}}, port: null} : await serve();
  const base = EXT_BASE || "http://127.0.0.1:" + port;
  if (!JSON_OUT) console.log("Earth Mechanics Academy · smoke test · serving " + path.relative(process.cwd(), ROOT || ".") + " at " + base);
  let browser;
  try {
    browser = await chromium.launch();
    const sweeps = QUICK ? [{dark: false, width: 1280}] : [{dark: false, width: 1280}, {dark: false, width: 390}, {dark: true, width: 1280}, {dark: true, width: 390}];
    for (const s of sweeps) await sweep(browser, base, s);
    await engineChecks(browser, base);
    await storageChecks(browser, base);
    await a11yChecks(browser, base);
    await drillChecks(browser, base);
    await reviewChecks(browser, base);
  } catch (e) {
    record("smoke test harness", false, e.stack || String(e));
  } finally {
    if (browser) await browser.close();
    srv.close();
  }
  const failed = results.filter(r => !r.ok);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (JSON_OUT) console.log(JSON.stringify({passed: results.length - failed.length, failed: failed.length, seconds: +secs, results, notes}, null, 1));
  else console.log("\n" + (failed.length ? "Smoke test FAILED: " : "Smoke test passed: ") + (results.length - failed.length) + "/" + results.length + " checks in " + secs + " s.");
  process.exit(failed.length ? 1 : 0);
})();
