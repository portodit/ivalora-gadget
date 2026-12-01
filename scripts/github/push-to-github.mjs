#!/usr/bin/env node
/**
 * push-to-github.mjs
 * Push perubahan frontend dari Replit ke github.com/portodit/IVALORA-GADGET
 *
 * Pakai: node scripts/github/push-to-github.mjs "pesan commit"
 *
 * AMAN: Script ini TIDAK akan commit file-file yang dilarang (docs/guides/no-commit-files.md)
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, relative } from "path";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const OWNER = "portodit";
const REPO = "IVALORA-GADGET";
const BRANCH = "main";
const BASE_DIR = new URL("../../", import.meta.url).pathname;

if (!GITHUB_TOKEN) {
  console.error("❌ GITHUB_TOKEN tidak ditemukan di environment");
  process.exit(1);
}

const commitMessage = process.argv[2] || "Update dari Replit";

// =============================
// FILE YANG TIDAK BOLEH DI-COMMIT
// =============================
const FORBIDDEN_FILES = new Set([
  "src/index.css",
  "package.json",
  "tsconfig.json",
  "tsconfig.app.json",
  "tsconfig.node.json",
  "vite.config.ts",
  "postcss.config.js",
  "postcss.config.cjs",
  "tailwind.config.ts",
  "pnpm-workspace.yaml",
  "components.json",
  "tsconfig.tsbuildinfo",
]);

const FORBIDDEN_PREFIXES = [
  "artifacts/",
  "node_modules/",
  "dist/",
  "lib/",
  ".replit",
  "replit.md",
  "attached_assets/",
  ".git/",
  ".vite/",
  "supabase/.temp/",
  "scripts/local-supabase/",
  "scripts/local-db/logs/",
  "scripts/local-stack/logs/",
];

// .env dan turunannya (kecuali .env.example) tidak boleh ikut ter-push
function isForbiddenEnv(filePath) {
  const name = filePath.split("/").pop();
  if (!name.startsWith(".env")) return false;
  return name !== ".env.example";
}

function isAllowed(filePath) {
  if (FORBIDDEN_FILES.has(filePath)) return false;
  if (isForbiddenEnv(filePath)) return false;
  for (const prefix of FORBIDDEN_PREFIXES) {
    if (filePath.startsWith(prefix)) return false;
  }
  return true;
}

// =============================
// COLLECT FILES TO COMMIT
// =============================
function collectFiles(dir, baseDir = dir) {
  const results = [];
  const entries = readdirSync(dir);
  for (const entry of entries) {
    if (entry === ".git" || entry === "node_modules" || entry === "dist" || entry === ".vite") continue;
    const fullPath = join(dir, entry);
    const relPath = relative(baseDir, fullPath);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectFiles(fullPath, baseDir));
    } else {
      if (isAllowed(relPath)) {
        results.push({ path: relPath, fullPath });
      }
    }
  }
  return results;
}

// =============================
// GITHUB API HELPERS
// =============================
async function ghFetch(endpoint, options = {}) {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...options.headers,
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GitHub API error ${res.status}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function getLatestCommit() {
  const ref = await ghFetch(`/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
  return ref.object.sha;
}

async function getTreeSha(commitSha) {
  const commit = await ghFetch(`/repos/${OWNER}/${REPO}/git/commits/${commitSha}`);
  return commit.tree.sha;
}

async function createBlob(content) {
  const blob = await ghFetch(`/repos/${OWNER}/${REPO}/git/blobs`, {
    method: "POST",
    body: JSON.stringify({
      content: Buffer.from(content).toString("base64"),
      encoding: "base64",
    }),
  });
  return blob.sha;
}

async function createTree(baseTreeSha, files) {
  const tree = [];
  for (const file of files) {
    console.log(`  📄 ${file.path}`);
    let content;
    try {
      content = readFileSync(file.fullPath);
    } catch {
      console.warn(`  ⚠️  Skip (unreadable): ${file.path}`);
      continue;
    }
    const blobSha = await createBlob(content);
    tree.push({
      path: file.path,
      mode: "100644",
      type: "blob",
      sha: blobSha,
    });
  }

  const newTree = await ghFetch(`/repos/${OWNER}/${REPO}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseTreeSha, tree }),
  });
  return newTree.sha;
}

async function createCommit(message, treeSha, parentSha) {
  const commit = await ghFetch(`/repos/${OWNER}/${REPO}/git/commits`, {
    method: "POST",
    body: JSON.stringify({
      message,
      tree: treeSha,
      parents: [parentSha],
      author: {
        name: "bliaditdev",
        email: "bliaditdev@gmail.com",
        date: new Date().toISOString(),
      },
    }),
  });
  return commit.sha;
}

async function updateRef(commitSha) {
  await ghFetch(`/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commitSha, force: false }),
  });
}

// =============================
// MAIN
// =============================
async function main() {
  console.log(`\n🚀 Push ke github.com/${OWNER}/${REPO} branch ${BRANCH}`);
  console.log(`📝 Pesan commit: "${commitMessage}"\n`);

  console.log("🔍 Mengumpulkan file yang boleh di-commit...");
  const files = collectFiles(BASE_DIR);
  console.log(`   ${files.length} file ditemukan\n`);

  console.log("⬆️  Upload file ke GitHub:");
  const latestCommitSha = await getLatestCommit();
  const baseTreeSha = await getTreeSha(latestCommitSha);
  const newTreeSha = await createTree(baseTreeSha, files);

  console.log("\n💾 Membuat commit...");
  const newCommitSha = await createCommit(commitMessage, newTreeSha, latestCommitSha);

  console.log("📌 Update branch...");
  await updateRef(newCommitSha);

  console.log(`\n✅ Berhasil! Commit: ${newCommitSha.slice(0, 7)}`);
  console.log(`🔗 https://github.com/${OWNER}/${REPO}/commit/${newCommitSha}`);
}

main().catch((err) => {
  console.error("\n❌ Error:", err.message);
  process.exit(1);
});
