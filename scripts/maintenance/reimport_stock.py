"""
Re-import stock dari Database stok utama (1).xlsx
1. Delete semua stock_units di dev Supabase
2. Import ulang dengan status yang benar:
   - Status Penjualan kosong → available
   - Status Penjualan = SOLD → sold
"""

import openpyxl
import json
import urllib.request
import urllib.parse
import re
from datetime import datetime

SUPABASE_URL = "https://mreqldvlkkedcgyxcaon.supabase.co"
SERVICE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U"
BRANCH_ID = "f9c66fcb-841f-4966-9afb-5fdbb1513d27"  # Eastern Park
XLSX_PATH = "C:/Users/USER/Downloads/Database stok utama (1).xlsx"

HEADERS = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}


def supabase_get(table, params=""):
    url = f"{SUPABASE_URL}/rest/v1/{table}?{params}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())


def supabase_delete(table, filter_str):
    url = f"{SUPABASE_URL}/rest/v1/{table}?{filter_str}"
    req = urllib.request.Request(url, method="DELETE", headers=HEADERS)
    with urllib.request.urlopen(req) as r:
        return r.status


def supabase_post(table, data):
    url = f"{SUPABASE_URL}/rest/v1/{table}"
    body = json.dumps(data).encode()
    req = urllib.request.Request(url, data=body, method="POST", headers=HEADERS)
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())


def parse_price(v):
    if not v:
        return None
    s = re.sub(r"[^0-9]", "", str(v))
    return int(s) if s else None


def parse_storage(v):
    if not v:
        return None
    s = str(v).lower()
    tb = re.search(r"(\d+)\s*tb", s)
    if tb:
        return int(tb.group(1)) * 1024
    gb = re.search(r"(\d+)\s*gb", s)
    if gb:
        return int(gb.group(1))
    return None


def normalize_warranty(v):
    s = str(v).lower().strip() if v else ""
    if not s or s == "-" or s == "none":
        return None
    if "ibox" in s:
        return "ibox"
    if "digimap" in s:
        return "digimap"
    if "whitelist" in s:
        return "whitelist"
    if "resmi bc" in s or "resmi_bc" in s:
        return "resmi_bc"
    if "inter" in s:
        return "inter"
    if "resmi" in s:
        return "resmi"
    return None


def normalize_condition(v):
    s = str(v).lower().strip() if v else ""
    if ("ada" in s and "minus" in s) or s == "minus":
        return "minus"
    return "no_minus"


def normalize_series(v):
    if not v:
        return None
    s = str(v).strip()
    s = re.sub(r"\s+", " ", s)
    # Title case sederhana
    return s.title().replace("Iphone", "iPhone").replace("Ipad", "iPad").replace("Macbook", "MacBook").replace("Airpods", "AirPods")


def parse_date(v):
    if not v:
        return None
    s = str(v).strip()
    # Excel might give datetime object directly
    if hasattr(v, 'isoformat'):
        return v.isoformat()
    # dd/mm/yyyy or m/d/yyyy
    for fmt in ("%d/%m/%Y", "%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt).isoformat()
        except:
            pass
    return None


def get_category(series_raw):
    s = str(series_raw).lower()
    if "iphone" in s:
        return "iphone"
    if "ipad" in s:
        return "ipad"
    if "macbook" in s:
        return "macbook"
    if "watch" in s:
        return "watch"
    if "airpods" in s:
        return "airpods"
    return "accessory"


# ── Cache master_products ──────────────────────────────────────────────────────
print("Loading existing master_products...")
existing_products = supabase_get("master_products", "select=id,series,storage_gb,color,warranty_type&is_active=eq.true")
product_cache = {}
for p in existing_products:
    key = f"{p['series']}|{p.get('storage_gb') or ''}|{(p.get('color') or '').lower()}|{p.get('warranty_type') or ''}"
    product_cache[key] = p["id"]
print(f"  Loaded {len(existing_products)} existing products")


def get_or_create_product(series_raw, storage, color, warranty, category):
    series = normalize_series(series_raw)
    if not series:
        return None
    color_lower = (color or "").lower()
    key = f"{series}|{storage or ''}|{color_lower}|{warranty or ''}"
    if key in product_cache:
        return product_cache[key]

    # Cari di DB (broader search by series + storage + warranty)
    qs = f"select=id&series=eq.{urllib.parse.quote(series)}&deleted_at=is.null"
    if storage:
        qs += f"&storage_gb=eq.{storage}"
    else:
        qs += "&storage_gb=is.null"
    if warranty:
        qs += f"&warranty_type=eq.{warranty}"
    else:
        qs += "&warranty_type=is.null"
    if color:
        qs += f"&color=ilike.{urllib.parse.quote(color)}"
    qs += "&limit=1"
    try:
        found = supabase_get("master_products", qs)
        if found:
            product_cache[key] = found[0]["id"]
            return found[0]["id"]
    except:
        pass

    # Create new
    payload = {
        "series": series,
        "storage_gb": storage,
        "color": color or None,
        "warranty_type": warranty,
        "category": category,
        "is_active": True,
    }
    try:
        result = supabase_post("master_products", payload)
        new_id = result[0]["id"] if isinstance(result, list) else result["id"]
        product_cache[key] = new_id
        print(f"  Created product: {series} {storage}GB {color} {warranty}")
        return new_id
    except Exception as e:
        print(f"  ERROR creating product {series}: {e}")
        return None


# ── Step 1: Delete semua stock_units ──────────────────────────────────────────
print("\nChecking stock_units count...")
count_data = supabase_get("stock_units", "select=id&limit=1")
# Hanya delete jika masih ada data
existing_count = supabase_get("stock_units", "select=id")
if len(existing_count) > 0:
    print(f"  Deleting {len(existing_count)} existing units...")
    status = supabase_delete("stock_units", "id=neq.00000000-0000-0000-0000-000000000000")
    print(f"  Delete status: {status}")
else:
    print("  Already empty, skip delete")


# ── Step 2: Baca xlsx dan import ──────────────────────────────────────────────
print("\nReading xlsx file...")
wb = openpyxl.load_workbook(XLSX_PATH, read_only=True, data_only=True)

units = []
errors = []

# Sheet iphone
ws_iphone = wb["iphone"]
rows_iter = ws_iphone.iter_rows(values_only=True)
headers = next(rows_iter)
# headers: id, Status Penjualan, Seri, Penyimpanan, warna, Garansi, IMEI, Kondisi, Harga, Status stok, Tanggal Masuk Stok, Tanggal terjual, Aksesoris
# idx:      0   1                2     3             4      5        6     7        8      9            10                   11               12

total_iphone = 0
for i, row in enumerate(rows_iter):
    if not any(row):
        continue
    total_iphone += 1
    row_num = i + 2

    status_jual = str(row[1]).strip().upper() if row[1] else ""
    stock_status = "sold" if status_jual == "SOLD" else "available"

    series_raw = str(row[2]).strip() if row[2] else ""
    storage = parse_storage(row[3])
    color = str(row[4]).strip() if row[4] else None
    warranty = normalize_warranty(row[5])
    imei = str(row[6]).strip() if row[6] else None
    kondisi = normalize_condition(row[7] if len(row) > 7 else None)
    harga = parse_price(row[8] if len(row) > 8 else None)
    tgl_masuk = parse_date(row[10] if len(row) > 10 else None)
    tgl_terjual = parse_date(row[11] if len(row) > 11 else None)

    if not series_raw:
        errors.append(f"Baris {row_num}: Seri kosong, skip")
        continue

    if not imei or len(imei) < 5:
        errors.append(f"Baris {row_num}: IMEI tidak valid '{imei}', skip")
        continue

    category = get_category(series_raw)
    product_id = get_or_create_product(series_raw, storage, color, warranty, category)
    if not product_id:
        errors.append(f"Baris {row_num}: Gagal buat produk '{series_raw}'")
        continue

    unit = {
        "product_id": product_id,
        "branch_id": BRANCH_ID,
        "imei": imei,
        "condition_status": kondisi,
        "selling_price": harga,
        "stock_status": stock_status,
        "sold_at": (tgl_terjual or datetime.now().isoformat()) if stock_status == "sold" else None,
        "received_at": tgl_masuk or datetime.now().isoformat(),
        "status_changed_at": datetime.now().isoformat(),
    }
    units.append(unit)

print(f"  Parsed {total_iphone} iPhone rows -> {len(units)} valid units, {len(errors)} skipped")

# Sheet Aksesori (qty-based)
ws_ak = wb["Akseoris"]
rows_iter2 = ws_ak.iter_rows(values_only=True)
next(rows_iter2)  # skip header
# Merk, Nama Produk, Jumlah stok, tgl update stok, Harga Jual

total_ak = 0
for i, row in enumerate(rows_iter2):
    if not any(row):
        continue
    total_ak += 1
    merk = str(row[0]).strip() if row[0] else ""
    nama = str(row[1]).strip() if row[1] else ""
    full_name = f"{merk} {nama}".strip() if merk else nama
    qty = int(row[2]) if row[2] and str(row[2]).isdigit() else (int(float(str(row[2]))) if row[2] else 0)
    tgl = parse_date(row[3])
    harga = parse_price(row[4])

    if not full_name:
        continue

    product_id = get_or_create_product(full_name, None, None, None, "accessory")
    if not product_id:
        continue

    unit = {
        "product_id": product_id,
        "branch_id": BRANCH_ID,
        "qty_available": qty,
        "selling_price": harga,
        "stock_status": "available",
        "received_at": tgl or datetime.now().isoformat(),
        "status_changed_at": datetime.now().isoformat(),
    }
    units.append(unit)

print(f"  Parsed {total_ak} Aksesori rows")

# ── Deduplicate by IMEI (keep last, null IMEI boleh duplikat untuk aksesoris) ──
seen_imei = set()
deduped = []
dup_count = 0
for u in units:
    imei = u.get("imei")
    if imei:
        if imei in seen_imei:
            dup_count += 1
            continue
        seen_imei.add(imei)
    deduped.append(u)
if dup_count:
    print(f"  Removed {dup_count} duplicate IMEIs, {len(deduped)} unique units remain")
units = deduped

# ── Step 3: Batch insert (pisah imei vs qty karena keys berbeda) ──────────────
imei_units = [u for u in units if u.get("imei")]
qty_units  = [u for u in units if not u.get("imei")]
print(f"\nInserting {len(imei_units)} IMEI units + {len(qty_units)} qty units...")
BATCH = 50
imported = 0
insert_errors = []

def batch_insert(unit_list, conflict_col):
    global imported
    for i in range(0, len(unit_list), BATCH):
        chunk = unit_list[i:i + BATCH]
        try:
            url = f"{SUPABASE_URL}/rest/v1/stock_units?on_conflict={conflict_col}"
            hdrs = {**HEADERS, "Prefer": "resolution=ignore-duplicates,return=representation"}
            body = json.dumps(chunk).encode()
            req = urllib.request.Request(url, data=body, method="POST", headers=hdrs)
            with urllib.request.urlopen(req) as r:
                result = json.loads(r.read())
                imported += len(result)
            print(f"  Batch {i//BATCH + 1} ({conflict_col}): inserted {len(result)} rows")
        except urllib.error.HTTPError as e:
            err_body = e.read().decode()
            insert_errors.append(f"Batch {i//BATCH + 1} ({conflict_col}): {e} - {err_body[:200]}")
            print(f"  ERROR batch {i//BATCH + 1}: {e} - {err_body[:200]}")
        except Exception as e:
            insert_errors.append(f"Batch {i//BATCH + 1} ({conflict_col}): {e}")
            print(f"  ERROR batch {i//BATCH + 1}: {e}")

batch_insert(imei_units, "imei")
# Aksesori: qty_available tidak ada di dev DB, skip field itu
for u in qty_units:
    u.pop("qty_available", None)
if qty_units:
    batch_insert(qty_units, "product_id")

print(f"\n{'='*50}")
print(f"DONE: {imported} / {len(units)} units imported")
sold_count = sum(1 for u in units if u.get("stock_status") == "sold")
avail_count = sum(1 for u in units if u.get("stock_status") == "available")
print(f"  Tersedia (available): {avail_count}")
print(f"  Terjual (sold):       {sold_count}")

if errors:
    print(f"\nSkipped ({len(errors)}):")
    for e in errors[:10]:
        print(f"  {e}")

if insert_errors:
    print(f"\nInsert errors ({len(insert_errors)}):")
    for e in insert_errors:
        print(f"  {e}")
