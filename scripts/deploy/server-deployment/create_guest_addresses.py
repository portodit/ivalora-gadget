"""
Create guest_addresses table (email-based, no user_id needed).
Run via Supabase Management API.

Usage:
  python scripts/deploy/server-deployment/run_migration.py
"""

import os, sys, requests

DEV_PROJECT = "mreqldvlkkedcgyxcaon"
PROD_PROJECT = "lhizerdgzshgmbygqugu"
DEV_KEY = os.environ.get("SB_PAT", "")
PROD_KEY = os.environ.get("SB_PAT_PROD", "")

SQL = """
-- guest_addresses: alamat tersimpan untuk customer tanpa akun (by email, bukan user_id)
CREATE TABLE IF NOT EXISTS guest_addresses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL,
  recipient_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  full_address TEXT NOT NULL DEFAULT '',
  province_code TEXT,
  province_name TEXT,
  regency_code TEXT,
  regency_name TEXT,
  district_code TEXT,
  district_name TEXT,
  village_code TEXT,
  village_name TEXT,
  postal_code TEXT,
  label TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index untuk lookup cepat by email
CREATE INDEX IF NOT EXISTS guest_addresses_email_idx ON guest_addresses(email);

-- Unique constraint: satu default per email
CREATE UNIQUE INDEX IF NOT EXISTS guest_addresses_default_per_email_idx
  ON guest_addresses(email)
  WHERE is_default = true;

COMMENT ON TABLE guest_addresses IS 'Alamat tersimpan customer tanpa akun (POS guest). Lookup by email.';
"""

def run_migration(project_ref: str, pat: str, env: str):
    url = f"https://api.supabase.com/v1/projects/{project_ref}/database/query"
    headers = {
        "Authorization": f"Bearer {pat}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
    }
    print(f"\n[{env}] Running migration on {project_ref}...")
    resp = requests.post(url, headers=headers, json={"query": SQL}, timeout=30)
    if resp.status_code in (200, 201):
        print(f"[{env}] OK — guest_addresses created")
    else:
        print(f"[{env}] ERROR {resp.status_code}: {resp.text}")

if __name__ == "__main__":
    if not DEV_KEY:
        DEV_KEY = input("SB_PAT (dev): ").strip()
    if not PROD_KEY:
        PROD_KEY = input("SB_PAT_PROD (prod): ").strip()

    if DEV_KEY:
        run_migration(DEV_PROJECT, DEV_KEY, "DEV")
    else:
        print("SKIP dev — no SB_PAT")

    if PROD_KEY:
        run_migration(PROD_PROJECT, PROD_KEY, "PROD")
    else:
        print("SKIP prod — no SB_PAT_PROD")