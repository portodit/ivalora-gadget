import requests
import json

DEV_URL = "https://mreqldvlkkedcgyxcaon.supabase.co/rest/v1"
DEV_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U"

PROD_URL = "https://lhizerdgzshgmbygqugu.supabase.co/rest/v1"
PROD_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxoaXplcmRnenNoZ21ieWdxdWd1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NTkzODE2MywiZXhwIjoyMDkxNTE0MTYzfQ.qHMmIAVx8naiJL_j2iRxg1xNY3D9HoBms0P0KbV9i2A"

def get_count(url, key):
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Range-Unit": "items"}
    r = requests.get(f"{url}/master_products?select=id&deleted_at=is.null", headers=headers, params={"limit": 1})
    count = r.headers.get("Content-Range", "0-0/0").split("/")[-1]
    return int(count)

def fetch_all(url, key):
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    all_data = []
    offset = 0
    limit = 1000
    while True:
        r = requests.get(f"{url}/master_products?select=*&deleted_at=is.null&order=created_at.asc", 
                         headers=headers, params={"limit": limit, "offset": offset})
        data = r.json()
        if not data: break
        all_data.extend(data)
        if len(data) < limit: break
        offset += limit
    return all_data

def upsert_to_prod(data):
    headers = {
        "apikey": PROD_KEY, 
        "Authorization": f"Bearer {PROD_KEY}", 
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates"
    }
    # Supabase upsert requires primary key 'id'
    r = requests.post(f"{PROD_URL}/master_products", headers=headers, data=json.dumps(data))
    return r

print("--- Checking Counts ---")
dev_count = get_count(DEV_URL, DEV_KEY)
prod_count = get_count(PROD_URL, PROD_KEY)
print(f"Dev master_products (active): {dev_count}")
print(f"Prod master_products (active): {prod_count}")

if dev_count > prod_count:
    print(f"\nDiscrepancy found! Syncing {dev_count - prod_count} missing products...")
    dev_data = fetch_all(DEV_URL, DEV_KEY)
    print(f"Fetched {len(dev_data)} products from Dev.")
    
    # Upsert in batches of 50 to avoid payload size limits
    batch_size = 50
    success = 0
    for i in range(0, len(dev_data), batch_size):
        batch = dev_data[i:i+batch_size]
        res = upsert_to_prod(batch)
        if res.status_code in [200, 201]:
            success += len(batch)
            print(f"  Synced batch {i//batch_size + 1}: +{len(batch)} items")
        else:
            print(f"  Error in batch {i//batch_size + 1}: {res.text}")
    
    print(f"\nSync complete. Total {success} items upserted/merged.")
else:
    print("\nProd already has equal or more data than Dev.")
