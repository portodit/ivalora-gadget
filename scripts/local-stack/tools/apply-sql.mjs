// Terapkan satu file SQL migrasi ke DB Supabase lokal.
// Menyalin file ke dalam container lalu menjalankannya lewat psql di dalam container.
//
// Pakai: node scripts/local-stack/tools/apply-sql.mjs <path-sql> [path-sql ...]
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Pakai: node scripts/local-stack/tools/apply-sql.mjs <path-sql> [...]");
  process.exit(1);
}

function dbContainer() {
  const names = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter((n) => n.startsWith("supabase_db_"));
  if (!names.length) throw new Error("container DB Supabase tidak ditemukan (stack lokal belum jalan?)");
  return names[0];
}

const container = dbContainer();

for (const file of files) {
  const src = resolve(file);
  if (!existsSync(src)) throw new Error(`file tidak ditemukan: ${src}`);
  const tmp = `/tmp/${basename(src)}`;
  execFileSync("docker", ["cp", src, `${container}:${tmp}`]);
  const out = execFileSync(
    "docker",
    ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", tmp],
    { encoding: "utf8" }
  );
  console.log(`── ${basename(src)} ──`);
  console.log(out.trim() || "(tanpa output)");
}
