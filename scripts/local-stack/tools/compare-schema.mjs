// Bandingkan schema DB lokal vs types.ts (hasil generate dari DB produksi).
// Pakai: node tools/compare-schema.mjs <dbcols.txt> <dbenums.txt> <types.ts>
import { readFileSync } from "node:fs";

const [colsFile, enumsFile, typesFile] = process.argv.slice(2);

const dbCols = new Map();
for (const line of readFileSync(colsFile, "utf8").split(/\r?\n/)) {
  const [t, c] = line.split("|");
  if (!t || !c) continue;
  if (!dbCols.has(t)) dbCols.set(t, new Set());
  dbCols.get(t).add(c);
}

const dbEnums = new Map();
for (const line of readFileSync(enumsFile, "utf8").split(/\r?\n/)) {
  const [t, v] = line.split("|");
  if (!t || !v) continue;
  if (!dbEnums.has(t)) dbEnums.set(t, []);
  dbEnums.get(t).push(v);
}

const src = readFileSync(typesFile, "utf8");

// Ambil blok tabel public: "      <table>: {" ... Row: { ... }
const tableRe = /^ {6}([a-z0-9_]+): \{$/gm;
const tables = [];
let m;
while ((m = tableRe.exec(src))) tables.push({ name: m[1], start: m.index });

const tsCols = new Map();
const tsEnums = new Map();

for (let i = 0; i < tables.length; i++) {
  const { name, start } = tables[i];
  const end = i + 1 < tables.length ? tables[i + 1].start : src.length;
  const body = src.slice(start, end);
  const rowIdx = body.indexOf("Row: {");
  if (rowIdx === -1) continue;
  const rowBody = body.slice(rowIdx);
  const braceEnd = rowBody.indexOf("\n        }");
  const rowBlock = rowBody.slice(0, braceEnd === -1 ? undefined : braceEnd);
  const cols = new Set();
  for (const line of rowBlock.split(/\r?\n/)) {
    const c = line.match(/^\s{10}([a-z0-9_]+)\??:/);
    if (c) cols.add(c[1]);
  }
  tsCols.set(name, cols);
}

// Enums dari types.ts
const enumBlock = src.slice(src.indexOf("Enums:"));
for (const line of enumBlock.split(/\r?\n/)) {
  const c = line.match(/^\s{8}([a-z0-9_]+):\s*"([^"]+)"$/);
  if (c) {
    if (!tsEnums.has(c[1])) tsEnums.set(c[1], []);
    tsEnums.get(c[1]).push(c[2]);
  }
}

const problems = [];

for (const [t, cols] of tsCols) {
  const db = dbCols.get(t);
  if (!db) {
    problems.push(`TABLE MISSING di DB: ${t}`);
    continue;
  }
  const missing = [...cols].filter((c) => !db.has(c));
  if (missing.length) problems.push(`${t}: kolom hilang di DB -> ${missing.join(", ")}`);
}
for (const [t, cols] of dbCols) {
  if (!tsCols.has(t)) problems.push(`TABLE hanya di DB (tidak ada di types.ts): ${t}`);
}
for (const [e, vals] of tsEnums) {
  const db = dbEnums.get(e);
  if (!db) {
    problems.push(`ENUM MISSING di DB: ${e}`);
    continue;
  }
  const missing = vals.filter((v) => !db.includes(v));
  if (missing.length) problems.push(`enum ${e}: label hilang -> ${missing.join(", ")}`);
  const extra = db.filter((v) => !vals.includes(v));
  if (extra.length) problems.push(`enum ${e}: label ekstra di DB -> ${extra.join(", ")}`);
}

console.log(`tabel di types.ts: ${tsCols.size}, tabel di DB: ${dbCols.size}`);
if (problems.length === 0) console.log("SCHEMA OK: types.ts cocok dengan DB lokal");
else problems.forEach((p) => console.log("- " + p));
