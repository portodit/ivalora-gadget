// Quick script to add iPhone 11 White 128GB stock unit
// Run: node add-stock.js

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://mreqldvlkkedcgyxcaon.supabase.co";
// Note: This script needs SUPABASE_SERVICE_ROLE_KEY to bypass RLS
// Please run this with the service role key from your Supabase dashboard

const productId = "6d477acc-5cda-4974-a219-d500a0eac952"; // iPhone 11 128GB White Resmi BC
const imei = "356339102382209";
const branchId = "3b7f0000-0000-0000-0000-000000000001"; // Eastern Park - please verify this ID

async function addStock() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    console.error("❌ Missing SUPABASE_SERVICE_ROLE_KEY environment variable");
    console.log("Please set the environment variable and run again:");
    console.log("SUPABASE_SERVICE_ROLE_KEY=<your_key> node add-stock.js");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  const { data, error } = await supabase
    .from("stock_units")
    .insert({
      product_id: productId,
      imei: imei,
      condition_status: "no_minus",
      stock_status: "available",
      branch_id: branchId,
      received_at: new Date().toISOString(),
      status_changed_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .select()
    .single();

  if (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  }

  console.log("✅ Stock unit added successfully!");
  console.log("ID:", data.id);
  console.log("IMEI:", data.imei);
  console.log("Product ID:", data.product_id);
  console.log("Status:", data.stock_status);
}

addStock();