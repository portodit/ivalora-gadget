# TASK: Remove Legacy Branding + Rename Folder Task Doc

**Tanggal:** 2026-04-11
**Platform:** Replit
**Status:** ✅ Selesai

---

## Perubahan

### Branding Cleanup
- `index.html`: author → "IVALORA GADGET IT DEV", twitter site → "@ivaloragadget", OG image → `/opengraph.jpg`
- `README.md`: "Welcome to your Lovable project" → "IVALORA GADGET"
- `supabase/seed.sql`: hapus referensi "Lovable"
- `doku-create-checkout/index.ts`: redirect URL dari `ivalora-gadget.lovable.app` → `ivaloragadget.com`

### Folder & Docs Rename
- `_lovable-actions/` → `_dev-actions/` → folder task doc
- File `[LOVEABLE-MUST-READ]-*.md` → `MUST-READ-*.md`
- Semua referensi "Lovable" di folder brief dan task doc diganti ke "Replit"
- Semua referensi path `_lovable-actions/` diganti ke folder task doc

### Tidak Diubah
- `playwright.config.ts` & `playwright-fixture.ts` — referensi npm package `lovable-agent-playwright-config` (harus tetap valid)
- `bun.lock` — lockfile otomatis

## File yang Diubah
- `index.html`, `README.md`, `supabase/seed.sql`
- `supabase/functions/doku-create-checkout/index.ts`
- Semua `.md` files di folder brief dan task doc
