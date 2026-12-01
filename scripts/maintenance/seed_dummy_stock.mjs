import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://mreqldvlkkedcgyxcaon.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U"
);

const BRANCH_ID = "f9c66fcb-841f-4966-9afb-5fdbb1513d27";

const masterProducts = [
  {
    id: "aa000001-0000-0000-0000-000000000001",
    category: "iphone",
    series: "iPhone 16 Pro Max",
    storage_gb: 256,
    color: "Natural Titanium",
    size_mm: null,
    warranty_type: "ibox",
    base_price: 21999000,
    is_active: true,
    weight_gram: 227,
    deleted_at: null,
  },
  {
    id: "aa000001-0000-0000-0000-000000000002",
    category: "iphone",
    series: "iPhone 15",
    storage_gb: 128,
    color: "Black",
    size_mm: null,
    warranty_type: "inter",
    base_price: 10999000,
    is_active: true,
    weight_gram: 171,
    deleted_at: null,
  },
  {
    id: "aa000001-0000-0000-0000-000000000003",
    category: "macbook",
    series: "MacBook Air M2",
    storage_gb: 256,
    color: "Midnight",
    size_mm: null,
    warranty_type: "resmi",
    base_price: 17499000,
    is_active: true,
    weight_gram: 1240,
    deleted_at: null,
  },
  {
    id: "aa000001-0000-0000-0000-000000000004",
    category: "airpods",
    series: "AirPods Pro (2nd Gen)",
    storage_gb: null,
    color: null,
    size_mm: null,
    warranty_type: "resmi",
    base_price: 3799000,
    is_active: true,
    weight_gram: 51,
    deleted_at: null,
  },
  {
    id: "aa000001-0000-0000-0000-000000000005",
    category: "accessory",
    series: "Case iPhone 16 Series",
    storage_gb: null,
    color: null,
    size_mm: null,
    warranty_type: null,
    base_price: 150000,
    is_active: true,
    weight_gram: 40,
    deleted_at: null,
  },
];

// Kolom aktual di DB: id, product_id, imei, condition_status, minus_severity,
// minus_description, selling_price, cost_price, stock_status, sold_channel,
// sold_reference_id, reserved_at, sold_at, status_changed_at, received_at,
// estimated_arrival_at, supplier, supplier_id, batch_code, notes,
// branch_id, unit_photo_url, unit_photo_urls, created_at, updated_at
// Note: serial_number & qty_available belum ada di dev DB — pakai imei untuk serial

const now = new Date().toISOString();

const stockUnits = [
  {
    id: "bb000002-0000-0000-0000-000000000001",
    product_id: "aa000001-0000-0000-0000-000000000001",
    imei: "354321012345678",
    condition_status: "no_minus",
    minus_severity: null,
    minus_description: null,
    selling_price: 22500000,
    cost_price: 20800000,
    stock_status: "available",
    sold_channel: null,
    sold_reference_id: null,
    reserved_at: null,
    sold_at: null,
    status_changed_at: now,
    received_at: now,
    estimated_arrival_at: null,
    supplier: "Supplier Utama Jakarta",
    supplier_id: null,
    batch_code: null,
    notes: null,
    branch_id: BRANCH_ID,
  },
  {
    id: "bb000002-0000-0000-0000-000000000002",
    product_id: "aa000001-0000-0000-0000-000000000002",
    imei: "354321098765432",
    condition_status: "minus",
    minus_severity: "minor",
    minus_description: "Baret halus pada layar bagian kanan bawah",
    selling_price: 10200000,
    cost_price: 9500000,
    stock_status: "available",
    sold_channel: null,
    sold_reference_id: null,
    reserved_at: null,
    sold_at: null,
    status_changed_at: now,
    received_at: now,
    estimated_arrival_at: null,
    supplier: "Supplier Utama Jakarta",
    supplier_id: null,
    batch_code: null,
    notes: null,
    branch_id: BRANCH_ID,
  },
  {
    id: "bb000002-0000-0000-0000-000000000003",
    product_id: "aa000001-0000-0000-0000-000000000003",
    imei: "C02XG2JHQ6L1",   // serial MacBook disimpan di kolom imei
    condition_status: "no_minus",
    minus_severity: null,
    minus_description: null,
    selling_price: 17999000,
    cost_price: 16500000,
    stock_status: "available",
    sold_channel: null,
    sold_reference_id: null,
    reserved_at: null,
    sold_at: null,
    status_changed_at: now,
    received_at: now,
    estimated_arrival_at: null,
    supplier: "Distributor Resmi Apple",
    supplier_id: null,
    batch_code: null,
    notes: null,
    branch_id: BRANCH_ID,
  },
  {
    id: "bb000002-0000-0000-0000-000000000004",
    product_id: "aa000001-0000-0000-0000-000000000004",
    imei: "H7F4K9M2N1P3",   // serial AirPods disimpan di kolom imei
    condition_status: "no_minus",
    minus_severity: null,
    minus_description: null,
    selling_price: 3999000,
    cost_price: 3500000,
    stock_status: "coming_soon",
    sold_channel: null,
    sold_reference_id: null,
    reserved_at: null,
    sold_at: null,
    status_changed_at: now,
    received_at: now,
    estimated_arrival_at: new Date(Date.now() + 3 * 86400000).toISOString(),
    supplier: "Supplier Utama Jakarta",
    supplier_id: null,
    batch_code: null,
    notes: "ETA 3 hari lagi",
    branch_id: BRANCH_ID,
  },
  {
    id: "bb000002-0000-0000-0000-000000000005",
    product_id: "aa000001-0000-0000-0000-000000000005",
    imei: null,              // aksesoris: tidak ada IMEI/serial
    condition_status: "no_minus",
    minus_severity: null,
    minus_description: null,
    selling_price: 150000,
    cost_price: 95000,
    stock_status: "available",
    sold_channel: null,
    sold_reference_id: null,
    reserved_at: null,
    sold_at: null,
    status_changed_at: now,
    received_at: now,
    estimated_arrival_at: null,
    supplier: "Toko Aksesoris Lokal",
    supplier_id: null,
    batch_code: null,
    notes: "Clear case + frosted case mix, stok 15 pcs",
    branch_id: BRANCH_ID,
  },
];

async function run() {
  console.log("Inserting master_products...");
  const { error: mpErr } = await supabase
    .from("master_products")
    .upsert(masterProducts, { onConflict: "id" });
  if (mpErr) { console.error("master_products error:", mpErr.message); process.exit(1); }
  console.log(`  ✓ ${masterProducts.length} master products`);

  console.log("Inserting stock_units...");
  const { error: suErr } = await supabase
    .from("stock_units")
    .upsert(stockUnits, { onConflict: "id" });
  if (suErr) { console.error("stock_units error:", suErr.message); process.exit(1); }
  console.log(`  ✓ ${stockUnits.length} stock units`);

  console.log("\nDone! 5 item dummy stok berhasil dimasukkan.");
}

run();
