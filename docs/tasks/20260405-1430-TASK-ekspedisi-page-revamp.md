# TASK: Revamp EkspedisiPage — UI + Backend

**Tanggal:** 2026-04-05  
**File:** `src/pages/admin/katalog/EkspedisiPage.tsx`  
**Migration:** `supabase/migrations/20260405071509_shipping_settings.sql`  
**Types:** `src/integrations/supabase/types.ts`  
**Route:** `/admin/katalog/ekspedisi`

---

## Masalah yang Diperbaiki

### Backend
| Masalah | Solusi |
|---|---|
| `enabled_couriers` hanya local state, hilang saat refresh | Disimpan ke `shipping_settings.enabled_couriers` (TEXT[]) |
| `packingKayuDefault` hardcode `50000`, tidak dari DB | Fetch dari `shipping_settings.packing_kayu_global` |
| Tidak ada perbedaan biaya packing kayu per pulau | Kolom per-pulau di `shipping_settings` (nullable, NULL = pakai global) |
| `rajaongkir_api_keys.priority` dipakai tapi tidak ada di schema | Ditambah ke migration + types.ts |
| Edit packing kayu hanya update local state | `updateSettings()` → UPDATE `shipping_settings` di Supabase |

### UI
| Masalah | Solusi |
|---|---|
| `bg-muted/40` full abu muda, susah dibaca | Ganti ke `bg-zinc-50` / `bg-white` |
| `text-muted-foreground` semua teks | Ganti ke `text-zinc-700` / `text-zinc-900` |
| Font weight too light | `font-semibold` / `font-bold` |
| Courier list: 1 kolom, scroll panjang | Grid 2 kolom mobile, 3 kolom desktop (`grid-cols-2 md:grid-cols-3`) |
| "Origin info" di bawah dalam note abu | Dipindah ke **atas** sebagai section `SectionCard` dengan ikon |
| `PageHeader` dan `SectionCard` tidak dipakai | Sekarang dipakai konsisten |
| Back button + manual title | Gunakan `PageHeader` component |

---

## Database Migration

**File:** `supabase/migrations/20260405071509_shipping_settings.sql`

```sql
-- 1. Tambah priority ke rajaongkir_api_keys
ALTER TABLE public.rajaongkir_api_keys
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 1;

-- 2. Tabel shipping_settings (singleton)
CREATE TABLE public.shipping_settings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  packing_kayu_global     INTEGER NOT NULL DEFAULT 50000,
  packing_kayu_jawa       INTEGER,   -- NULL = pakai global
  packing_kayu_sumatra    INTEGER,
  packing_kayu_kalimantan INTEGER,
  packing_kayu_sulawesi   INTEGER,
  packing_kayu_ntt        INTEGER,
  packing_kayu_maluku     INTEGER,
  packing_kayu_papua      INTEGER,
  enabled_couriers        TEXT[] NOT NULL DEFAULT '{jne,pos,tiki,sicepat,jnt}',
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by              UUID REFERENCES auth.users(id)
);
-- RLS: semua admin read, hanya super_admin write
-- Seed: INSERT 1 row default
```

> ⚠️ **Replit: jalankan migration ini sebelum menggunakan EkspedisiPage versi baru.**

---

## Struktur UI Baru

```
1. PageHeader — Ekspedisi & Pengiriman
2. SectionCard — Cara Kerja Ongkir (INFO, dipindah ke atas)
3. SectionCard — API Key RajaOngkir
4. SectionCard — Biaya Packing Kayu
   ├── Harga Global (card hitam prominent)
   └── Override Per Pulau (grid 2 kolom):
       Jawa & Bali | Sumatera | Kalimantan
       Sulawesi | Nusa Tenggara | Maluku | Papua
5. Daftar Ekspedisi
   └── Grid 2 kolom (md: 3 kolom)
```

---

## Logika Packing Kayu Per Pulau

- Setiap pulau punya kolom di `shipping_settings` (nullable)
- NULL = gunakan `packing_kayu_global`
- Saat checkout, POS/website harus resolve pulau dari alamat customer → ambil fee yang sesuai
- Edit via modal "Ubah Harga" — kosongkan field pulau untuk reset ke global

---

## Catatan untuk Replit

1. Jalankan migration `20260405071509_shipping_settings.sql`
2. `shipping_settings` adalah tabel singleton — hanya boleh ada 1 row
3. POSPage yang fetch packing kayu fee harus diupdate: query `shipping_settings` dan resolve fee berdasarkan pulau tujuan customer
4. Design system baru yang ditambahkan di page ini: tidak ada komponen baru — `SectionCard` dan `PageHeader` yang sudah ada dipakai secara konsisten
