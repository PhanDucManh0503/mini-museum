#!/usr/bin/env node
/**
 * Access tests for the database (DB.3): loads supabase/tests/stubs.sql and supabase/schema.sql into a new, empty
 * database, then runs supabase/tests/rls.sql, which stops at the first failed check, then runs schema.sql again over
 * that data (supabase/tests/rerun.sql).
 *
 *   npm run test:db
 *
 * With TEST_DATABASE_URL (CI: a Postgres service), a database named mm_test_<n> is made on that server and dropped
 * afterwards. Without it, a throwaway Postgres is started in a temporary folder (needs `initdb` and `pg_ctl` on the
 * PATH, e.g. `brew install postgresql`). Never point TEST_DATABASE_URL at the real Supabase project.
 */
import { spawnSync } from "node:child_process";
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

function withDatabase(serverUrl, body) {
  const name = `mm_test_${process.pid}`;
  const url = new URL(serverUrl);
  psql(serverUrl, ["-q", "-c", `create database ${name}`]);
  try {
    url.pathname = `/${name}`;
    body(url.toString());
  } finally {
    psql(serverUrl, ["-q", "-c", `drop database if exists ${name} with (force)`]);
  }
}

function tests(url) {
  psql(url, ["-q", "-o", "/dev/null", ...FILES.flatMap((f) => ["-f", f])]);
}

if (process.env.TEST_DATABASE_URL) {
  withDatabase(process.env.TEST_DATABASE_URL, tests);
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
      withDatabase(`postgresql://postgres@localhost/postgres?host=${encodeURIComponent(dir)}&port=${port}`, tests);
    } finally {
      run("pg_ctl", ["-D", path.join(dir, "data"), "-m", "immediate", "stop"], { quiet: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
