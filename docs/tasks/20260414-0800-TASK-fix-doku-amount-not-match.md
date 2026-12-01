# Task: Fix DOKU "AMOUNT NOT MATCH" Error on POS Checkout
**Date:** April 14, 2026

## Problem Description
Saat melakukan transaksi POS menggunakan DOKU, terjadi error:
`DOKU Checkout error (400): AMOUNT NOT MATCH`

Error ini muncul di console dan menyebabkan transaksi online (misalnya Virtual Account) gagal terbuat. Transaksi tersebut memiliki biaya tambahan (fee Rp4.000) pada total pembayarannya, sehingga total yang dikirimkan ke DOKU (4001) tidak sama dengan jumlah harga item di dalam keranjang (iPhone X seharga Rp1).

## Root Cause
API DOKU (baik SNAP maupun Classic Checkout) memiliki validasi strict (ketat) terhadap kalkulasi jumlah item (`line_items`). Jumlah dari `price * quantity` dari seluruh item harus **persis sama** dengan `amount` (total keseluruhan transaksi). Jika terdapat selisih akibat *payment fee*, pajak, biaya pengiriman, atau diskon global yang tidak dihitung sebagai item terpisah, DOKU akan menolak *checkout* dengan status 400.

## Solution Applied
Modifikasi dilakukan pada Supabase Edge Function `doku-create-checkout` (`supabase/functions/doku-create-checkout/index.ts`). 

Ditambahkan logika `line_items` dinamis untuk menghitung selisih antara nilai `total` yang di-*request* dan jumlah total dari array `items`:

1.  **Jika ada biaya tambahan / admin fee (`total > sum(items)`)**:
    Sistem akan menyisipkan satu item ekstra secara otomatis ke dalam payload DOKU:
    ```json
    {
      "id": "FEE-1",
      "name": "Biaya Tambahan / Pengiriman",
      "quantity": 1,
      "price": selisih,
      "sku": "FEE",
      "category": "Fee"
    }
    ```

2.  **Jika ada diskon global (`total < sum(items)`)**:
    DOKU tidak mengizinkan harga item negatif. Oleh karena itu, semua item dalam keranjang akan dilebur menjadi satu baris item bernama **"Total Pembayaran Transaksi"** dengan harga sejumlah `total`.

## Required Action
Karena *Supabase Access Token* tidak memiliki otorisasi (*privilege*) untuk deploy ke proyek *development*, Edge Function harus di-deploy secara manual oleh pengguna (melalui terminal lokal yang sudah terafirmasi):
```bash
npx supabase functions deploy doku-create-checkout --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
```