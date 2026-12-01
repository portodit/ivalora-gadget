import asyncio
import os
from playwright.async_api import async_playwright

SESSION_DATA = os.environ.get("QA_SESSION_DATA", "")
if not SESSION_DATA:
    raise SystemExit("QA_SESSION_DATA belum di-set (JSON session login admin).")

async def run_test():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1280, 'height': 800})
        page = await context.new_page()
        
        await page.goto("http://localhost:5173/admin/login")
        await page.evaluate(f"""(sessionData) => {{
            localStorage.setItem('sb-mreqldvlkkedcgyxcaon-auth-token', sessionData);
            localStorage.setItem('ivalora_otp_verified', JSON.stringify({{
                userId: "dc978b5e-f208-40b0-9fa5-3d91c6f2ed9f",
                timestamp: Date.now()
            }}));
        }}""", SESSION_DATA)
        
        await page.goto("http://localhost:5173/admin/stok-produk/tambah")
        await page.wait_for_timeout(4000)

        await page.click('input[placeholder="Cari produk..."]')
        await page.fill('input[placeholder="Cari produk..."]', "iPhone 11")
        await page.wait_for_timeout(4000)
        
        # Capture HTML around the product search
        html = await page.evaluate("""() => {
            const el = document.querySelector('input[placeholder="Cari produk..."]').parentElement.parentElement;
            return el.innerHTML;
        }""")
        print("--- HTML Fragment ---")
        print(html)
        print("--- End Fragment ---")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(run_test())
