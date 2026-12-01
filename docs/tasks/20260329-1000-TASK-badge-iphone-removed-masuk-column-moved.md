## Task: Hapus Badge iPhone, Badge Tipe Lebih Visible, Harga Semibold, Kolom Masuk Pindah

**Tanggal**: 2026-03-29
**Commit**: 90e8de9d

### Perubahan
- `src/pages/admin/produk/StockProductsPage.tsx`:
  - Badge kategori "iPhone" dihapus dari chip di bawah nama produk (kata "iPhone" sudah ada di nama produk)
  - Badge Resmi/BU/dll: dari `text-[10px] font-semibold text-foreground/60` → `text-xs font-bold text-foreground` + background/border lebih kontras
  - Harga jual: dari `font-bold` → `font-semibold`
  - Kolom "Masuk" (Tgl Masuk): dipindah dari setelah Supplier ke **sebelum kolom IMEI/Serial** — baik di `<thead>` maupun `<tbody>`

### Alasan
- Label "iPhone" redundan karena nama produk sudah mencantumkan kata iPhone
- Badge tipe garansi (Resmi/BU) sebelumnya terlalu tipis dan susah dibaca
- Harga semibold lebih harmonis secara hierarki visual dibanding bold
- Kolom Masuk lebih logis di sebelah kiri IMEI karena tanggal masuk adalah konteks unit
