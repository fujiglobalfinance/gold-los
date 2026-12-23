import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** One flat row per loan, holding every field the report builder can offer. */
export type ReportRow = Record<string, string | number | null>;

/**
 * Wide report dataset. Every column the builder offers is derived here so the
 * screen only has to pick which of them to show and export.
 */
export const getReportRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        status: z.string().trim().max(30).optional().default("all"),
        fromDate: z.string().trim().max(10).optional().default(""),
        toDate: z.string().trim().max(10).optional().default(""),
        limit: z.number().int().min(1).max(1000).optional().default(500),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<{ rows: ReportRow[]; error: string | null }> => {
    const { supabase, userId } = context;

    const { data: canAll } = await supabase.rpc("has_permission", {
      _code: "loan.view_all",
      _user_id: userId,
    });
    if (!canAll) {
      return { rows: [], error: "You do not have access to portfolio reports." };
    }

    let query = supabase
      .from("loan_applications")
      .select(
        `id, loan_id, packet_number, status, case_type, loan_amount, net_disbursement,
         total_charges, gold_rate_per_gram, roi, tenure_months, interest_frequency,
         disbursal_mode, total_gross_weight, total_stone_weight, total_net_weight,
         total_22c_weight, total_gold_value, created_at, submitted_at, approved_at,
         disbursed_at, maturity_date, remarks,
         customers(first_name, middle_name, last_name, father_name, mobile, date_of_birth,
           gender, occupation_type, purpose_of_loan,
           customer_addresses(line1, city, district, state, pincode),
           customer_kyc(document_type, document_number, verification_status)),
         loan_assets(item_name, other_ornament_name, carat, quantity, gross_weight, net_weight, weight_22c),
         loan_accounts(disbursement_date, maturity_date, closed_at, status)`,
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);

    if (data.status !== "all") {
      query = query.eq(
        "status",
        data.status as
          | "draft"
          | "submitted"
          | "under_review"
          | "approved"
          | "rejected"
          | "disbursed"
          | "active"
          | "closed"
          | "foreclosed",
      );
    }
    if (data.fromDate) query = query.gte("created_at", `${data.fromDate}T00:00:00Z`);
    if (data.toDate) query = query.lte("created_at", `${data.toDate}T23:59:59Z`);

    const { data: loans, error } = await query;
    if (error) return { rows: [], error: error.message };

    const rows: ReportRow[] = (loans ?? []).map((loan) => {
      const customer = loan.customers as {
        first_name: string;
        middle_name: string | null;
        last_name: string | null;
        father_name: string | null;
        mobile: string;
        date_of_birth: string | null;
        gender: string | null;
        occupation_type: string | null;
        purpose_of_loan: string | null;
        customer_addresses: {
          line1: string | null;
          city: string | null;
          district: string | null;
          state: string | null;
          pincode: string | null;
        }[];
        customer_kyc: {
          document_type: string;
          document_number: string | null;
          verification_status: string;
        }[];
      } | null;
      const address = customer?.customer_addresses?.[0] ?? null;
      const kyc = customer?.customer_kyc ?? [];
      const assets = (loan.loan_assets ?? []) as {
        item_name: string;
        other_ornament_name: string | null;
        carat: number;
        quantity: number;
        gross_weight: number;
        net_weight: number;
        weight_22c: number;
      }[];
      const account = (
        Array.isArray(loan.loan_accounts) ? loan.loan_accounts[0] : loan.loan_accounts
      ) as { disbursement_date: string | null; closed_at: string | null } | null;

      const interestForTenure =
        (Number(loan.loan_amount) * Number(loan.roi) * Number(loan.tenure_months)) / 1200;

      return {
        loan_id: loan.loan_id,
        packet_number: loan.packet_number,
        status: loan.status,
        case_type: loan.case_type,
        first_name: customer?.first_name ?? null,
        middle_name: customer?.middle_name ?? null,
        last_name: customer?.last_name ?? null,
        father_name: customer?.father_name ?? null,
        mobile: customer?.mobile ?? null,
        date_of_birth: customer?.date_of_birth ?? null,
        gender: customer?.gender ?? null,
        occupation_type: customer?.occupation_type ?? null,
        purpose_of_loan: customer?.purpose_of_loan ?? null,
        address_line: address?.line1 ?? null,
        city: address?.city ?? null,
        district: address?.district ?? null,
        state: address?.state ?? null,
        pincode: address?.pincode ?? null,
        kyc_documents: kyc.length
          ? kyc
              .map((k) => `${k.document_type}${k.document_number ? ` ${k.document_number}` : ""}`)
              .join("; ")
          : null,
        kyc_status: kyc.length ? kyc.map((k) => k.verification_status).join("; ") : null,
        rate_per_gram: Number(loan.gold_rate_per_gram),
        roi: Number(loan.roi),
        loan_amount: Number(loan.loan_amount),
        total_charges: Number(loan.total_charges),
        net_disbursement: Number(loan.net_disbursement),
        interest_for_tenure: Number(interestForTenure.toFixed(2)),
        tenure_months: loan.tenure_months,
        interest_frequency: loan.interest_frequency,
        disbursal_mode: loan.disbursal_mode,
        sanction_date: loan.approved_at ? loan.approved_at.slice(0, 10) : null,
        disbursement_date: account?.disbursement_date ?? loan.disbursed_at?.slice(0, 10) ?? null,
        maturity_date: loan.maturity_date,
        close_date: account?.closed_at ? account.closed_at.slice(0, 10) : null,
        created_date: loan.created_at.slice(0, 10),
        total_gross_weight: Number(loan.total_gross_weight),
        total_stone_weight: Number(loan.total_stone_weight),
        total_net_weight: Number(loan.total_net_weight),
        total_22c_weight: Number(loan.total_22c_weight),
        total_gold_value: Number(loan.total_gold_value),
        ornament_count: assets.length,
        ornament_details: assets.length
          ? assets
              .map(
                (a) =>
                  `${a.other_ornament_name || a.item_name} ${a.carat}C x${a.quantity} (${Number(
                    a.net_weight,
                  ).toFixed(2)} g net)`,
              )
              .join("; ")
          : null,
        remarks: loan.remarks ?? null,
      };
    });

    return { rows, error: null };
  });
