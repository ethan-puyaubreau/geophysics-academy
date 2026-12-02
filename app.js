/* Earth Mechanics Academy — app engine (v2).
   Content lives in content/*.js, each pushing a module into window.COURSE.
   Progress model, input parsing and routes follow docs/SPEC.md, section 3. */
(function(){
"use strict";
const C = window.COURSE || {modules:[], drill:[]}, MODS = C.modules || [];
const LES = {}, PROB = {}, MOD = {};
MODS.forEach(m => {
  MOD[m.id] = m;
  m.lessons = m.lessons || [];
  m.lessons.forEach((l, i) => { l.mod = m.id; l.idx = i; LES[l.id] = l; });
  (m.problems || []).forEach(p => { p.mod = m.id; PROB[p.id] = p; });
});
const DRILL = C.drill || [];
const LVL = {1:"Concept", 2:"Apply", 3:"Extend"};
const HINT_LBL = ["Physics", "Equation", "Numbers"];
const INT = [0, 1, 3, 8, 20, 50];             // Leitner intervals (days) for boxes 0..5
const DEFAULT_RUBRIC = [
  "Names the governing balance or law",
  "Writes the key equation and defines its terms",
  "Gives a number with units, to one significant figure",
  "States an assumption that could break",
  "Ties the answer to an observation or dataset"
];
const view = document.getElementById("view"), side = document.getElementById("side");
const menuBtn = document.getElementById("menuBtn");
const SITE = "Earth Mechanics Academy";

/* ---------- helpers ---------- */
const $ = (sel, el=document) => el.querySelector(sel);
function h(html){ const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function tx(s){
  if (s == null) return "";
  s = String(s);
  const K = window.katex;
  const r = (t, d) => K ? K.renderToString(t, {displayMode:d, output:"mathml", throwOnError:false, strict:false})
                         : '<code>' + esc(t) + '</code>';
  return s.replace(/\\\[([\s\S]+?)\\\]/g, (m, t) => d1(r(t, true)))
          .replace(/\\\(([\s\S]+?)\\\)/g, (m, t) => r(t, false));
  function d1(x){ return '<div class="katex-display">' + x + '</div>'; }
}
function fmt(x, sig=3){
  if (!isFinite(x)) return "—";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) { let e = Math.floor(Math.log10(a)); let m = +(x / Math.pow(10, e)).toPrecision(sig); if (Math.abs(m) >= 10) { m = +(m / 10).toPrecision(sig); e++; } return m + "×10" + sup(e); }
  return String(+x.toPrecision(sig));
}
function sup(n){ return String(n).split("").map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"["0123456789".indexOf(c)] || (c === "-" ? "⁻" : c)).join(""); }
function shuffle(a){ a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function css(v){ return getComputedStyle(document.documentElement).getPropertyValue(v).trim() || "#888"; }
function stripTex(s){ return String(s || "").replace(/\\\(|\\\)|\\mathrm|\\,|[{}]/g, "").replace(/\^/g, ""); }
function plural(n, w){ return n + " " + w + (n === 1 ? "" : "s"); }
const isObj = o => o !== null && typeof o === "object" && !Array.isArray(o);
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const okKey = k => typeof k === "string" && k.length > 0 && k.length <= 80 && !BAD_KEYS.has(k);

/* ---------- dates (local time, YYYY-MM-DD) ---------- */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function ymd(d){ return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function today(){ return ymd(new Date()); }
function addDays(s, n){ const [y, m, d] = s.split("-").map(Number); return ymd(new Date(y, m - 1, d + n)); }
function dayDiff(a, b){ const u = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((u(b) - u(a)) / 864e5); }
function niceDate(s){ if (!s) return "—"; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric"}); }
function inDays(due){ const n = dayDiff(today(), due); return n <= 0 ? "today" : n === 1 ? "tomorrow" : "in " + n + " days"; }

/* ---------- progress state: validation and migration (SPEC 3.10) ---------- */
const KEY = "ema-progress-v2", KEY1 = "ema-progress-v1", KEY_BAD = "ema-progress-corrupt", KEY_BAK = "ema-progress-backup", KEY_EXAM = "ema-exam-date";
const intIn = (x, lo, hi, def) => { x = Math.floor(Number(x)); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : def; };
const dateOr = (x, def=null) => typeof x === "string" && DATE_RE.test(x) ? x : def;
const isoOr = x => typeof x === "string" && x.length <= 40 && !isNaN(Date.parse(x)) ? x : null;
const strOr = (x, n) => typeof x === "string" ? x.slice(0, n) : "";
function emptyState(){ const now = new Date().toISOString(); return {v:2, created:now, updated:now, exported:null, p:{}, l:{}, d:{}, o:{}, log:{}, last:null}; }
function newP(){ return {a:0, c:false, s:[], box:0, due:null, last:null}; }
function newD(){ return {r:null, box:0, due:null, last:null, k:0, notes:""}; }
function cleanP(r){
  if (!isObj(r)) return null;
  const s = Array.isArray(r.s) ? [...new Set(r.s.filter(x => dateOr(x)))].sort().slice(-10) : [];
  const out = {a:intIn(r.a, 0, 1e6, 0), c:r.c === true || s.length > 0, s, box:intIn(r.box, 0, 5, 0), due:dateOr(r.due), last:dateOr(r.last)};
  if (isObj(r.flag)) out.flag = {at:dateOr(r.flag.at, today()), v:strOr(r.flag.v, 60)};
  if (typeof r.miss === "boolean") out.miss = r.miss;
  return out;
}
function cleanD(r){
  if (typeof r === "string") return migD(r, today());
  if (!isObj(r)) return null;
  const rr = ["n", "s", "m"].includes(r.r) ? r.r : null;
  const out = {r:rr, box:intIn(r.box, 0, 5, 0), due:dateOr(r.due), last:dateOr(r.last), k:intIn(r.k, 0, 1e6, rr ? 1 : 0), notes:strOr(r.notes, 2000)};
  if (!out.r && !out.notes && !out.due && !out.k) return null;
  return out;
}
function migD(v, t){
  if (v === "n") return {r:"n", box:2, due:addDays(t, 3), last:null, k:1, notes:""};
  if (v === "s") return {r:"s", box:2, due:t, last:null, k:1, notes:""};
  if (v === "m") return {r:"m", box:1, due:t, last:null, k:1, notes:""};
  return null;
}
function validateState(obj){
  const S0 = emptyState();
  if (!isObj(obj)) return S0;
  if (isoOr(obj.created)) S0.created = obj.created;
  if (isoOr(obj.updated)) S0.updated = obj.updated;
  S0.exported = isoOr(obj.exported);
  const each = (k, fn) => { if (isObj(obj[k])) Object.keys(obj[k]).forEach(id => { if (!okKey(id)) return; const v = fn(obj[k][id], id); if (v != null) S0[k][id] = v; }); };
  each("p", cleanP);
  each("l", v => v === true ? today() : dateOr(v));
  each("d", cleanD);
  each("o", o => isObj(o) ? (n => ({at:dateOr(o.at, today()), ok:intIn(o.ok, 0, n, 0), n}))(intIn(o.n, 1, 10, 5)) : null);
  if (isObj(obj.log)) Object.keys(obj.log).filter(k => DATE_RE.test(k)).sort().slice(-120).forEach(k => {
    const e = obj.log[k]; if (!isObj(e)) return; const a = intIn(e.a, 0, 1e5, 0); S0.log[k] = {a, ok:intIn(e.ok, 0, a, 0)};
  });
  S0.last = typeof obj.last === "string" && okKey(obj.last) ? obj.last : null;
  return S0;
}
function migrateV1(o){
  const t = today(), out = {v:2, p:{}, l:{}, d:{}, o:{}, log:{}, last:null};
  if (!isObj(o)) return out;
  if (isObj(o.p)) Object.keys(o.p).forEach(id => { const r = o.p[id]; if (!okKey(id) || !isObj(r)) return; const c = r.c === true; out.p[id] = {a:intIn(r.a, 0, 1e6, 0), c, s:[], box:c ? 1 : 0, due:t, last:null}; });
  if (isObj(o.l)) Object.keys(o.l).forEach(id => { if (okKey(id) && o.l[id]) out.l[id] = t; });
  if (isObj(o.d)) Object.keys(o.d).forEach(id => { const v = okKey(id) && migD(o.d[id], t); if (v) out.d[id] = v; });
  if (typeof o.last === "string" && LES[o.last]) out.last = o.last;
  return out;
}
/* Any stored object: v2 state, or v1 state to migrate. */
function fromAny(obj){
  if (!isObj(obj)) return emptyState();
  return obj.v === 2 ? validateState(obj) : validateState(migrateV1(obj));
}
let S, corruptRaw = null, storageOK = true, recoverV1 = null;
function quarantine(raw){ corruptRaw = raw; try { localStorage.setItem(KEY_BAD, raw); } catch(e) {} }
function writeState(st){ try { localStorage.setItem(KEY, JSON.stringify(st)); storageOK = true; } catch(e) { storageOK = false; } }
function load(){
  let raw2 = null, raw1 = null;
  try { raw2 = localStorage.getItem(KEY); raw1 = localStorage.getItem(KEY1); } catch(e) { storageOK = false; }
  if (raw2 != null) { try { return fromAny(JSON.parse(raw2)); } catch(e) {
    quarantine(raw2);
    if (raw1 != null) { try { const o1 = JSON.parse(raw1); if (isObj(o1)) recoverV1 = o1; } catch(e2) {} }
    return emptyState();
  } }
  if (raw1 != null) {
    let o; try { o = JSON.parse(raw1); } catch(e) { quarantine(raw1); return emptyState(); }
    const st = fromAny(o); writeState(st); return st;          // ema-progress-v1 is kept untouched
  }
  return emptyState();
}
S = load();
function save(){ S.v = 2; S.updated = new Date().toISOString(); writeState(S); updateTop(); }
function getP(id){ return S.p[id] || (S.p[id] = newP()); }
function getD(id){ return S.d[id] || (S.d[id] = newD()); }
function setBox(rec, box){ rec.box = box; rec.due = addDays(today(), INT[box]); }
function logAct(ok){
  const t = today(), e = S.log[t] || (S.log[t] = {a:0, ok:0});
  e.a++; if (ok) e.ok++;
  const ks = Object.keys(S.log).sort(); while (ks.length > 120) delete S.log[ks.shift()];
}

/* ---------- live region and per-route cleanup ---------- */
let live = document.getElementById("live");
if (!live) { live = h('<div id="live" class="sr-only" role="status" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap"></div>'); document.body.appendChild(live); }
let liveT = null;
function announce(msg){ clearTimeout(liveT); live.textContent = ""; liveT = setTimeout(() => { live.textContent = msg; }, 60); }
let leaveFns = [];
function onLeave(fn){ leaveFns.push(fn); }

/* ---------- numeric input (SPEC 3.3, 3.5, 3.2) ---------- */
const SUP = {"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9","⁻":"-","⁺":"+"};
const SUPRE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g;
const supToAscii = m => [...m].map(c => SUP[c]).join("");
const WS = /[\s     ]+/g;
function unitCands(p){
  const out = [];
  const add = u => { u = String(u || "").replace(WS, ""); if (!u) return; out.push(u, u.replace(SUPRE, m => "^" + supToAscii(m)), u.replace(SUPRE, supToAscii)); };
  [stripTex(p.unit), p.unitText].forEach(u => { if (!u) return; u = String(u).replace(/\u00B5/g, "\u03BC"); add(u); add(u.replace(/^\s*[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+\s*/, "")); if (/^\s*1\s*\//.test(u)) add(u.replace(/^\s*1\s*/, "")); });
  return [...new Set(out)].filter(Boolean).sort((a, b) => b.length - a.length);
}
function parseNumX(str, p){
  const raw = String(str == null ? "" : str).replace(/\u00B5/g, "\u03BC").trim();
  let s = raw.replace(WS, "");
  if (!s) return {v:null, err:""};
  if (p) for (const u of unitCands(p)) {
    if (s.length <= u.length || !s.endsWith(u)) continue;
    const rest = s.slice(0, -u.length);
    // A unit that starts with a digit (e.g. "1/yr") must follow a space, or it would eat the last digit.
    if (/^\d/.test(u) && !raw.replace(WS, " ").endsWith(" " + u)) continue;
    if (!/[\d.]$/.test(rest)) continue;
    s = rest; break;
  }
  s = s.replace(/[−‒–]/g, "-");
  s = s.replace(SUPRE, m => "^" + supToAscii(m));
  s = s.replace(/(?:×|x|X|·|\*|⋅)10(?:\^|\*\*)\(?([+-]?\d+)\)?$/, "e$1");
  s = s.replace(/^([+-]?)10(?:\^|\*\*)\(?([+-]?\d+)\)?$/, "$11e$2");
  const nc = (s.match(/,/g) || []).length;
  if (nc) {
    const nd = (s.match(/\./g) || []).length;
    if (nc === 1 && nd === 0) {
      if (/^[+-]?\d{1,3},\d{3}(?:[eE][+-]?\d+)?$/.test(s)) { const b = s.replace(/[eE].*$/, ""); return {v:null, err:"Ambiguous comma: write " + b.replace(",", "") + " or " + b.replace(",", ".") + "."}; }
      s = s.replace(",", ".");
    }
    else {
      const mm = s.match(/^([+-]?)(\d{1,3}(?:,\d{3})+(?:\.\d+)?)((?:[eE][+-]?\d+)?)$/);
      if (!mm) return {v:null, err:"Use a decimal point, e.g. 264.6"};
      s = mm[1] + mm[2].replace(/,/g, "") + mm[3];
    }
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return {v:null, err:""};
  const v = Number(s);
  return isFinite(v) ? {v, err:""} : {v:null, err:""};
}
function parseNum(str, p){ return parseNumX(str, p || null).v; }
/* Power of ten carried by the unit: explicit p.scale, else read from "×10ⁿ …" or "%". */
function scaleOf(p){
  if (Number.isInteger(p.scale)) return p.scale;
  const u = String(p.unit || "").trim(), m = u.match(/^×\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)/);
  if (m) { const n = parseInt(supToAscii(m[1]), 10); return isFinite(n) ? n : 0; }
  return u === "%" ? -2 : 0;
}
const isEst = p => p.skill === "Estimate" || p.skill === "Scaling";
function tolOf(p){ return typeof p.tol === "number" && p.tol >= 0 ? p.tol : isEst(p) ? .15 : .05; }
function unitHelp(p){
  const sc = scaleOf(p); if (!sc) return "";
  const u = String(p.unit || "").trim();
  if (u === "%") return "Enter a percentage (e.g. 12) or a fraction (e.g. 0.12).";
  return "Enter the number that multiplies " + u + " (e.g. 4.2), or the full value (e.g. 4.2e" + sc + ").";
}
function diagnose(v, a, tol){
  if (!a || !v || !isFinite(v / a)) return "";
  const q = v / a, t = Math.max(.05, tol);
  if (q < 0) return Math.abs(-q - 1) <= t ? "The size is right but the sign is opposite. Check your sign convention." : "Your answer has the opposite sign to the reference.";
  const F = [[2, "twice the reference. Look for a factor of 2 (radius vs diameter, a ½ in an energy)."], [.5, "half the reference. Look for a missing factor of 2."],
    [Math.PI, "π times the reference. Look for a stray π."], [1 / Math.PI, "the reference divided by π. Look for a missing π."],
    [2 * Math.PI, "2π times the reference. Check angular versus ordinary frequency."], [1 / (2 * Math.PI), "the reference divided by 2π. Check angular versus ordinary frequency."]];
  for (const [f, msg] of F) if (Math.abs(q / f - 1) <= t) return "Your answer is " + msg;
  const n = Math.round(Math.log10(q));
  if (n !== 0 && Math.abs(q / Math.pow(10, n) - 1) <= t) {
    const k = Math.abs(n), f = k === 1 ? "10" : k === 2 ? "100" : k === 3 ? "1000" : "10" + sup(k), dir = n > 0 ? "large" : "small";
    return "Your answer is " + f + " times too " + dir + ". " + (k === 3 ? "Check unit prefixes (m vs km, kPa vs MPa, g vs kg)." : "Check units and powers of ten.");
  }
  return q > 1 ? "Your answer is too high." : "Your answer is too low.";
}
function grade(p, v){
  if (p.type === "mc") return {ok:v === p.ans};
  const a = Number(p.ans), tol = tolOf(p), sc = scaleOf(p);
  const cands = sc ? [v, v / Math.pow(10, sc)] : [v];
  if (cands.some(x => Math.abs(x - a) <= tol * Math.abs(a) + 1e-12)) return {ok:true};
  let best = cands[0];
  if (cands.length > 1 && a) { const d = x => x && x / a > 0 ? Math.abs(Math.log10(x / a)) : Infinity; best = d(cands[1]) < d(cands[0]) ? cands[1] : cands[0]; }
  const q = a ? best / a : NaN;
  return {ok:false, best, rel:q - 1, near:isEst(p) && q >= .5 && q <= 2, diag:diagnose(best, a, tol)};
}

/* ---------- mastery ---------- */
const isMastered = r => !!(r && r.s && r.s.length >= 2);
const oralOk = id => { const o = S.o[id]; return o ? o.ok >= Math.ceil(.75 * o.n) : !!(S.p[id] && S.p[id].c); };
function stats(m){
  const ps = m.problems || [], gr = ps.filter(p => p.type !== "oral"), or = ps.filter(p => p.type === "oral"), t = today();
  let mastered = 0, solved = 0, att = 0, overdue = false;
  ps.forEach(p => {
    const r = S.p[p.id]; if (!r) return;
    if (r.a > 0 || r.last) att++;
    if (p.type === "oral") return;
    if (r.c) solved++;
    if (isMastered(r)) mastered++;
    if (r.due && dayDiff(r.due, t) > 14) overdue = true;
  });
  const lc = m.lessons.filter(l => S.l[l.id]).length;
  return {tot:gr.length, all:ps.length, mastered, c:solved, a:att, lc, ln:m.lessons.length, oralN:or.length, oralOk:or.filter(p => oralOk(p.id)).length, overdue, pct:gr.length ? mastered / gr.length : 0};
}
function state(st){
  if (!st.a && !st.lc) return "Not started";
  if (st.pct >= 1) return st.overdue ? "Proficient" : "Mastered";
  if (st.pct >= .7) return "Proficient";
  if (st.pct >= .35) return "Familiar";
  return "Attempted";
}
const isGraded = p => p.type === "num" || p.type === "mc";
function totalSolved(){ return Object.values(PROB).filter(p => isGraded(p) && S.p[p.id] && S.p[p.id].c).length; }
function updateTop(){
  const t = totalSolved() + " / " + Object.values(PROB).filter(isGraded).length;
  const el = document.getElementById("topSolved"); if (el) el.textContent = t;
  document.querySelectorAll('[data-stat="solved"]').forEach(x => { if (x !== el) x.textContent = t; });
}
const byDue = (a, b) => (a.rec.due < b.rec.due ? -1 : a.rec.due > b.rec.due ? 1 : a.rec.box - b.rec.box);
function dueProblems(){ const t = today(); return Object.values(PROB).map(p => ({p, rec:S.p[p.id]})).filter(x => x.rec && x.rec.due && x.rec.due <= t).sort(byDue).map(x => x.p); }
function dueDrill(){ const t = today(); return DRILL.map(d => ({d, rec:S.d[d.id]})).filter(x => x.rec && x.rec.r && x.rec.due && x.rec.due <= t).sort(byDue).map(x => x.d); }
function dueBadge(rec){
  if (!rec || !rec.due) return "";
  const t = today(), n = dayDiff(t, rec.due);
  const pips = '<span class="box-pips" role="img" aria-label="Memory box ' + rec.box + ' of 5" title="Memory box ' + rec.box + ' of 5">' + [1, 2, 3, 4, 5].map(k => '<i class="' + (k <= rec.box ? "on" : "") + '"></i>').join("") + '</span>';
  return '<span class="due-badge ' + (n < 0 ? "overdue" : n === 0 ? "due" : "later") + '">' + (n < 0 ? "Overdue" : n === 0 ? "Due today" : "Review " + inDays(rec.due)) + '</span>' + pips;
}

/* ---------- sidebar ---------- */
function groupsOf(){ const g = {}; MODS.forEach(m => { (g[m.group || "Course"] = g[m.group || "Course"] || []).push(m); }); return g; }
function renderSide(cur){
  const groups = groupsOf(), nd = dueProblems().length;
  const lk = (href, on, col, t) => '<a class="side-mod' + (on ? " on" : "") + '" href="' + href + '" style="--mc:var(--' + col + ')"><span class="side-dot"></span>' + t + '</a>';
  let html = '<div class="side-sec">' + lk("#home", cur.r === "home", "ink", "Course overview")
    + lk("#practice-due", cur.r === "practice" && cur.id === "due", "warn", "Due today" + (nd ? '<span class="pct">' + nd + '</span>' : ""))
    + lk("#practice-mixed", cur.r === "practice" && cur.id === "mixed", "accent", "Mixed review")
    + lk("#drill", cur.r === "drill", "bad", "Exam &amp; interview drill")
    + lk("#progress", cur.r === "progress", "good", "Progress &amp; backup")
    + lk("#formulas", cur.r === "formulas", "muted", "Formula sheet") + '</div>';
  Object.keys(groups).forEach(g => {
    html += '<div class="side-sec"><span class="eyebrow">' + esc(g) + '</span>';
    groups[g].forEach(m => {
      const st = stats(m), active = cur.mod === m.id;
      html += '<a class="side-mod' + (active ? " on" : "") + '" href="#mod-' + m.id + '" style="--mc:var(--' + m.color + ')"><span class="side-dot"></span>' + esc(m.title) + '<span class="pct" title="mastered">' + Math.round(st.pct * 100) + '%</span></a>';
      if (active) {
        html += '<ul class="side-les">' + m.lessons.map(l => '<li><a href="#les-' + l.id + '" class="' + (cur.id === l.id ? "on" : "") + '"><span class="tick">' + (S.l[l.id] ? "✓" : "") + '</span>' + esc(l.title) + '</a></li>').join("")
          + '<li><a href="#practice-' + m.id + '" class="' + (cur.r === "practice" && cur.id === m.id ? "on" : "") + '"><span class="tick">✎</span>Practice set (' + (m.problems || []).length + ')</a></li></ul>';
      }
    });
    html += '</div>';
  });
  side.innerHTML = html;
}

/* ---------- menu (mobile drawer) ---------- */
function setMenu(open, focusBack){
  document.body.classList.toggle("nav-open", open);
  if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
  if (view) view.inert = open;
  if (open) { const a = side.querySelector("a"); if (a) a.focus(); }
  else if (focusBack && menuBtn) menuBtn.focus();
}
if (menuBtn) menuBtn.addEventListener("click", () => setMenu(!document.body.classList.contains("nav-open")));
try {
  const mqMenu = window.matchMedia("(max-width:920px)");
  const onMq = e => { if (!e.matches && document.body.classList.contains("nav-open")) setMenu(false); };
  if (mqMenu.addEventListener) mqMenu.addEventListener("change", onMq); else if (mqMenu.addListener) mqMenu.addListener(onMq);
} catch(e) {}
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("nav-open")) { e.preventDefault(); setMenu(false, true); } });

/* ---------- router ---------- */
function parse(){
  let hsh = location.hash.replace(/^#/, "");
  try { hsh = decodeURIComponent(hsh); } catch(e) {}
  hsh = hsh || "home";
  let m;
  if (hsh === "home") return {r:"home"};
  if ((m = hsh.match(/^mod-([\w-]+)$/)) && MOD[m[1]]) return {r:"mod", id:m[1], mod:m[1]};
  if ((m = hsh.match(/^les-([\w-]+)$/)) && LES[m[1]]) return {r:"les", id:m[1], mod:LES[m[1]].mod};
  if ((m = hsh.match(/^practice-([\w-]+)$/)) && (MOD[m[1]] || m[1] === "mixed" || m[1] === "due")) return {r:"practice", id:m[1], mod:MOD[m[1]] ? m[1] : null};
  if (hsh === "drill" || hsh === "progress" || hsh === "formulas") return {r:hsh};
  if (hsh === "view") return null;                     // skip link target: not a route
  return {r:"notfound", id:hsh};
}
function titleOf(cur){
  switch (cur.r) {
    case "mod": return MOD[cur.id].title;
    case "les": return LES[cur.id].title;
    case "practice": return cur.id === "mixed" ? "Mixed review" : cur.id === "due" ? "Due today" : "Practice: " + MOD[cur.id].title;
    case "drill": return "Exam drill";
    case "progress": return "Your progress";
    case "formulas": return "Formula sheet";
    case "notfound": return "Page not found";
    default: return "Course overview";
  }
}
const scrollMap = {};
let curKey = null, keyN = 0, firstRoute = true, lastCur = {r:"home"};
window.addEventListener("scroll", () => { if (curKey) scrollMap[curKey] = window.scrollY; }, {passive:true});
function route(){
  let cur = parse();
  if (!cur) { if (view.childElementCount) { view.focus(); return; } cur = {r:"home"}; }
  lastCur = cur;
  leaveFns.forEach(f => { try { f(); } catch(e) {} }); leaveFns = [];
  let st = null; try { st = history.state; } catch(e) {}
  if (!isObj(st) || !st.emaK) { st = {emaK:"k" + Date.now().toString(36) + (++keyN)}; try { history.replaceState(st, ""); } catch(e) {} }
  curKey = st.emaK;
  const y = scrollMap[curKey];
  setMenu(false);
  try {
    renderSide(cur);
    document.querySelectorAll(".top-links a").forEach(a => a.classList.toggle("on", a.dataset.r === (cur.r === "practice" ? "practice-" + cur.id : cur.r)));
    view.innerHTML = "";
    if (cur.r === "mod") renderMod(MOD[cur.id]);
    else if (cur.r === "les") renderLesson(LES[cur.id]);
    else if (cur.r === "practice") renderPractice(cur.id);
    else if (cur.r === "drill") renderDrill();
    else if (cur.r === "progress") renderProgress();
    else if (cur.r === "formulas") renderFormulas();
    else if (cur.r === "notfound") renderNotFound(cur.id);
    else renderHome();
    if (cur.r === "les") { S.last = cur.id; save(); }
  } catch (e) {
    console.error(e);
    view.innerHTML = '<div class="banner warn" role="alert"><h1 tabindex="-1">This page could not be displayed</h1><p>Something in the page or in your saved progress could not be read. Your progress is still stored.</p><p class="row" style="margin-top:10px"><a class="btn pri" href="#home">Go to the course overview</a><a class="btn" href="#progress">Back up or reset progress</a></p></div>';
  }
  if (corruptRaw != null) view.prepend(corruptBanner());
  const title = titleOf(cur);
  document.title = title + " · " + SITE;
  window.scrollTo(0, y || 0);
  if (!firstRoute) {
    const h1 = view.querySelector("h1");
    if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus({preventScroll:true}); }
    announce(title);
  }
  firstRoute = false;
  updateTop();
}
window.addEventListener("hashchange", route);
function corruptBanner(){
  const b = h('<div class="banner warn" role="alert"><p><b>Your saved progress could not be read.</b> A copy of the raw data was kept in this browser. You can download it, or start fresh.</p><p class="row" style="margin-top:8px">' + (recoverV1 ? '<button type="button" class="btn sm pri v1">Recover from the previous version (v1)</button>' : '') + '<button type="button" class="btn sm dl">Download the unreadable data</button><button type="button" class="btn sm fresh">Start fresh</button></p></div>');
  if (recoverV1) $(".v1", b).onclick = () => { corruptRaw = null; S = fromAny(recoverV1); recoverV1 = null; save(); route(); announce("Progress recovered from the previous version."); };
  $(".dl", b).onclick = () => download(new Blob([corruptRaw], {type:"text/plain"}), "ema-progress-unreadable-" + today() + ".txt");
  $(".fresh", b).onclick = () => { corruptRaw = null; recoverV1 = null; S = emptyState(); save(); route(); };
  return b;
}
function renderNotFound(id){
  view.appendChild(h('<div class="notfound" style="max-width:820px"><span class="eyebrow">Error 404</span><h1 style="margin-top:6px">Page not found</h1><p class="muted" style="margin:10px 0 16px">There is no page at “#' + esc(id) + '”. The link may be mistyped or out of date.</p><p class="row"><a class="btn pri" href="#home">Go to the course overview</a><a class="btn" href="#formulas">Search the lessons</a></p></div>'));
}

/* ---------- home ---------- */
function renderHome(){
  const nL = Object.keys(LES).length, nP = Object.keys(PROB).length, nD = DRILL.length;
  const last = S.last && LES[S.last], nDue = dueProblems().length + dueDrill().length;
  const el = h('<div></div>');
  el.innerHTML = '<div class="hero"><div><span class="eyebrow">Geophysical mechanics &amp; dynamics</span><h1>Learn the mechanics of a moving planet, one balance law at a time.</h1>'
    + '<p class="lede">Short lessons built from the course notes, interactive models you can push on, and practice that climbs from concept checks to research-style estimates. Then drill yourself the way a qualifying-exam or fellowship panel would.</p>'
    + '<div class="row" style="margin-top:18px">' + (last ? '<a class="btn pri" href="#les-' + last.id + '">Continue: ' + esc(last.title) + '</a>' : (MODS[0] && MODS[0].lessons[0] ? '<a class="btn pri" href="#les-' + MODS[0].lessons[0].id + '">Start the first lesson</a>' : ''))
    + (nDue ? '<a class="btn" href="#practice-due">Due today: ' + nDue + '</a>' : '') + '<a class="btn" href="#practice-mixed">Mixed review</a><a class="btn" href="#drill">Exam drill</a></div></div>'
    + '<div class="seis-wrap"><canvas class="seismo" id="seismo" width="600" height="150" role="img" aria-label="Synthetic seismogram with P, S and surface-wave arrivals"></canvas>'
    + '<div class="row" style="justify-content:space-between;margin-top:6px"><span class="src">' + MODS.length + ' modules · ' + nL + ' lessons · ' + nP + ' problems · ' + nD + ' drill questions</span><span class="src">distance ≈ 8 km per second of S − P</span></div></div></div>';
  const groups = groupsOf();
  Object.keys(groups).forEach(g => {
    el.appendChild(h('<h2 style="margin-top:8px">' + esc(g) + '</h2>'));
    const grid = h('<div class="grid-mods"></div>');
    groups[g].forEach(m => {
      const st = stats(m), s = state(st);
      grid.appendChild(h('<a class="mod-card" href="#mod-' + m.id + '" style="--mc:var(--' + m.color + ')"><span class="strata"></span>'
        + '<div class="row" style="justify-content:space-between"><span class="eyebrow">' + m.lessons.length + ' lessons · ' + (m.problems || []).length + ' problems</span><span class="state ' + s.split(" ")[0] + '">' + s + '</span></div>'
        + '<h3>' + esc(m.title) + '</h3><p>' + esc(m.blurb || "") + '</p>'
        + '<div class="bar" role="img" aria-label="' + Math.round(st.pct * 100) + '% mastered"><i style="width:' + Math.round(st.pct * 100) + '%"></i></div>'
        + '<div class="meta"><span>' + st.lc + '/' + st.ln + ' lessons done</span><span>' + st.mastered + '/' + st.tot + ' mastered · ' + st.c + ' solved</span></div></a>'));
    });
    el.appendChild(grid);
  });
  el.appendChild(h('<div class="two"><div class="panel"><span class="eyebrow">How to use this</span><h3 style="margin:6px 0 8px">Learn, then apply, then explain</h3>'
    + '<ol style="padding-left:1.2em;margin:0;color:var(--muted)"><li>Read a lesson and work its example before opening the solution. Mark it complete when you can explain it.</li><li>Do the module practice set. Levels climb from <b>Concept</b> to <b>Apply</b> to <b>Extend</b>. Only a right answer on your first try counts, and a problem is <b>mastered</b> once you get it right on two different days.</li><li>Open <b>Due today</b> each day: problems come back after 1, 3, 8, 20 and 50 days, sooner if you miss them.</li><li>Finish in the <b>Exam drill</b>: answer out loud, then compare with a model answer and its checklist.</li></ol></div>'
    + '<div class="panel"><span class="eyebrow">The thread through everything</span><h3 style="margin:6px 0 8px">Conservation law + constitutive law + boundary conditions</h3>'
    + '<p class="muted">Tides, tsunamis, glaciers, flexure, plate cooling, post-glacial rebound and eruptions are all the same recipe with different materials and different small parameters. The <a href="#mod-synth">Synthesis</a> module makes that explicit with a concept map and two case studies. The <a href="#formulas">formula sheet</a> collects every key equation.</p></div></div>'));
  view.appendChild(el);
  drawSeismo(document.getElementById("seismo"));
}
function drawSeismo(cv){
  if (!cv) return;
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 600, H = 150;
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); if (!g) return; g.scale(dpr, dpr);
  const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), warn = css("--volc");
  g.strokeStyle = css("--line"); g.lineWidth = 1;
  for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H - 18); g.stroke(); }
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280 - .5;
  const tP = .2 * W, tS = .42 * W, tR = .62 * W, mid = (H - 18) / 2;
  g.beginPath(); g.strokeStyle = ink; g.lineWidth = 1.2;
  for (let x = 0; x < W; x++) {
    let a = rnd() * 1.2;
    if (x > tP) a += 12 * Math.exp(-(x - tP) / 40) * Math.sin((x - tP) * .9) + rnd() * 4 * Math.exp(-(x - tP) / 120);
    if (x > tS) a += 30 * Math.exp(-(x - tS) / 55) * Math.sin((x - tS) * .5) + rnd() * 6 * Math.exp(-(x - tS) / 160);
    if (x > tR) a += 42 * Math.exp(-(x - tR) / 70) * Math.sin((x - tR) * .16 * (1 + (x - tR) / 300));
    x ? g.lineTo(x, mid - a) : g.moveTo(x, mid - a);
  }
  g.stroke();
  g.font = "11px 'IBM Plex Mono', monospace"; g.fillStyle = mut;
  [[tP, "P", acc], [tS, "S", warn], [tR, "Surface waves", ink]].forEach(([x, t, c]) => {
    g.strokeStyle = c; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, 4); g.lineTo(x, H - 18); g.stroke(); g.setLineDash([]);
    g.fillStyle = c; g.fillText(t, x + 4, H - 4);
  });
}

/* ---------- module page ---------- */
function sqClass(r){ return r ? (isMastered(r) ? "ok mastered" : r.c ? "ok" : "tried") : ""; }
function sqTitle(p, k, r){ return "Problem " + (k + 1) + ", " + LVL[p.lvl] + ": " + (!r ? "not started" : isMastered(r) ? "mastered" : r.c ? "solved once" : "attempted"); }
function renderMod(m){
  const st = stats(m), s = state(st);
  const el = h('<div style="--mc:var(--' + m.color + ')"></div>');
  el.innerHTML = '<div class="crumbs"><a href="#home">Course</a> / ' + esc(m.group || "") + '</div>'
    + '<div class="mod-head"><span class="eyebrow">' + esc(m.source || "") + '</span><h1>' + esc(m.title) + '</h1><p>' + tx(m.blurb) + '</p></div>'
    + (m.why ? '<div class="why"><span class="eyebrow">Why it matters in research</span><p style="margin-top:6px">' + tx(m.why) + '</p></div>' : '')
    + '<div class="row" style="justify-content:space-between;max-width:820px;margin-bottom:10px"><h2>Lessons</h2><span class="state ' + s.split(" ")[0] + '">' + s + '</span></div>';
  const ol = h('<ol class="les-list"></ol>');
  m.lessons.forEach((l, i) => ol.appendChild(h('<li><a href="#les-' + l.id + '"><span class="les-num' + (S.l[l.id] ? " done" : "") + '">' + (i + 1) + '</span><span><span class="t">' + esc(l.title) + '</span>' + (l.beyond ? ' <span class="badge-beyond">Beyond the course</span>' : '') + '<span class="s" style="display:block">' + esc(l.summary || "") + '</span></span><span class="m">' + (l.mins || 6) + ' min' + (l.src ? '<br>' + esc(l.src) : '') + '</span></a></li>')));
  el.appendChild(ol);
  if ((m.problems || []).length) {
    const pr = h('<div class="panel" style="max-width:820px;margin-top:22px"><div class="row" style="justify-content:space-between"><div><span class="eyebrow">Practice set</span><h3 style="margin-top:4px">' + m.problems.length + ' problems · ' + st.mastered + ' mastered · ' + st.c + ' solved</h3></div><a class="btn pri" href="#practice-' + m.id + '">Practice</a></div><div class="squares" style="margin-top:14px"></div>'
      + '<p class="muted" style="font-size:.85rem;margin-top:10px">' + [1, 2, 3].map(L => LVL[L] + ": " + m.problems.filter(p => p.lvl === L).length).join(" · ") + (st.oralN ? ' · Orals self-rated: ' + st.oralOk + ' / ' + st.oralN : '') + '</p></div>');
    const sq = $(".squares", pr);
    m.problems.forEach((p, i) => { const r = S.p[p.id]; const b = h('<button type="button" class="sq ' + sqClass(r) + '" title="' + sqTitle(p, i, r) + '" aria-label="' + sqTitle(p, i, r) + '"></button>'); b.onclick = () => { practiceStart = p.id; location.hash = "practice-" + m.id; }; sq.appendChild(b); });
    el.appendChild(pr);
  }
  view.appendChild(el);
}

/* ---------- lesson page ---------- */
function renderLesson(l){
  const m = MOD[l.mod];
  const el = h('<article class="lesson" style="--mc:var(--' + m.color + ')"></article>');
  const lp = (m.problems || []).filter(p => p.lesson === l.id);
  const inline = lp.filter(p => Number.isInteger(p.after) && p.lvl <= 2);
  let html = '<div class="crumbs"><a href="#home">Course</a> / <a href="#mod-' + m.id + '">' + esc(m.title) + '</a> / Lesson ' + (l.idx + 1) + ' of ' + m.lessons.length + '</div>'
    + '<span class="eyebrow">' + esc(l.kind || "Lesson") + ' · ' + (l.mins || 6) + ' min' + (l.src ? ' · from ' + esc(l.src) : '') + '</span>'
    + (l.beyond ? ' <span class="badge-beyond">Beyond the course</span>' : '')
    + '<h1 style="margin-top:6px">' + esc(l.title) + '</h1>'
    + (l.intro ? '<p class="lede">' + tx(l.intro) + '</p>' : '');
  if (l.key) html += '<div class="keybox"><span class="eyebrow">Key idea</span><div class="k">' + tx(l.key) + '</div></div>';
  const secs = l.sections || [];
  secs.forEach((s, i) => {
    html += '<section>' + (s.h ? '<h3>' + tx(s.h) + '</h3>' : '') + tx(s.b) + '</section>';
    if (l.widget && (l.widgetAfter === i)) html += '<div data-widget="' + l.widget + '"></div>';
    if (inline.some(p => Math.min(p.after, secs.length - 1) === i)) html += '<div class="retrieval" data-after="' + i + '"><span class="eyebrow">Quick check</span></div>';
  });
  if (l.widget && l.widgetAfter == null) html += '<div data-widget="' + l.widget + '"></div>';
  (l.examples || (l.example ? [l.example] : [])).forEach(ex => {
    html += '<details class="ex"><summary>Worked example: ' + tx(ex.t || "try it, then open") + '</summary><div class="exb"><div>' + tx(ex.q) + '</div><div class="sol"><span class="eyebrow">Solution</span>' + tx(ex.s) + '</div></div></details>';
  });
  if (l.mistakes) html += '<div class="callout" style="border-left:3px solid var(--bad)"><span class="eyebrow">Common mistakes</span>' + tx(l.mistakes) + '</div>';
  if (l.research) html += '<div class="callout"><span class="eyebrow">In research</span>' + tx(l.research) + '</div>';
  if (l.oral) html += '<div class="callout" style="border-left:3px solid var(--accent)"><span class="eyebrow">An examiner might ask</span><p><b>' + tx(l.oral) + '</b></p><p class="muted" style="font-size:.9rem;margin-top:4px">Answer out loud in under two minutes before moving on. The <a href="#drill">Exam drill</a> has model answers.</p></div>';
  if (l.connects && l.connects.length) html += '<div style="margin-top:20px"><span class="eyebrow">Connects to</span><div class="connects">' + l.connects.filter(id => LES[id]).map(id => '<a class="chip" href="#les-' + id + '" style="--mc:var(--' + MOD[LES[id].mod].color + ')"><span class="pip" style="background:var(--mc)"></span>' + esc(LES[id].title) + '</a>').join("") + '</div></div>';
  el.innerHTML = html;
  el.querySelectorAll(".retrieval").forEach(box => { const i = Number(box.dataset.after); inline.filter(p => Math.min(p.after, secs.length - 1) === i).forEach(p => box.appendChild(problemCard(p))); });
  const rest = lp.filter(p => !inline.includes(p)).sort((a, b) => a.lvl - b.lvl);
  if (rest.length) {
    el.appendChild(h('<h2 style="margin-top:34px">Check your understanding</h2>'));
    rest.slice(0, 3).forEach(p => el.appendChild(problemCard(p)));
    if (rest.length > 3) el.appendChild(h('<p class="muted"><a href="#practice-' + m.id + '">' + (rest.length - 3) + ' more problems on this lesson in the practice set →</a></p>'));
  }
  const prev = m.lessons[l.idx - 1], next = m.lessons[l.idx + 1];
  const foot = h('<div class="les-foot"><div>' + (prev ? '<a class="btn" href="#les-' + prev.id + '">← ' + esc(prev.title) + '</a>' : '<a class="btn" href="#mod-' + m.id + '">← Module overview</a>') + '</div><div class="row"></div></div>');
  const done = h('<button type="button" class="btn" aria-pressed="' + (S.l[l.id] ? "true" : "false") + '"></button>');
  const label = () => { done.textContent = S.l[l.id] ? "✓ Completed" : "Mark complete"; done.setAttribute("aria-pressed", S.l[l.id] ? "true" : "false"); };
  label();
  done.onclick = () => { if (S.l[l.id]) delete S.l[l.id]; else S.l[l.id] = today(); save(); label(); renderSide(lastCur); announce(S.l[l.id] ? "Lesson marked complete." : "Lesson marked not complete."); };
  const nx = h(next ? '<a class="btn pri" href="#les-' + next.id + '">Next: ' + esc(next.title) + ' →</a>' : '<a class="btn pri" href="#practice-' + m.id + '">Practice this module →</a>');
  $(".row", foot).append(done, nx);
  el.appendChild(foot);
  view.appendChild(el);
  el.querySelectorAll("[data-widget]").forEach(w => mountWidget(w.dataset.widget, w));
}

/* ---------- problem card ---------- */
function problemCard(p, onDone){
  const m = MOD[p.mod] || {color:"accent"};
  const el = h('<div class="prob" style="--mc:var(--' + m.color + ')"></div>');
  const t0 = today(), rec0 = S.p[p.id];
  // A miss (or a revealed solution) earlier today blocks first-try credit until the next review.
  const missedToday = !!(rec0 && rec0.last === t0 && rec0.box === 1 && rec0.due && rec0.due > t0 && !rec0.s.includes(t0));
  const card = {subs:0, wrong:0, hints:0, revealed:false, success:false, penal:false, done:false, already:false};
  const hints = Array.isArray(p.hints) ? p.hints : [];
  let sel = null, inp = null, lastInput = "";
  const head = '<div class="ph"><span class="lvl-pill lvl' + p.lvl + '">' + (LVL[p.lvl] || "") + '</span>'
    + (p.skill && p.skill !== LVL[p.lvl] ? '<span class="skill-text">Skill: ' + esc(p.skill) + '</span>' : '')
    + '<span class="due-wrap">' + dueBadge(rec0) + '</span>' + (p.src ? '<span class="src">' + esc(p.src) + '</span>' : '') + '</div>';
  el.innerHTML = head + '<div class="q">' + tx(p.q) + '</div><div class="ans"></div><div class="row btns" style="margin-top:6px"></div><div class="fbz" role="status" aria-live="polite"></div><div class="hints"></div><div class="solz"></div>';
  const ans = $(".ans", el), btns = $(".btns", el), fbz = $(".fbz", el), hintz = $(".hints", el), solz = $(".solz", el);
  let mcBtns = [], order = [];
  if (p.type === "mc") {
    order = shuffle(p.choices.map((_, i) => i));
    const wrap = h('<div class="choices" role="radiogroup" aria-label="Answer choices"></div>');
    const select = (k, focus) => { if (card.done) { if (focus) mcBtns[k].focus(); return; } sel = order[k]; mcBtns.forEach((x, j) => { x.classList.toggle("sel", j === k); x.setAttribute("aria-checked", String(j === k)); x.tabIndex = j === k ? 0 : -1; }); if (focus) mcBtns[k].focus(); };
    mcBtns = order.map((ci, k) => {
      const b = h('<button type="button" class="choice" role="radio" aria-checked="false" tabindex="' + (k === 0 ? 0 : -1) + '" data-ci="' + ci + '"><span class="ltr" aria-hidden="true">' + "ABCDEFGH"[k] + '</span><span>' + tx(p.choices[ci]) + '</span></button>');
      b.onclick = () => select(k);
      wrap.appendChild(b); return b;
    });
    wrap.addEventListener("keydown", e => {
      const k = mcBtns.indexOf(document.activeElement); if (k < 0) return;
      const n = mcBtns.length, map = {ArrowDown:(k + 1) % n, ArrowRight:(k + 1) % n, ArrowUp:(k - 1 + n) % n, ArrowLeft:(k - 1 + n) % n, Home:0, End:n - 1};
      if (e.key in map) { e.preventDefault(); select(map[e.key], true); }
    });
    ans.appendChild(wrap);
  } else if (p.type === "num") {
    const id = "in-" + p.id + "-" + (++cardN), help = unitHelp(p);
    const r = h('<div class="numrow"><label for="' + id + '" class="muted" style="font-size:.9rem">Your answer</label><input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="e.g. 4.2, 3e5 or 3×10⁵"' + (help ? ' aria-describedby="' + id + '-h"' : '') + '><span class="unit">' + tx(p.unit || "") + '</span></div>');
    ans.appendChild(r);
    if (help) ans.appendChild(h('<p class="unit-help" id="' + id + '-h">' + esc(help) + '</p>'));
    inp = $("input", r);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") check(); });
  } else {
    ans.appendChild(h('<textarea class="notes" aria-label="Your answer" placeholder="Sketch your answer: the governing balance, the estimate, the assumptions."></textarea>'));
  }
  const bCheck = h('<button type="button" class="btn pri sm">' + (p.type === "oral" ? "Compare with model answer" : "Check") + '</button>');
  const bHint = h('<button type="button" class="btn sm">Hint (1 of ' + hints.length + ')</button>');
  const bSol = h('<button type="button" class="btn sm">Show solution</button>');
  btns.append(bCheck);
  if (hints.length && p.type !== "oral") btns.append(bHint);
  if (p.type !== "oral") btns.append(bSol);
  bCheck.onclick = check; bSol.onclick = showSol;
  bHint.onclick = () => {
    if (card.hints >= hints.length) return;
    const k = card.hints++;
    hintz.appendChild(h('<div class="hint"><span class="hint-lvl">Hint ' + (k + 1) + ' of ' + hints.length + ' · ' + (HINT_LBL[k] || "Hint") + '</span> ' + tx(hints[k]) + '</div>'));
    if (card.hints >= hints.length) bHint.disabled = true;
    else bHint.textContent = "Next hint" + (card.hints === 1 && !card.subs ? " (ends first-try credit)" : "");
  };
  const fb = (cls, html) => { fbz.innerHTML = '<div class="fb ' + cls + '">' + html + '</div>'; };
  const refreshBadge = () => { const w = $(".due-wrap", el); if (w) w.innerHTML = dueBadge(S.p[p.id]); };
  function credit(rec){
    const t = today();
    rec.c = true; rec.miss = false;
    if (!rec.s.includes(t)) { rec.s = rec.s.concat(t).sort().slice(-10); setBox(rec, Math.min(5, rec.box + 1)); card.success = true; }
    else card.already = true;
    if (p.lesson && LES[p.lesson] && !S.l[p.lesson]) S.l[p.lesson] = t;
  }
  function markChoices(showRight){
    mcBtns.forEach(b => { const ci = Number(b.dataset.ci); b.classList.toggle("wrong", ci === sel && sel !== p.ans); if (showRight || sel === p.ans) b.classList.toggle("right", ci === p.ans); });
  }
  function whyOf(ci){ return Array.isArray(p.why) && p.why[ci] ? '<div class="why">' + tx(p.why[ci]) + '</div>' : ""; }
  function check(){
    if (p.type === "oral") return oralCheck();
    if (card.done) return;
    let v;
    if (p.type === "mc") { if (sel == null) { fb("no", "Pick an answer first."); return; } v = sel; }
    else { const r = parseNumX(inp.value, p); if (r.v == null) { fb("no", esc(r.err || "Enter a number, e.g. 4.2, 3e5 or 3×10⁵.")); return; } v = r.v; lastInput = inp.value.trim(); }
    const res = grade(p, v), first = card.subs === 0, rec = getP(p.id), t = today();
    card.subs++; rec.a++; rec.last = t; logAct(res.ok);
    let note = "";
    if (first) {
      if (res.ok && !card.revealed && card.hints <= 1 && !missedToday) credit(rec);
      else {
        setBox(rec, 1); card.penal = true; rec.miss = true;
        if (res.ok) note = card.revealed ? "The solution was shown, so this does not count toward mastery." : card.hints > 1 ? "You opened two or more hints, so this does not count toward mastery." : "You missed this one earlier today, so it counts at the next review.";
      }
    } else if (res.ok) note = "Only a first-try answer counts toward mastery. This problem comes back " + inDays(rec.due) + ".";
    save();
    if (res.ok) {
      const refTxt = p.type === "num" ? " Reference answer: " + fmt(p.ans) + " " + esc(p.unitText || stripTex(p.unit)) + "." : "";
      const mast = card.success ? (isMastered(rec) ? " Mastered: right on two different days." : " First try: this counts. Get it right again " + inDays(rec.due) + " to master it.") : card.already ? " Already counted today. Come back " + inDays(rec.due) + " to master it." : "";
      fb("ok", '<b>Correct.</b>' + refTxt + mast + (note ? " " + note : ""));
      if (p.type === "mc") { markChoices(true); const w = whyOf(p.ans); if (w) fbz.firstChild.insertAdjacentHTML("beforeend", w); }
      showSolSoft();
      card.done = true; bCheck.disabled = true;
      mcBtns.forEach(b => { b.setAttribute("aria-disabled", "true"); b.onclick = null; });
      if (inp) inp.readOnly = true;
    } else {
      card.wrong++;
      let html;
      if (p.type === "mc") { markChoices(card.wrong >= 2 || card.revealed); html = '<b>Not quite.</b>' + whyOf(sel); }
      else html = (res.near ? '<b>Right order of magnitude.</b> Refine your numbers.' : '<b>Not quite.</b>') + (res.diag && !res.near ? ' <span class="diag">' + esc(res.diag) + '</span>' : '');
      if (card.wrong >= 2) {
        if (p.type === "num") { const pct = Math.round(res.rel * 100); html += '<div class="ref">Reference answer: <b>' + fmt(p.ans) + " " + esc(p.unitText || stripTex(p.unit)) + '</b>. Your answer is ' + (isFinite(pct) ? Math.abs(pct) + "% " + (pct > 0 ? "higher" : "lower") : "far off") + '.</div>'; }
        else html += '<div class="ref">The right answer is now highlighted.</div>';
      } else html += ' ' + (hints.length && card.hints < hints.length ? "Try a hint, then check again." : "Check again, or open the solution to see the reasoning.");
      fb(res.near ? "near" : "no", html);
      if (card.wrong >= 2) addReport();
    }
    refreshBadge();
    if (onDone) onDone(res.ok);
  }
  function addReport(){
    if ($(".report-btn", el)) return;
    const rec = S.p[p.id];
    const b = h('<button type="button" class="btn sm report-btn">' + (rec && rec.flag ? "Reported: you think the reference answer is wrong" : "I think the reference answer is wrong") + '</button>');
    b.disabled = !!(rec && rec.flag);
    b.onclick = () => {
      const r = getP(p.id); r.flag = {at:today(), v:(p.type === "mc" ? "choice " + (sel == null ? "?" : sel) : lastInput).slice(0, 60)}; save();
      b.textContent = "Reported. The flag is saved in your progress file; export it from the Progress page to share it."; b.disabled = true;
      announce("Report saved.");
    };
    fbz.appendChild(b);
  }
  function showSol(){
    if (card.revealed) return;
    card.revealed = true;
    if (!card.success && !card.already && !card.penal) { const rec = getP(p.id); rec.last = today(); rec.miss = true; setBox(rec, 1); card.penal = true; save(); refreshBadge(); if (onDone) onDone(false); }
    solz.appendChild(h('<div class="sol"><span class="eyebrow">Solution</span>' + tx(p.sol) + '</div>'));
    if (p.type === "mc") { markChoices(true); }
    bSol.disabled = true;
  }
  function showSolSoft(){ if (!$(".sol", solz)) solz.appendChild(h('<div class="sol"><span class="eyebrow">Why</span>' + tx(p.sol) + '</div>')); bSol.disabled = true; }
  function oralCheck(){
    if (card.revealed) return; card.revealed = true; bCheck.disabled = true;
    solz.appendChild(h('<div class="sol"><span class="eyebrow">Model answer</span>' + tx(p.sol) + '</div>'));
    solz.appendChild(rubricBox(Array.isArray(p.rubric) && p.rubric.length ? p.rubric : DEFAULT_RUBRIC, (ok, n) => {
      const need = Math.ceil(.75 * n), pass = ok >= need, rec = getP(p.id), t = today(), first = card.subs === 0;
      card.subs++; rec.a++; rec.last = t; S.o[p.id] = {at:t, ok, n}; logAct(pass);
      if (first) { if (pass && !missedToday) credit(rec); else setBox(rec, 1); }
      save(); refreshBadge();
      if (onDone) onDone(pass);
      return pass ? '<div class="fb ok">Self-check passed: ' + ok + ' of ' + n + ' points. Orals are counted apart from mastery. Answer it again ' + inDays(rec.due) + '.</div>'
                  : '<div class="fb no">' + ok + ' of ' + n + ' points; ' + need + ' are needed. Reread the linked lesson and try again later.</div>';
    }));
  }
  if (p.lesson && LES[p.lesson]) el.appendChild(h('<p class="src" style="margin-top:12px">Review: <a href="#les-' + p.lesson + '">' + esc(LES[p.lesson].title) + '</a></p>'));
  return el;
}
let cardN = 0;
/* Checklist of criteria for an oral answer; onSave(ok, n) returns feedback HTML. */
function rubricBox(items, onSave){
  const n = Math.min(items.length, 10), id = "rb" + (++cardN);
  const box = h('<fieldset class="rubric"><legend>Check what your answer covered (' + Math.ceil(.75 * n) + ' of ' + n + ' to pass)</legend></fieldset>');
  items.slice(0, n).forEach((t, i) => box.appendChild(h('<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" id="' + id + '-' + i + '"><span>' + tx(t) + '</span></label>')));
  const b = h('<button type="button" class="btn sm">Save self-check</button>'), out = h('<div role="status" aria-live="polite"></div>');
  b.onclick = () => { const ok = box.querySelectorAll("input:checked").length; out.innerHTML = onSave(ok, n); b.disabled = true; box.querySelectorAll("input").forEach(x => { x.disabled = true; }); };
  box.append(b, out);
  return box;
}

/* ---------- practice ---------- */
let practiceStart = null;
function renderPractice(id){
  const isMixed = id === "mixed", isDue = id === "due", m = MOD[id];
  let pool;
  if (isDue) pool = dueProblems();
  else if (isMixed) {
    const due = dueProblems(), all = Object.values(PROB), seen = new Set(due.map(p => p.id));
    const fresh = shuffle(all.filter(p => !seen.has(p.id) && !S.p[p.id]));
    const restP = shuffle(all.filter(p => !seen.has(p.id) && S.p[p.id] && !isMastered(S.p[p.id]))).concat(shuffle(all.filter(p => !seen.has(p.id) && isMastered(S.p[p.id]))));
    pool = due.concat(fresh, restP).slice(0, 12);
  } else pool = m.problems.slice();
  let lv = 0, i = 0;
  if (practiceStart) { const k = pool.findIndex(p => p.id === practiceStart); if (k >= 0) i = k; practiceStart = null; }
  const el = h('<div style="max-width:820px;' + (m ? '--mc:var(--' + m.color + ')' : '') + '"></div>');
  el.innerHTML = '<div class="crumbs"><a href="#home">Course</a>' + (m ? ' / <a href="#mod-' + m.id + '">' + esc(m.title) + '</a>' : '') + '</div>'
    + '<span class="eyebrow">' + (isMixed ? "Interleaved across all modules · due first, then unseen" : isDue ? "Spaced review · items whose review date has come" : "Practice set") + '</span><h1 style="margin-top:6px">' + (isMixed ? "Mixed review" : isDue ? "Due today" : esc(m.title)) + '</h1>'
    + '<div class="filters" role="group" aria-label="Filter by level"></div><div class="squares" style="margin:6px 0 4px"></div><div class="slot"></div>'
    + '<div class="row" style="justify-content:space-between;margin-top:6px"><button type="button" class="btn prev">← Previous</button><span class="muted pos mono" style="font-size:.85rem"></span><button type="button" class="btn pri next">Next →</button></div>'
    + (isMixed ? '<p style="margin-top:16px"><button type="button" class="btn sm reshuf">Draw a new set</button></p>' : '');
  if (isDue && !pool.length) {
    const nd = dueDrill().length;
    const next = Object.values(S.p).map(r => r.due).filter(Boolean).sort()[0];
    el.innerHTML = '<div class="crumbs"><a href="#home">Course</a></div><span class="eyebrow">Spaced review</span><h1 style="margin-top:6px">Due today</h1>'
      + '<p class="muted" style="margin:12px 0">Nothing is due today.' + (next ? ' Your next problem review is ' + inDays(next) + ' (' + niceDate(next) + ').' : ' Solve problems in a practice set and they will come back here on a schedule.') + '</p>'
      + '<p class="row">' + (nd ? '<a class="btn pri" href="#drill">' + plural(nd, "drill card") + ' due</a>' : '') + '<a class="btn" href="#practice-mixed">Mixed review</a></p>';
    view.appendChild(el); return;
  }
  const filt = $(".filters", el), sqs = $(".squares", el), slot = $(".slot", el);
  const list = () => pool.filter(p => !lv || p.lvl === lv);
  ["All", "Concept", "Apply", "Extend"].forEach((t, k) => { const b = h('<button type="button" class="' + (k === 0 ? "on" : "") + '" aria-pressed="' + (k === 0) + '">' + t + '</button>'); b.onclick = () => { lv = k; i = 0; filt.querySelectorAll("button").forEach((x, j) => { x.classList.toggle("on", j === k); x.setAttribute("aria-pressed", String(j === k)); }); draw(); }; filt.appendChild(b); });
  function draw(){
    const L = list();
    sqs.innerHTML = "";
    L.forEach((p, k) => { const r = S.p[p.id]; const b = h('<button type="button" class="sq ' + sqClass(r) + (k === i ? " cur" : "") + '" aria-label="' + sqTitle(p, k, r) + '"' + (k === i ? ' aria-current="true"' : '') + '></button>'); b.onclick = () => { i = k; draw(); }; sqs.appendChild(b); });
    slot.innerHTML = "";
    if (!L.length) { slot.appendChild(h('<p class="muted">No problems at this level here.</p>')); $(".pos", el).textContent = ""; return; }
    i = Math.max(0, Math.min(i, L.length - 1));
    const p = L[i];
    if (isMixed || isDue) slot.appendChild(h('<span class="chip" style="margin-top:8px;--mc:var(--' + MOD[p.mod].color + ')"><span class="pip" style="background:var(--mc)"></span>' + esc(MOD[p.mod].title) + '</span>'));
    slot.appendChild(problemCard(p, () => { const r = S.p[p.id]; const b = sqs.children[i]; if (b) { b.className = "sq cur " + sqClass(r); b.setAttribute("aria-label", sqTitle(p, i, r)); } renderSide(lastCur); }));
    $(".pos", el).textContent = (i + 1) + " / " + L.length;
    $(".prev", el).disabled = i === 0; $(".next", el).disabled = i === L.length - 1;
  }
  $(".prev", el).onclick = () => { i--; draw(); window.scrollTo(0, 0); };
  $(".next", el).onclick = () => { i++; draw(); window.scrollTo(0, 0); };
  if (isMixed) $(".reshuf", el).onclick = () => route();
  view.appendChild(el); draw();
}

/* ---------- drill ---------- */
function drillMins(d){ const m = Number(d.mins); if (m > 0 && m <= 30) return m; return ({Derive:5, Estimate:3, Hertz:3})[d.cat] || 2; }
const RATE = {n:"nailed", s:"shaky", m:"missed"};
function renderDrill(){
  const D = DRILL, t = today();
  const cats = [...new Set(D.map(d => d.cat))];
  let cat = "All", stat = "all", i = 0, timer = null, tleft = 0, curId = null, noteT = null, mock = null;
  const due = dueDrill(), dueIds = new Set(due.map(d => d.id));
  const order = due.concat(shuffle(D.filter(d => !dueIds.has(d.id) && !(S.d[d.id] && S.d[d.id].r))), shuffle(D.filter(d => !dueIds.has(d.id) && S.d[d.id] && S.d[d.id].r)));
  const el = h('<div style="max-width:820px"></div>');
  el.innerHTML = '<span class="eyebrow">Qualifying exam · fellowship interview</span><h1 style="margin-top:6px">Exam &amp; interview drill</h1>'
    + '<p class="muted" style="margin:12px 0 16px;max-width:68ch">Panels probe whether you can reason from first principles, estimate fast, and connect your field to physics. Answer each question out loud with the timer running, then compare with the model answer, tick its checklist and rate yourself honestly. Missed and shaky questions come back first.</p>'
    + '<details class="ex"><summary>A structure for any oral answer</summary><div class="exb"><ol style="padding-left:1.2em;margin:0"><li><b>Name the balance.</b> “This is a force balance between buoyancy and viscous drag…”</li><li><b>Write the one equation</b> that captures it, and define terms.</li><li><b>Put in numbers</b> to one significant figure. Say the answer with units.</li><li><b>State the assumption that could break</b> and what happens if it does.</li><li><b>Tie to an observation</b> or dataset (GPS, tide gauges, seismograms, InSAR, heat flow).</li></ol><p class="muted" style="margin-top:10px">If you get stuck, say what you would need to know and how you would estimate it. Panels reward visible reasoning more than a memorised result.</p></div></details>'
    + '<div class="filters cats" role="group" aria-label="Category"></div><div class="row" style="justify-content:space-between;gap:8px"><div class="filters stats" role="group" aria-label="Review status"></div><button type="button" class="btn sm mockgo">Mock exam: 5 questions</button></div>'
    + '<p class="mono muted tally" style="font-size:.85rem;margin:4px 0 10px"></p><div class="slot"></div>';
  const fc = $(".cats", el), fs = $(".stats", el), slot = $(".slot", el);
  const pill = (box, label, on, fn) => { const b = h('<button type="button" class="' + (on ? "on" : "") + '" aria-pressed="' + on + '">' + esc(label) + '</button>'); b.onclick = () => { box.querySelectorAll("button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }); fn(); }; box.appendChild(b); };
  ["All"].concat(cats).forEach(c => pill(fc, c, c === "All", () => { cat = c; i = 0; draw(); }));
  [["all", "All"], ["due", "Due"], ["weak", "Missed + Shaky"], ["new", "Never seen"]].forEach(([k, lbl]) => pill(fs, lbl, k === "all", () => { stat = k; i = 0; draw(); }));
  function statOk(d){
    const r = S.d[d.id], td = today();
    if (stat === "due") return !!(r && r.r && r.due && r.due <= td);
    if (stat === "weak") return !!(r && (r.r === "m" || r.r === "s"));
    if (stat === "new") return !(r && r.r);
    return true;
  }
  function list(){ return order.filter(d => (cat === "All" || d.cat === cat) && statOk(d)); }
  function tally(){
    const inCat = D.filter(d => cat === "All" || d.cat === cat), rs = inCat.map(d => S.d[d.id]).filter(r => r && r.r), wk = addDays(today(), -7);
    const nDue = inCat.filter(d => { const r = S.d[d.id]; return r && r.r && r.due && r.due <= today(); }).length;
    $(".tally", el).textContent = "Nailed " + rs.filter(x => x.r === "n").length + " · Shaky " + rs.filter(x => x.r === "s").length + " · Missed " + rs.filter(x => x.r === "m").length
      + " · Due " + nDue + " · Never seen " + (inCat.length - rs.length) + " · Rated in the last 7 days " + rs.filter(x => x.last && x.last >= wk).length;
  }
  function stopTimer(){ clearInterval(timer); timer = null; }
  function startTimer(sec, tEl){
    stopTimer(); tleft = sec;
    const show = () => { tEl.textContent = Math.floor(tleft / 60) + ":" + String(tleft % 60).padStart(2, "0"); };
    show(); announce("Timer started: " + plural(Math.round(sec / 60), "minute") + ".");
    timer = setInterval(() => {
      tleft--; show();
      if (tleft === 30) announce("30 seconds left.");
      if (tleft <= 0) { stopTimer(); tEl.textContent = "Time. Wrap up in one sentence."; announce("Time is up. Wrap up in one sentence."); }
    }, 1000);
  }
  function flushNotes(){ if (noteT) { clearTimeout(noteT); noteT = null; save(); } }
  onLeave(() => { stopTimer(); flushNotes(); });
  function notesBox(d){
    const ta = h('<textarea class="notes" aria-label="Your notes for this question" placeholder="Optional: jot the equation and the number you would say. Notes are kept for this question."></textarea>');
    ta.value = (S.d[d.id] && S.d[d.id].notes) || "";
    ta.addEventListener("input", () => { const r = getD(d.id); r.notes = ta.value.slice(0, 2000); if (!r.r && !r.notes && !r.due && !r.k) delete S.d[d.id]; clearTimeout(noteT); noteT = setTimeout(() => { noteT = null; save(); }, 400); });
    ta.addEventListener("blur", flushNotes);
    return ta;
  }
  function chips(d){
    const mm = MOD[d.mod], r = S.d[d.id];
    return '<span class="chip">' + esc(d.cat) + '</span>' + (mm ? '<span class="chip"><span class="pip" style="background:var(--mc)"></span>' + esc(mm.title) + '</span>' : '')
      + (r && r.r ? '<span class="state">last: ' + RATE[r.r] + (r.due ? ' · review ' + inDays(r.due) : '') + '</span>' : '');
  }
  function answerBlock(d, ma){
    ma.appendChild(h('<div class="sol"><span class="eyebrow">Model answer</span>' + tx(d.a) + '</div>'));
    if (d.follow) ma.appendChild(h('<div class="callout" style="border-left:3px solid var(--warn)"><span class="eyebrow">Likely follow-up: answer it out loud first</span>' + tx(d.follow) + (d.followA ? '<details style="margin-top:6px"><summary style="cursor:pointer">Show a good response</summary><div style="margin-top:6px">' + tx(d.followA) + '</div></details>' : '') + '</div>'));
    if (d.lesson && LES[d.lesson]) ma.appendChild(h('<p class="src">Review: <a href="#les-' + d.lesson + '">' + esc(LES[d.lesson].title) + '</a></p>'));
  }
  function rateRow(d, after){
    const items = Array.isArray(d.rubric) && d.rubric.length ? d.rubric : DEFAULT_RUBRIC;
    const box = h('<fieldset class="rubric"><legend>Checklist: what did your answer cover?</legend></fieldset>');
    items.slice(0, 10).forEach(c => box.appendChild(h('<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox"><span>' + tx(c) + '</span></label>')));
    const hint = h('<p class="muted" style="font-size:.88rem;margin-top:6px"></p>');
    const upd = () => { const k = box.querySelectorAll("input:checked").length, n = items.length, need = Math.ceil(.75 * n); hint.textContent = k + " of " + n + " ticked. " + (k >= need ? "That suggests Nailed." : k >= Math.ceil(n / 2) ? "That suggests Shaky." : "That suggests Missed."); };
    box.addEventListener("change", upd); box.appendChild(hint); upd();
    const rate = h('<div class="row rate" role="group" aria-label="Rate yourself" style="margin-top:10px"><span class="muted" style="font-size:.9rem">Rate yourself:</span></div>');
    const out = h('<div role="status" aria-live="polite"></div>');
    let snap = null;   // record before the first rating on this card: a re-click changes the rating, it does not stack promotions
    [["n", "Nailed it"], ["s", "Shaky"], ["m", "Missed"]].forEach(([k, lbl]) => {
      const b = h('<button type="button" class="btn sm">' + lbl + '</button>');
      b.onclick = () => {
        const r = getD(d.id);
        if (!snap) snap = {box:r.box, k:r.k};
        r.r = k; r.k = snap.k + 1; r.last = today(); setBox(r, k === "n" ? Math.min(5, snap.box + 1) : k === "s" ? 2 : 1); save();
        rate.querySelectorAll("button").forEach(x => { x.classList.toggle("pri", x === b); x.setAttribute("aria-pressed", String(x === b)); });
        out.innerHTML = '<p class="fb ' + (k === "n" ? "ok" : k === "s" ? "near" : "no") + '">Saved: ' + RATE[k] + '. Next review ' + inDays(r.due) + ' (' + niceDate(r.due) + ').</p>';
        tally(); if (after) after();
      };
      rate.appendChild(b);
    });
    const wrap = h('<div></div>'); wrap.append(box, rate, out); return wrap;
  }
  function draw(){
    stopTimer(); flushNotes(); tally();
    if (mock) return drawMock();
    const L = list(); slot.innerHTML = "";
    if (!L.length) { slot.appendChild(h('<p class="muted">No questions match these filters' + (stat === "due" ? ": nothing is due today." : ".") + '</p>')); return; }
    i = (i + L.length) % L.length;
    const d = L[i], mm = MOD[d.mod], mins = drillMins(d); curId = d.id;
    const card = h('<div class="drill-card" style="--mc:var(--' + (mm ? mm.color : "accent") + ')"><div class="row" style="justify-content:space-between"><div class="row">' + chips(d) + '</div><span class="mono muted" style="font-size:.85rem">' + (i + 1) + ' / ' + L.length + '</span></div>'
      + '<div class="drill-q">' + tx(d.q) + '</div>'
      + '<div class="row"><button type="button" class="btn sm go">Start ' + mins + '-minute timer</button><span class="timer" aria-hidden="true">' + mins + ':00</span></div>'
      + '<div class="nb"></div><div class="row"><button type="button" class="btn pri rev">Reveal model answer</button><button type="button" class="btn nx">Skip →</button></div><div class="ma"></div></div>');
    $(".nb", card).appendChild(notesBox(d));
    const tEl = $(".timer", card);
    $(".go", card).onclick = () => startTimer(mins * 60, tEl);
    $(".nx", card).onclick = () => { i++; draw(); };
    $(".rev", card).onclick = e => {
      stopTimer(); e.currentTarget.disabled = true;
      const ma = $(".ma", card);
      answerBlock(d, ma);
      const nxt = h('<button type="button" class="btn pri" style="margin-top:12px">Next question →</button>');
      nxt.onclick = () => { const L2 = list(), k = L2.findIndex(x => x.id === curId); i = k >= 0 ? k + 1 : i; draw(); };
      ma.appendChild(rateRow(d, () => nxt.focus()));
      ma.appendChild(nxt);
      $(".nx", card).textContent = "Skip without rating →";
    };
    slot.appendChild(card);
  }
  $(".mockgo", el).onclick = () => {
    const L = list().length >= 5 ? list() : D;
    mock = {items:shuffle(L).slice(0, 5), k:0, done:false};
    draw();
  };
  function drawMock(){
    slot.innerHTML = "";
    const n = mock.items.length;
    if (!n) { mock = null; return draw(); }
    if (!mock.done) {
      const d = mock.items[mock.k], mins = drillMins(d), mm = MOD[d.mod];
      const card = h('<div class="drill-card mock" style="--mc:var(--' + (mm ? mm.color : "accent") + ')"><div class="row" style="justify-content:space-between"><span class="eyebrow">Mock exam · question ' + (mock.k + 1) + ' of ' + n + ' · no answers until the end</span><span class="timer">' + mins + ':00</span></div>'
        + '<div class="row" style="margin-top:6px">' + chips(d) + '</div><div class="drill-q">' + tx(d.q) + '</div><div class="nb"></div>'
        + '<div class="row"><button type="button" class="btn pri nx">' + (mock.k + 1 < n ? "Next question →" : "Finish and see answers") + '</button><button type="button" class="btn quit">Stop the mock exam</button></div></div>');
      $(".nb", card).appendChild(notesBox(d));
      $(".nx", card).onclick = () => { flushNotes(); if (mock.k + 1 < n) mock.k++; else mock.done = true; draw(); };
      $(".quit", card).onclick = () => { mock = null; draw(); };
      slot.appendChild(card);
      startTimer(mins * 60, $(".timer", card));
      return;
    }
    const wrap = h('<div class="mock"><h2>Mock exam: debrief</h2><p class="muted" style="margin:6px 0 12px">For each question: read your notes, answer the follow-up out loud before opening it, then tick the checklist and rate yourself.</p></div>');
    mock.items.forEach((d, k) => {
      const notes = (S.d[d.id] && S.d[d.id].notes) || "";
      const c = h('<div class="drill-card" style="margin:12px 0"><span class="eyebrow">Question ' + (k + 1) + '</span><div class="drill-q" style="font-size:1.15rem">' + tx(d.q) + '</div>' + (notes ? '<p class="muted"><b>Your notes:</b> ' + esc(notes) + '</p>' : '') + '<div class="ma"></div></div>');
      const ma = $(".ma", c); answerBlock(d, ma); ma.appendChild(rateRow(d));
      wrap.appendChild(c);
    });
    const back = h('<button type="button" class="btn pri">Back to the drill</button>'); back.onclick = () => { mock = null; draw(); };
    wrap.appendChild(back);
    slot.appendChild(wrap);
  }
  view.appendChild(el); draw();
}

/* ---------- progress, export, import, reset (SPEC 3.11) ---------- */
function download(blob, name){
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function pickData(st){ const v = validateState(st); return {v:2, p:v.p, l:v.l, d:v.d, o:v.o, log:v.log, last:v.last}; }
function countsOf(data){ return {problems:Object.keys(data.p).length, lessons:Object.keys(data.l).length, drill:Object.values(data.d).filter(r => r.r).length}; }
function exportData(){ const data = pickData(S); return {app:"earth-mechanics-academy", kind:"progress", v:2, exported:new Date().toISOString(), counts:countsOf(data), data}; }
function exportProgress(){
  const env = exportData();
  download(new Blob([JSON.stringify(env, null, 1)], {type:"application/json"}), "ema-progress-" + today() + ".json");
  S.exported = env.exported; save();
  return env;
}
/* Returns a validated v2 state, or null if this is not a progress file. */
function readImport(obj){
  if (!isObj(obj)) return null;
  const has = o => isObj(o) && (isObj(o.p) || isObj(o.l) || isObj(o.d));
  if (obj.app === "earth-mechanics-academy") return has(obj.data) ? fromAny(obj.data) : null;
  if (has(obj)) return fromAny(obj);
  return null;
}
function backup(){ try { localStorage.setItem(KEY_BAK, JSON.stringify(S)); return true; } catch(e) { return false; } }
function applyImport(st){ backup(); const ex = S.exported; S = st; S.exported = S.exported || ex; corruptRaw = null; save(); }
function importText(text){ let o; try { o = JSON.parse(text); } catch(e) { return false; } const st = readImport(o); if (!st) return false; applyImport(st); route(); return true; }
function renderProgress(){
  const t = today();
  const el = h('<div class="progress-page" style="max-width:980px"></div>');
  const allP = Object.values(PROB), graded = allP.filter(p => p.type !== "oral");
  const nMast = graded.filter(p => isMastered(S.p[p.id])).length, nSolved = graded.filter(p => S.p[p.id] && S.p[p.id].c).length;
  const orals = allP.filter(p => p.type === "oral"), nLes = Object.keys(LES).filter(id => S.l[id]).length;
  const nDueP = dueProblems().length, nDueD = dueDrill().length;
  let exam = null; try { exam = dateOr(localStorage.getItem(KEY_EXAM)); } catch(e) {}
  el.innerHTML = '<span class="eyebrow">Dashboard</span><h1 style="margin-top:6px">Your progress</h1>'
    + '<p class="muted" style="margin:8px 0 16px">Progress is saved in this browser only. Export it to keep a backup or to move it to another device. Last saved: ' + (S.updated ? new Date(S.updated).toLocaleString("en-GB") : "—") + '. Last export: ' + (S.exported ? new Date(S.exported).toLocaleString("en-GB") : "never") + '.' + (storageOK ? '' : ' <b>This browser is not saving progress right now (private mode or storage blocked).</b>') + '</p>'
    + '<div class="dash-grid"></div>';
  const grid = $(".dash-grid", el);
  const card = (title, body, cls) => { const c = h('<section class="dash-card' + (cls ? " " + cls : "") + '"><h2 style="font-size:1.05rem">' + title + '</h2></section>'); c.insertAdjacentHTML("beforeend", body); grid.appendChild(c); return c; };
  card("Summary", '<ul style="list-style:none;padding:0;margin:8px 0 0;line-height:1.9">'
    + '<li><b>' + nMast + '</b> / ' + graded.length + ' problems mastered (right on two different days)</li>'
    + '<li><b>' + nSolved + '</b> solved at least once on the first try</li>'
    + '<li><b>' + orals.filter(p => S.o[p.id] || (S.p[p.id] && S.p[p.id].a)).length + '</b> / ' + orals.length + ' orals self-rated · <b>' + orals.filter(p => oralOk(p.id)).length + '</b> passed</li>'
    + '<li><b>' + nLes + '</b> / ' + Object.keys(LES).length + ' lessons completed</li>'
    + '<li><b>' + DRILL.filter(d => S.d[d.id] && S.d[d.id].r).length + '</b> / ' + DRILL.length + ' drill questions rated</li></ul>'
    + '<p class="row" style="margin-top:10px"><a class="btn pri sm" href="#practice-due">Problems due today: ' + nDueP + '</a><a class="btn sm" href="#drill">Drill cards due: ' + nDueD + '</a></p>');
  // activity, last 30 days
  const days = []; for (let k = 29; k >= 0; k--) days.push(addDays(t, -k));
  const mx = Math.max(1, ...days.map(d => (S.log[d] || {}).a || 0)), bw = 12, H = 90;
  let svg = '<svg class="plot" viewBox="0 0 ' + (days.length * bw + 4) + ' ' + (H + 16) + '" role="img" aria-label="Answers per day over the last 30 days; ' + days.reduce((s, d) => s + ((S.log[d] || {}).a || 0), 0) + ' answers in total">';
  days.forEach((d, k) => { const e = S.log[d] || {a:0, ok:0}, ha = e.a / mx * H, ho = e.ok / mx * H, x = 2 + k * bw;
    svg += '<rect x="' + x + '" y="' + (H - ha) + '" width="' + (bw - 3) + '" height="' + ha + '" fill="var(--line)"><title>' + d + ': ' + e.a + ' answers, ' + e.ok + ' right</title></rect><rect x="' + x + '" y="' + (H - ho) + '" width="' + (bw - 3) + '" height="' + ho + '" fill="var(--good, var(--accent))"/>'; });
  svg += '<text x="2" y="' + (H + 13) + '">' + niceDate(days[0]) + '</text><text x="' + (days.length * bw) + '" y="' + (H + 13) + '" text-anchor="end">today</text></svg>';
  card("Activity, last 30 days", '<p class="muted" style="font-size:.85rem">Grey: answers. Green: right answers.</p>' + svg);
  // per module
  let tb = '<div class="tscroll"><table class="t"><thead><tr><th>Module</th><th>Mastered</th><th>Solved / tried</th><th>Orals</th><th>Drill N · S · M</th></tr></thead><tbody>';
  MODS.forEach(m => { const st = stats(m), dr = DRILL.filter(d => d.mod === m.id).map(d => S.d[d.id]).filter(r => r && r.r);
    tb += '<tr><td><a href="#mod-' + m.id + '">' + esc(m.title) + '</a></td><td class="n">' + st.mastered + '/' + st.tot + ' (' + Math.round(st.pct * 100) + '%)</td><td class="n">' + st.c + '/' + st.a + '</td><td class="n">' + st.oralOk + '/' + st.oralN + '</td><td class="n">' + ["n", "s", "m"].map(k => dr.filter(r => r.r === k).length).join(" · ") + '</td></tr>'; });
  card("By module", tb + '</tbody></table></div>', "wide");
  card("By level", '<ul style="list-style:none;padding:0;margin:8px 0 0;line-height:1.9">' + [1, 2, 3].map(L => { const ps = graded.filter(p => p.lvl === L); const mm = ps.filter(p => isMastered(S.p[p.id])).length, sv = ps.filter(p => S.p[p.id] && S.p[p.id].c).length; return '<li><b>' + LVL[L] + '</b>: ' + mm + '/' + ps.length + ' mastered, ' + sv + ' solved</li>'; }).join("") + '</ul>');
  // weakest lessons
  const score = {}, why = {};
  const bump = (id, n, w) => { if (!LES[id]) return; score[id] = (score[id] || 0) + n; (why[id] = why[id] || []).push(w); };
  allP.forEach(p => { const r = S.p[p.id]; if (!r || !p.lesson) return; if (r.a > 0 && !r.c) bump(p.lesson, 2, "a problem not yet solved"); else if (r.miss === true && r.box === 1 && r.last) bump(p.lesson, 1, "a recent miss"); });
  DRILL.forEach(d => { const r = S.d[d.id]; if (!r || !d.lesson) return; if (r.r === "m") bump(d.lesson, 2, "a missed drill question"); else if (r.r === "s") bump(d.lesson, 1, "a shaky drill question"); });
  const weak = Object.keys(score).sort((a, b) => score[b] - score[a]).slice(0, 3);
  card("Review these lessons next", weak.length ? '<ol class="weak-list">' + weak.map(id => { const c = {}; why[id].forEach(w => { c[w] = (c[w] || 0) + 1; }); return '<li><a href="#les-' + id + '">' + esc(LES[id].title) + '</a> <span class="muted">(' + Object.keys(c).map(w => c[w] + " × " + w).join(", ") + ')</span></li>'; }).join("") + '</ol>' : '<p class="muted">No weak spots yet. Try some practice problems and drill questions first.</p>');
  // exam countdown
  const ex = card("Exam date", '<p class="muted" style="font-size:.88rem">Optional. Stored in this browser only.</p><p class="row" style="margin-top:6px"><label for="exam-date">Exam on</label><input id="exam-date" type="date" value="' + (exam || "") + '"></p><p class="cd" style="margin-top:6px"></p>');
  const cd = $(".cd", ex), di = $("#exam-date", ex);
  const showCd = () => { const v = dateOr(di.value); cd.textContent = v ? (dayDiff(t, v) >= 0 ? dayDiff(t, v) + " days to go. Due reviews today: " + (nDueP + nDueD) + "." : "That date has passed.") : ""; };
  di.addEventListener("change", () => { try { if (dateOr(di.value)) localStorage.setItem(KEY_EXAM, di.value); else localStorage.removeItem(KEY_EXAM); } catch(e) {} showCd(); });
  showCd();
  // export / import / reset
  let hasBak = false; try { hasBak = localStorage.getItem(KEY_BAK) != null; } catch(e) {}
  const io = card("Backup", '<div class="io-row row" style="margin-top:8px"><button type="button" class="btn pri exp">Export my progress</button><label class="btn imp-l" for="imp-file">Import progress</label><input id="imp-file" class="sr-only" type="file" accept="application/json,.json" style="position:absolute;width:1px;height:1px;opacity:0"><button type="button" class="btn danger rst">Reset all progress</button>' + (hasBak ? '<button type="button" class="btn sm restore">Restore the previous backup</button>' : '') + '</div><div class="io-msg" role="status" aria-live="polite" style="margin-top:10px"></div>', "wide");
  const msg = $(".io-msg", io);
  $(".exp", io).onclick = () => { const env = exportProgress(); msg.innerHTML = '<p class="fb ok">Exported ' + env.counts.problems + ' problems, ' + env.counts.lessons + ' lessons and ' + env.counts.drill + ' drill cards to ema-progress-' + today() + '.json.</p>'; };
  const confirmRow = (text, yes, fn) => {
    msg.innerHTML = '<div class="banner warn"><p>' + text + '</p><p class="row" style="margin-top:8px"><button type="button" class="btn danger yes">' + yes + '</button><button type="button" class="btn no">Cancel</button></p></div>';
    $(".yes", msg).onclick = fn; $(".no", msg).onclick = () => { msg.textContent = "Nothing was changed."; };
    $(".yes", msg).focus();
  };
  $("#imp-file", io).addEventListener("change", e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    const bad = () => { msg.innerHTML = '<p class="banner warn">This file is not an Earth Mechanics Academy progress file. Nothing was changed.</p>'; };
    if (f.size > 5e6) return bad();
    f.text().then(text => {
      let o; try { o = JSON.parse(text); } catch(err) { return bad(); }
      const st = readImport(o); if (!st) return bad();
      const c = countsOf(st);
      confirmRow("This file holds " + c.problems + " problems, " + c.lessons + " lessons and " + c.drill + " drill cards. Importing replaces your current progress. A backup of the current progress is kept.", "Replace my progress", () => { applyImport(st); route(); announce("Progress imported."); });
    }, bad);
  });
  $(".rst", io).onclick = () => confirmRow("Erase all progress in this browser? A backup copy is kept, and you can restore it from this page.", "Yes, erase everything", () => { backup(); const c = S.created; S = emptyState(); S.created = c; save(); route(); announce("All progress was reset."); });
  if (hasBak) $(".restore", io).onclick = () => confirmRow("Replace the current progress with the previous backup? The current progress becomes the new backup.", "Restore the backup", () => {
    let raw = null; try { raw = localStorage.getItem(KEY_BAK); } catch(e) {}
    let st = null; try { st = fromAny(JSON.parse(raw)); } catch(e) {}
    if (!st) { msg.textContent = "The backup could not be read. Nothing was changed."; return; }
    applyImport(st); route(); announce("Backup restored.");
  });
  view.appendChild(el);
}

/* ---------- formula sheet and search ---------- */
const plain = s => String(s || "").replace(/\\[a-zA-Z]+/g, " ").replace(/[\\{}^_$]/g, " ").replace(/<[^>]+>/g, " ").toLowerCase();
function renderFormulas(){
  const el = h('<div class="formula-sheet" style="max-width:900px"></div>');
  el.innerHTML = '<span class="eyebrow">Every key idea, by module</span><h1 style="margin-top:6px">Formula sheet</h1>'
    + '<div class="row no-print" style="margin:12px 0"><label for="fs-q" class="sr-only">Search lessons</label><input id="fs-q" type="search" placeholder="Search lessons, summaries and key formulas (e.g. Mogi, Maxwell)" autocomplete="off" style="flex:1 1 280px;min-width:0;font:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink)"><button type="button" class="btn pr">Print</button></div>'
    + '<div class="fs-res" role="status" aria-live="polite"></div><div class="fs-body"></div>';
  const body = $(".fs-body", el), res = $(".fs-res", el), blocks = [];
  MODS.forEach(m => {
    const sec = h('<section class="fs-mod" style="--mc:var(--' + m.color + ')"><h2>' + esc(m.title) + '</h2></section>');
    m.lessons.forEach(l => {
      const hay = plain([l.title, l.summary, l.key, l.intro, m.title].join(" "));
      let b = null;
      if (l.key) { b = h('<div class="fs-item" style="break-inside:avoid;margin:10px 0"><h3 style="font-size:1rem"><a href="#les-' + l.id + '">' + esc(l.title) + '</a></h3><div class="k">' + tx(l.key) + '</div></div>'); sec.appendChild(b); }
      blocks.push({l, m, hay, b, sec});
    });
    if (sec.querySelector(".fs-item")) body.appendChild(sec);
  });
  const q = $("#fs-q", el);
  q.addEventListener("input", () => {
    const words = plain(q.value).split(/\s+/).filter(Boolean);
    if (!words.length) { res.innerHTML = ""; blocks.forEach(x => { if (x.b) x.b.hidden = false; }); body.querySelectorAll(".fs-mod").forEach(s => { s.hidden = false; }); return; }
    const hits = blocks.filter(x => words.every(w => x.hay.includes(w)));
    res.innerHTML = '<p class="muted">' + plural(hits.length, "lesson") + ' match.</p>' + (hits.length ? '<ul class="search-results">' + hits.slice(0, 30).map(x => '<li><a href="#les-' + x.l.id + '">' + esc(x.l.title) + '</a> <span class="muted">· ' + esc(x.m.title) + (x.l.summary ? ' · ' + esc(x.l.summary) : '') + '</span></li>').join("") + '</ul>' : '');
    blocks.forEach(x => { if (x.b) x.b.hidden = !hits.includes(x); });
    body.querySelectorAll(".fs-mod").forEach(s => { s.hidden = !s.querySelector(".fs-item:not([hidden])"); });
  });
  $(".pr", el).onclick = () => window.print();
  view.appendChild(el);
}

/* ---------- widgets ---------- */
function slider(id, label, min, max, step, val){
  const plainLabel = String(label).replace(/<[^>]+>/g, "");
  return '<div class="ctrl"><label for="' + id + '"><span>' + label + '</span> <b id="' + id + '-v" aria-hidden="true"></b></label><input type="range" id="' + id + '" aria-label="' + esc(plainLabel) + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></div>';
}
let clipN = 0;
function plotSVG(cfg){
  const W = cfg.w || 560, H = cfg.h || 260, L = 52, R = 14, T = 14, B = 38;
  const [x0, x1] = cfg.xlim, [y0, y1] = cfg.ylim;
  const X = x => L + (x - x0) / (x1 - x0) * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const cid = "pc" + (++clipN);
  const tf = t => String(+(+t).toPrecision(6));
  let s = '<svg class="plot" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(cfg.aria || "plot") + '"><defs><clipPath id="' + cid + '"><rect x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '"/></clipPath></defs>';
  (cfg.xticks || []).forEach(t => { s += '<line class="grid" x1="' + X(t) + '" x2="' + X(t) + '" y1="' + T + '" y2="' + (H - B) + '"/><text x="' + X(t) + '" y="' + (H - B + 15) + '" text-anchor="middle">' + tf(t) + '</text>'; });
  (cfg.yticks || []).forEach(t => { s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text x="' + (L - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + tf(t) + '</text>'; });
  s += '<rect class="ax" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '"/><g clip-path="url(#' + cid + ')">';
  (cfg.series || []).forEach(se => {
    let d = "", pen = false;
    se.pts.forEach(([x, y]) => { if (!isFinite(y) || !isFinite(x) || y < y0 - (y1 - y0) || y > y1 + (y1 - y0)) { pen = false; return; } const yy = Math.max(T - 2, Math.min(H - B + 2, Y(y))); d += (pen ? "L" : "M") + X(x).toFixed(1) + " " + yy.toFixed(1); pen = true; });
    s += '<path class="' + (se.cls || "s1") + '" d="' + d + '"/>';
  });
  s += '</g>';
  (cfg.marks || []).forEach(mk => {
    const cx = Math.max(L, Math.min(W - R, X(mk.x))), cy = Math.max(T, Math.min(H - B, Y(mk.y))), off = cx !== X(mk.x) || cy !== Y(mk.y);
    const lab = mk.label ? mk.label + (off ? (X(mk.x) > W - R ? " (off scale →)" : X(mk.x) < L ? " (← off scale)" : " (off scale)") : "") : "";
    const right = cx + 9 + lab.length * 6.6 > W - R;
    s += '<circle class="dot" cx="' + cx + '" cy="' + cy + '" r="5.5"/>' + (lab ? '<text class="lbl" x="' + (right ? cx - 9 : cx + 9) + '" y="' + (Math.max(T + 10, Math.min(H - B - 4, cy)) - 6) + '" text-anchor="' + (right ? "end" : "start") + '">' + esc(lab) + '</text>' : '');
  });
  (cfg.notes || []).forEach(n => { s += '<text x="' + X(n.x) + '" y="' + Y(n.y) + '" text-anchor="' + (n.anchor || "start") + '">' + esc(n.t) + '</text>'; });
  s += '<text x="' + ((L + W - R) / 2) + '" y="' + (H - 4) + '" text-anchor="middle">' + esc(cfg.xlab || "") + '</text>';
  s += '<text transform="translate(12 ' + ((T + H - B) / 2) + ') rotate(-90)" text-anchor="middle">' + esc(cfg.ylab || "") + '</text>';
  return s + '</svg>';
}
/* Round tick values between lo and hi, at most maxN of them. */
function niceTicks(lo, hi, maxN=5){
  const span = Math.abs(hi - lo) || 1;
  let step = 1;
  for (const e of [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6]) { let done = false; for (const f of [1, 2, 2.5, 5]) { step = f * Math.pow(10, e); if (span / step <= maxN) { done = true; break; } } if (done) break; }
  const out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toPrecision(10));
  return out;
}
const W = {};
function mountWidget(name, el){ if (W[name]) { try { W[name](el); } catch (e) { el.innerHTML = '<p class="muted">Interactive model failed to load.</p>'; console.error(e); } } }
function bind(el, ids, fn){ ids.forEach(id => { const i = $("#" + id, el); if (i) i.addEventListener("input", fn); }); fn(); }
const val = (el, id) => Number($("#" + id, el).value);
const setv = (el, id, t) => { const b = $("#" + id + "-v", el); if (b) b.textContent = t; const i = $("#" + id, el); if (i) i.setAttribute("aria-valuetext", t); };

W.isostasy = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Floating continent explorer</h3><span class="src">Lecture 1b, eqs (1)–(9)</span></div><div class="ctrls">'
    + slider("iso-h", "Crustal thickness h", 10, 70, 1, 35) + slider("iso-c", "Crust density ρc", 2600, 3000, 10, 2750) + slider("iso-m", "Mantle density ρm", 3150, 3450, 10, 3300) + '</div>'
    + '<label style="display:flex;gap:8px;align-items:center;font-size:.9rem;margin-bottom:8px"><input type="checkbox" id="iso-tect" checked> Include the tectonic stress Δσ<sub>tect</sub> in σh (untick: lithostatic only)</label>'
    + '<div class="two" style="gap:10px"><div class="iso-pic"></div><div class="iso-prof"></div></div><div class="readout"></div>';
  bind(el, ["iso-h", "iso-c", "iso-m", "iso-tect"], () => {
    const hk = val(el, "iso-h"), rc = val(el, "iso-c"), rm = Math.max(val(el, "iso-m"), rc + 10), g = 9.8, hh = hk * 1e3, tect = $("#iso-tect", el).checked;
    setv(el, "iso-h", hk + " km"); setv(el, "iso-c", rc + " kg/m³"); setv(el, "iso-m", rm + " kg/m³");
    const b = rc / rm * hk, fb = hk - b, dst = -.5 * (1 - rc / rm) * rc * g * hh / 1e6, y0 = .5 * (1 - rc / rm) * hk;
    const Fc = .5 * rc * g * hh * hh / 1e12, Fm = .5 * rm * g * Math.pow(b * 1e3, 2) / 1e12;
    const sc = 2, svgH = 190, surf = 40, bx = 70, bw = 120;
    const pic = '<svg class="plot" viewBox="0 0 340 ' + svgH + '" role="img" aria-label="Crustal block floating in mantle: root ' + b.toFixed(1) + ' km, freeboard ' + fb.toFixed(1) + ' km"><rect x="0" y="' + surf + '" width="340" height="' + (svgH - surf) + '" fill="color-mix(in srgb,var(--crust) 16%,var(--surface))"/>'
      + '<line x1="0" x2="340" y1="' + surf + '" y2="' + surf + '" stroke="var(--crust)" stroke-width="2"/>'
      + '<rect x="' + bx + '" y="' + (surf - fb * sc) + '" width="' + bw + '" height="' + (hk * sc) + '" fill="color-mix(in srgb,var(--found) 30%,var(--surface))" stroke="var(--ink)" stroke-width="1.4"/>'
      + '<text x="' + (bx + bw / 2) + '" y="' + (surf - fb * sc + hk * sc / 2) + '" text-anchor="middle" class="lbl">ρc</text><text x="8" y="' + (svgH - 10) + '" class="lbl">mantle ρm</text>'
      + '<text x="' + (bx + bw + 6) + '" y="' + Math.max(12, surf - fb * sc / 2 + 4) + '">h−b = ' + fb.toFixed(1) + ' km</text><text x="' + (bx + bw + 6) + '" y="' + (surf + b * sc / 2) + '">b = ' + b.toFixed(1) + ' km</text></svg>';
    $(".iso-pic", el).innerHTML = pic;
    const sh = tect ? dst : 0, pts = [], vpts = [];
    for (let k = 0; k <= 60; k++) { const y = hk * k / 60; pts.push([(rc * g * y * 1e3) / 1e6 + sh, -y]); vpts.push([(rc * g * y * 1e3) / 1e6, -y]); }
    const xmax = Math.ceil(rc * g * hh / 1e6 / 200) * 200, xmin = Math.min(-150, 50 * Math.floor(dst / 50));
    const marks = tect ? [{x:0, y:-y0, label:"σh = 0 at " + y0.toFixed(1) + " km"}] : [];
    $(".iso-prof", el).innerHTML = plotSVG({w:320, h:220, xlim:[xmin, xmax], ylim:[-hk, 0], xticks:niceTicks(xmin, xmax, 5), yticks:niceTicks(-hk, 0, 5), xlab:"stress (MPa), compression +", ylab:"−depth (km)", aria:"Horizontal and vertical stress versus depth",
      series:[{pts, cls:"s1"}, {pts:vpts, cls:"s2"}], marks, notes:[{x:xmin + (xmax - xmin) * .03, y:-hk * .92, t:"— σh   - - σv"}]});
    $(".readout", el).innerHTML = '<div><span>Root b</span><b>' + b.toFixed(1) + ' km</b></div><div><span>Freeboard h−b</span><b>' + fb.toFixed(2) + ' km</b></div><div><span>Δσ<sub>tect</sub></span><b>' + dst.toFixed(0) + ' MPa</b></div><div><span>σh = 0 at depth</span><b>' + y0.toFixed(1) + ' km</b></div>'
      + '<div><span>Crust push Fc = ½ρc g h²</span><b>' + Fc.toFixed(1) + ' TN/m</b></div><div><span>Mantle push Fm = ½ρm g b²</span><b>' + Fm.toFixed(1) + ' TN/m</b></div><div><span>Imbalance Fc − Fm</span><b>' + (Fc - Fm).toFixed(2) + ' TN/m</b></div>';
  });
};

W.tides = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Equatorial tide: inertia vs. pressure</h3><span class="src">Lecture 5, eqs (32)–(45)</span></div><div class="ctrls">' + slider("td-H", "Ocean depth H", 0.5, 60, 0.5, 4) + '</div>'
    + '<div class="row" style="align-items:flex-start;gap:12px;flex-wrap:wrap"><div class="td-plot" style="flex:1 1 320px;min-width:0"></div><div class="td-pic" style="flex:0 1 200px;min-width:0;max-width:100%"></div></div><div class="readout"></div>'
    + '<p class="muted" style="font-size:.88rem;margin-top:8px">With \\(A_{eq}=\\tfrac34 GM_M a^2/(gR^3)\\approx 0.27\\) m and \\(r=a\\Omega_M/c\\), where \\(\\Omega_M=\\Omega-\\omega\\approx7.03\\times10^{-5}\\) s⁻¹ is the rate at which the Moon sweeps over a point, the lecture result (32) simplifies to \\(A = A_{eq}/(1-r^2)\\). Negative A means low water under the Moon: an inverted tide.</p>';
  el.querySelector("p.muted").innerHTML = tx(el.querySelector("p.muted").innerHTML);
  const a = 6.371e6, Om = 7.03e-5, g = 9.8, Aeq = .75 * 6.67e-11 * 7.35e22 * a * a / (g * Math.pow(3.85e8, 3));
  const curve = []; for (let r = .05; r <= 4; r += .01) curve.push([r, 1 / (1 - r * r)]);
  bind(el, ["td-H"], () => {
    const H = val(el, "td-H") * 1e3, c = Math.sqrt(g * H), r = a * Om / c, A = Aeq / (1 - r * r);
    setv(el, "td-H", (H / 1e3).toFixed(1) + " km");
    $(".td-plot", el).innerHTML = plotSVG({xlim:[0, 4], ylim:[-3, 3], xticks:[0, 1, 2, 3, 4], yticks:[-3, -2, -1, 0, 1, 2, 3], xlab:"aΩ_M / c", ylab:"A / A_eq", aria:"Tide amplitude versus aΩ/c; current depth gives r = " + r.toFixed(2),
      series:[{pts:curve.filter(p => p[0] < .995), cls:"s1"}, {pts:curve.filter(p => p[0] > 1.005), cls:"s1"}, {pts:[[1, -3], [1, 3]], cls:"s2"}, {pts:[[0, 1], [4, 1]], cls:"s3"}],
      marks:[{x:r, y:A / Aeq, label:"H = " + (H / 1e3).toFixed(1) + " km"}], notes:[{x:1.05, y:2.6, t:"resonance aΩ = c"}, {x:3.95, y:1.2, t:"equilibrium A_eq", anchor:"end"}, {x:2.2, y:-2.6, t:"inverted tides"}]});
    $(".td-pic", el).innerHTML = tidePic(A / Aeq);
    const regime = Math.abs(r - 1) < .08 ? "Near resonance" : r > 1 ? "Inverted (inertia wins)" : r >= .5 ? "Direct, amplified" : "Equilibrium-like";
    $(".readout", el).innerHTML = '<div><span>Wave speed c = √(gH)</span><b>' + c.toFixed(0) + ' m/s</b></div><div><span>Tidal sweep aΩ<sub>M</sub></span><b>' + (a * Om).toFixed(0) + ' m/s</b></div><div><span>r = aΩ_M / c</span><b>' + r.toFixed(2) + '</b></div><div><span>Amplitude A</span><b>' + (Math.abs(A) > 50 ? "≫ 1 m (resonant)" : A.toFixed(3) + " m") + '</b></div><div><span>A / A_eq</span><b>' + (Math.abs(A / Aeq) > 100 ? "≫ 1" : (A / Aeq).toFixed(2)) + '</b></div><div><span>Regime</span><b>' + regime + '</b></div>';
  });
  function tidePic(q){
    const cx = 92, cy = 95, R0 = 50, sea = 12, amp = Math.max(-3, Math.min(3, q)) / 3 * 14;
    let d = "";
    for (let k = 0; k <= 120; k++) { const ph = k / 120 * 2 * Math.PI, rr = R0 + sea + amp * Math.cos(2 * ph); d += (k ? "L" : "M") + (cx + rr * Math.cos(ph)).toFixed(1) + " " + (cy - rr * Math.sin(ph)).toFixed(1); }
    const hiMoon = q >= 0;
    return '<svg class="plot" viewBox="0 0 200 200" role="img" aria-label="Sketch of the ocean bulge: ' + (hiMoon ? "high" : "low") + ' water under the Moon">'
      + '<path d="' + d + 'Z" fill="color-mix(in srgb,var(--accent) 22%,var(--surface))" stroke="var(--accent)" stroke-width="1.5"/>'
      + '<circle cx="' + cx + '" cy="' + cy + '" r="' + R0 + '" fill="color-mix(in srgb,var(--crust) 30%,var(--surface))" stroke="var(--ink)" stroke-width="1"/>'
      + '<circle cx="188" cy="' + cy + '" r="7" fill="var(--muted)"/><text x="188" y="' + (cy - 12) + '" text-anchor="middle">Moon</text>'
      + '<line x1="' + (cx + R0 + sea + 18) + '" x2="178" y1="' + cy + '" y2="' + cy + '" stroke="var(--muted)" stroke-dasharray="3 3"/>'
      + '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle">Earth</text>'
      + '<text x="100" y="192" text-anchor="middle">' + (hiMoon ? "High" : "Low") + ' water under the Moon</text></svg>';
  }
};

W.tsunami = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Megathrust tsunami, linear theory</h3><span class="src">Lecture 4, eq (18)</span></div><div class="ctrls">' + slider("ts-H", "Ocean depth H", 500, 6000, 100, 4000) + slider("ts-w", "Uplift width", 30, 150, 2, 76) + slider("ts-t", "Time since rupture", 0, 40, .1, 0) + '</div>'
    + '<canvas class="wcan" width="640" height="240" role="img" aria-label="Sea-surface height versus distance"></canvas>'
    + '<p class="ts-legend muted" style="font-size:.85rem;margin-top:6px">Solid line: sea-surface height η(x,t) in metres. Dotted line: seafloor uplift η₀ = η(x,0). Grey: land, landward of the coast at −300 km.</p>'
    + '<div class="row" style="margin-top:8px"><button type="button" class="btn sm play" aria-pressed="false">Play</button><span class="muted" style="font-size:.85rem">Trench at 0. η(x,t) = ½η₀(x−ct) + ½η₀(x+ct). Flat ocean up to the coast: this linear model has no shelf, no shoaling and no reflection.</span></div><div class="readout"></div>';
  const cv = $("canvas", el), tIn = $("#ts-t", el), play = $(".play", el);
  let tMin = 0, raf = null;
  const shape = w => { const hw = w / 2, xs = -35 - hw - 100; return x => { const up = 3.2 * Math.exp(-Math.pow((x + 35) / hw, 2)) * (x > 0 ? Math.exp(-Math.pow(x / 6, 2)) : 1); const dn = -.8 * Math.exp(-Math.pow((x - xs) / 32, 2)); return up + dn; }; };
  function draw(){
    const H = val(el, "ts-H"), w = val(el, "ts-w"), t = tMin * 60, c = Math.sqrt(9.8 * H), ckm = c / 1e3, eta0 = shape(w), xs = -35 - w / 2 - 100;
    setv(el, "ts-H", H + " m"); setv(el, "ts-w", w + " km"); setv(el, "ts-t", tMin.toFixed(1) + " min");
    const dpr = window.devicePixelRatio || 1, Wd = cv.clientWidth || 640, Hd = Math.max(150, Math.round(Wd * .38)), narrow = Wd < 500, PL = 30, PR = 6;
    cv.width = Wd * dpr; cv.height = Hd * dpr; const g = cv.getContext("2d"); if (!g) return; g.scale(dpr, dpr);
    const X = x => PL + (x + 1000) / 2000 * (Wd - PL - PR), Y = y => Hd / 2 - y / 5 * (Hd / 2 - 14), xOf = px => (px - PL) / (Wd - PL - PR) * 2000 - 1000;
    g.fillStyle = css("--line"); g.globalAlpha = .45; g.fillRect(PL, 8, X(-300) - PL, Hd - 24); g.globalAlpha = 1;
    g.strokeStyle = css("--line"); g.lineWidth = 1; g.font = "11px 'IBM Plex Mono', monospace"; g.fillStyle = css("--muted");
    (narrow ? [-1000, 0, 1000] : [-1000, -500, 0, 500, 1000]).forEach(x => { g.beginPath(); g.moveTo(X(x), 8); g.lineTo(X(x), Hd - 16); g.stroke(); g.textAlign = x === 1000 ? "right" : x === -1000 ? "left" : "center"; g.fillText(x + " km", X(x), Hd - 4); });
    g.textAlign = "right";
    [-4, -2, 0, 2, 4].forEach(y => { g.beginPath(); g.moveTo(PL - 3, Y(y)); g.lineTo(PL, Y(y)); g.stroke(); g.fillText((y > 0 ? "+" : "") + y, PL - 5, Y(y) + 4); });
    g.fillText("m", PL - 5, 12);
    g.beginPath(); g.moveTo(PL, Y(0)); g.lineTo(Wd - PR, Y(0)); g.stroke();
    g.strokeStyle = css("--thermal"); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(-300), 8); g.lineTo(X(-300), Hd - 16); g.stroke(); g.setLineDash([]);
    g.fillStyle = css("--thermal"); g.textAlign = "right"; g.fillText("coast", X(-300) - 4, Hd - 22);
    g.fillStyle = css("--muted"); g.textAlign = "left"; g.fillText("land", PL + 4, 22);
    g.strokeStyle = css("--muted"); g.setLineDash([2, 3]); g.beginPath(); for (let px = PL; px <= Wd - PR; px++) { const y = eta0(xOf(px)); px > PL ? g.lineTo(px, Y(y)) : g.moveTo(px, Y(y)); } g.stroke(); g.setLineDash([]);
    g.strokeStyle = css("--cont"); g.lineWidth = 2.2; g.beginPath();
    for (let px = PL; px <= Wd - PR; px++) { const x = xOf(px); const y = .5 * eta0(x - ckm * t) + .5 * eta0(x + ckm * t); px > PL ? g.lineTo(px, Y(y)) : g.moveTo(px, Y(y)); }
    g.stroke(); g.textAlign = "left";
    cv.setAttribute("aria-label", "Sea-surface height versus distance, " + tMin.toFixed(1) + " min after the rupture");
    const lam = 2 * w * 1e3, tTrough = (xs + 300) * 1e3 / c, tCrest = (300 - 35) * 1e3 / c;
    $(".readout", el).innerHTML = '<div><span>c = √(gH)</span><b>' + c.toFixed(0) + ' m/s · ' + (c * 3.6).toFixed(0) + ' km/h</b></div><div><span>Trough centre reaches coast</span><b>~' + (tTrough / 60).toFixed(0) + ' min</b></div><div><span>Crest centre reaches coast</span><b>~' + (tCrest / 60).toFixed(0) + ' min</b></div>'
      + '<div><span>Wavelength λ ≈ 2 × uplift width</span><b>' + (lam / 1e3).toFixed(0) + ' km</b></div><div><span>Period ≈ λ/c</span><b>' + (lam / c / 60).toFixed(0) + ' min</b></div>'
      + '<div><span>cτ/λ, rupture τ = 150 s</span><b>' + (c * 150 / lam).toFixed(2) + (c * 150 / lam < .3 ? " ≪ 1: η(x,0) = b(x) holds" : ": uplift not instantaneous") + '</b></div>'
      + '<div><span>Green\'s law to 10 m depth (not modelled)</span><b>×' + Math.pow(H / 10, .25).toFixed(1) + '</b></div>';
  }
  function stop(){ if (raf) cancelAnimationFrame(raf); raf = null; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); }
  play.onclick = () => {
    if (raf) { stop(); return; }
    if (tMin >= 40) tMin = 0;
    play.textContent = "Pause"; play.setAttribute("aria-pressed", "true");
    let last = performance.now();
    const step = now => { tMin = Math.min(40, tMin + Math.max(0, now - last) / 1000 * 3); last = now; tIn.value = String(tMin); draw(); if (tMin >= 40) { stop(); return; } raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  tIn.addEventListener("input", () => { tMin = Number(tIn.value); draw(); });
  bind(el, ["ts-H", "ts-w"], draw);
  window.addEventListener("resize", draw);
  onLeave(() => { stop(); window.removeEventListener("resize", draw); });
};

W.magnitude = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Seismic moment and magnitude</h3><span class="src">M₀ = μAD, Mw = ⅔(log₁₀M₀ − 9.1)</span></div><div class="ctrls">'
    + slider("mg-L", "Rupture length L", 0, 3, .01, 1.7) + slider("mg-W", "Width W", 1, 250, 1, 15) + slider("mg-D", "Average slip D", -2, 1.7, .01, 0) + slider("mg-mu", "Shear modulus μ", 10, 70, 1, 30) + '</div><div class="readout"></div>';
  bind(el, ["mg-L", "mg-W", "mg-D", "mg-mu"], () => {
    const L = Math.pow(10, val(el, "mg-L")), Wraw = val(el, "mg-W"), Wd = Math.min(Wraw, L), D = Math.pow(10, val(el, "mg-D")), mu = val(el, "mg-mu") * 1e9;
    const Ls = L.toFixed(L < 10 ? 1 : 0);
    setv(el, "mg-L", Ls + " km"); setv(el, "mg-W", Wraw > L ? Wraw + " km → capped at L = " + Ls + " km" : Wraw + " km"); setv(el, "mg-D", D.toFixed(D < 1 ? 2 : 1) + " m"); setv(el, "mg-mu", (mu / 1e9) + " GPa");
    const M0 = mu * L * 1e3 * Wd * 1e3 * D, Mw = 2 / 3 * (Math.log10(M0) - 9.1), ds = 2 / Math.PI * mu * D / (Wd * 1e3);
    $(".readout", el).innerHTML = '<div><span>M₀</span><b>' + fmt(M0) + ' N·m</b></div><div><span>Mw</span><b>' + Mw.toFixed(2) + '</b></div><div><span>Energy vs Mw 6</span><b>×' + fmt(Math.pow(10, 1.5 * (Mw - 6)), 2) + '</b></div><div><span>Δσ ≈ (2/π)μD/W (long fault)</span><b>' + fmt(ds / 1e6, 2) + ' MPa</b></div><div><span>Duration ≈ L/v_r (v_r = 2.5 km/s, unilateral)</span><b>' + fmt(L / 2.5, 2) + ' s</b></div>'
      + (Wraw > L ? '<div><span>Width used</span><b>W = L = ' + Ls + ' km</b></div>' : '');
  });
};

W.mogi = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Mogi point source</h3><span class="src">elastic half-space, ν = 0.25</span></div><div class="ctrls">' + slider("mo-d", "Source depth d", 1, 15, .5, 5) + slider("mo-V", "Volume change ΔV (log₁₀ m³)", 5, 8, .1, 7) + slider("mo-i", "Radar incidence θ", 20, 46, 1, 35) + '</div>'
    + '<label style="display:flex;gap:8px;align-items:center;font-size:.9rem;margin-bottom:8px"><input type="checkbox" id="mo-pipe"> Compare the shape of a vertical pipe with its top at the same depth (same peak)</label>'
    + '<div class="mo-plot"></div><div class="mo-warn" role="status" aria-live="polite"></div><div class="readout"></div>'
    + '<p class="muted" style="font-size:.85rem;margin-top:8px">The satellite looks from the +x side. Line-of-sight motion toward it: u_LOS = u_z cos θ + u_x sin θ. One C-band fringe = 2.8 cm of LOS change.</p>';
  bind(el, ["mo-d", "mo-V", "mo-i", "mo-pipe"], () => {
    const d = val(el, "mo-d") * 1e3, dV = Math.pow(10, val(el, "mo-V")), th = val(el, "mo-i") * Math.PI / 180, nu = .25, pipe = $("#mo-pipe", el).checked;
    setv(el, "mo-d", (d / 1e3).toFixed(1) + " km"); setv(el, "mo-V", fmt(dV, 2) + " m³"); setv(el, "mo-i", Math.round(th * 180 / Math.PI) + "°");
    const k = (1 - nu) * dV / Math.PI, R3 = x => Math.pow(x * x + d * d, 1.5);
    const uz = x => k * d / R3(x), ux = x => k * x / R3(x), los = x => uz(x) * Math.cos(th) + ux(x) * Math.sin(th);
    const pz = [], px = [], pl = [], pp = []; let lmax = -Infinity, lmin = Infinity;
    for (let x = -30e3; x <= 30e3 + 1; x += 300) {
      const z = uz(x) * 100, h_ = ux(x) * 100, l = los(x) * 100;
      pz.push([x / 1e3, z]); px.push([x / 1e3, h_]); pl.push([x / 1e3, l]); pp.push([x / 1e3, uz(0) * 100 * d / Math.sqrt(x * x + d * d)]);
      lmax = Math.max(lmax, l); lmin = Math.min(lmin, l);
    }
    const umax = uz(0) * 100, top = Math.max(1, Math.ceil(umax * 1.1)), bot = Math.min(0, Math.floor(Math.min(lmin, -umax * .4) * 1.1));
    const series = [{pts:pz, cls:"s1"}, {pts:px, cls:"s2"}, {pts:pl, cls:"s3"}];
    if (pipe) series.push({pts:pp, cls:"s2"});
    $(".mo-plot", el).innerHTML = plotSVG({xlim:[-30, 30], ylim:[bot, top], xticks:[-30, -15, 0, 15, 30], yticks:niceTicks(bot, top, 5), xlab:"distance x (km), satellite on the + side", ylab:"displacement (cm)", aria:"Vertical, horizontal and line-of-sight surface displacement", series,
      notes:[{x:29, y:top * .9, t:"— vertical  - - horizontal" + (pipe ? " / pipe" : ""), anchor:"end"}, {x:29, y:top * .78, t:"— line of sight (orange)", anchor:"end"}]});
    const fr = Math.max(0, lmax) / 2.8, size = Math.cbrt(dV), warn = [];
    if (size > d / 3) warn.push("Outside Mogi validity: the source size ΔV^(1/3) ≈ " + fmt(size, 2) + " m is not small compared with the depth.");
    if (fr > 50) warn.push("More than 50 fringes: the interferogram would likely decorrelate near the centre.");
    $(".mo-warn", el).innerHTML = warn.length ? '<p class="banner warn" style="margin:6px 0">' + warn.map(esc).join(" ") + '</p>' : "";
    $(".readout", el).innerHTML = '<div><span>Peak uplift</span><b>' + fmt(umax, 3) + ' cm</b></div><div><span>Half-max radius 0.77d</span><b>' + (0.766 * d / 1e3).toFixed(1) + ' km</b></div><div><span>Peak horizontal at d/√2</span><b>' + (d / Math.SQRT2 / 1e3).toFixed(1) + ' km</b></div>'
      + '<div><span>Peak LOS toward satellite (θ = ' + Math.round(th * 180 / Math.PI) + '°)</span><b>' + fmt(lmax, 3) + ' cm</b></div><div><span>C-band fringes, far field to peak LOS (2.8 cm each)</span><b>≈ ' + (fr < 10 ? fr.toFixed(1) : fr.toFixed(0)) + '</b></div>';
  });
};

W.flexure = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Flexure under a line load</h3><span class="src">thin elastic plate on fluid mantle</span></div><div class="ctrls">' + slider("fx-T", "Elastic thickness Te", 5, 80, 1, 30) + slider("fx-E", "Young’s modulus E", 30, 120, 5, 70) + '</div><div class="fx-plot"></div><div class="readout"></div>';
  bind(el, ["fx-T", "fx-E"], () => {
    const Te = val(el, "fx-T") * 1e3, E = val(el, "fx-E") * 1e9, nu = .25, drho = 3300 - 1000, g = 9.8;
    setv(el, "fx-T", Te / 1e3 + " km"); setv(el, "fx-E", E / 1e9 + " GPa");
    const D = E * Te * Te * Te / (12 * (1 - nu * nu)), al = Math.pow(4 * D / (drho * g), .25);
    const pts = []; for (let x = 0; x <= 600e3; x += 3e3) { const s = x / al; pts.push([x / 1e3, Math.exp(-s) * (Math.cos(s) + Math.sin(s))]); }
    $(".fx-plot", el).innerHTML = plotSVG({xlim:[0, 600], ylim:[-1, .1], xticks:[0, 200, 400, 600], yticks:[-1, -.5, 0], xlab:"distance from load (km)", ylab:"w / w₀", aria:"Deflection profile", series:[{pts:pts.map(([x, w]) => [x, -w]), cls:"s1"}], marks:[{x:Math.PI * al / 1e3, y:Math.exp(-Math.PI), label:"forebulge"}]});
    $(".readout", el).innerHTML = '<div><span>Rigidity D</span><b>' + fmt(D, 2) + ' N·m</b></div><div><span>Flexural parameter α</span><b>' + (al / 1e3).toFixed(0) + ' km</b></div><div><span>First zero 3πα/4</span><b>' + (3 * Math.PI * al / 4e3).toFixed(0) + ' km</b></div><div><span>Forebulge πα (height w₀e<sup>−π</sup>)</span><b>' + (Math.PI * al / 1e3).toFixed(0) + ' km · 4%</b></div>';
  });
};

W.cooling = el => {
  el.className = "widget";
  el.innerHTML = '<div class="wt"><h3>Cooling half-space</h3><span class="src">T − T₀ = ΔT erf(z / 2√κt), ΔT = T₁ − T₀ = 1300 K</span></div><div class="ctrls">' + slider("hc-t", "Plate age t", 1, 180, 1, 50) + '</div><div class="hc-plot"></div><div class="readout"></div><p class="hc-note muted" style="font-size:.85rem;margin-top:8px"></p>';
  const erf = x => { const t = 1 / (1 + .3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
  bind(el, ["hc-t"], () => {
    const tMy = val(el, "hc-t"), t = tMy * 3.156e13, k = 1e-6, dT = 1300, L = 2 * Math.sqrt(k * t);
    setv(el, "hc-t", tMy + " Myr");
    const pts = []; for (let z = 0; z <= 200e3; z += 2e3) pts.push([dT * erf(z / L), -z / 1e3]);
    const zl = 2.32 * Math.sqrt(k * t) / 1e3;
    $(".hc-plot", el).innerHTML = plotSVG({xlim:[0, 1400], ylim:[-200, 0], xticks:[0, 350, 700, 1050, 1400], yticks:[-200, -150, -100, -50, 0], xlab:"T − T₀ (K)", ylab:"−depth (km)", aria:"Geotherm", series:[{pts, cls:"s1"}, {pts:[[0, -zl], [1400, -zl]], cls:"s2"}], notes:[{x:20, y:-zl + 6, t:"plate base: T − T₀ = 0.9 ΔT"}]});
    const q = 3.3 * dT / Math.sqrt(Math.PI * k * t) * 1e3, depth = 2.5 + .35 * Math.sqrt(tMy), old = tMy > 80;
    $(".readout", el).innerHTML = '<div><span>Diffusion length √(κt)</span><b>' + (Math.sqrt(k * t) / 1e3).toFixed(1) + ' km</b></div><div><span>Lithosphere 2.32√(κt)</span><b>' + zl.toFixed(0) + ' km</b></div><div><span>Heat flow kΔT/√(πκt), k = 3.3</span><b>' + q.toFixed(0) + ' mW/m²' + (old ? " (observed ≈ 48)" : "") + '</b></div><div><span>Seafloor depth ≈ 2.5 + 0.35√t</span><b>' + depth.toFixed(2) + ' km' + (old ? " (observed ≈ 5.6–6.4)" : "") + '</b></div>';
    $(".hc-note", el).textContent = "The plate base is the depth where T − T₀ = 0.9ΔT, which gives 2.32√(κt). A different isotherm moves it: 0.98ΔT gives 3.3√(κt). "
      + (old ? "Beyond about 80 Myr the observed depth and heat flow flatten (plate models: Parsons & Sclater 1977; Stein & Stein 1992); the half-space curves keep going." : "Beyond about 80 Myr, observed depth and heat flow flatten, which the half-space model does not capture.");
  });
};

W.map = el => {
  const N = [
    ["hydro", "Hydrostatic balance", 80, 60], ["stress", "Deviatoric stress", 260, 60], ["elasticity", "Elasticity", 440, 60], ["viscous", "Viscous flow", 620, 60], ["heat", "Heat conduction", 800, 60],
    ["isostasy", "Isostasy", 80, 190], ["anderson", "Faulting & friction", 260, 190], ["flexure", "Flexure", 440, 190], ["glaciers", "Glaciers & ice sheets", 620, 190], ["lithcool", "Plate cooling", 800, 190],
    ["swe", "Shallow-water waves", 80, 320], ["source", "Earthquake source", 260, 320], ["waves", "Seismic waves", 440, 320], ["pgr", "Post-glacial rebound", 620, 320], ["rt", "Plumes & R–T", 800, 320],
    ["tides", "Tides", 80, 450], ["tsunami", "Tsunamis", 260, 450], ["poro", "Poromechanics", 440, 450], ["chamber", "Magma chambers", 620, 450], ["eruption", "Eruption dynamics", 800, 450]
  ];
  const E = [["hydro", "isostasy", "+ buoyancy"], ["hydro", "stress", "not enough"], ["stress", "anderson", "σv ≠ σh"], ["stress", "elasticity", "constitutive law"], ["elasticity", "flexure", "thin plate"], ["isostasy", "flexure", "local limit"],
    ["viscous", "glaciers", "shear flow"], ["viscous", "pgr", "η ~ 10²¹"], ["flexure", "pgr", "load"], ["heat", "lithcool", "√κt"], ["lithcool", "isostasy", "subsidence"], ["viscous", "rt", "Stokes"], ["heat", "rt", "buoyancy"],
    ["hydro", "swe", "∂p/∂x"], ["swe", "tides", "+ forcing"], ["swe", "tsunami", "IC = uplift"], ["source", "tsunami", "seafloor slip"], ["anderson", "source", "slip"], ["elasticity", "waves", "√(μ/ρ)"], ["source", "waves", "radiates"],
    ["elasticity", "poro", "+ fluid"], ["anderson", "poro", "σ − p"], ["poro", "chamber", "compressibility"], ["elasticity", "chamber", "wall"], ["chamber", "eruption", "overpressure"], ["rt", "chamber", "diapirs"]];
  const pos = {}; N.forEach(n => pos[n[0]] = n);
  let s = '<div class="mapwrap"><svg viewBox="0 0 900 510" role="group" aria-label="Concept map linking course topics. Each box opens its lesson; the same links are listed below the map.">';
  s += '<g aria-hidden="true">';
  E.forEach(([a, b, t]) => { const A = pos[a], B = pos[b]; if (!A || !B) return; const x1 = A[2], y1 = A[3], x2 = B[2], y2 = B[3]; s += '<path class="map-edge" d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '"/><text class="map-elab" x="' + ((x1 + x2) / 2 + 4) + '" y="' + ((y1 + y2) / 2 - 4) + '">' + esc(t) + '</text>'; });
  s += '</g>';
  N.forEach(([id, t, x, y]) => { const l = LES[id]; const col = l ? MOD[l.mod].color : "muted"; s += '<g class="map-node" tabindex="0" role="link" aria-label="Open lesson: ' + esc(l ? l.title : t) + '" data-id="' + id + '" style="--mc:var(--' + col + ')"><rect x="' + (x - 76) + '" y="' + (y - 17) + '" width="152" height="34" rx="8"/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" aria-hidden="true">' + esc(t) + '</text></g>'; });
  s += '</svg></div><p class="muted" style="font-size:.85rem;margin-top:8px">Select a box to open that lesson. Box colour = module.</p>';
  const name = id => { const n = pos[id]; return n ? n[1] : id; }, link = id => LES[id] ? '<a href="#les-' + id + '">' + esc(name(id)) + '</a>' : esc(name(id));
  s += '<details class="ex"><summary>The same map as a list of links</summary><div class="exb"><ul class="map-list">' + E.filter(([a, b]) => pos[a] && pos[b]).map(([a, b, t]) => '<li>' + link(a) + ' → ' + link(b) + ': ' + esc(t) + '</li>').join("") + '</ul></div></details>';
  el.className = "widget"; el.innerHTML = '<div class="wt"><h3>How the course fits together</h3><span class="src">select a node</span></div>' + s;
  el.querySelectorAll(".map-node").forEach(g => { const go = () => { if (LES[g.dataset.id]) location.hash = "les-" + g.dataset.id; }; g.addEventListener("click", go); g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }); });
};

(C.widgets || []).forEach(fn => { try { fn(W, {slider, plotSVG, bind, val, setv, fmt, css, $, tx, onLeave, niceTicks}); } catch(e) { console.error(e); } });

/* ---------- API for tests and power users ---------- */
window.EMA = {
  parseNum, validateState, migrateV1, exportData, importText, grade, scaleOf, tolOf,
  getState: () => JSON.parse(JSON.stringify(S)),
  exportProgress
};
route();
})();
