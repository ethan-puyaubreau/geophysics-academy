# Earth Mechanics Academy

A Khan Academy–style study site for geophysical mechanics and dynamics: short lessons, interactive models, leveled practice problems (Concept → Apply → Extend), spaced review and an exam and interview drill.

Modules: Foundations · Continuum Mechanics · Ocean Waves & Tides · Glaciers & Ice Sheets · Crustal Deformation · Earthquake & Volcano Deformation (from Segall 2010, Ch. 1–12) · Heat & Mantle Dynamics · Seismology · Physical Volcanology · Synthesis.

Practice problems and solutions are original. They are written around course concepts, not copied from course handouts or solutions. Lessons that go beyond the lecture notes carry a "Beyond the course" badge and cite their sources.

## Run it

The site is static. There is no build step to develop it.

```sh
python3 -m http.server 8800      # then open http://localhost:8800
```

Opening `index.html` directly from disk also works. KaTeX is loaded from cdnjs, so math needs a network connection.

## Repository layout

| Path | What it holds |
|---|---|
| `index.html` | Page shell: styles, markup, script tags. Authored without `<!doctype>`; the build adds it. |
| `app.js` | Engine: hash router, lessons, problems, mastery, spaced review, drill, widgets, progress page. |
| `content/*.js` | One module per file. Each file pushes into `window.COURSE`. |
| `scripts/check-content.js` | Content validator (Node, no dependency). |
| `scripts/smoke-test.js` | Browser smoke test (Playwright). |
| `scripts/build-pages.sh` | Builds `_site/` for GitHub Pages. |
| `docs/SPEC.md` | Version 2 specification and the schema contract (in French). |
| `docs/TEAM.md` | Team, roles and file ownership (in French). |

## Check your changes

Run both checks before you push.

```sh
node scripts/check-content.js            # validator: must print 0 errors
npm install && npx playwright install chromium
node scripts/smoke-test.js               # browser smoke test, about 30 s
node scripts/smoke-test.js --base http://127.0.0.1:8951   # against an external server (python3 -m http.server 8951), index.html served as is
```

### Content validator

`node scripts/check-content.js` loads `content/*.js` in the order of `index.html` and checks the schema contract of [docs/SPEC.md](docs/SPEC.md), section 3. It runs in well under a second.

Errors (exit code 1, the deployment stops):
- duplicate ids, new ids that break the prefix rules of SPEC § 3.9, or new ids that collide with another namespace;
- `lesson`, `connects`, `mod` or `after` that point at nothing;
- `lvl` outside 1–3, unknown `type`, `mc` without `choices` or with `ans` out of range, `why` of the wrong length;
- `num` without a finite `ans`;
- `calc` that is not a whitelisted expression, or that disagrees with `ans` by more than 0.5 % ("key mismatch");
- more than 3 `hints`, a `rubric` outside 3–5 criteria, a non-integer `scale`;
- a string with `\(` and no matching `\)` (or `\[` and `\]`).

Warnings (exit code 0): the content goals O2 and O4 to O9, O14 and O15 of the spec, `tol` below 0.10 on an Estimate or Scaling problem, lessons without `src`, research boxes without a dated reference, unknown widgets.

Options:
- `--strict` turns warnings into errors.
- `--json` prints a machine-readable report.
- `--quiet` lists errors and the summary only; `--all` lists every warning.
- `--self-test` proves that the checks catch a wrong key, a duplicate id and broken links. CI runs it.

The summary shows modules, lessons, problems by level, `calc` and `why` coverage, the share of problems with graded hints, and the position of correct MC answers in each file.

### Smoke test

`node scripts/smoke-test.js` serves the folder on the first free port between 8800 and 8899 and drives Chromium. It checks:
- every route (home, each module, lesson and practice set, mixed review, due today, drill, progress, formula sheet, an unknown route) in light and dark mode, at 1280 px and 390 px: no console error, a heading, a title per route, focus on the `h1`, no KaTeX error, no failed widget, no horizontal overflow;
- the input table of SPEC § 3.3 on `window.EMA.parseNum`, and both forms of every answer that carries a `scale`;
- MC shuffling, no credit after a miss, distractor explanations, arrow keys;
- five corrupted stores, the unreadable-data banner and the v1 → v2 migration;
- export then import gives an equal state; the export button downloads `ema-progress-YYYY-MM-DD.json`;
- the tsunami Play button, the tides readout, the skip link, the mobile menu, 24 px targets, 16 px inputs, the drill filters.

Options: `--root _site` tests the built site, `--quick` runs one sweep instead of four, `--json` prints a report. `PORT=8812` fixes the port.

## Content schema in brief

The full contract is in [docs/SPEC.md](docs/SPEC.md), section 3. The validator enforces it.

A problem in `module.problems[]`:

```js
{id:"s4", lvl:2, skill:"Apply", type:"num", lesson:"source",
 q:R`Mw for \(\mu\) = 30 GPa, L = 50 km, W = 15 km, D = 2 m?`,
 ans:7.04, tol:.015, unit:"",
 calc:"2/3*(log10(3e10*5e4*1.5e4*2)-9.1)",      // recomputes ans; checked to 0.5 %
 hints:[R`…`, R`…`, R`…`],  // 1 to 3: the physics, the equation, a number; never the answer
 sol:R`…`}
```

- `type` is `"mc"`, `"num"` or `"oral"`.
- `mc`: `choices`, `ans` (index in the file order; the engine shuffles at display time) and `why` (one explanation per choice, same order as `choices`).
- `num`: `ans`, `calc` (an expression with numbers, `+ - * / **`, parentheses and `PI E sqrt cbrt pow exp log log10 log2 sin cos tan asin acos atan atan2 sinh cosh tanh abs min max floor round erf erfc`), optional `tol`, `unit` and `scale` (the power of ten carried by the unit: `"×10⁶ m³"` → `6`, `"%"` → `-2`).
- Default tolerance without `tol`: 15 % for Estimate and Scaling, 5 % otherwise.
- `oral`: `rubric`, 3 to 5 checkable criteria.
- `after`: insert a level 1 or 2 problem in its lesson after section `after`.

A lesson needs `src` (or `src:"Beyond the notes (Author year)"` with `beyond:true`), at least one worked example in `examples` and at least one problem. A drill item in `COURSE.drill` has `id`, `cat`, `mod`, `lesson`, `q`, `a`, `follow`, `followA`, `rubric` and an optional timer `mins`. The `Hertz` category may omit `mod` and `lesson`.

Never rename or delete an existing id: student progress is keyed on ids. New ids follow the prefixes of SPEC § 3.9 (`seis-<slug>`, `s13`, `x1`, `h1` …).

## Progress, export and import

Progress lives in the browser's `localStorage` under `ema-progress-v2`. An older `ema-progress-v1` is migrated on first load and kept untouched.

- A problem counts as **solved** after a right answer on the first try (no solution shown, at most one hint). It is **mastered** after first-try successes on two different days.
- Solved problems and drill cards come back on a Leitner schedule (1, 3, 8, 20, 50 days). The "Due today" page lists what is due.
- On the **Progress** page (`#progress`): "Export my progress" downloads `ema-progress-YYYY-MM-DD.json`; "Import progress" restores such a file (it replaces the current progress, after a backup under `ema-progress-backup`); "Reset all progress" asks for confirmation and also keeps a backup.
- Export often if you study on several devices or clear your browser data: nothing is stored on a server.

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` runs on every push and pull request:
1. **Validate content** (blocking): `node --check` on every script, the validator self-test, then `node scripts/check-content.js`. Any error stops the run.
2. **Browser smoke test** (non-blocking for now): builds `_site/` and runs `scripts/smoke-test.js --root _site`.
3. **Build and deploy** (only on `main`, after step 1 passes): `scripts/build-pages.sh` wraps `index.html` in a full HTML document, copies the assets into `_site/`, and deploys it.

All actions are pinned to a commit SHA, with the release tag in a comment.

One-time setup: in the repository on GitHub, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. The site is then published at `https://ethan-puyaubreau.github.io/geophysics-academy/`.

To preview the deployed build locally: `./scripts/build-pages.sh && python3 -m http.server -d _site 8800`.
