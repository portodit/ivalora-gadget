# Brief untuk Replit: Bonus Items — Foto dari Supabase

## Konteks
Proyek ini menggunakan Supabase Storage (bucket: `catalog-images`) sebagai hosting foto.
Semua foto bonus items **sudah diupload** ke Supabase dan tersedia via URL publik.
Replit **tidak perlu upload ulang** — cukup gunakan URL di bawah langsung di kode.

## Foto Bonus Items (Supabase Public URL)

| Bonus Item | Supabase URL |
|---|---|
| Sinyal Permanen | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/garansi_jaringan.jpeg` |
| Softcase | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/softcase.jpeg` |
| Temperglass | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/temperglass.jpeg` |
| Asuransi Pengiriman | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/asuransi_pengiriman.jpeg` |
| Garansi Unit 30 Hari | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/garansi_unit.jpeg` |
| Extra Bubble Wrap | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/bubble_wrap.jpeg` |
| Adaptor (UGREEN / U1me) | `https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/adaptor_ugreen.jpeg` |

## Cara Penggunaan di Kode Replit

### Di komponen React (misalnya kartu bonus di halaman produk):
```tsx
const BONUS_PHOTOS: Record<string, string> = {
  'Sinyal Permanen':     'https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/garansi_jaringan.jpeg',
  'Softcase':            'https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/softcase.jpeg',
  'Temperglass':         'https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/temperglass.jpeg',
  'Asuransi Pengiriman': 'https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/asuransi_pengiriman.jpeg',
  'Garansi Unit 30 Hari':'https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/garansi_unit.jpeg',
  'Extra Bubble Wrap':   'https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/object/public/catalog-images/bonus/bubble_wrap.jpeg',
};

// Atau fetch langsung dari `bonus_items.icon` di Supabase — field icon sudah berisi URL lengkap.
```

### Fetch dari database (cara terbaik):
Data bonus items tersimpan di tabel `bonus_items` dengan kolom `icon` berisi URL lengkap.
Cukup query dan render `item.icon` langsung:
```tsx
const { data: bonusItems } = await supabase
  .from('bonus_items')
  .select('id, name, description, icon, track_stock')
  .eq('is_active', true)
  .order('sort_order');

// Render
<img src={item.icon} alt={item.name} className="w-10 h-10 rounded-lg object-cover" />
```

## Field track_stock
- `track_stock: false` → **Bebas** — bonus non-fisik (garansi, layanan). Tidak ada stok terbatas.
- `track_stock: true` → **Track Stok** — adaptor fisik. Ada stok terbatas yang harus dipantau.

## Catatan
- URL foto bersifat publik, tidak perlu auth token untuk mengaksesnya.
- Ukuran file per foto: ± 80–200 KB (sudah optimal untuk web).
- Format: JPEG.
- Jika perlu foto adaptor U1me yang berbeda dari UGREEN, upload ke bucket yang sama dan update field `icon` di tabel `bonus_items`.
