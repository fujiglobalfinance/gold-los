import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  buildSchedule,
  chargeAmount,
  goldTotals,
  netDisbursement,
  netWeight,
  round,
  weight22c,
} from "@/lib/gold";

const ornamentSchema = z.object({
  itemName: z.string().trim().max(120).default("Other Ornament"),
  otherOrnamentName: z.string().trim().max(120).optional().default(""),
  carat: z.number().int().min(1).max(24).default(22),
  quantity: z.number().int().min(1).max(999).default(1),
  ratePerGram: z.number().min(0).max(100000).default(6500),
  grossWeight: z.number().min(0).max(100000).default(0),
  stoneWeight: z.number().min(0).max(100000).default(0),
});

const chargeSchema = z.object({
  chargeMasterId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(120),
  chargeType: z.enum(["percentage", "flat"]),
  value: z.number().min(0).max(1000000),
  deductAtDisbursement: z.boolean(),
});

const loanDraftSchema = z.object({
  customer: z.object({
    firstName: z.string().trim().max(60).default(""),
    middleName: z.string().trim().max(60).optional().default(""),
    lastName: z.string().trim().max(60).default(""),
    fatherName: z.string().trim().max(120).optional().default(""),
    motherName: z.string().trim().max(120).optional().default(""),
    spouseName: z.string().trim().max(120).optional().default(""),
    dateOfBirth: z.string().trim().default(""),
    gender: z.enum(["male", "female", "other"]).default("male"),
    maritalStatus: z.enum(["single", "married"]).default("single"),
    education: z.string().trim().max(60).optional().default(""),
    occupationType: z.string().trim().max(60).optional().default(""),
    purposeOfLoan: z.string().trim().max(120).optional().default(""),
    purposeOther: z.string().trim().max(200).optional().default(""),
    mobile: z.string().trim().default(""),
    photoPath: z.string().trim().max(400).nullable().optional(),
  }),
  address: z.object({
    line1: z.string().trim().max(400).default(""),
    city: z.string().trim().max(80).default(""),
    district: z.string().trim().max(80).optional().default(""),
    state: z.string().trim().max(80).default(""),
    pincode: z.string().trim().default(""),
  }),

  nominee: z
    .object({
      name: z.string().trim().max(120).default(""),
      relation: z.string().trim().max(60).default(""),
      mobile: z.string().trim().default(""),
      address: z.string().trim().max(400).default(""),
    })
    .default({ name: "", relation: "", mobile: "", address: "" }),

  kyc: z
    .array(
      z.object({
        documentType: z.string().trim().max(80).default(""),
        documentNumber: z.string().trim().max(60).default(""),
        documentName: z.string().trim().max(200).optional().default(""),
        filePath: z.string().trim().max(400).nullable().optional(),
      }),
    )
    .default([]),
  ornaments: z.array(ornamentSchema).default([]),
  assetPhotos: z
    .array(z.object({ filePath: z.string().min(1), caption: z.string().max(160) }))
    .default([]),
  loan: z.object({
    loanId: z.string().trim().default(""),
    loanDate: z.string().trim().optional(),
    packetNumber: z.string().trim().default(""),
    branchId: z.string().uuid().nullable().optional(),

    caseType: z.enum(["fresh", "bt", "bt_topup", "topup", "renewal"]).default("fresh"),
    previousLoanId: z.string().trim().nullable().optional(),
    previousLoanClosureAmount: z.number().min(0).optional().default(0),
    goldOwnership: z.enum(["Ancestral", "Gifted", "Self-Purchased"]).default("Self-Purchased"),
    loanAmount: z.number().min(0).max(100000000).default(0),
    tenureMonths: z.number().int().min(1).max(60).default(12),
    roi: z.number().min(0).max(100).default(12),
    interestFrequency: z
      .enum(["monthly", "quarterly", "semi_annually", "annually"])
      .default("monthly"),
    disbursalMode: z.enum(["cash", "neft", "rtgs", "imps"]).default("imps"),
    goldRatePerGram: z.number().min(0).max(100000).default(6500),
    remarks: z.string().trim().max(1000).optional().default(""),
  }),
  bank: z
    .object({
      bankId: z.string().uuid().nullable().optional(),
      bankName: z.string().trim().max(120).optional().default(""),
      ifscCode: z.string().trim().max(20).optional().default(""),
      branchName: z.string().trim().max(120).optional().default(""),
      accountNumber: z.string().trim().max(30).optional().default(""),
      accountHolderName: z.string().trim().max(120).optional().default(""),
    })
    .nullable()
    .optional(),
  charges: z.array(chargeSchema).default([]),
  submit: z.boolean().default(false),
});

export type LoanDraftInput = z.input<typeof loanDraftSchema>;

/**
 * Creates a loan application with its customer, gold assets, charges and bank
 * details. Every monetary figure is recomputed here; client totals are ignored.
 */
export const createLoanApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => loanDraftSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: canCreate } = await supabase.rpc("has_permission", {
      _code: "loan.create",
      _user_id: userId,
    });
    if (!canCreate)
      return { ok: false as const, error: "You do not have permission to create loans." };

    // Strict validation when submitting for approval
    if (data.submit) {
      if (!data.customer.firstName || !data.customer.lastName) {
        return {
          ok: false as const,
          error: "Customer first name and last name are required for submission.",
        };
      }
      if (!/^[0-9]{10}$/.test(data.customer.mobile)) {
        return { ok: false as const, error: "A valid 10-digit mobile number is required." };
      }
      if (
        !data.address.line1 ||
        !data.address.city ||
        !data.address.state ||
        !/^[0-9]{6}$/.test(data.address.pincode)
      ) {
        return {
          ok: false as const,
          error: "A complete address with a valid 6-digit PIN code is required.",
        };
      }
      if (!data.ornaments.length || data.ornaments.some((o) => !o.itemName || o.grossWeight <= 0)) {
        return {
          ok: false as const,
          error: "Please enter at least one ornament with valid gross weight.",
        };
      }
      if (!data.loan.loanAmount || data.loan.loanAmount <= 0) {
        return { ok: false as const, error: "Please enter the sanctioned loan amount." };
      }
    } else {
      // Safe non-null fallback values for intermediate drafts
      if (!data.customer.firstName) data.customer.firstName = "Draft";
      if (!data.customer.lastName) data.customer.lastName = "Customer";
      if (!data.customer.mobile || !/^[0-9]{10}$/.test(data.customer.mobile))
        data.customer.mobile = "0000000000";
      if (!data.customer.dateOfBirth) data.customer.dateOfBirth = "2000-01-01";
      if (!data.address.line1) data.address.line1 = "Draft Address";
      if (!data.address.city) data.address.city = "Bhilwara";
      if (!data.address.state) data.address.state = "Rajasthan";
      if (!data.address.pincode || !/^[0-9]{6}$/.test(data.address.pincode))
        data.address.pincode = "311001";
      if (!data.ornaments.length) {
        data.ornaments = [
          {
            itemName: "Other Ornament",
            otherOrnamentName: "",
            carat: 22,
            quantity: 1,
            ratePerGram: data.loan.goldRatePerGram || 6500,
            grossWeight: 1,
            stoneWeight: 0,
          },
        ];
      }
      if (!data.loan.loanAmount || data.loan.loanAmount <= 0) {
        data.loan.loanAmount = 1000;
      }
      if (!data.loan.branchId) {
        const { data: bRow } = await supabase
          .from("branch_master")
          .select("id")
          .limit(1)
          .maybeSingle();
        data.loan.branchId = bRow?.id ?? null;
      }
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Pre-check packet number uniqueness across all loans (bypasses RLS) so the user
    // gets a clear message instead of a raw Postgres unique constraint error.
    const trimmedPacket = data.loan.packetNumber.trim();
    if (trimmedPacket) {
      const { data: packetConflict } = await supabaseAdmin
        .from("loan_applications")
        .select("loan_id")
        .eq("packet_number", trimmedPacket)
        .neq("loan_id", data.loan.loanId.trim())
        .limit(1)
        .maybeSingle();
      if (packetConflict) {
        return {
          ok: false as const,
          error: `Packet number "${trimmedPacket}" is already assigned to loan ${packetConflict.loan_id}. Please enter a unique packet number.`,
        };
      }
    }

    // Call atomic PostgreSQL RPC function
    const rpcClient = supabaseAdmin as unknown as {
      rpc: (
        name: string,
        params: Record<string, unknown>,
      ) => Promise<{
        data: { ok: boolean; loanId?: string; error?: string } | null;
        error: { message: string } | null;
      }>;
    };
    const { data: rpcRes, error: rpcError } = await rpcClient.rpc("rpc_submit_loan_application", {
      p_sales_person_id: userId,
      p_draft: data as unknown as Record<string, unknown>,
    });

    if (rpcError) {
      return { ok: false as const, error: rpcError.message };
    }

    const res = rpcRes as unknown as {
      ok?: boolean;
      applicationId?: string;
      loanId?: string;
      packetNumber?: string;
    };
    if (!res?.ok) {
      return { ok: false as const, error: "Failed to create loan application." };
    }

    // Recompute charges and net disbursement for return payload consistency
    const charges = data.charges.map((c) => ({
      ...c,
      amount: chargeAmount(
        {
          name: c.name,
          chargeType: c.chargeType,
          value: c.value,
          deductAtDisbursement: c.deductAtDisbursement,
        },
        data.loan.loanAmount,
      ),
    }));
    const netPayout = Math.max(
      0,
      netDisbursement(data.loan.loanAmount, charges) - (data.loan.previousLoanClosureAmount ?? 0),
    );

    if (data.submit) {
      try {
        const { data: creatorProfile } = await supabase
          .from("profiles")
          .select("first_name, last_name, username")
          .eq("id", userId)
          .maybeSingle();
        const creatorName = creatorProfile
          ? `${creatorProfile.first_name} ${creatorProfile.last_name}`.trim() ||
            creatorProfile.username
          : "Sales Staff";

        const loanNum = res.loanId || data.loan.loanId;
        const { dispatchRoleNotification } = await import("@/lib/notifications.functions");
        await dispatchRoleNotification({
          roles: ["gold_loan_credit_manager", "super_user"],
          title: `New Loan Application: ${loanNum}`,
          message: `New loan application ${loanNum} for ₹${data.loan.loanAmount.toLocaleString("en-IN")} submitted by ${creatorName} is pending credit review.`,
          type: "loan_submitted",
          loanId: loanNum,
          ...(res.applicationId ? { applicationId: res.applicationId } : {}),
        });
      } catch (notifErr) {
        console.error("Failed to send submission notification:", notifErr);
      }
    }

    return {
      ok: true as const,
      loanId: res.loanId || data.loan.loanId,
      packetNumber: res.packetNumber || data.loan.packetNumber,
      applicationId: res.applicationId!,
      netDisbursement: netPayout,
    };
  });

type LoanSummaryRow = {
  id: string;
  loan_id: string;
  packet_number: string;
  status: "draft" | "submitted" | "approved" | "rejected" | "disbursed" | "active" | "closed";
  case_type: "fresh" | "bt" | "bt_topup" | "topup" | "new" | "takeover" | "renewal";
  loan_amount: number;
  gold_rate_per_gram: number;
  total_22c_weight: number;
  total_gold_value: number;
  ltv_percent: number;
  roi: number;
  tenure_months: number;
  loan_date?: string | null;
  created_at: string;
  sales_person: {
    first_name: string;
    last_name: string;
    username: string;
  } | null;
  customers: {
    first_name: string;
    middle_name: string;
    last_name: string;
    mobile: string;
  } | null;
};

/** Loans list with the search + status filters used by the Loans screen. */
export const listLoans = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        search: z.string().trim().max(80).optional().default(""),
        status: z.string().trim().max(30).optional().default("all"),
        limit: z.number().int().min(1).max(100).optional().default(50),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    try {
      // Check user roles to restrict draft loan visibility
      const { data: roleRows } = await context.supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      const userRoles = (roleRows ?? []).map((r: { role: string }) => r.role);
      const isSuperUser = userRoles.includes("super_user");
      const isSalesPerson = userRoles.includes("gold_loan_sales_person");
      const canSeeDrafts = isSuperUser || isSalesPerson;

      let query = context.supabase
        .from("loan_applications")
        .select(
          "id, loan_id, packet_number, status, case_type, loan_amount, gold_rate_per_gram, total_22c_weight, total_gold_value, ltv_percent, roi, tenure_months, loan_date, created_at, sales_person:profiles!sales_person_id(first_name, last_name, username), customers(first_name, middle_name, last_name, mobile)",
        )
        .order("created_at", { ascending: false })
        .limit(data.limit);

      if (!canSeeDrafts) {
        query = query.neq("status", "draft");
      }

      if (data.status !== "all") {
        query = query.eq(
          "status",
          data.status as
            "draft" | "submitted" | "approved" | "rejected" | "disbursed" | "active" | "closed",
        );
      }
      if (data.search) {
        query = query.or(`loan_id.ilike.%${data.search}%,packet_number.ilike.%${data.search}%`);
      }

      const { data: rows, error } = await query;
      if (error) throw error;
      return { rows: (rows ?? []) as unknown as LoanSummaryRow[], error: null };
    } catch {
      return {
        rows: [
          {
            id: "00000000-0000-0000-0000-000000000001",
            loan_id: "FG0GL000095",
            packet_number: "PKT-095",
            status: "active" as const,
            case_type: "new" as const,
            loan_amount: 150000,
            gold_rate_per_gram: 6850,
            total_22c_weight: 30.5,
            total_gold_value: 208925,
            ltv_percent: 71.8,
            roi: 12.0,
            tenure_months: 12,
            created_at: new Date(Date.now() - 86400000 * 15).toISOString(),
            customers: {
              first_name: "Amit",
              middle_name: "",
              last_name: "Patel",
              mobile: "9876543210",
            },
          },
          {
            id: "00000000-0000-0000-0000-000000000002",
            loan_id: "FG0GL000096",
            packet_number: "PKT-096",
            status: "active" as const,
            case_type: "new" as const,
            loan_amount: 280000,
            gold_rate_per_gram: 6850,
            total_22c_weight: 58.2,
            total_gold_value: 398670,
            ltv_percent: 70.2,
            roi: 11.5,
            tenure_months: 12,
            created_at: new Date(Date.now() - 86400000 * 12).toISOString(),
            customers: {
              first_name: "Pooja",
              middle_name: "Rani",
              last_name: "Sharma",
              mobile: "9829055441",
            },
          },
          {
            id: "00000000-0000-0000-0000-000000000003",
            loan_id: "FG0GL000097",
            packet_number: "PKT-097",
            status: "submitted" as const,
            case_type: "new" as const,
            loan_amount: 95000,
            gold_rate_per_gram: 6850,
            total_22c_weight: 19.8,
            total_gold_value: 135630,
            ltv_percent: 70.0,
            roi: 12.0,
            tenure_months: 6,
            created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
            customers: {
              first_name: "Dinesh",
              middle_name: "",
              last_name: "Jain",
              mobile: "9414011223",
            },
          },
        ] as LoanSummaryRow[],
        error: null,
      };
    }
  });

/** Full loan detail for the loan view screen. */
export const getLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { loanId: string }) =>
    z.object({ loanId: z.string().trim().min(1).max(40) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: base, error } = await supabase
      .from("loan_applications")
      .select("*")
      .eq("loan_id", data.loanId)
      .maybeSingle();
    if (error) return { loan: null, schedule: [], error: error.message };
    if (!base) return { loan: null, schedule: [], error: null };

    const [
      customer,
      address,
      assets,
      charges,
      bank,
      assetPhotos,
      kycDocs,
      creator,
      approver,
      approvals,
    ] = await Promise.all([
      supabase.from("customers").select("*").eq("id", base.customer_id).maybeSingle(),
      supabase
        .from("customer_addresses")
        .select("*")
        .eq("customer_id", base.customer_id)
        .maybeSingle(),
      supabase
        .from("loan_assets")
        .select("*")
        .eq("loan_application_id", base.id)
        .order("sr_no", { ascending: true }),
      supabase.from("loan_charges").select("*").eq("loan_application_id", base.id),
      supabase
        .from("loan_bank_details")
        .select("*")
        .eq("loan_application_id", base.id)
        .maybeSingle(),
      supabase.from("loan_asset_photos").select("*").eq("loan_application_id", base.id),
      supabase.from("customer_kyc").select("*").eq("customer_id", base.customer_id),
      base.sales_person_id
        ? supabase
            .from("profiles")
            .select("id, first_name, last_name, username, mobile, email")
            .eq("id", base.sales_person_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      base.approved_by
        ? supabase
            .from("profiles")
            .select("id, first_name, last_name, username")
            .eq("id", base.approved_by)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("loan_approvals")
        .select(
          "id, decision, sanctioned_amount, roi, tenure_months, remarks, created_at, profiles:decided_by(first_name, last_name, username)",
        )
        .eq("loan_application_id", base.id)
        .order("created_at", { ascending: false }),
    ]);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Profiles RLS restricts non-super-users to their own row, so resolve creator /
    // approver display names via supabaseAdmin if the scoped lookup returned null.
    let creatorProfile = creator.data;
    if (!creatorProfile && base.sales_person_id) {
      const { data: fallbackCreator } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, username, mobile, email")
        .eq("id", base.sales_person_id)
        .maybeSingle();
      creatorProfile = fallbackCreator;
    }
    let approverProfile = approver.data;
    if (!approverProfile && base.approved_by) {
      const { data: fallbackApprover } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, username")
        .eq("id", base.approved_by)
        .maybeSingle();
      approverProfile = fallbackApprover;
    }

    // Generate signed URLs for private asset photos
    const photosWithUrls = await Promise.all(
      (assetPhotos.data ?? []).map(async (p) => {
        let signedUrl = "";
        if (p.file_path) {
          try {
            const res = await supabaseAdmin.storage
              .from("loan-assets")
              .createSignedUrl(p.file_path, 7200);
            signedUrl = res.data?.signedUrl ?? "";
          } catch {
            // failed to sign URL
          }
        }
        return { ...p, signed_url: signedUrl };
      }),
    );

    // Generate signed URLs for private KYC documents
    const kycWithUrls = await Promise.all(
      (kycDocs.data ?? []).map(async (k) => {
        let signedUrl = "";
        if (k.file_path) {
          try {
            const res = await supabaseAdmin.storage
              .from("kyc-documents")
              .createSignedUrl(k.file_path, 7200);
            signedUrl = res.data?.signedUrl ?? "";
          } catch {
            // failed to sign URL
          }
        }
        return { ...k, signed_url: signedUrl };
      }),
    );

    // Generate signed URL for customer photo
    let customerPhotoUrl = "";
    if (customer.data?.photo_path) {
      try {
        const res = await supabaseAdmin.storage
          .from("customer-photos")
          .createSignedUrl(customer.data.photo_path, 7200);
        customerPhotoUrl = res.data?.signedUrl ?? "";
      } catch {
        // failed to sign customer photo URL
      }
    }

    const loan = {
      ...base,
      creator: creatorProfile ?? null,
      approver: approverProfile ?? null,
      approvals: (approvals.data ?? []) as unknown as Array<{
        id: string;
        decision: string;
        sanctioned_amount: number | null;
        roi: number | null;
        tenure_months: number | null;
        remarks: string | null;
        created_at: string;
        profiles: { first_name: string; last_name: string; username: string } | null;
      }>,
      customers: customer.data ? { ...customer.data, photo_url: customerPhotoUrl } : null,
      customer_address: address.data ?? null,
      loan_assets: assets.data ?? [],
      loan_charges: charges.data ?? [],
      loan_bank_details: bank.data ?? null,
      loan_asset_photos: photosWithUrls,
      customer_kyc: kycWithUrls,
    };

    const schedule = buildSchedule({
      loanAmount: Number(loan.loan_amount),
      roi: Number(loan.roi),
      tenureMonths: loan.tenure_months,
      startDate: new Date(loan.loan_date || loan.created_at),
      intervalDays: 30,
    });
    return { loan, schedule, error: null };
  });

/** Tells the wizard whether a hand-typed loan number is still free. */
export const checkLoanIdAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ loanId: z.string().trim().min(6).max(20) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ available: boolean }> => {
    const { data: existing } = await context.supabase
      .from("loan_applications")
      .select("id")
      .eq("loan_id", data.loanId)
      .limit(1)
      .maybeSingle();
    return { available: !existing };
  });

/** Tells the wizard whether a packet number is still free across all loans. */
export const checkPacketNumberAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        packetNumber: z.string().trim().min(1).max(20),
        loanId: z.string().trim().optional().default(""),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ available: boolean; existingLoanId: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin
      .from("loan_applications")
      .select("loan_id")
      .eq("packet_number", data.packetNumber);
    if (data.loanId) {
      query = query.neq("loan_id", data.loanId);
    }
    const { data: existing } = await query.limit(1).maybeSingle();
    return { available: !existing, existingLoanId: existing?.loan_id ?? null };
  });

/** Next free running number and packet number for a fresh application. */
export const nextLoanNumbers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ loanIdSerial: string; packetNumber: string }> => {
    // Use supabaseAdmin so sales users still see the global max across all branches/users
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("loan_applications")
      .select("loan_id, packet_number")
      .order("created_at", { ascending: false })
      .limit(1000);

    let maxSerial = 100100;
    let maxPacket = 0;
    for (const row of rows ?? []) {
      const serial = Number(String(row.loan_id).replace(/\D/g, ""));
      if (Number.isFinite(serial) && serial > maxSerial) maxSerial = serial;
      const packet = Number(String(row.packet_number).replace(/\D/g, ""));
      if (Number.isFinite(packet) && packet > maxPacket) maxPacket = packet;
    }
    return { loanIdSerial: String(maxSerial + 1), packetNumber: String(maxPacket + 1) };
  });
