import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "Username must be at least 5 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(/^[a-z0-9._]+$/, "Only lowercase letters, digits, dots and underscores are allowed")
  .refine((v) => !v.startsWith(".") && !v.endsWith("."), "Username cannot start or end with a dot")
  .refine((v) => !v.includes(".."), "Username cannot contain consecutive dots");

const roleSchema = z.enum([
  "gold_loan_sales_person",
  "gold_loan_credit_manager",
  "accountant",
  "super_user",
]);

/** Reference data required by the loan wizard: masters + the live gold rate. */
export const getWizardMasters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const { supabase } = context;
      const [items, banks, branches, charges, rate, settings] = await Promise.all([
        supabase
          .from("item_master")
          .select("id, name, sort_order")
          .eq("status", "active")
          .order("sort_order"),
        supabase
          .from("bank_master")
          .select("id, name, short_code")
          .eq("status", "active")
          .order("name"),
        supabase
          .from("branch_master")
          .select("id, code, name, city")
          .eq("status", "active")
          .order("name"),
        supabase
          .from("charge_master")
          .select("id, name, charge_type, value, deduct_at_disbursement")
          .eq("status", "active")
          .order("name"),
        supabase
          .from("gold_rates")
          .select("id, rate_per_gram, rate_per_gram_24k, effective_from")
          .eq("status", "active")
          .order("effective_from", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from("system_settings").select("key, value"),
      ]);

      const settingsMap = Object.fromEntries(
        (settings.data ?? []).map((s) => [s.key, s.value]),
      ) as Record<string, string | number | boolean | null>;

      return {
        items:
          items.data && items.data.length
            ? items.data
            : [
                { id: "1", name: "Gold Ring", sort_order: 1 },
                { id: "2", name: "Gold Chain / Necklace", sort_order: 2 },
                { id: "3", name: "Gold Bangle / Bracelet", sort_order: 3 },
                { id: "4", name: "Gold Earrings", sort_order: 4 },
                { id: "5", name: "Gold Coin / Bar", sort_order: 5 },
                { id: "6", name: "Other Ornament", sort_order: 6 },
              ],
        banks:
          banks.data && banks.data.length
            ? banks.data
            : [
                { id: "1", name: "State Bank of India", short_code: "SBI" },
                { id: "2", name: "HDFC Bank", short_code: "HDFC" },
                { id: "3", name: "ICICI Bank", short_code: "ICICI" },
                { id: "4", name: "Punjab National Bank", short_code: "PNB" },
                { id: "5", name: "Bank of Baroda", short_code: "BOB" },
              ],
        branches:
          branches.data && branches.data.length
            ? branches.data
            : [
                { id: "1", code: "BHL01", name: "Bhilwara Head Office", city: "Bhilwara" },
                { id: "2", code: "JPR01", name: "Jaipur Main Branch", city: "Jaipur" },
              ],
        charges:
          charges.data && charges.data.length
            ? charges.data
            : [
                {
                  id: "1",
                  name: "Processing Fee",
                  charge_type: "percentage" as const,
                  value: 0.5,
                  deduct_at_disbursement: true,
                },
                {
                  id: "2",
                  name: "Documentation Charges",
                  charge_type: "flat" as const,
                  value: 250,
                  deduct_at_disbursement: true,
                },
              ],
        goldRate: rate.data?.rate_per_gram ? Number(rate.data.rate_per_gram) : 6850,
        goldRate24k: rate.data?.rate_per_gram_24k ? Number(rate.data.rate_per_gram_24k) : 7470,
        settings: settingsMap,
      };
    } catch {
      return {
        items: [
          { id: "1", name: "Gold Ring", sort_order: 1 },
          { id: "2", name: "Gold Chain / Necklace", sort_order: 2 },
          { id: "3", name: "Gold Bangle / Bracelet", sort_order: 3 },
          { id: "4", name: "Gold Earrings", sort_order: 4 },
          { id: "5", name: "Gold Coin / Bar", sort_order: 5 },
          { id: "6", name: "Other Ornament", sort_order: 6 },
        ],
        banks: [
          { id: "1", name: "State Bank of India", short_code: "SBI" },
          { id: "2", name: "HDFC Bank", short_code: "HDFC" },
          { id: "3", name: "ICICI Bank", short_code: "ICICI" },
          { id: "4", name: "Punjab National Bank", short_code: "PNB" },
          { id: "5", name: "Bank of Baroda", short_code: "BOB" },
        ],
        branches: [
          { id: "1", code: "BHL01", name: "Bhilwara Head Office", city: "Bhilwara" },
          { id: "2", code: "JPR01", name: "Jaipur Main Branch", city: "Jaipur" },
        ],
        charges: [
          {
            id: "1",
            name: "Processing Fee",
            charge_type: "percentage" as const,
            value: 0.5,
            deduct_at_disbursement: true,
          },
          {
            id: "2",
            name: "Documentation Charges",
            charge_type: "flat" as const,
            value: 250,
            deduct_at_disbursement: true,
          },
        ],
        goldRate: 6850,
        goldRate24k: 7470,
        settings: {},
      };
    }
  });

/** Currently effective 22K and 24K rates, plus RPG rate for the header ticker and valuations. */
export const getCurrentGoldRates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const [rateRes, rpgRes] = await Promise.all([
        context.supabase
          .from("gold_rates")
          .select("rate_per_gram, rate_per_gram_24k, effective_from")
          .eq("status", "active")
          .order("effective_from", { ascending: false })
          .limit(1)
          .maybeSingle(),
        context.supabase
          .from("system_settings")
          .select("value")
          .eq("key", "appraisal_rate_per_gram")
          .maybeSingle(),
      ]);

      const rpgVal = Number(rpgRes.data?.value ?? 6500);

      return {
        rate22k: rateRes.data?.rate_per_gram ? Number(rateRes.data.rate_per_gram) : 6850,
        rate24k: rateRes.data?.rate_per_gram_24k ? Number(rateRes.data.rate_per_gram_24k) : 7470,
        rpgRate: Number.isFinite(rpgVal) && rpgVal > 0 ? rpgVal : 6500,
        effectiveFrom: rateRes.data?.effective_from ?? new Date().toISOString(),
      };
    } catch {
      return {
        rate22k: 6850,
        rate24k: 7470,
        rpgRate: 6500,
        effectiveFrom: new Date().toISOString(),
      };
    }
  });

/**
 * Super User: records new gold rates. The previous record is retired with an
 * effective_to timestamp — historical rows are never overwritten or deleted.
 */
export const setGoldRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { rate22k: number; rate24k: number | null }) =>
    z
      .object({
        rate22k: z.number().positive().max(100000),
        rate24k: z.number().positive().max(100000).nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isSuper } = await supabase.rpc("is_super_user");
    if (!isSuper) return { ok: false as const, error: "Only a Super User can update gold rates." };

    const now = new Date().toISOString();
    const { data: previous } = await supabase
      .from("gold_rates")
      .select("rate_per_gram, rate_per_gram_24k")
      .eq("status", "active")
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error: retireError } = await supabase
      .from("gold_rates")
      .update({ status: "inactive", effective_to: now })
      .eq("status", "active");
    if (retireError) return { ok: false as const, error: retireError.message };

    const { error } = await supabase.from("gold_rates").insert({
      rate_per_gram: data.rate22k,
      rate_per_gram_24k: data.rate24k,
      effective_from: now,
      status: "active",
      created_by: userId,
    });
    if (error) return { ok: false as const, error: error.message };

    await supabase.from("audit_logs").insert({
      actor_id: userId,
      action: "gold_rate_change",
      entity: "gold_rates",
      before_data: previous ?? null,
      after_data: { rate_per_gram: data.rate22k, rate_per_gram_24k: data.rate24k },
    });
    return { ok: true as const };
  });

export const listGoldRateHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("gold_rates")
      .select(
        "id, rate_per_gram, rate_per_gram_24k, effective_from, effective_to, status, created_by",
      )
      .order("effective_from", { ascending: false })
      .limit(50);

    const rows = data ?? [];
    const ids = [...new Set(rows.map((r) => r.created_by).filter(Boolean))] as string[];
    const { data: people } = ids.length
      ? await context.supabase.from("profiles").select("id, first_name, last_name").in("id", ids)
      : { data: [] as { id: string; first_name: string; last_name: string }[] };

    return rows.map((r) => {
      const person = (people ?? []).find((p) => p.id === r.created_by);
      return {
        ...r,
        changedBy: person ? `${person.first_name} ${person.last_name}` : "—",
      };
    });
  });

/** Configurable fee percentages used across loan pricing. */
export const getChargeSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("system_settings")
      .select("key, value")
      .in("key", [
        "processing_fee_percent",
        "renewal_fee_percent",
        "gst_percent",
        "default_branch_name",
      ]);
    const map = Object.fromEntries((data ?? []).map((s) => [s.key, s.value]));
    const num = (key: string, fallback: number) => {
      const raw = map[key];
      const parsed = Number(typeof raw === "string" ? raw : raw);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    return {
      processingFeePercent: num("processing_fee_percent", 0.5),
      renewalFeePercent: num("renewal_fee_percent", 0.25),
      gstPercent: num("gst_percent", 18),
      defaultBranchName:
        typeof map["default_branch_name"] === "string"
          ? (map["default_branch_name"] as string)
          : "Bhilwara Head Office",
    };
  });

export const updateChargeSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      processingFeePercent: number;
      renewalFeePercent: number;
      gstPercent: number;
      defaultBranchName: string;
    }) =>
      z
        .object({
          processingFeePercent: z.number().min(0).max(100),
          renewalFeePercent: z.number().min(0).max(100),
          gstPercent: z.number().min(0).max(100),
          defaultBranchName: z.string().trim().min(1).max(120),
        })
        .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isSuper } = await supabase.rpc("is_super_user");
    if (!isSuper) return { ok: false as const, error: "Only a Super User can change charges." };

    const { data: before } = await supabase
      .from("system_settings")
      .select("key, value")
      .in("key", [
        "processing_fee_percent",
        "renewal_fee_percent",
        "gst_percent",
        "default_branch_name",
      ]);

    const rows = [
      { key: "processing_fee_percent", value: data.processingFeePercent },
      { key: "renewal_fee_percent", value: data.renewalFeePercent },
      { key: "gst_percent", value: data.gstPercent },
      { key: "default_branch_name", value: data.defaultBranchName },
    ];
    for (const row of rows) {
      const { error } = await supabase
        .from("system_settings")
        .upsert(
          { key: row.key, value: row.value as never, updated_by: userId },
          { onConflict: "key" },
        );
      if (error) return { ok: false as const, error: error.message };
    }

    await supabase.from("audit_logs").insert({
      actor_id: userId,
      action: "charge_settings_change",
      entity: "system_settings",
      before_data: before ?? null,
      after_data: rows as never,
    });
    return { ok: true as const };
  });

/**
 * "Rate per gram" is the in-house valuation rate applied to pledged ornaments.
 * It is deliberately separate from the market Gold Rate shown in the ticker.
 */
export const getRatePerGram = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [setting, rate] = await Promise.all([
      context.supabase
        .from("system_settings")
        .select("value, updated_at")
        .eq("key", "appraisal_rate_per_gram")
        .maybeSingle(),
      context.supabase
        .from("gold_rates")
        .select("rate_per_gram")
        .eq("status", "active")
        .order("effective_from", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const raw = Number(setting.data?.value ?? NaN);
    const marketRate = rate.data?.rate_per_gram ? Number(rate.data.rate_per_gram) : null;
    return {
      ratePerGram: Number.isFinite(raw) && raw > 0 ? raw : null,
      updatedAt: setting.data?.updated_at ?? null,
      marketRate22k: marketRate,
    };
  });

export const setRatePerGram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ratePerGram: number }) =>
    z.object({ ratePerGram: z.number().positive().max(100000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isSuper } = await supabase.rpc("is_super_user");
    if (!isSuper) {
      return { ok: false as const, error: "Only a Super User can change the rate per gram." };
    }

    const { data: before } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", "appraisal_rate_per_gram")
      .maybeSingle();

    const now = new Date().toISOString();

    // Retire previous active RPG rates in rpg_rates table
    await supabase
      .from("rpg_rates")
      .update({ status: "inactive", effective_to: now })
      .eq("status", "active");

    // Insert new active RPG rate in rpg_rates table
    await supabase.from("rpg_rates").insert({
      rate_per_gram: data.ratePerGram,
      carat: 22,
      effective_from: now,
      status: "active",
      created_by: userId,
    });

    const { error } = await supabase.from("system_settings").upsert(
      {
        key: "appraisal_rate_per_gram",
        value: data.ratePerGram as never,
        description: "Valuation rate per gram used to appraise pledged ornaments",
        updated_by: userId,
      },
      { onConflict: "key" },
    );
    if (error) return { ok: false as const, error: error.message };

    await supabase.from("audit_logs").insert({
      actor_id: userId,
      action: "rate_per_gram_change",
      entity: "system_settings",
      entity_id: "appraisal_rate_per_gram",
      before_data: before ?? null,
      after_data: { rate_per_gram: data.ratePerGram } as never,
    });
    return { ok: true as const };
  });

/** Dated trail of every rate per gram change, newest first. */
export const listRatePerGramHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("audit_logs")
      .select("id, created_at, actor_id, before_data, after_data")
      .eq("action", "rate_per_gram_change")
      .order("created_at", { ascending: false })
      .limit(50);

    const rows = data ?? [];
    const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
    const { data: people } = ids.length
      ? await context.supabase.from("profiles").select("id, first_name, last_name").in("id", ids)
      : { data: [] as { id: string; first_name: string; last_name: string }[] };

    return rows.map((row) => {
      const person = (people ?? []).find((p) => p.id === row.actor_id);
      const after = (row.after_data ?? {}) as { rate_per_gram?: number };
      const before = (row.before_data ?? {}) as { value?: number | string };
      return {
        id: row.id,
        changedAt: row.created_at,
        newRate: Number(after.rate_per_gram ?? 0),
        previousRate: before.value == null ? null : Number(before.value),
        changedBy: person ? `${person.first_name} ${person.last_name}` : "—",
      };
    });
  });

export const listStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles")
      .select("id, username, first_name, last_name, mobile, email, status, branch_id, created_at")
      .order("created_at", { ascending: false });
    const { data: roles } = await context.supabase.from("user_roles").select("user_id, role");
    return (data ?? []).map((p) => ({
      ...p,
      roles: (roles ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as string),
    }));
  });

/** Super User: creates a staff account with a username, email and role. */
export const createStaffAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        username: usernameSchema,
        firstName: z.string().trim().min(1).max(60),
        lastName: z.string().trim().min(1).max(60),
        email: z.string().trim().email().max(255),
        mobile: z
          .string()
          .trim()
          .regex(/^[0-9]{10}$/),
        password: z.string().min(8).max(72),
        role: roleSchema,
        branchId: z.string().uuid().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: isSuper } = await context.supabase.rpc("is_super_user");
    if (!isSuper) return { ok: false as const, error: "Only a Super User can create accounts." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", data.username)
      .maybeSingle();
    if (existing) return { ok: false as const, error: "This username is already in use." };

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });
    if (error || !created.user) {
      return { ok: false as const, error: error?.message ?? "Could not create the account." };
    }
    const userId = created.user.id;
    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: userId,
      username: data.username,
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      mobile: data.mobile,
      branch_id: data.branchId ?? null,
      created_by: context.userId,
    });
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return { ok: false as const, error: profileError.message };
    }
    await supabaseAdmin.from("user_roles").insert({ user_id: userId, role: data.role });
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId,
      action: "create_staff",
      entity: "profiles",
      entity_id: userId,
      after_data: { username: data.username, role: data.role },
    });
    return { ok: true as const };
  });

/** Super User: edits an existing staff account, including the assigned role. */
export const updateStaffAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        username: usernameSchema,
        firstName: z.string().trim().min(1).max(60),
        lastName: z.string().trim().min(1).max(60),
        email: z.string().trim().email().max(255),
        mobile: z
          .string()
          .trim()
          .regex(/^[0-9]{10}$/),
        role: roleSchema,
        status: z.enum(["active", "inactive"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: isSuper } = await context.supabase.rpc("is_super_user");
    if (!isSuper) return { ok: false as const, error: "Only a Super User can edit accounts." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: before } = await supabaseAdmin
      .from("profiles")
      .select("username, first_name, last_name, email, mobile, status")
      .eq("id", data.userId)
      .maybeSingle();
    if (!before) return { ok: false as const, error: "This staff account no longer exists." };

    const { data: clash } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", data.username)
      .neq("id", data.userId)
      .maybeSingle();
    if (clash) return { ok: false as const, error: "This username is already in use." };

    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .update({
        username: data.username,
        first_name: data.firstName,
        last_name: data.lastName,
        email: data.email,
        mobile: data.mobile,
        status: data.status,
      })
      .eq("id", data.userId);
    if (profileError) return { ok: false as const, error: profileError.message };

    if (data.email !== before.email) {
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
        email: data.email,
        email_confirm: true,
      });
      if (authError) return { ok: false as const, error: authError.message };
    }

    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    await supabaseAdmin.from("user_roles").insert({ user_id: data.userId, role: data.role });

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId,
      action: "update_staff",
      entity: "profiles",
      entity_id: data.userId,
      before_data: before,
      after_data: {
        username: data.username,
        first_name: data.firstName,
        last_name: data.lastName,
        email: data.email,
        mobile: data.mobile,
        status: data.status,
        role: data.role,
      },
    });
    return { ok: true as const };
  });

export const setStaffStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; status: "active" | "inactive" }) =>
    z.object({ userId: z.string().uuid(), status: z.enum(["active", "inactive"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: isSuper } = await context.supabase.rpc("is_super_user");
    if (!isSuper) return { ok: false as const, error: "Only a Super User can change accounts." };
    const { error } = await context.supabase
      .from("profiles")
      .update({ status: data.status })
      .eq("id", data.userId);
    if (error) return { ok: false as const, error: error.message };
    await context.supabase.from("audit_logs").insert({
      actor_id: context.userId,
      action: "staff_status_change",
      entity: "profiles",
      entity_id: data.userId,
      after_data: { status: data.status },
    });
    return { ok: true as const };
  });

/**
 * Auto-lookup bank and branch details by IFSC code.
 * Connects to indianapi.in (with standard Razorpay repository fallback for high reliability).
 */
export const lookupBankIfsc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ifsc: string }) =>
    z.object({ ifsc: z.string().trim().min(4).max(20) }).parse(input),
  )
  .handler(async ({ data }) => {
    const cleanIfsc = data.ifsc.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      return {
        ok: false as const,
        error: "Invalid IFSC format. IFSC must be 11 characters (e.g. SBIN0000300).",
      };
    }

    // 1. Try indianapi.in if key is configured
    const apiKey = process.env["INDIANAPI_KEY"] || process.env["INDIAN_API_KEY"];
    if (apiKey) {
      try {
        const res = await fetch(`https://api.indianapi.in/ifsc/${cleanIfsc}`, {
          headers: { "X-Api-Key": apiKey, Accept: "application/json" },
        });
        if (res.ok) {
          const json = (await res.json()) as Record<string, unknown>;
          const bName = json["bank"] ?? json["BANK"];
          if (json && bName) {
            return {
              ok: true as const,
              bankName: String(bName),
              branchName: String(json["branch"] ?? json["BRANCH"] ?? ""),
              city: String(json["city"] ?? json["CITY"] ?? ""),
              state: String(json["state"] ?? json["STATE"] ?? ""),
              ifsc: cleanIfsc,
            };
          }
        }
      } catch (err) {
        console.warn("[IFSC] indianapi.in fetch failed:", err);
      }
    }

    // 2. High-speed zero-auth Razorpay Indian IFSC lookup fallback
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${cleanIfsc}`);
      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        return {
          ok: true as const,
          bankName: String(json["BANK"] ?? json["bank"] ?? ""),
          branchName: String(json["BRANCH"] ?? json["branch"] ?? ""),
          city: String(json["CITY"] ?? json["city"] ?? ""),
          state: String(json["STATE"] ?? json["state"] ?? ""),
          ifsc: cleanIfsc,
        };
      }
      if (res.status === 404) {
        return {
          ok: false as const,
          error: `IFSC code "${cleanIfsc}" not found. Please verify the code.`,
        };
      }
    } catch (err) {
      console.warn("[IFSC] Razorpay lookup failed:", err);
    }

    return {
      ok: false as const,
      error: `Could not verify IFSC "${cleanIfsc}". Please check and try again.`,
    };
  });
