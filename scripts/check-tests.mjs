#!/usr/bin/env node
/**
 * Keeps the test suite planned instead of piling up (docs/TESTING.md).
 *
 *   npm run test:check                                  # before running tests: is every test still where it belongs?
 *   npm run test:check -- --report test-results/e2e.json  # after `npm run test:e2e`: flaky and slow tests, time per flow
 *
 * Errors (exit 1):
 *   - an e2e file that is not a flow in e2e/flows.json, or a flow without its file, or with more tests than its budget
 *   - a flow tied to a task that docs/PLAN.md does not have, or that was dropped (~~struck~~)
 *   - an e2e test that opens a page or file the site no longer has
 *   - a skipped test without "(until <task>)", or whose task is done: the reason to skip is gone
 *   - a unit test whose module was deleted or renamed (x.test.ts must sit next to x.ts and import it)
 * Warnings (reported, exit 0): flaky tests (passed only on retry), tests slower than the budget, a suite over budget.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (p) => path.relative(ROOT, p);
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const GH = !!process.env.GITHUB_ACTIONS;

const errors = [];
const warnings = [];
const error = (file, msg) => errors.push({ file, msg });
const warn = (file, msg) => warnings.push({ file, msg });

function walk(dir, keep = () => true) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, keep));
    else if (keep(full)) out.push(full);
  }
  return out;
}

const registry = JSON.parse(read("e2e/flows.json"));
const flows = new Map(registry.flows.map((f) => [f.id, f]));

// ---------- docs/PLAN.md tasks ----------

/** A task code: "P1.7", "3D.11", or one without a dot, "X2", "D5". */
const CODE = String.raw`[A-Z0-9]+\.\d+|[A-Z]+\d+`;

/** code → { done, dropped } from lines like "- [x] **P1.7. …", "- [x] **X2.** …" or "- [ ] ~~**P2.3. …~~". */
const tasks = new Map();
for (const line of read("docs/PLAN.md").split("\n")) {
  const m = line.match(new RegExp(String.raw`^\s*- \[( |x)\] (~~)?\*\*(${CODE})\b`));
  if (m) tasks.set(m[3], { done: m[1] === "x", dropped: !!m[2] });
}
function checkTask(file, code, what) {
  const task = tasks.get(code);
  if (!task) error(file, `${what} refers to ${code}, which docs/PLAN.md does not have`);
  else if (task.dropped) error(file, `${what} belongs to ${code}, which was dropped in docs/PLAN.md: delete it`);
  return task;
}

// ---------- Report mode ----------

const reportAt = process.argv.indexOf("--report");
if (reportAt >= 0) {
  report(process.argv[reportAt + 1] ?? "test-results/e2e.json");
} else {
  checkFlows();
  checkSkips();
  checkRoutes();
  checkUnitTests();
}
finish();

// ---------- Flows: e2e/<flow>.spec.ts ↔ e2e/flows.json ----------

function checkFlows() {
  const specs = readdirSync(path.join(ROOT, "e2e")).filter((f) => f.endsWith(".spec.ts"));
  for (const file of specs) {
    if (!flows.has(file.replace(/\.spec\.ts$/, ""))) {
      error(`e2e/${file}`, "is not a flow in e2e/flows.json: add the flow there, or move these tests into an existing flow");
    }
  }
  for (const flow of flows.values()) {
    if (!specs.includes(`${flow.id}.spec.ts`)) error("e2e/flows.json", `flow "${flow.id}" has no file e2e/${flow.id}.spec.ts`);
    for (const code of flow.plan) checkTask("e2e/flows.json", code, `flow "${flow.id}"`);
  }

  // Count tests per file the way Playwright sees them (no server needed to list).
  const listed = JSON.parse(
    execFileSync("npx", ["playwright", "test", "--list", "--reporter=json", "--project=desktop"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
  const counts = new Map();
  for (const spec of specsOf(listed.suites)) counts.set(spec.file, (counts.get(spec.file) ?? 0) + 1);
  for (const [file, count] of counts) {
    const flow = flows.get(path.basename(file).replace(/\.spec\.ts$/, ""));
    if (flow && count > flow.maxTests) {
      error(
        `e2e/${path.basename(file)}`,
        `${count} tests, over the flow's budget of ${flow.maxTests}: merge tests that walk the same path, or raise maxTests in e2e/flows.json with a reason in the PR`,
      );
    }
  }
}

function specsOf(suites, out = []) {
  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) out.push({ ...spec, file: spec.file ?? suite.file });
    specsOf(suite.suites, out);
  }
  return out;
}

// ---------- Skips must say until when ----------

function checkSkips() {
  const files = [
    ...walk(path.join(ROOT, "e2e"), (f) => f.endsWith(".ts")),
    ...walk(path.join(ROOT, "src"), (f) => /\.test\.tsx?$/.test(f)),
  ];
  for (const full of files) {
    const lines = readFileSync(full, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (!/\b(test|it|describe)(\.\w+)*\.(skip|fixme|todo)\b/.test(line)) return;
      const where = `${rel(full)}:${i + 1}`;
      const until = line.match(new RegExp(String.raw`\(until (${CODE})\)`));
      if (!until) {
        error(where, 'a skipped test must say until when, e.g. "… (until P3.10)", with a task in docs/PLAN.md');
        return;
      }
      const task = checkTask(where, until[1], "skip");
      if (task?.done) error(where, `skipped until ${until[1]}, which is done: turn the test back on or delete it`);
    });
  }
}

// ---------- Pages the e2e tests open must exist ----------

function appRoutes() {
  const routes = [];
  const app = path.join(ROOT, "src/app");
  for (const full of walk(app)) {
    const name = path.basename(full);
    const segments = path
      .relative(app, path.dirname(full))
      .split(path.sep)
      .filter((s) => s && !/^\(.*\)$/.test(s));
    if (/^(page|route)\.(tsx?|jsx?)$/.test(name)) routes.push(segments);
    // Metadata files are served at the folder they sit in.
    else if (name === "robots.ts") routes.push([...segments, "robots.txt"]);
    else if (name === "sitemap.ts") routes.push([...segments, "sitemap.xml"]);
    else if (/^(icon|apple-icon|favicon|opengraph-image|twitter-image)\.\w+$/.test(name)) routes.push([...segments, name]);
  }
  for (const full of walk(path.join(ROOT, "public"))) routes.push(path.relative(path.join(ROOT, "public"), full).split(path.sep));
  return routes;
}

function checkRoutes() {
  const routes = appRoutes();
  const dynamic = (s) => /^\[.*\]$/.test(s);
  const matches = (want) =>
    routes.some((route) => {
      if (route.some((s) => s.startsWith("[..."))) {
        const at = route.findIndex((s) => s.startsWith("[..."));
        return want.length >= at + 1 && want.slice(0, at).every((s, i) => s === "*" || dynamic(route[i]) || s === route[i]);
      }
      return route.length === want.length && want.every((s, i) => s === "*" || dynamic(route[i]) || s === route[i]);
    });

  for (const full of walk(path.join(ROOT, "e2e"), (f) => f.endsWith(".ts"))) {
    const source = readFileSync(full, "utf8");
    for (const m of source.matchAll(/\.(?:goto|get|post|put|delete|fetch)\(\s*([`'"])(\/[^`'"]*)\1/g)) {
      const url = m[2];
      const pathOnly = url.split(/[?#]/)[0].replace(/([^/])\$\{[^}]*\}$/, "$1"); // "/gallery/3d${query}"
      // A segment that is only an interpolation (`${work.code}`) stands for any value.
      const want = pathOnly
        .split("/")
        .filter(Boolean)
        .map((s) => (/^\$\{[^}]*\}$/.test(s) ? "*" : s.replace(/\$\{[^}]*\}/g, "")));
      if (!matches(want)) {
        const line = source.slice(0, m.index).split("\n").length;
        error(`${rel(full)}:${line}`, `opens ${url}, which the site no longer has: update or delete the test`);
      }
    }
  }
}

// ---------- Unit tests sit next to their module ----------

function checkUnitTests() {
  for (const full of walk(path.join(ROOT, "src"), (f) => /\.test\.tsx?$/.test(f))) {
    const base = path.basename(full).replace(/\.test\.tsx?$/, "");
    const dir = path.dirname(full);
    const subject = ["ts", "tsx"].map((ext) => path.join(dir, `${base}.${ext}`)).find(existsSync);
    if (!subject) {
      error(rel(full), `no ${base}.ts next to it: the module was moved or deleted, so move or delete this test`);
      continue;
    }
    if (!new RegExp(`from ["']\\./${base}["']`).test(readFileSync(full, "utf8"))) {
      error(rel(full), `does not import ./${base}: a unit test tests the module it is named after`);
    }
  }
}

// ---------- After a run ----------

function report(file) {
  const full = path.resolve(ROOT, file);
  if (!existsSync(full)) {
    error(file, "no report: run `npm run test:e2e` first");
    return;
  }
  const results = JSON.parse(readFileSync(full, "utf8"));
  const budget = registry.budget ?? {};
  // The flows with a local Supabase run as a job of their own, with their own budget.
  const maxSeconds = process.env.E2E_SUPABASE ? budget.supabaseSeconds : budget.e2eSeconds;
  const rows = new Map();
  let total = 0;
  for (const spec of specsOf(results.suites)) {
    const flowId = path.basename(spec.file).replace(/\.spec\.ts$/, "");
    const row = rows.get(flowId) ?? { tests: 0, passed: 0, skipped: 0, flaky: 0, failed: 0, seconds: 0 };
    for (const t of spec.tests) {
      const seconds = t.results.reduce((s, r) => s + r.duration, 0) / 1000;
      row.tests++;
      row.seconds += seconds;
      total += seconds;
      const name = `${spec.title} [${t.projectName}]`;
      if (t.status === "skipped") row.skipped++;
      else if (t.status === "flaky") {
        row.flaky++;
        warn(`e2e/${flowId}.spec.ts:${spec.line}`, `flaky: "${name}" failed, then passed on retry. Find the cause before it hides a real failure`);
      } else if (t.status === "unexpected") row.failed++;
      else row.passed++;
      const longest = Math.max(0, ...t.results.map((r) => r.duration / 1000));
      if (budget.slowTestSeconds && longest > budget.slowTestSeconds) {
        warn(`e2e/${flowId}.spec.ts:${spec.line}`, `slow: "${name}" took ${longest.toFixed(0)} s (budget ${budget.slowTestSeconds} s)`);
      }
    }
    rows.set(flowId, row);
  }
  // Worker time, not wall time: what the tests cost whatever the parallelism.
  if (maxSeconds && total > maxSeconds) {
    warn("e2e/flows.json", `the e2e tests took ${total.toFixed(0)} s of browser time, over the budget of ${maxSeconds} s`);
  }

  const lines = [
    "### E2E tests by flow",
    "",
    "| Flow | Runs | Passed | Skipped | Flaky | Failed | Time |",
    "|---|---|---|---|---|---|---|",
    ...[...rows].map(([id, r]) => {
      const name = flows.get(id)?.name ?? id;
      return `| ${name} | ${r.tests} | ${r.passed} | ${r.skipped} | ${r.flaky ? `⚠️ ${r.flaky}` : 0} | ${r.failed ? `❌ ${r.failed}` : 0} | ${r.seconds.toFixed(0)} s |`;
    }),
    "",
    `Browser time: ${total.toFixed(0)} s${maxSeconds ? ` of ${maxSeconds} s budget` : ""}.`,
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}

/** "e2e/x.spec.ts:12" → GitHub annotation properties, so the message shows on that line of the PR diff. */
function annotation(where) {
  const [file, line] = where.split(":");
  return line ? `file=${file},line=${line}` : `file=${file}`;
}

function finish() {
  for (const w of warnings) console.log(GH ? `::warning ${annotation(w.file)}::${w.msg}` : `warning  ${w.file}  ${w.msg}`);
  for (const e of errors) console.log(GH ? `::error ${annotation(e.file)}::${e.msg}` : `error    ${e.file}  ${e.msg}`);
  if (errors.length) {
    console.log(`\n${errors.length} problem(s) in the test suite. See docs/TESTING.md.`);
    process.exit(1);
  }
  if (reportAt < 0) console.log(`Test suite OK: ${flows.size} flows, every test where it belongs.`);
}
