// Terapkan migrasi IMEI Bea Cukai ke DB Supabase lokal.
// Pakai: node scripts/local-stack/tools/apply-bc-migration.mjs
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, "..", "..", "..");
const migration = join(projectRoot, "supabase", "migrations", "20261130000001_bc_imei_checks.sql");

function dbContainer() {
  const names = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter((n) => n.startsWith("supabase_db_"));
  if (!names.length) throw new Error("container DB Supabase tidak ditemukan");
  return names[0];
}

const container = dbContainer();
execFileSync("docker", ["cp", migration, `${container}:/tmp/bc_imei_checks.sql`]);
const out = execFileSync(
  "docker",
  ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", "/tmp/bc_imei_checks.sql"],
  { encoding: "utf8" }
);
console.log(out.trim() || "(tanpa output)");

const cols = execFileSync(
  "docker",
  ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-t", "-A",
   "-c", "select column_name from information_schema.columns where table_name='stock_unit_bc_checks' order by ordinal_position"],
  { encoding: "utf8" }
);
console.log("kolom:", cols.trim().split(/\r?\n/).join(", "));
