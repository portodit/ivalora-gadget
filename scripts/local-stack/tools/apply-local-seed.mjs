// Terapkan seed produk lokal + patch skema lokal ke DB Supabase lokal.
// Menyalin file SQL ke dalam container lalu menjalankannya lewat psql di
// dalam container (tidak butuh psql.exe di host).
//
// Pakai: node scripts/local-stack/tools/apply-local-seed.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const files = ["patch-local-schema.sql", "seed-local-products.sql"];

function dbContainer() {
  const names = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter((n) => n.startsWith("supabase_db_"));
  if (!names.length) throw new Error("container DB Supabase tidak ditemukan (stack lokal belum jalan?)");
  return names[0];
}

const container = dbContainer();

for (const file of files) {
  const src = join(here, file);
  const tmp = `/tmp/${file}`;
  execFileSync("docker", ["cp", src, `${container}:${tmp}`]);
  const out = execFileSync(
    "docker",
    ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", tmp],
    { encoding: "utf8" }
  );
  console.log(`── ${file} ──`);
  console.log(out.trim() || "(tanpa output)");
}

const check = execFileSync(
  "docker",
  [
    "exec", container, "psql", "-U", "postgres", "-d", "postgres", "-t", "-A",
    "-c", "select 'master=' || (select count(*) from master_products) || ' katalog=' || (select count(*) from catalog_products) || ' unit=' || (select count(*) from stock_units) || ' bonus=' || (select count(*) from bonus_items)",
  ],
  { encoding: "utf8" }
);
console.log(`Selesai: ${check.trim()}`);
