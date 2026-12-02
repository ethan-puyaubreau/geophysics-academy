#!/usr/bin/env node
/* Earth Mechanics Academy: content validator.
 *
 * Loads content/*.js in the order of index.html, then checks the schema
 * contract of docs/SPEC.md, section 3 (ids, references, fields, numeric keys).
 *
 *   node scripts/check-content.js             report; exit 1 on any error
 *   node scripts/check-content.js --strict    warnings count as errors
 *   node scripts/check-content.js --json      machine-readable report on stdout
 *   node scripts/check-content.js --quiet     errors and summary only
 *   node scripts/check-content.js --self-test prove the checks catch a bad key,
 *                                             a duplicate id and a broken link
 *
 * Pure Node, no dependency. Errors block the deployment (see pages.yml).
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const T0 = Date.now();

/* ---------------------------------------------------------------- ids frozen
 * Ids that existed before the v2 spec. They keep their historical form and are
 * exempt from the prefix rules of SPEC § 3.9. Never rename or delete them:
 * student progress is keyed on them. */
const FROZEN = {
  modules: "found cont wave ice crust defm thermal seis volc synth",
  lessons: "structure plates numbers scaling timescales hydro atmos stress conservation elasticity viscous navier " +
    "constitutive swe linear energy tides springneap flexgrav massbal glaciers icesheet subglacial glacierwaves iceshelf " +
    "isostasy flexure strain anderson friction cycle poro measure screw volterra cracks layered postseis magmasrc " +
    "dikesills topo gravity poroelastic ratestate interseis heat transient lithcool pgr rt waves rays source mechanisms " +
    "tsunami observe melting rheology dikes chamber eos eruption columns mogi toolkit map tohoku unrest research",
  problems: "f1 f2 f3 f4 f5 f6 f7 f8 f9 c1 c2 c3 c4 c5 c6 c7 c8 c9 c10 c11 c12 c13 c14 c15 w1 w2 w3 w4 w5 w6 w7 w8 w9 " +
    "w10 w11 w12 w13 w14 i1 i2 i3 i4 i5 i6 i7 i8 i9 i10 i11 k1 k2 k3 k4 k5 k6 k7 k8 k9 k10 k11 k12 k13 k14 k15 k16 " +
    "d01 d02 d03 d04 d05 d06 d07 d08 d09 d10 d11 d12 d13 d14 d15 d16 d17 d18 d19 d20 d21 d22 d23 d24 d25 d26 d27 d28 " +
    "d29 d30 d31 d32 d33 d34 d35 t1 t2 t3 t4 t5 t6 t7 t8 t9 t10 t11 t12 t13 s1 s2 s3 s4 s5 s6 s7 s8 s9 s10 s11 s12 " +
    "v1 v2 v3 v4 v5 v6 v7 v8 v9 v10 v11 v12 v13 v14 v15 v16 y1 y2 y3 y4 y5 y6",
  drill: "dd1 dd2 dd3 dd4 dd5 dd6 dd7 dd8 dd9 dd10 d1 d2 d3 d4 d5 d6 d7 d8 d9 d10 d11 d12 d13 d14 d15 d16 d17 d18 d19 " +
    "d20 d21 d22 d23 d24 d25 d26 d27 d28 d29 d30"
};
for (const k in FROZEN) FROZEN[k] = new Set(FROZEN[k].split(/\s+/));

/* SPEC § 3.9: prefixes for NEW ids, by file. */
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const PREFIX = {
  "foundations.js": {lesson: "found", prob: "f"},
  "thermal.js":     {lesson: "thermal", prob: "t"},
  "continuum.js":   {lesson: "cont", prob: "c"},
  "ice.js":         {lesson: "ice", prob: "i"},
  "crust.js":       {lesson: "crust", prob: "k"},
  "deformation.js": {lesson: "defm", prob: "d", drill: /^dd[1-9]\d*$/},
  "seismology.js":  {lesson: "seis", prob: "s"},
  "waves.js":       {lesson: "wave", prob: "w"},
  "volcanology.js": {lesson: "volc", prob: "v"},
  "synthesis.js":   {lesson: "synth", prob: "y"},
  "drill.js":       {drill: /^(x[1-9]\d*|h([1-9]|1[0-5]))$/}
};

const TYPES = new Set(["mc", "num", "oral"]);
const DRILL_CATS = new Set(["Explain", "Derive", "Estimate", "What if", "Research", "Hertz"]);
const EST = new Set(["Estimate", "Scaling"]);
const NEW_LESSONS = {"seis-stats": "seismicity statistics", "seis-spectra": "source spectra", "seis-explore": "exploration seismology",
  "volc-frag": "fragmentation", "synth-inverse": "inversion"};          // O15
const YEAR = /\b(1[6-9]\d\d|20\d\d)\b/;

/* ---------------------------------------------------------------- calc (§ 3.4) */
const CALC_NAMES = ["PI", "E", "sqrt", "cbrt", "pow", "exp", "log", "log10", "log2", "sin", "cos", "tan", "asin", "acos",
  "atan", "atan2", "sinh", "cosh", "tanh", "abs", "min", "max", "floor", "round", "erf", "erfc"];
function erf(x){                                   // Abramowitz and Stegun 7.1.26, |error| < 1.5e-7
  const s = x < 0 ? -1 : 1; x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
const CALC_VALUES = CALC_NAMES.map(n => n === "erf" ? erf : n === "erfc" ? (x => 1 - erf(x)) : Math[n]);
const CALC_SET = new Set(CALC_NAMES);
const TOKEN = /\s+|(\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\*\*|[-+*/(),]|[A-Za-z_$][\w$]*/y;

/** Returns {v} on success or {err} with a reason. */
function evalCalc(expr){
  if (typeof expr !== "string" || !expr.trim()) return {err: "calc must be a non-empty string"};
  if (expr.length > 400) return {err: "calc is longer than 400 characters"};
  TOKEN.lastIndex = 0;
  let depth = 0;
  while (TOKEN.lastIndex < expr.length) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(expr);
    if (!m || m.index !== at) return {err: "unexpected character '" + expr[at] + "' at position " + at};
    const t = m[0];
    if (/^[A-Za-z_$]/.test(t) && !CALC_SET.has(t)) return {err: "identifier '" + t + "' is not allowed (whitelist: " + CALC_NAMES.join(" ") + ")"};
    if (t === "(") depth++;
    if (t === ")" && --depth < 0) return {err: "unbalanced parentheses"};
  }
  if (depth !== 0) return {err: "unbalanced parentheses"};
  let v;
  try { v = new Function(...CALC_NAMES, '"use strict"; return (' + expr + ');')(...CALC_VALUES); }
  catch (e) { return {err: "does not evaluate: " + e.message}; }
  if (typeof v !== "number" || !Number.isFinite(v)) return {err: "does not give a finite number (got " + v + ")"};
  return {v};
}

/* ---------------------------------------------------------------- loading */
function contentOrder(root){
  let files = [];
  try {
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    const re = /<script\b[^>]*\bsrc=["']content\/([\w.-]+\.js)["']/g;
    let m; while ((m = re.exec(html))) files.push(m[1]);
  } catch (e) { /* fall back below */ }
  const onDisk = fs.readdirSync(path.join(root, "content")).filter(f => f.endsWith(".js")).sort();
  if (!files.length) files = onDisk;
  const missing = onDisk.filter(f => !files.includes(f));
  return {files, missing};
}

/** Loads the content in a sandbox. Returns {course, origin, loadErrors}. */
function loadCourse(root, files, overrides){
  const COURSE = {modules: [], drill: []};
  const ctx = {COURSE, console: {log(){}, warn(){}, error(){}, info(){}}};
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  const origin = new Map(), loadErrors = [];
  for (const f of files) {
    const p = path.join(root, "content", f);
    let src;
    try { src = overrides && overrides[f] != null ? overrides[f] : fs.readFileSync(p, "utf8"); }
    catch (e) { loadErrors.push({file: f, msg: "cannot read: " + e.message}); continue; }
    try { vm.runInContext(src, ctx, {filename: "content/" + f, timeout: 2000}); }
    catch (e) { loadErrors.push({file: f, msg: "throws while loading: " + e.message}); }
    const C = ctx.COURSE || {};
    for (const m of C.modules || []) if (m && typeof m === "object" && !origin.has(m)) origin.set(m, f);
    for (const d of C.drill || []) if (d && typeof d === "object" && !origin.has(d)) origin.set(d, f);
  }
  return {course: ctx.COURSE || COURSE, origin, loadErrors};
}

/* ---------------------------------------------------------------- helpers */
const isStr = s => typeof s === "string";
const isObj = o => o !== null && typeof o === "object" && !Array.isArray(o);
const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : 0;

/** Checks that \( \) and \[ \] pairs are well formed. Returns a reason or null. */
function mathDelims(s){
  const re = /\\\(|\\\)|\\\[|\\\]/g;
  let open = null, m, at = 0;
  while ((m = re.exec(s))) {
    if (m.index > 0 && s[m.index - 1] === "\\") continue;           // "\\[" is a LaTeX line break, not a delimiter
    const t = m[0];
    if (open === null) {
      if (t === "\\(" || t === "\\[") { open = t; at = m.index; }
      else return "'" + t + "' without an opening delimiter near «" + s.slice(Math.max(0, m.index - 30), m.index + 2) + "»";
    } else if (open === "\\(" && t === "\\)") open = null;
    else if (open === "\\[" && t === "\\]") open = null;
    else if (open === "\\(" && t === "\\(") return "'\\(' opened twice near «" + s.slice(at, at + 40) + "»";
  }
  return open ? "'" + open + "' without a closing delimiter near «" + s.slice(at, at + 40) + "»" : null;
}
function eachString(v, where, fn, depth = 0){
  if (depth > 8) return;
  if (isStr(v)) fn(v, where);
  else if (Array.isArray(v)) v.forEach((x, i) => eachString(x, where + "[" + i + "]", fn, depth + 1));
  else if (isObj(v)) for (const k in v) eachString(v[k], where + "." + k, fn, depth + 1);
}
function widgetNames(root){
  try {
    const src = fs.readFileSync(path.join(root, "app.js"), "utf8");
    const set = new Set(); const re = /\bW\.(\w+)\s*=|\bW\[["'](\w+)["']\]\s*=/g; let m;
    while ((m = re.exec(src))) set.add(m[1] || m[2]);
    return set.size ? set : null;
  } catch (e) { return null; }
}

/* ---------------------------------------------------------------- validation */
function validate(course, origin, opts = {}){
  const errors = [], warnings = [];
  const E = (where, msg, code = "schema") => errors.push({code, where, msg});
  const W = (where, msg, code = "goal") => warnings.push({code, where, msg});
  const modules = Array.isArray(course.modules) ? course.modules : [];
  const drill = Array.isArray(course.drill) ? course.drill : [];
  if (!Array.isArray(course.modules)) E("COURSE", "COURSE.modules is not an array");
  if (!Array.isArray(course.drill)) E("COURSE", "COURSE.drill is not an array");

  /* ---- namespaces */
  const NS = {modules: new Map(), lessons: new Map(), problems: new Map(), drill: new Map()};
  const add = (ns, id, where, file) => {
    if (!isStr(id) || !id) { E(where, "missing or non-string id", "id"); return; }
    if (NS[ns].has(id)) E(where, "duplicate " + ns.replace(/s$/, "") + " id '" + id + "' (also at " + NS[ns].get(id).where + ")", "id");
    else NS[ns].set(id, {where, file});
  };
  const LES = {}, MODS = {};
  modules.forEach((m, mi) => {
    if (!isObj(m)) { E("modules[" + mi + "]", "module is not an object"); return; }
    const file = origin.get(m) || "?", mw = file + " module " + (m.id || "#" + mi);
    add("modules", m.id, mw, file); MODS[m.id] = m;
    if (!FROZEN.modules.has(m.id)) W(mw, "new module id '" + m.id + "' is not in the spec (no prefix rule covers it)", "id");
    for (const k of ["title", "color"]) if (!isStr(m[k])) E(mw, "module." + k + " must be a string");
    if (!Array.isArray(m.lessons)) E(mw, "module.lessons must be an array");
    if (!Array.isArray(m.problems)) E(mw, "module.problems must be an array");
    (m.lessons || []).forEach((l, i) => { if (isObj(l)) { add("lessons", l.id, file + " lesson " + l.id, file); if (isStr(l.id)) LES[l.id] = {l, m, file}; } else E(mw, "lessons[" + i + "] is not an object"); });
    (m.problems || []).forEach((p, i) => { if (isObj(p)) add("problems", p.id, file + " problem " + p.id, file); else E(mw, "problems[" + i + "] is not an object"); });
  });
  drill.forEach((d, i) => { if (isObj(d)) add("drill", d.id, (origin.get(d) || "?") + " drill " + d.id, origin.get(d) || "?"); else E("drill[" + i + "]", "drill item is not an object"); });

  /* ---- new ids: prefixes (§ 3.9) and uniqueness across namespaces */
  const allNs = Object.keys(NS);
  for (const ns of allNs) for (const [id, info] of NS[ns]) {
    if (FROZEN[ns].has(id)) continue;
    for (const other of allNs) if (other !== ns && NS[other].has(id))
      E(info.where, "new id '" + id + "' collides with a " + other.replace(/s$/, "") + " id; new ids must be unique site-wide (§ 3.9)", "id");
    const rule = PREFIX[info.file] || {};
    if (ns === "lessons") {
      if (!rule.lesson) E(info.where, "new lessons are not allowed in " + info.file + " (§ 3.9)", "id");
      else if (!new RegExp("^" + rule.lesson + "-" + SLUG + "$").test(id)) E(info.where, "new lesson id '" + id + "' must look like '" + rule.lesson + "-<slug>' (§ 3.9)", "id");
    } else if (ns === "problems") {
      if (!rule.prob) E(info.where, "new problems are not allowed in " + info.file + " (§ 3.9)", "id");
      else if (!new RegExp("^" + rule.prob + "[1-9]\\d*$").test(id)) E(info.where, "new problem id '" + id + "' must look like '" + rule.prob + "<n>' (§ 3.9)", "id");
    } else if (ns === "drill") {
      if (!rule.drill) E(info.where, "new drill items are not allowed in " + info.file + " (§ 3.9)", "id");
      else if (!rule.drill.test(id)) E(info.where, "new drill id '" + id + "' does not follow § 3.9 (" + rule.drill + ")", "id");
    }
  }

  /* ---- lessons */
  const widgets = opts.widgets || null;
  const lessonProblems = {};
  modules.forEach(m => (m.problems || []).forEach(p => { if (isObj(p) && isStr(p.lesson)) (lessonProblems[p.lesson] = lessonProblems[p.lesson] || []).push(p); }));
  let noProb = 0, noEx = 0, nLessons = 0;
  for (const id in LES) {
    const {l, m, file} = LES[id], w = file + " lesson " + id; nLessons++;
    if (!isStr(l.title)) E(w, "title must be a string");
    if (l.sections != null && !Array.isArray(l.sections)) E(w, "sections must be an array");
    (l.sections || []).forEach((s, i) => { if (!isObj(s) || !isStr(s.b)) E(w, "sections[" + i + "] needs a string field b"); });
    if (l.examples != null && !Array.isArray(l.examples)) E(w, "examples must be an array");
    (Array.isArray(l.examples) ? l.examples : []).forEach((x, i) => { if (!isObj(x) || !isStr(x.s)) E(w, "examples[" + i + "] needs a string field s (the worked solution)"); });
    if (l.connects != null) {
      if (!Array.isArray(l.connects)) E(w, "connects must be an array of lesson ids", "ref");
      else l.connects.forEach(c => { if (!LES[c]) E(w, "connects to unknown lesson '" + c + "'", "ref"); else if (c === id) W(w, "connects to itself", "ref"); });
    }
    if (l.beyond != null && typeof l.beyond !== "boolean") E(w, "beyond must be a boolean");
    if (l.beyond === true && !(isStr(l.src) && /^Beyond the notes/.test(l.src))) W(w, "beyond:true lesson should have src \"Beyond the notes (Author year)\" (§ 3.6)", "src");
    if (!isStr(l.src) || !l.src.trim()) W(w, "lesson has no src (§ 3.6)", "src");
    if (isStr(l.research) && !YEAR.test(l.research)) W(w, "research box cites no reference with a year (§ 3.6)", "src");
    if (l.widget != null && widgets && !widgets.has(l.widget)) W(w, "widget '" + l.widget + "' is not defined in app.js", "ref");
    if (!(lessonProblems[id] || []).length) { noProb++; W(w, "lesson has no exercise (O8)"); }
    if (id !== "map" && !(Array.isArray(l.examples) && l.examples.length)) { noEx++; W(w, "lesson has no worked example (O9)"); }
  }

  /* ---- problems */
  const stats = {byLvl: {1: 0, 2: 0, 3: 0}, byType: {mc: 0, num: 0, oral: 0}, num: 0, numCalc: 0, mc: 0, mcWhy: 0,
    hard: 0, hardHints: 0, oral: 0, oralRubric: 0, perModule: {}, mcPos: {}, calcChecked: 0};
  modules.forEach(m => {
    const file = origin.get(m) || "?";
    const ms = stats.perModule[m.id] = {problems: 0, l1: 0, l2: 0, l3: 0};
    const pos = stats.mcPos[file] = stats.mcPos[file] || [0, 0, 0, 0, 0, 0];
    (m.problems || []).forEach(p => {
      if (!isObj(p)) return;
      const w = file + " problem " + p.id;
      ms.problems++;
      if (![1, 2, 3].includes(p.lvl)) E(w, "lvl must be 1, 2 or 3 (got " + JSON.stringify(p.lvl) + ")");
      else { stats.byLvl[p.lvl]++; ms["l" + p.lvl]++; }
      if (!TYPES.has(p.type)) { E(w, "unknown type " + JSON.stringify(p.type) + " (mc, num or oral)"); return; }
      stats.byType[p.type]++;
      if (!isStr(p.q) || !p.q.trim()) E(w, "q must be a non-empty string");
      if (!isStr(p.skill)) W(w, "skill is missing", "schema");
      if (p.lesson == null) W(w, "problem has no lesson link", "ref");
      else if (!LES[p.lesson]) E(w, "lesson '" + p.lesson + "' does not exist", "ref");
      else if (LES[p.lesson].m !== m) W(w, "lesson '" + p.lesson + "' is in another module (" + LES[p.lesson].m.id + ")", "ref");
      if (p.sol == null) W(w, "no solution (sol)", "schema");

      // hints (§ 3.1)
      if (p.hints != null) {
        if (!Array.isArray(p.hints) || !p.hints.every(isStr)) E(w, "hints must be an array of strings");
        else {
          if (p.hints.length > 3) E(w, "hints has " + p.hints.length + " entries; at most 3");
          if (p.hints.length === 0) E(w, "hints is empty; omit the field instead");
          p.hints.forEach((t, i) => { if (/^\s*(<[^>]+>\s*)*hint\s*\d/i.test(t)) W(w, "hints[" + i + "] starts with 'Hint n'; the engine adds the label", "schema"); });
        }
      }
      if ((p.lvl === 2 || p.lvl === 3) && (p.type === "num" || p.type === "mc")) {
        stats.hard++;
        if (Array.isArray(p.hints) && p.hints.length >= 2) stats.hardHints++;
      }
      // tol (§ 3.2)
      if (p.tol != null && !(typeof p.tol === "number" && p.tol > 0 && p.tol < 1)) E(w, "tol must be a number in (0, 1)");
      if (EST.has(p.skill) && typeof p.tol === "number" && p.tol < 0.10) W(w, p.skill + " problem with tol " + p.tol + " < 0.10 (§ 3.2)", "tol");
      // scale (§ 3.5)
      if (p.scale != null && !Number.isInteger(p.scale)) E(w, "scale must be an integer (got " + JSON.stringify(p.scale) + ")");
      // after (§ 3.1)
      if (p.after != null) {
        if (!Number.isInteger(p.after) || p.after < 0) E(w, "after must be a non-negative integer");
        else if (LES[p.lesson] && Array.isArray(LES[p.lesson].l.sections) && p.after >= LES[p.lesson].l.sections.length)
          E(w, "after = " + p.after + " but lesson '" + p.lesson + "' has " + LES[p.lesson].l.sections.length + " sections", "ref");
        if (p.lvl === 3) E(w, "only level 1 or 2 problems may carry after (§ 3.1)");
      }
      // rubric (§ 3.1)
      if (p.rubric != null) checkRubric(p.rubric, w);
      if (p.type === "oral") { stats.oral++; if (p.rubric != null) stats.oralRubric++; else W(w, "oral problem without rubric (§ 3.1)"); }
      if (p.calc != null && p.type !== "num") W(w, "calc on a non-num problem is ignored", "schema");

      if (p.type === "mc") {
        stats.mc++;
        if (!Array.isArray(p.choices) || p.choices.length < 2 || !p.choices.every(isStr)) { E(w, "mc needs choices: an array of at least 2 strings"); return; }
        if (!Number.isInteger(p.ans) || p.ans < 0 || p.ans >= p.choices.length) E(w, "mc ans " + JSON.stringify(p.ans) + " is not an index of choices (0.." + (p.choices.length - 1) + ")");
        else pos[p.ans]++;
        if (new Set(p.choices.map(c => c.trim())).size !== p.choices.length) W(w, "two choices are identical", "schema");
        if (p.why != null) {
          if (!Array.isArray(p.why) || !p.why.every(isStr)) E(w, "why must be an array of strings");
          else if (p.why.length !== p.choices.length) E(w, "why has " + p.why.length + " entries; choices has " + p.choices.length);
          else {
            const empty = p.why.map((t, i) => i !== p.ans && !t.trim() ? i : -1).filter(i => i >= 0);
            if (empty.length) W(w, "why is empty for wrong choice(s) " + empty.join(", ") + " (O5)");
            else stats.mcWhy++;
          }
        } else W(w, "mc without why (O5)");
      }
      if (p.type === "num") {
        stats.num++;
        if (typeof p.ans !== "number" || !Number.isFinite(p.ans)) { E(w, "num ans must be a finite number (got " + JSON.stringify(p.ans) + ")"); return; }
        if (p.unit != null && !isStr(p.unit)) E(w, "unit must be a string");
        const u = isStr(p.unit) ? p.unit : "";
        if (/×\s*10[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/.test(u) && p.scale == null) W(w, "unit '" + u + "' carries a power of ten but there is no scale (§ 3.5)", "schema");
        if (u.trim() === "%" && p.scale == null) W(w, "unit '%' without scale:-2 (§ 3.5)", "schema");
        if (p.calc == null) { W(w, "num problem without calc (O1, O2)"); return; }
        stats.numCalc++;
        const r = evalCalc(p.calc);
        if (r.err) { E(w, "calc " + JSON.stringify(p.calc) + " is invalid: " + r.err, "calc"); return; }
        stats.calcChecked++;
        const diff = Math.abs(r.v - p.ans), lim = 0.005 * Math.abs(p.ans);
        if (p.ans === 0 ? Math.abs(r.v) > 1e-12 : diff > lim)
          E(w, "key mismatch: calc gives " + +r.v.toPrecision(6) + ", ans is " + p.ans + " (off by " + (p.ans ? (100 * diff / Math.abs(p.ans)).toFixed(2) + " %" : diff) + "; limit 0.5 %)", "calc");
      }
    });
  });
  function checkRubric(r, w){
    if (!Array.isArray(r) || !r.every(s => isStr(s) && s.trim())) E(w, "rubric must be an array of non-empty strings");
    else if (r.length < 3 || r.length > 5) E(w, "rubric has " + r.length + " criteria; it needs 3 to 5");
  }

  /* ---- drill (§ 3.7, 3.8) */
  const dstats = {total: drill.length, rubric: 0, hertz: 0, byCat: {}};
  drill.forEach(d => {
    if (!isObj(d)) return;
    const w = (origin.get(d) || "?") + " drill " + d.id;
    dstats.byCat[d.cat] = (dstats.byCat[d.cat] || 0) + 1;
    if (!isStr(d.cat)) E(w, "cat must be a string");
    else if (!DRILL_CATS.has(d.cat)) W(w, "unknown category '" + d.cat + "'", "schema");
    const hertz = d.cat === "Hertz";
    if (hertz) dstats.hertz++;
    if (!FROZEN.drill.has(d.id) && isStr(d.id)) {
      if (hertz && !/^h\d+$/.test(d.id)) E(w, "Hertz items use ids h1 to h15 (§ 3.8)", "id");
      if (!hertz && /^h\d+$/.test(d.id)) E(w, "ids h1 to h15 are reserved for cat:\"Hertz\" (§ 3.8)", "id");
    }
    if (!isStr(d.q) || !d.q.trim()) E(w, "q must be a non-empty string");
    if (!isStr(d.a) || !d.a.trim()) E(w, "a (model answer) must be a non-empty string");
    if (d.follow != null && !isStr(d.follow)) E(w, "follow must be a string");
    if (d.followA != null && !isStr(d.followA)) E(w, "followA must be a string");
    if (isStr(d.follow) && !isStr(d.followA)) W(w, "follow without followA", "schema");
    if (d.mod != null) { if (!MODS[d.mod]) E(w, "mod '" + d.mod + "' does not exist", "ref"); }
    else if (!hertz) E(w, "mod is required outside the Hertz category (§ 3.7)", "ref");
    if (d.lesson != null) { if (!LES[d.lesson]) E(w, "lesson '" + d.lesson + "' does not exist", "ref"); }
    else if (!hertz) W(w, "drill item has no lesson link", "ref");
    if (d.mins != null && !(typeof d.mins === "number" && d.mins > 0 && d.mins <= 30)) E(w, "mins must be a number of minutes in (0, 30]");
    if (d.rubric != null) { checkRubric(d.rubric, w); dstats.rubric++; } else W(w, "drill item without rubric (O14)");
  });

  /* ---- math delimiters in every string */
  const scan = (obj, where) => eachString(obj, where, (s, at) => {
    const r = mathDelims(s); if (r) E(at, "math delimiters: " + r, "math");
    // A plain "..." string turns "\rho" into a carriage return: use R`...` for any string with LaTeX.
    const cc = s.match(/[\r\t\b\f\v]/);
    if (cc) E(at, "control character U+" + cc[0].charCodeAt(0).toString(16).padStart(4, "0") + " near «" + s.slice(Math.max(0, cc.index - 20), cc.index + 10).replace(/[\r\t\b\f\v]/g, "?") + "» (write the string as R`...`)", "math");
  });
  modules.forEach(m => { const f = origin.get(m) || "?";
    (m.lessons || []).forEach(l => isObj(l) && scan(l, f + " lesson " + l.id));
    (m.problems || []).forEach(p => isObj(p) && scan(p, f + " problem " + p.id));
    scan({title: m.title, blurb: m.blurb, why: m.why}, f + " module " + m.id); });
  drill.forEach(d => isObj(d) && scan(d, (origin.get(d) || "?") + " drill " + d.id));

  /* ---- goals O2, O4 to O9, O14, O15 */
  const nP = stats.byLvl[1] + stats.byLvl[2] + stats.byLvl[3];
  if (stats.num && stats.numCalc < stats.num) W("all", "O2: " + stats.numCalc + "/" + stats.num + " num problems carry calc (target 100 %)", "goal-summary");
  if (stats.hard && stats.hardHints / stats.hard < 0.9) W("all", "O4: " + pct(stats.hardHints, stats.hard) + " % of level 2-3 mc/num problems have at least 2 hints (target 90 %)", "goal-summary");
  if (stats.mc && stats.mcWhy < stats.mc) W("all", "O5: " + stats.mcWhy + "/" + stats.mc + " mc problems have a complete why (target 100 %)", "goal-summary");
  for (const f in stats.mcPos) {
    const c = stats.mcPos[f], n = c.reduce((a, b) => a + b, 0), mx = Math.max(...c);
    if (n >= 3 && mx / n > 0.4) W(f, "O6: correct mc answers sit at position " + "ABCDEF"[c.indexOf(mx)] + " in " + mx + "/" + n + " cases (" + pct(mx, n) + " %; limit 40 %)", "goal-summary");
  }
  if (nP && stats.byLvl[1] / nP < 0.2) W("all", "O7: level 1 (Concept) is " + pct(stats.byLvl[1], nP) + " % of problems (target ≥ 20 %)", "goal-summary");
  for (const id in stats.perModule) if (stats.perModule[id].l1 < 3) W("module " + id, "O7: " + stats.perModule[id].l1 + " level 1 problems (target ≥ 3)", "goal-summary");
  if (noProb) W("all", "O8: " + noProb + " lessons without exercise (target 0)", "goal-summary");
  if (noEx) W("all", "O9: " + noEx + " lessons without worked example (target 0)", "goal-summary");
  if (dstats.hertz < 12 || dstats.hertz > 15) W("drill", "O14: " + dstats.hertz + " Hertz items (target 12 to 15)", "goal-summary");
  if (dstats.total && dstats.rubric < dstats.total) W("drill", "O14: " + dstats.rubric + "/" + dstats.total + " drill items carry a rubric (target 100 %)", "goal-summary");
  for (const id in NEW_LESSONS) {
    const n = (lessonProblems[id] || []).length;
    if (!LES[id]) W("lesson " + id, "O15: lesson on " + NEW_LESSONS[id] + " is missing", "goal-summary");
    else if (n < 3) W("lesson " + id, "O15: " + n + " exercises (target ≥ 3)", "goal-summary");
  }

  const summary = {
    modules: modules.length, lessons: nLessons, problems: nP, drill: drill.length,
    byLevel: stats.byLvl, byType: stats.byType,
    concept_share_pct: pct(stats.byLvl[1], nP),
    calc: {num: stats.num, withCalc: stats.numCalc, checked: stats.calcChecked},
    why: {mc: stats.mc, complete: stats.mcWhy},
    hints: {level23: stats.hard, withTwoOrMore: stats.hardHints, pct: pct(stats.hardHints, stats.hard)},
    oralRubric: {oral: stats.oral, withRubric: stats.oralRubric},
    mcPositions: Object.fromEntries(Object.entries(stats.mcPos).map(([f, c]) => [f, c.slice(0, 4)])),
    perModule: stats.perModule,
    drillByCat: dstats.byCat, drillRubric: dstats.rubric,
    lessonsWithoutExercise: noProb, lessonsWithoutExample: noEx
  };
  return {errors, warnings, summary};
}

/* ---------------------------------------------------------------- self-test */
function selfTest(root, files){
  const ok = [], bad = [];
  const expect = (name, report, code, re) => {
    const hit = report.errors.find(e => e.code === code && re.test(e.msg));
    (hit ? ok : bad).push(name + (hit ? "" : " (no " + code + " error matching " + re + ")"));
  };
  // 1. calc evaluator.
  const c = evalCalc("2/3*(log10(3e10*5e4*1.5e4*2)-9.1)");
  (c.v && Math.abs(c.v - 7.035) < 0.01 ? ok : bad).push("calc evaluates s4 to 7.035");
  (evalCalc("process.exit(1)").err ? ok : bad).push("calc rejects identifiers outside the whitelist");
  (evalCalc("Math.PI").err ? ok : bad).push("calc rejects member access");
  (Math.abs(erf(1) - 0.8427008) < 2e-7 ? ok : bad).push("erf(1) = 0.84270");
  // 2. A synthetic course with known defects.
  const fake = {modules: [{id: "found", title: "T", color: "ink", lessons: [{id: "structure", title: "L", sections: [{h: "a", b: "x"}], connects: ["nowhere"]}],
    problems: [
      {id: "f1", lvl: 1, skill: "Apply", type: "num", lesson: "structure", q: "q", ans: 10, calc: "2*6"},
      {id: "f1", lvl: 1, skill: "Apply", type: "mc", lesson: "structure", q: "q", choices: ["a", "b"], ans: 2, why: ["x"]},
      {id: "f2", lvl: 4, skill: "Apply", type: "num", lesson: "ghost", q: "q", ans: 1, calc: "1", hints: ["a", "b", "c", "d"]},
      {id: "zz9", lvl: 1, skill: "Apply", type: "num", lesson: "structure", q: R("\\(x"), ans: 1, calc: "alert(1)"},
      {id: "f3", lvl: 1, skill: "Concept", type: "mc", lesson: "structure", q: "q", choices: ["a", "b"], ans: 0, why: ["\\((\rho_r-\rho)g\\)", "y"]}]}],
    drill: [{id: "d1", cat: "Explain", mod: "nope", lesson: "structure", q: "q", a: "a", rubric: ["a"]}]};
  const origin = new Map([[fake.modules[0], "foundations.js"], [fake.drill[0], "drill.js"]]);
  const r = validate(fake, origin);
  expect("wrong calc gives 'key mismatch'", r, "calc", /key mismatch/);
  expect("duplicate problem id", r, "id", /duplicate problem id 'f1'/);
  expect("broken connects", r, "ref", /unknown lesson 'nowhere'/);
  expect("broken problem lesson", r, "ref", /lesson 'ghost' does not exist/);
  expect("broken drill mod", r, "ref", /mod 'nope'/);
  expect("mc ans out of range", r, "schema", /not an index of choices/);
  expect("why of the wrong length", r, "schema", /why has 1 entries/);
  expect("lvl out of range", r, "schema", /lvl must be 1, 2 or 3/);
  expect("more than 3 hints", r, "schema", /at most 3/);
  expect("rubric out of 3..5", r, "schema", /rubric has 1/);
  expect("forbidden calc identifier", r, "calc", /'alert' is not allowed/);
  expect("bad new id prefix", r, "id", /'zz9' must look like 'f<n>'/);
  expect("unclosed \\(", r, "math", /without a closing/);
  expect("control character from a plain string", r, "math", /control character U\+000d/);
  // 3. The real content with one key broken on purpose must fail.
  const real = loadCourse(root, files);
  const target = real.course.modules.flatMap(m => m.problems || []).find(p => p.type === "num" && p.calc != null);
  if (target) {
    const before = validate(real.course, real.origin).errors.filter(e => e.code === "calc").length;
    target.ans = +(target.ans * 1.1).toPrecision(4);
    const after = validate(real.course, real.origin).errors.filter(e => e.code === "calc").length;
    (after > before ? ok : bad).push("a wrong key in the real content (" + target.id + ") is caught");
  } else ok.push("real content has no calc yet (skipped mutation test)");
  return {ok, bad};
  function R(s){ return s; }
}

/* ---------------------------------------------------------------- main */
function main(){
  const args = new Set(process.argv.slice(2));
  const json = args.has("--json"), strict = args.has("--strict"), quiet = args.has("--quiet");
  const {files, missing} = contentOrder(ROOT);

  if (args.has("--self-test")) {
    const {ok, bad} = selfTest(ROOT, files);
    if (json) console.log(JSON.stringify({ok, bad}, null, 1));
    else { ok.forEach(s => console.log("  pass  " + s)); bad.forEach(s => console.log("  FAIL  " + s)); console.log(bad.length ? "Self-test failed." : "Self-test passed (" + ok.length + " checks)."); }
    process.exit(bad.length ? 1 : 0);
  }

  const {course, origin, loadErrors} = loadCourse(ROOT, files);
  const report = validate(course, origin, {widgets: widgetNames(ROOT)});
  loadErrors.forEach(e => report.errors.unshift({code: "load", where: "content/" + e.file, msg: e.msg}));
  missing.forEach(f => report.warnings.unshift({code: "load", where: "content/" + f, msg: "file is not loaded by index.html"}));
  if (strict) { report.errors.push(...report.warnings.map(w => Object.assign({}, w, {code: w.code + " (strict)"}))); report.warnings = []; }
  report.ms = Date.now() - T0;
  report.files = files;

  if (json) { console.log(JSON.stringify(report, null, 1)); process.exit(report.errors.length ? 1 : 0); }

  const S = report.summary;
  const line = s => console.log(s);
  line("Earth Mechanics Academy · content check (" + files.length + " files, " + report.ms + " ms)");
  line("  " + S.modules + " modules · " + S.lessons + " lessons · " + S.problems + " problems · " + S.drill + " drill items");
  line("  Levels: Concept " + S.byLevel[1] + " (" + S.concept_share_pct + " %) · Apply " + S.byLevel[2] + " · Extend " + S.byLevel[3]
    + "   Types: mc " + S.byType.mc + " · num " + S.byType.num + " · oral " + S.byType.oral);
  line("  calc: " + S.calc.withCalc + "/" + S.calc.num + " num problems (" + S.calc.checked + " recomputed) · why: " + S.why.complete + "/" + S.why.mc
    + " mc · ≥2 hints: " + S.hints.withTwoOrMore + "/" + S.hints.level23 + " level 2-3 (" + S.hints.pct + " %) · oral rubric: " + S.oralRubric.withRubric + "/" + S.oralRubric.oral);
  line("  Drill: " + Object.entries(S.drillByCat).map(([k, v]) => k + " " + v).join(" · ") + " · rubric " + S.drillRubric + "/" + S.drill);
  line("  MC answer positions (A B C D) by file:");
  for (const f in S.mcPositions) { const c = S.mcPositions[f], n = c.reduce((a, b) => a + b, 0); if (n) line("    " + f.padEnd(16) + c.join("  ") + "   max " + pct(Math.max(...c), n) + " %"); }
  line("  Concept (lvl 1) by module: " + Object.entries(S.perModule).map(([k, v]) => k + " " + v.l1 + "/" + v.problems).join(" · "));

  if (!quiet && report.warnings.length) {
    line("\nWarnings (" + report.warnings.length + "):");
    const goals = report.warnings.filter(w => w.code === "goal-summary"), rest = report.warnings.filter(w => w.code !== "goal-summary");
    goals.forEach(w => line("  ! " + w.where + ": " + w.msg));
    const shown = args.has("--all") ? rest : rest.slice(0, 40);
    shown.forEach(w => line("  - " + w.where + ": " + w.msg));
    if (shown.length < rest.length) line("  … " + (rest.length - shown.length) + " more (use --all or --json)");
  } else if (quiet && report.warnings.length) line("\n" + report.warnings.length + " warnings (run without --quiet to list them).");
  if (report.errors.length) {
    line("\nErrors (" + report.errors.length + "):");
    report.errors.forEach(e => line("  ✗ [" + e.code + "] " + e.where + ": " + e.msg));
    line("\nContent check FAILED with " + report.errors.length + " error(s).");
    process.exit(1);
  }
  line("\nContent check passed: 0 errors, " + report.warnings.length + " warnings.");
}

if (require.main === module) main();
module.exports = {evalCalc, erf, loadCourse, validate, contentOrder, mathDelims};
