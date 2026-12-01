import requests
import json

DEV_URL = "https://mreqldvlkkedcgyxcaon.supabase.co/rest/v1"
DEV_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U"

PROD_URL = "https://lhizerdgzshgmbygqugu.supabase.co/rest/v1"
PROD_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxoaXplcmRnenNoZ21ieWdxdWd1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NTkzODE2MywiZXhwIjoyMDkxNTE0MTYzfQ.qHMmIAVx8naiJL_j2iRxg1xNY3D9HoBms0P0KbV9i2A"

def fetch_all(url, key):
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    all_data = []
    offset = 0
    limit = 1000
    while True:
        r = requests.get(f"{url}/master_products?select=*&deleted_at=is.null", 
                         headers=headers, params={"limit": limit, "offset": offset})
        data = r.json()
        if not data: break
        all_data.extend(data)
        if len(data) < limit: break
        offset += limit
    return all_data

def delete_from_prod(ids):
    headers = {
        "apikey": PROD_KEY, 
        "Authorization": f"Bearer {PROD_KEY}",
        "Content-Type": "application/json"
    }
    # We will do a soft-delete (set deleted_at) for safety
    payload = {"deleted_at": "2026-04-12T00:00:00Z", "is_active": False}
    r = requests.patch(f"{PROD_URL}/master_products?id=in.({','.join(ids)})", headers=headers, data=json.dumps(payload))
    return r

def upsert_to_prod(data):
    headers = {
        "apikey": PROD_KEY, 
        "Authorization": f"Bearer {PROD_KEY}", 
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates"
    }
    r = requests.post(f"{PROD_URL}/master_products", headers=headers, data=json.dumps(data))
    return r

print("--- Step 1: Fetching Data ---")
dev_data = fetch_all(DEV_URL, DEV_KEY)
prod_data = fetch_all(PROD_URL, PROD_KEY)

dev_ids = {p['id'] for p in dev_data}
prod_ids = {p['id'] for p in prod_data}

extra_in_prod = prod_ids - dev_ids

print(f"Produk di Dev: {len(dev_ids)}")
print(f"Produk di Prod: {len(prod_ids)}")

if extra_in_prod:
    print(f"\n--- Step 2: Cleaning Production ---")
    print(f"Menghapus {len(extra_in_prod)} produk sampah di Prod yang tidak ada di Dev...")
    res = delete_from_prod(list(extra_in_prod))
    if res.status_code in [200, 204]:
        print("  Pembersihan berhasil.")
    else:
        print(f"  Gagal membersihkan: {res.text}")

print("\n--- Step 3: Mirroring Data ---")
batch_size = 50
for i in range(0, len(dev_data), batch_size):
    batch = dev_data[i:i+batch_size]
    upsert_to_prod(batch)
    print(f"  Synced batch {i//batch_size + 1}")

# Final Count check
headers_prod = {"apikey": PROD_KEY, "Authorization": f"Bearer {PROD_KEY}", "Prefer": "count=exact"}
r_verify = requests.get(f"{PROD_URL}/master_products?deleted_at=is.null", headers=headers_prod, params={"limit": 1})
final_count = r_verify.headers.get("Content-Range", "0-0/0").split("/")[-1]
print(f"\nSelesai! Jumlah akhir di Production: {final_count} (Harus 237)")
