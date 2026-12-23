import { createClient } from "@supabase/supabase-js";
import fs from "fs";

function loadEnv() {
  if (fs.existsSync(".env")) {
    const lines = fs.readFileSync(".env", "utf-8").split("\n");
    for (const line of lines) {
      const match = line.match(/^\s*([\w_]+)\s*=\s*"(.*)"\s*$/);
      if (match) {
        process.env[match[1]] = match[2];
      }
    }
  }
}

loadEnv();

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("Testing Supabase connection to:", supabaseUrl);
  const { data, error } = await supabase.from("charge_master").select("*").limit(5);
  if (error) {
    console.error("Supabase query error:", error);
    process.exit(1);
  }
  console.log("Successfully connected to Supabase! Charge master records count:", data.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
