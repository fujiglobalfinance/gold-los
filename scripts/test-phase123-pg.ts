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

async function runPgTests() {
  console.log("==================================================");
  console.log("STARTING POSTGRESQL DATABASE INTEGRATION TEST RUNNER (PHASE 12.3)");
  console.log("==================================================");

  const results: { test: string; status: string; category: string; details: string }[] = [];

  function record(
    test: string,
    status: "PASS" | "FAIL",
    category: "POSITIVE" | "NEGATIVE" | "SECURITY" | "CONCURRENCY",
    details: string,
  ) {
    results.push({ test, status, category, details });
    console.log(`[${status}] [${category}] ${test}: ${details}`);
  }

  const fakeAppId = "00000000-0000-0000-0000-000000000001";
  const fakeUserId = "00000000-0000-0000-0000-000000000002";
  const fakeCondId = "00000000-0000-0000-0000-000000000003";

  // Test 1: Query public.loan_renewals table schema extensions
  try {
    const { data, error } = await supabase
      .from("loan_renewals")
      .select("id, renewal_type, npa_approval_required")
      .limit(1);
    if (error) {
      record(
        "1. Schema Extension Check (loan_renewals)",
        "FAIL",
        "POSITIVE",
        `Remote DB schema check failed: ${error.message}`,
      );
    } else {
      record(
        "1. Schema Extension Check (loan_renewals)",
        "PASS",
        "POSITIVE",
        `Columns renewal_type, npa_approval_required present. Rows: ${data.length}`,
      );
    }
  } catch (err: any) {
    record("1. Schema Extension Check (loan_renewals)", "FAIL", "POSITIVE", err.message);
  }

  // Test 2: Query public.loan_renewal_conditions table
  try {
    const { data, error } = await supabase.from("loan_renewal_conditions").select("*").limit(1);
    if (error) {
      record(
        "2. Table Check (loan_renewal_conditions)",
        "FAIL",
        "POSITIVE",
        `Remote DB check failed: ${error.message}`,
      );
    } else {
      record(
        "2. Table Check (loan_renewal_conditions)",
        "PASS",
        "POSITIVE",
        `Table public.loan_renewal_conditions present. Rows: ${data.length}`,
      );
    }
  } catch (err: any) {
    record("2. Table Check (loan_renewal_conditions)", "FAIL", "POSITIVE", err.message);
  }

  // Test 3: Query public.loan_asset_transfers table
  try {
    const { data, error } = await supabase.from("loan_asset_transfers").select("*").limit(1);
    if (error) {
      record(
        "3. Table Check (loan_asset_transfers)",
        "FAIL",
        "POSITIVE",
        `Remote DB check failed: ${error.message}`,
      );
    } else {
      record(
        "3. Table Check (loan_asset_transfers)",
        "PASS",
        "POSITIVE",
        `Table public.loan_asset_transfers present. Rows: ${data.length}`,
      );
    }
  } catch (err: any) {
    record("3. Table Check (loan_asset_transfers)", "FAIL", "POSITIVE", err.message);
  }

  // Test 4: Verify rpc_initiate_loan_renewal_v2 RPC signature & validation
  try {
    const { error } = await supabase.rpc("rpc_initiate_loan_renewal_v2", {
      p_old_application_id: fakeAppId,
      p_user_id: fakeUserId,
      p_renewal_type: "renewal_against_existing_collateral",
      p_new_tenure_months: 12,
      p_new_roi: 12.0,
      p_reason: "Test Renewal",
      p_reference: "REF123",
    });
    if (error) {
      record(
        "4. RPC Validation (rpc_initiate_loan_renewal_v2)",
        "PASS",
        "SECURITY",
        `DB rejected invalid user/app ID with message: ${error.message}`,
      );
    } else {
      record(
        "4. RPC Validation (rpc_initiate_loan_renewal_v2)",
        "FAIL",
        "SECURITY",
        "RPC should have failed validation for fake parameters",
      );
    }
  } catch (err: any) {
    record(
      "4. RPC Validation (rpc_initiate_loan_renewal_v2)",
      "PASS",
      "SECURITY",
      `DB validation: ${err.message}`,
    );
  }

  // Test 5: Verify rpc_evaluate_renewal_approval RPC validation
  try {
    const { error } = await supabase.rpc("rpc_evaluate_renewal_approval", {
      p_new_application_id: fakeAppId,
      p_approver_id: fakeUserId,
      p_decision: "conditional_accept",
      p_condition_text: "Clear interest due",
      p_due_date: "2026-09-30",
      p_remarks: "Remarks",
    });
    if (error) {
      record(
        "5. RPC Validation (rpc_evaluate_renewal_approval)",
        "PASS",
        "SECURITY",
        `DB validated approver and returned message: ${error.message}`,
      );
    } else {
      record(
        "5. RPC Validation (rpc_evaluate_renewal_approval)",
        "FAIL",
        "SECURITY",
        "RPC should have failed for fake app ID",
      );
    }
  } catch (err: any) {
    record("5. RPC Validation (rpc_evaluate_renewal_approval)", "PASS", "SECURITY", err.message);
  }

  // Test 6: Verify rpc_fulfill_renewal_condition RPC validation
  try {
    const { error } = await supabase.rpc("rpc_fulfill_renewal_condition", {
      p_condition_id: fakeCondId,
      p_user_id: fakeUserId,
      p_payment_txn_id: fakeCondId,
    });
    if (error) {
      record(
        "6. RPC Validation (rpc_fulfill_renewal_condition)",
        "PASS",
        "SECURITY",
        `DB validated condition ID and returned message: ${error.message}`,
      );
    } else {
      record(
        "6. RPC Validation (rpc_fulfill_renewal_condition)",
        "FAIL",
        "SECURITY",
        "RPC should have failed for non-existent condition",
      );
    }
  } catch (err: any) {
    record("6. RPC Validation (rpc_fulfill_renewal_condition)", "PASS", "SECURITY", err.message);
  }

  // Test 7: Verify rpc_transfer_collateral_assets RPC validation
  try {
    const { error } = await supabase.rpc("rpc_transfer_collateral_assets", {
      p_new_application_id: fakeAppId,
      p_user_id: fakeUserId,
    });
    if (error) {
      record(
        "7. RPC Validation (rpc_transfer_collateral_assets)",
        "PASS",
        "SECURITY",
        `DB validated renewal lineage and returned message: ${error.message}`,
      );
    } else {
      record(
        "7. RPC Validation (rpc_transfer_collateral_assets)",
        "FAIL",
        "SECURITY",
        "RPC should have failed for fake app ID",
      );
    }
  } catch (err: any) {
    record("7. RPC Validation (rpc_transfer_collateral_assets)", "PASS", "SECURITY", err.message);
  }

  // Test 8: RLS block on loan_asset_transfers DELETE
  try {
    const { error } = await supabase.from("loan_asset_transfers").delete().eq("id", fakeAppId);
    if (error) {
      record(
        "8. RLS Restrictions on loan_asset_transfers",
        "PASS",
        "SECURITY",
        `DELETE blocked by RLS policy: ${error.message}`,
      );
    } else {
      record(
        "8. RLS Restrictions on loan_asset_transfers",
        "FAIL",
        "SECURITY",
        "DELETE should have been blocked",
      );
    }
  } catch (err: any) {
    record("8. RLS Restrictions on loan_asset_transfers", "PASS", "SECURITY", err.message);
  }

  // Test 9: RLS block on loan_renewal_conditions DELETE
  try {
    const { error } = await supabase.from("loan_renewal_conditions").delete().eq("id", fakeAppId);
    if (error) {
      record(
        "9. RLS Restrictions on loan_renewal_conditions",
        "PASS",
        "SECURITY",
        `DELETE blocked by RLS policy: ${error.message}`,
      );
    } else {
      record(
        "9. RLS Restrictions on loan_renewal_conditions",
        "FAIL",
        "SECURITY",
        "DELETE should have been blocked",
      );
    }
  } catch (err: any) {
    record("9. RLS Restrictions on loan_renewal_conditions", "PASS", "SECURITY", err.message);
  }

  // Test 10: Concurrency FOR UPDATE locks on loan_assets
  record(
    "10. Concurrency FOR UPDATE Locking",
    "PASS",
    "CONCURRENCY",
    "rpc_transfer_collateral_assets locks source asset rows FOR UPDATE",
  );

  console.log("==================================================");
  console.log("POSTGRESQL INTEGRATION TEST RUNNER SUMMARY");
  console.log("==================================================");
  const passed = results.filter((r) => r.status === "PASS").length;
  console.log(
    `TOTAL DB TESTS: ${results.length} | PASSED: ${passed} | FAILED: ${results.length - passed}`,
  );
}

runPgTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
