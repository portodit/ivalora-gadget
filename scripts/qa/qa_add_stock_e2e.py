import asyncio
import csv
import os
import json
import time
from datetime import datetime
from pathlib import Path
from playwright.async_api import async_playwright

RESULTS_DIR = Path(__file__).resolve().parents[2] / "docs" / "qa" / "features" / "manajemen_stok" / "results"
LOG_FILE = str(RESULTS_DIR / "stock_addition_log.csv")
SCREENSHOT_DIR = str(RESULTS_DIR / "screenshots")

SESSION_DATA = os.environ.get("QA_SESSION_DATA", "")
if not SESSION_DATA:
    raise SystemExit(
        "Session auth QA belum tersedia. Set env QA_SESSION_DATA "
        "(JSON hasil login admin) sebelum menjalankan skrip ini."
    )

os.makedirs(os.path.dirname(LOG_FILE), exist_ok=True)
os.makedirs(SCREENSHOT_DIR, exist_ok=True)

def log_result(product, identifier, type, status, notes=""):
    with open(LOG_FILE, mode='a', newline='') as f:
        writer = csv.writer(f)
        writer.writerow([datetime.now().strftime("%Y-%m-%d %H:%M:%S"), product, identifier, type, status, notes])

async def run_test():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1280, 'height': 800})
        page = await context.new_page()
        
        print("--- Memulai E2E Test: Penambahan Stok (V7 - Stable) ---")
        
        await page.goto("http://localhost:8080/admin/login")
        await page.evaluate(f"""(sessionData) => {{
            localStorage.setItem('sb-mreqldvlkkedcgyxcaon-auth-token', sessionData);
            localStorage.setItem('ivalora_otp_verified', JSON.stringify({{userId: "dc978b5e-f208-40b0-9fa5-3d91c6f2ed9f", timestamp: Date.now()}}));
        }}""", SESSION_DATA)
        
        await page.goto("http://localhost:8080/admin/stok-produk/tambah")
        await page.wait_for_timeout(4000)

        if not os.path.exists(LOG_FILE):
            with open(LOG_FILE, mode='w', newline='') as f:
                writer = csv.writer(f)
                writer.writerow(["Timestamp", "Product", "Identifier/Qty", "Type", "Status", "Notes"])

        async def select_product(keyword):
            print(f"  Selecting product: {keyword}")
            await page.click('input[placeholder="Cari produk..."]')
            await page.fill('input[placeholder="Cari produk..."]', keyword)
            await page.wait_for_timeout(3000)
            await page.click(f'div.absolute button:has-text("{keyword}") >> nth=0')
            await page.wait_for_timeout(2000)

        async def select_branch():
            try:
                await page.click('button:has-text("Pilih cabang...")')
                await page.click('div[role="option"] >> nth=0')
            except: pass

        async def select_supplier(case_num):
            supplier_name = f"Test Supplier {case_num} {int(time.time())}"
            print(f"  Selecting/Creating supplier: {supplier_name}")
            try:
                await page.fill('input[placeholder="Cari supplier..."]', supplier_name)
                await page.wait_for_timeout(1500)
                await page.click(f'button:has-text("Tambah \\"{supplier_name}\\"")')
                await page.wait_for_timeout(1000)
            except Exception as e:
                print(f"  Supplier selection failed: {e}")
                
        async def dump_invalid():
            invalid = await page.evaluate("Array.from(document.querySelectorAll(':invalid')).map(el => el.placeholder || el.name || el.tagName).join(', ')")
            print(f"  [DEBUG] Invalid HTML5 Elements: {invalid}")

        # --- KASUS 1: Single Unit (iPhone) ---
        print("Kasus 1: Menambah 1 unit iPhone...")
        await select_product("iPhone 11")
        await select_branch()
        await select_supplier(1)
        
        dynamic_imei_1 = f"35{int(time.time())}123"
        await page.fill('input[placeholder*="IMEI"]', dynamic_imei_1)
        await page.fill('input[placeholder="5000000"]', "5500000")
        await page.fill('input[placeholder="4000000"]', "4500000")
        
        await page.evaluate("document.querySelectorAll('[role=\"status\"]').forEach(el => el.remove())")
        await page.screenshot(path=f"{SCREENSHOT_DIR}/case1_before_submit.png")
        
        try:
            async with page.expect_response(lambda response: "stock_units" in response.url and response.request.method == "POST", timeout=5000) as response_info:
                await page.click('button:has-text("Simpan 1 Unit")', force=True)
            response = await response_info.value
            status = response.status
            body = await response.text()
            if status >= 200 and status < 300:
                await page.screenshot(path=f"{SCREENSHOT_DIR}/case1_success.png")
                log_result("iPhone 11", dynamic_imei_1, "Single IMEI", "SUCCESS")
                print(f"  Kasus 1 Selesai. (Status: {status})")
            else:
                print(f"  Kasus 1 Gagal (Status {status}): {body}")
                await dump_invalid()
        except Exception as e:
            print(f"  Kasus 1 Gagal (Tidak ada request ke server). Mengecek error di layar...")
            await page.wait_for_timeout(1000)
            error_toasts = await page.evaluate("Array.from(document.querySelectorAll('[role=\"status\"]')).map(el => el.textContent).join(' | ')")
            print(f"  Pesan di layar: {error_toasts}")
            await dump_invalid()
            await page.screenshot(path=f"{SCREENSHOT_DIR}/case1_failed.png")
        
        await page.goto("http://localhost:8080/admin/stok-produk/tambah")
        await page.wait_for_timeout(2500)

        # --- KASUS 2: Bulk Entry ---
        print("Kasus 2: Menambah 3 unit iPhone (Bulk)...")
        await select_product("iPhone 13")
        await select_branch()
        await select_supplier(2)
        
        await page.click('button:has-text("Bulk")')
        dynamic_imei_bulk = f"35{int(time.time())}111\n35{int(time.time())}222\n35{int(time.time())}333"
        await page.fill('textarea[placeholder*="Masukkan IMEI"]', dynamic_imei_bulk)
        await page.click('button:has-text("Validasi IMEI")')
        await page.wait_for_timeout(4000)
        
        # In bulk, fields are placeholder="Rp..."
        try:
            rp_inputs = await page.locator('input[placeholder="Rp..."]').all()
            if len(rp_inputs) >= 2:
                await rp_inputs[0].fill("12000000")
                await rp_inputs[1].fill("10000000")
            else:
                await page.fill('input[placeholder="5000000"]', "12000000")
                await page.fill('input[placeholder="4000000"]', "10000000")
        except: pass
        
        await page.screenshot(path=f"{SCREENSHOT_DIR}/case2_before_submit.png")
        await page.click('button:has-text("Simpan 3 Unit")', force=True)
        
        try:
            await page.wait_for_selector('text=berhasil ditambahkan', timeout=10000)
            await page.screenshot(path=f"{SCREENSHOT_DIR}/case2_success.png")
            log_result("iPhone 13", "Dynamic Bulk", "Bulk IMEI (3)", "SUCCESS")
            print("  Kasus 2 Selesai.")
        except:
            print("  Kasus 2 Gagal")
            await dump_invalid()
            await page.screenshot(path=f"{SCREENSHOT_DIR}/case2_failed.png")

        # --- KASUS 3: Aksesoris ---
        print("Kasus 3: Menambah stok Aksesoris...")
        await page.goto("http://localhost:8080/admin/stok-produk/tambah")
        
        await page.click('button:has-text("Semua Kategori")')
        await page.click('div[role="option"]:has-text("Aksesoris")')
        await select_product("Charger")
        await select_branch()
        await select_supplier(3)
        
        try:
            qty_inputs = await page.locator('input[placeholder*="Jumlah"]').all()
            if len(qty_inputs) > 0:
                await qty_inputs[0].fill("50")
            else:
                await page.fill('input[type="number"]', "50")

            rp_inputs = await page.locator('input[placeholder="Rp..."]').all()
            if len(rp_inputs) >= 2:
                await rp_inputs[0].fill("250000")
                await rp_inputs[1].fill("150000")
        except: pass
        await page.evaluate("document.querySelectorAll('[role=\"status\"]').forEach(el => el.remove())")
        await page.screenshot(path=f"{SCREENSHOT_DIR}/case3_before_submit.png")

        async with page.expect_response(lambda response: "stock_units" in response.url and response.request.method == "POST", timeout=15000) as response_info:
            await page.click('button:has-text("Simpan Stok")', force=True)

        response3 = await response_info.value
        status3 = response3.status
        body3 = await response3.text()

        if status3 >= 200 and status3 < 300:
            await page.screenshot(path=f"{SCREENSHOT_DIR}/case3_success.png")
            log_result("Charger", "50 Qty", "Accessory", "SUCCESS")
            print(f"  Kasus 3 Selesai. (Status: {status3})")
        else:
            print(f"  Kasus 3 Gagal (Status {status3}): {body3}")
            await dump_invalid()
            await page.screenshot(path=f"{SCREENSHOT_DIR}/case3_failed.png")

        await browser.close()
        print(f"--- E2E Test Selesai. Hasil dicatat di {LOG_FILE} ---")

if __name__ == "__main__":
    asyncio.run(run_test())