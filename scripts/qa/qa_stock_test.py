import asyncio
from playwright.async_api import async_playwright
import os

async def run_test():
    async with async_playwright() as p:
        # Launch browser
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1280, 'height': 800})
        page = await context.new_page()

        print("--- Memulai Tes QA Stok Produk ---")
        
        # 1. Login (Jika diperlukan, biasanya localhost punya session atau bypass auth dev)
        # Kita asumsikan langsung akses ke admin
        await page.goto("http://localhost:8080/admin/stok-produk")
        await page.wait_for_timeout(3000) # Tunggu loading data
        
        # 2. Ambil screenshot awal (Before Scroll)
        await page.screenshot(path="qa_results_before_scroll.png")
        print("  Screenshot awal diambil.")

        # 3. Tes Part 1.1: Sticky Layout
        print("  Tes 1.1: Menjalankan scroll ke bawah...")
        await page.evaluate("window.scrollTo(0, 1000)")
        await page.wait_for_timeout(1000)
        
        # Ambil screenshot saat scroll (After Scroll)
        await page.screenshot(path="qa_results_after_scroll.png")
        print("  Screenshot setelah scroll diambil. Memastikan filter bar masih ada.")

        # 4. Tes Part 1.2: Search Functional
        print("  Tes 1.2: Melakukan pencarian 'iPhone'...")
        search_input = page.locator('input[placeholder*="Cari nama produk"]')
        await search_input.fill("iPhone")
        await page.wait_for_timeout(2000)
        await page.screenshot(path="qa_results_search_iphone.png")
        print("  Pencarian selesai.")

        # 5. Tes Navigasi Tambah Stok
        print("  Tes: Mencoba navigasi ke halaman Tambah Stok...")
        add_button = page.locator('button:has-text("Tambah Stok")')
        await add_button.click()
        await page.wait_for_url("**/admin/stok-produk/tambah")
        await page.wait_for_timeout(2000)
        await page.screenshot(path="qa_results_tambah_stok_page.png")
        print("  Berhasil masuk ke halaman Tambah Stok.")

        await browser.close()
        print("--- Tes QA Selesai ---")

if __name__ == "__main__":
    asyncio.run(run_test())
