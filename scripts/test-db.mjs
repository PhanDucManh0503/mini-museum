#!/usr/bin/env node
/**
 * Access tests for the database (DB.3): loads supabase/tests/stubs.sql and supabase/schema.sql into a new, empty
 * database, then runs supabase/tests/rls.sql, which stops at the first failed check, then runs schema.sql again over
 * that data (supabase/tests/rerun.sql). Last, what one psql session cannot show: two admins saving at the same moment.
 *
 *   npm run test:db
 *
 * With TEST_DATABASE_URL (CI: a Postgres service), a database named mm_test_<n> is made on that server and dropped
 * afterwards. Without it, a throwaway Postgres is started in a temporary folder (needs `initdb` and `pg_ctl` on the
 * PATH, e.g. `brew install postgresql`). Never point TEST_DATABASE_URL at the real Supabase project.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
// schema.sql runs twice, as on the real project after every change (DB.10): rerun.sql changes what admins may change
// in between, and rerun-check.sql checks the second run kept it.
const FILES = [
  "supabase/tests/stubs.sql",
  "supabase/schema.sql",
  "supabase/tests/rls.sql",
  "supabase/tests/rerun.sql",
  "supabase/schema.sql",
  "supabase/tests/rerun-check.sql",
].map((f) => path.join(ROOT, f));

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: opts.quiet ? "pipe" : "inherit", encoding: "utf8", ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    if (opts.quiet) process.stderr.write(r.stdout + r.stderr);
    throw new Error(`${cmd} exited with ${r.status}`);
  }
  return r.stdout;
}

function psql(url, args, opts) {
  // Warnings and errors only: schema.sql's "drop … if exists" lines say NOTICE on a new database.
  const env = { ...process.env, PGOPTIONS: "-c client_min_messages=warning" };
  return run("psql", ["--no-psqlrc", "-X", "-v", "ON_ERROR_STOP=1", "-d", url, ...args], { env, ...opts });
}

async function withDatabase(serverUrl, body) {
  const name = `mm_test_${process.pid}`;
  const url = new URL(serverUrl);
  psql(serverUrl, ["-q", "-c", `create database ${name}`]);
  try {
    url.pathname = `/${name}`;
    await body(url.toString());
  } finally {
    psql(serverUrl, ["-q", "-c", `drop database if exists ${name} with (force)`]);
  }
}

async function tests(url) {
  psql(url, ["-q", "-o", "/dev/null", ...FILES.flatMap((f) => ["-f", f])]);
  await Promise.all(FIRST_SAVES.map((save) => onlyOneSaves(url, save)));
}

/** First saves of something with no row yet, each on top of nothing (`base` null). */
const FIRST_SAVES = [
  `public.admin_save_tour('cung-luc', 'Tour', null, null, null, '[{"code":"two003"}]', null)`,
  `public.admin_save_narration('race00', 'Lời', null, null)`,
  `public.admin_save_palette('cung-luc', 'Cùng lúc', test.palette_colours('pastel'), null)`,
];

/** Two admins save at once (P1.24): one saves, the other is told it changed meanwhile (40001), not overwriting. */
async function onlyOneSaves(url, save) {
  const admin = `set role authenticated; select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);`;
  // The first to get in keeps its transaction open for a second, so the other is always waiting inside the function.
  const session = () => psqlAsync(url, `${admin} begin; select ${save}; select pg_sleep(1); commit;`);
  const outcomes = await Promise.all([session(), session()]);
  const told = outcomes.filter((o) => o.status !== 0 && o.stderr.includes("40001"));
  if (outcomes.filter((o) => o.status === 0).length !== 1 || told.length !== 1) {
    throw new Error(`FAIL: two first saves at once: ${save}\n${outcomes.map((o) => `${o.status} ${o.stderr}`).join("\n")}`);
  }
}

function psqlAsync(url, sql) {
  return new Promise((resolve, reject) => {
    const args = ["--no-psqlrc", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-d", url, "-c", sql];
    const child = spawn("psql", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

if (process.env.TEST_DATABASE_URL) {
  await withDatabase(process.env.TEST_DATABASE_URL, tests);
} else {
  const dir = mkdtempSync(path.join(tmpdir(), "mm-db-"));
  const port = String(54_000 + (process.pid % 1000));
  try {
    run("initdb", ["-D", path.join(dir, "data"), "-U", "postgres", "--auth=trust", "-E", "UTF8", "--no-locale"], {
      quiet: true,
    });
    const options = `-p ${port} -k ${dir} -c listen_addresses=''`;
    run("pg_ctl", ["-D", path.join(dir, "data"), "-l", path.join(dir, "log"), "-w", "-o", options, "start"], {
      quiet: true,
    });
    try {
      await withDatabase(`postgresql://postgres@localhost/postgres?host=${encodeURIComponent(dir)}&port=${port}`, tests);
    } finally {
      run("pg_ctl", ["-D", path.join(dir, "data"), "-m", "immediate", "stop"], { quiet: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
