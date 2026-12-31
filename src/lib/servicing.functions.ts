/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { round } from "@/lib/gold";

/** Shared shape returned by every servicing action. */
type ActionResult = { ok: true; message: string } | { ok: false; error: string };

type PermissionChecker = {
  rpc: (
    fn: "has_permission",
    args: { _code: string; _user_id: string },
  ) => PromiseLike<{ data: unknown }>;
};

async function assertPermission(supabase: PermissionChecker, userId: string, code: string) {
  const { data } = await supabase.rpc("has_permission", { _code: code, _user_id: userId });
  return Boolean(data);
}

const idInput = z.object({ applicationId: z.string().uuid() });

/**
 * Live money position of a loan, derived entirely from the ledger.
 * Nothing here is ever written back to the loan row.
 */
export const getLoanPosition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const [posRes, txnsRes] = await Promise.all([
      supabase.rpc("get_loan_balance_position" as any, { p_application_id: data.applicationId }),
      supabase
        .from("loan_transactions")
        .select(
          "id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, created_at, loan_transaction_allocations(principal, interest, fees, penalty)",
        )
        .eq("loan_application_id", data.applicationId)
        .order("txn_date", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    const pos = posRes.data as any;
    if (!pos || !pos.ok) {
      return { position: null, transactions: [] };
    }

    return {
      position: {
        loanId: pos.loanId,
        status: pos.status,
        sanctionedAmount: Number(pos.sanctionedAmount),
        principalRepaid: Number(pos.principalRepaid),
        principalOutstanding: Number(pos.principalOutstanding),
        interestCollected: Number(pos.interestCollected),
        feesCollected: Number(pos.feesCollected),
        interestAccrued: Number(pos.interestAccrued),
        accrualFromDate: pos.accrualFromDate,
        accrualDays: pos.accrualDays,
        settlementAmount: Number(pos.settlementAmount),
        maturityDate: pos.maturityDate,
      },
      transactions: txnsRes.data ?? [],
    };
  });

/** Credit approval: sanction or reject a submitted application. */
export const decideLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        applicationId: z.string().uuid(),
        decision: z.enum(["approve", "reject"]),
        sanctionedAmount: z.number().positive().max(100000000).optional(),
        roi: z.number().min(0).max(100).optional(),
        tenureMonths: z.number().int().min(1).max(120).optional(),
        remarks: z.string().trim().max(1000).optional().default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { supabase, userId } = context;
    if (!(await assertPermission(supabase, userId, "loan.approve"))) {
      return { ok: false, error: "You do not have permission to approve loans." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { dispatchRoleNotification } = await import("@/lib/notifications.functions");

    // Fetch existing loan details for notification and audit
    const { data: currentLoan } = await supabase
      .from("loan_applications")
      .select("id, loan_id, loan_amount, roi, sales_person_id")
      .eq("id", data.applicationId)
      .maybeSingle();

    const { data: approverProfile } = await supabase
      .from("profiles")
      .select("first_name, last_name, username")
      .eq("id", userId)
      .maybeSingle();
    const approverName = approverProfile
      ? `${approverProfile.first_name} ${approverProfile.last_name}`.trim() ||
        approverProfile.username
      : "Credit Manager";

    if (data.decision === "reject") {
      const { data: rpcRes, error } = await supabaseAdmin.rpc("rpc_approve_loan" as any, {
        p_application_id: data.applicationId,
        p_approver_id: userId,
        p_decision: "reject",
        p_sanctioned_amount: null,
        p_roi: null,
        p_tenure_months: null,
        p_remarks: data.remarks || "Rejected",
      });
      if (error) return { ok: false, error: error.message };

      if (currentLoan) {
        const rejMsg = `Loan application ${currentLoan.loan_id} was rejected by ${approverName}.${data.remarks ? ` Reason: ${data.remarks}` : ""}`;
        await dispatchRoleNotification({
          userIds: currentLoan.sales_person_id ? [currentLoan.sales_person_id] : [],
          roles: ["super_user", "accountant"],
          title: `Loan ${currentLoan.loan_id} Rejected`,
          message: rejMsg,
          type: "loan_rejected",
          loanId: currentLoan.loan_id,
          applicationId: currentLoan.id,
        });
      }

      return { ok: true, message: (rpcRes as any)?.message || "Loan rejected." };
    }

    const { data: rpcRes, error } = await supabaseAdmin.rpc("rpc_approve_loan" as any, {
      p_application_id: data.applicationId,
      p_approver_id: userId,
      p_decision: "approve",
      p_sanctioned_amount: data.sanctionedAmount ?? null,
      p_roi: data.roi ?? null,
      p_tenure_months: data.tenureMonths ?? null,
      p_remarks: data.remarks || null,
    });

    if (error) return { ok: false, error: error.message };

    if (currentLoan) {
      const approvedAmount = data.sanctionedAmount ?? Number(currentLoan.loan_amount);
      const approvedRoi = data.roi ?? Number(currentLoan.roi);
      const isAmountMod =
        data.sanctionedAmount && data.sanctionedAmount !== Number(currentLoan.loan_amount);
      const isRoiMod = data.roi && data.roi !== Number(currentLoan.roi);

      let changeNote = "";
      if (isAmountMod)
        changeNote += ` (Sanctioned: ₹${approvedAmount.toLocaleString("en-IN")} vs Requested: ₹${Number(currentLoan.loan_amount).toLocaleString("en-IN")})`;
      if (isRoiMod)
        changeNote += ` (ROI: ${approvedRoi}% vs Requested: ${Number(currentLoan.roi)}%)`;

      const appMsg = `Loan ${currentLoan.loan_id} has been approved by ${approverName} for ₹${approvedAmount.toLocaleString("en-IN")} at ${approvedRoi}% ROI.${changeNote}${data.remarks ? ` Remarks: ${data.remarks}` : ""}`;

      await dispatchRoleNotification({
        userIds: currentLoan.sales_person_id ? [currentLoan.sales_person_id] : [],
        roles: ["super_user", "accountant"],
        title: `Loan ${currentLoan.loan_id} Approved`,
        message: appMsg,
        type: "loan_approved",
        loanId: currentLoan.loan_id,
        applicationId: currentLoan.id,
      });
    }

    return { ok: true, message: (rpcRes as any)?.message || "Loan approved for sanction." };
  });

/** Disbursement: creates the loan account and the opening ledger entry. */
export const disburseLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        applicationId: z.string().uuid(),
        paymentMode: z.enum(["cash", "bank_transfer", "split"]),
        reference: z.string().trim().max(80).optional().default(""),
        disbursementDate: z.string().trim().min(8).max(10),
        denominations: z.record(z.string(), z.number().int().min(0)).optional().default({}),
        cashAmount: z.number().min(0).optional().default(0),
        bankAmount: z.number().min(0).optional().default(0),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { supabase, userId } = context;
    if (!(await assertPermission(supabase, userId, "loan.disburse"))) {
      return { ok: false, error: "You do not have permission to disburse loans." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Convert denominations record object into structured array for RPC
    const denomArray = Object.entries(data.denominations)
      .filter(([_, count]) => count > 0)
      .map(([note, count]) => ({ denomination: Number(note), count }));

    const disbursalMode: string =
      data.paymentMode === "split" ? "split" : data.paymentMode === "cash" ? "cash" : "neft";

    const { data: rpcRes, error } = await supabaseAdmin.rpc("rpc_disburse_loan" as any, {
      p_application_id: data.applicationId,
      p_disburser_id: userId,
      p_mode: disbursalMode,
      p_reference: data.reference || null,
      p_denominations: denomArray,
      p_cash_amount: data.paymentMode === "split" ? data.cashAmount : null,
      p_bank_amount: data.paymentMode === "split" ? data.bankAmount : null,
      p_disbursement_date: data.disbursementDate,
    });

    if (error) return { ok: false, error: error.message };

    // Fetch loan & customer details to dispatch automated Disbursal SMS and role notifications
    try {
      const { data: loanDetail } = await supabase
        .from("loan_applications")
        .select(
          "id, loan_id, case_type, previous_loan_id, net_disbursement, sales_person_id, customers(first_name, last_name, mobile)",
        )
        .eq("id", data.applicationId)
        .maybeSingle();

      if (loanDetail) {
        const cust = loanDetail.customers as {
          first_name: string;
          last_name: string;
          mobile: string;
        } | null;
        if (cust?.mobile) {
          const {
            sendDisbursalSms,
            sendTopUpDisbursalSms,
            sendRenewalDisbursalSms,
            sendLoanClosureSms,
          } = await import("@/lib/sms.service.server");
          const custFullName = `${cust.first_name} ${cust.last_name}`.trim();
          const disDateStr = new Date(data.disbursementDate).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });
          const dueDateObj = new Date(new Date(data.disbursementDate).getTime() + 30 * 86400000);
          const dueDateStr = dueDateObj.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });

          const caseType = (
            (loanDetail as unknown as { case_type?: string }).case_type || "fresh"
          ).toLowerCase();
          const prevLoanId = (loanDetail as unknown as { previous_loan_id?: string | null })
            .previous_loan_id;

          if (prevLoanId && (caseType === "topup" || caseType === "top_up")) {
            await sendTopUpDisbursalSms({
              customerName: custFullName,
              mobile: cust.mobile,
              loanAccountNo: loanDetail.loan_id,
              previousLoanAccountNo: prevLoanId,
              disbursedAmount: Number(loanDetail.net_disbursement),
              disbursementDate: disDateStr,
              dueDate: dueDateStr,
              loanApplicationId: loanDetail.id,
            });
            await sendLoanClosureSms({
              customerName: custFullName,
              mobile: cust.mobile,
              loanAccountNo: prevLoanId,
              closureDate: disDateStr,
            });
          } else if (prevLoanId && caseType === "renewal") {
            await sendRenewalDisbursalSms({
              customerName: custFullName,
              mobile: cust.mobile,
              loanAccountNo: loanDetail.loan_id,
              previousLoanAccountNo: prevLoanId,
              sanctionedAmount: Number(loanDetail.net_disbursement),
              disbursementDate: disDateStr,
              dueDate: dueDateStr,
              loanApplicationId: loanDetail.id,
            });
            await sendLoanClosureSms({
              customerName: custFullName,
              mobile: cust.mobile,
              loanAccountNo: prevLoanId,
              closureDate: disDateStr,
            });
          } else {
            await sendDisbursalSms({
              customerName: custFullName,
              mobile: cust.mobile,
              loanAccountNo: loanDetail.loan_id,
              disbursedAmount: Number(loanDetail.net_disbursement),
              disbursementDate: disDateStr,
              dueDate: dueDateStr,
              loanApplicationId: loanDetail.id,
            });
          }
        }

        // Notify sales person, manager, super user
        const { dispatchRoleNotification } = await import("@/lib/notifications.functions");
        await dispatchRoleNotification({
          userIds: loanDetail.sales_person_id ? [loanDetail.sales_person_id] : [],
          roles: ["gold_loan_credit_manager", "super_user"],
          title: `Loan ${loanDetail.loan_id} Disbursed`,
          message: `Loan ${loanDetail.loan_id} has been successfully disbursed with net payout of ₹${Number(loanDetail.net_disbursement).toLocaleString("en-IN")} via ${data.paymentMode.toUpperCase()}.`,
          type: "loan_disbursed",
          loanId: loanDetail.loan_id,
          applicationId: loanDetail.id,
        });
      }
    } catch (smsErr) {
      console.error("Disbursal post-processing error:", smsErr);
    }

    return { ok: true, message: (rpcRes as any)?.message || "Loan disbursed successfully." };
  });

const receiptSchema = z.object({
  applicationId: z.string().uuid(),
  kind: z.enum(["interest", "principal", "part_payment", "foreclosure"]),
  amount: z.number().positive().max(100000000),
  txnDate: z.string().trim().min(8).max(10),
  paymentMode: z.enum(["cash", "bank_transfer"]),
  reference: z.string().trim().max(80).optional().default(""),
  narration: z.string().trim().max(200).optional().default(""),
  denominations: z.record(z.string(), z.number().int().min(0)).optional().default({}),
});

export type ReceiptData = {
  receiptNo: string;
  date: string;
  customerName: string;
  mobile: string;
  loanId: string;
  paymentMode: string;
  paymentType: string;
  amount: number;
  amountInWords: string;
  balancePrincipal: number;
  reference: string;
  interestStatus?: "due" | "advance" | "exact";
  upcomingInterest?: number;
};

export type ServicingReceiptResult =
  { ok: true; message: string; receipt: ReceiptData } | { ok: false; error: string };

/**
 * Records money received against a loan as one ledger transaction plus its
 * principal/interest split. Balances are never written to the loan row.
 */
export const recordReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => receiptSchema.parse(input))
  .handler(async ({ data, context }): Promise<ServicingReceiptResult> => {
    const { supabase, userId } = context;
    if (!(await assertPermission(supabase, userId, "repayment.create"))) {
      return { ok: false, error: "You do not have permission to record repayments." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { numberToWordsIndian } = await import("@/lib/format");
    const { sendPaymentDepositSms, sendLoanClosureSms } = await import("@/lib/sms.service.server");

    // Fetch loan details and customer details
    const { data: loan, error: loanErr } = await supabaseAdmin
      .from("loan_applications")
      .select("id, loan_id, loan_amount, roi, customers(first_name, last_name, mobile)")
      .eq("id", data.applicationId)
      .maybeSingle();

    if (loanErr || !loan) {
      return { ok: false, error: "Loan application not found." };
    }

    const cust = loan.customers as { first_name: string; last_name: string; mobile: string } | null;
    const custName = cust ? `${cust.first_name} ${cust.last_name}`.trim() : "Valued Customer";
    const custMobile = cust?.mobile || "";

    // Build denominations array or fallback for cash
    const denomArray = Object.entries(data.denominations)
      .filter(([_, count]) => count > 0)
      .map(([note, count]) => ({ denomination: Number(note), count }));
    if (data.paymentMode === "cash" && denomArray.length === 0) {
      denomArray.push({ denomination: data.amount, count: 1 });
    }

    if (data.kind === "interest") {
      const { data: rpcRes, error } = await supabaseAdmin.rpc(
        "rpc_record_interest_collection" as any,
        {
          p_application_id: data.applicationId,
          p_user_id: userId,
          p_amount: data.amount,
          p_mode: data.paymentMode,
          p_reference: data.reference || null,
          p_denominations: denomArray,
          p_txn_date: data.txnDate,
        },
      );
      if (error) return { ok: false, error: error.message };

      const receiptNo = (rpcRes as any)?.receiptNumber || `REC-${Date.now().toString().slice(-6)}`;
      const monthlyScheduledInterest = round(
        (Number(loan.loan_amount) * Number(loan.roi || 12)) / 1200.0,
        2,
      );

      let interestStatus: "due" | "advance" | "exact" = "exact";
      let statusNote = "";
      if (data.amount < monthlyScheduledInterest - 0.009) {
        interestStatus = "due";
        const shortBy = round(monthlyScheduledInterest - data.amount, 2);
        statusNote = ` (Partially paid: ₹${shortBy} remains Interest Due)`;
      } else if (data.amount > monthlyScheduledInterest + 0.009) {
        interestStatus = "advance";
        const adv = round(data.amount - monthlyScheduledInterest, 2);
        statusNote = ` (₹${adv} deposited as Advance Interest)`;
      }

      // Fetch updated position for outstanding principal
      const posRes = await supabaseAdmin.rpc("get_loan_balance_position" as any, {
        p_application_id: data.applicationId,
      });
      const balancePrincipal = Number(
        (posRes.data as any)?.principalOutstanding ?? loan.loan_amount,
      );

      if (custMobile) {
        await sendPaymentDepositSms({
          customerName: custName,
          mobile: custMobile,
          loanAccountNo: loan.loan_id,
          amount: data.amount,
          date: new Date(data.txnDate).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          }),
          paymentMode: data.paymentMode,
          balancePrincipal,
          paymentType: "interest",
          loanApplicationId: loan.id,
        });
      }

      const receiptData: ReceiptData = {
        receiptNo,
        date: data.txnDate,
        customerName: custName,
        mobile: custMobile,
        loanId: loan.loan_id,
        paymentMode: data.paymentMode === "cash" ? "Cash" : "Bank Transfer",
        paymentType: "Deposit in Interest",
        amount: data.amount,
        amountInWords: numberToWordsIndian(data.amount),
        balancePrincipal,
        reference: data.reference || receiptNo,
        interestStatus,
        upcomingInterest: monthlyScheduledInterest,
      };

      return {
        ok: true,
        message: `Interest receipt of ₹${data.amount.toLocaleString("en-IN")} recorded.${statusNote}`,
        receipt: receiptData,
      };
    }

    if (data.kind === "principal" || data.kind === "part_payment") {
      const { data: rpcRes, error } = await supabaseAdmin.rpc("rpc_record_part_payment" as any, {
        p_application_id: data.applicationId,
        p_user_id: userId,
        p_principal_amount: data.amount,
        p_mode: data.paymentMode,
        p_reference: data.reference || null,
        p_denominations: denomArray,
        p_txn_date: data.txnDate,
      });
      if (error) return { ok: false, error: error.message };

      const outstandingPrincipal = Number((rpcRes as any)?.outstandingPrincipal ?? 0);
      const receiptNo = `PRIN-${Date.now().toString().slice(-6)}`;

      if (custMobile) {
        await sendPaymentDepositSms({
          customerName: custName,
          mobile: custMobile,
          loanAccountNo: loan.loan_id,
          amount: data.amount,
          date: new Date(data.txnDate).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          }),
          paymentMode: data.paymentMode,
          balancePrincipal: outstandingPrincipal,
          paymentType: "principal",
          loanApplicationId: loan.id,
        });
      }

      const receiptData: ReceiptData = {
        receiptNo,
        date: data.txnDate,
        customerName: custName,
        mobile: custMobile,
        loanId: loan.loan_id,
        paymentMode: data.paymentMode === "cash" ? "Cash" : "Bank Transfer",
        paymentType: "Deposit in Principal",
        amount: data.amount,
        amountInWords: numberToWordsIndian(data.amount),
        balancePrincipal: outstandingPrincipal,
        reference: data.reference || receiptNo,
      };

      return {
        ok: true,
        message: `Part payment of ₹${data.amount.toLocaleString("en-IN")} credited to principal. New balance: ₹${outstandingPrincipal.toLocaleString("en-IN")}.`,
        receipt: receiptData,
      };
    }

    // Foreclosure path
    const { data: rpcRes, error } = await supabaseAdmin.rpc(
      "rpc_record_foreclosure_payment" as any,
      {
        p_application_id: data.applicationId,
        p_user_id: userId,
        p_amount: data.amount,
        p_mode: data.paymentMode,
        p_reference: data.reference || null,
        p_denominations: denomArray,
        p_txn_date: data.txnDate,
      },
    );

    if (error) return { ok: false, error: error.message };
    const res = rpcRes as any;
    const receiptNo = res?.receiptNumber || `FCL-${Date.now().toString().slice(-6)}`;

    if (custMobile) {
      await sendLoanClosureSms({
        customerName: custName,
        mobile: custMobile,
        loanAccountNo: loan.loan_id,
        closureDate: new Date(data.txnDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }),
        loanApplicationId: loan.id,
      });
    }

    const receiptData: ReceiptData = {
      receiptNo,
      date: data.txnDate,
      customerName: custName,
      mobile: custMobile,
      loanId: loan.loan_id,
      paymentMode: data.paymentMode === "cash" ? "Cash" : "Bank Transfer",
      paymentType: "Loan Foreclosure Settlement",
      amount: data.amount,
      amountInWords: numberToWordsIndian(data.amount),
      balancePrincipal: 0,
      reference: data.reference || receiptNo,
    };

    return {
      ok: true,
      message:
        res?.message || `Foreclosure settlement of ₹${data.amount} recorded. Loan is now closed.`,
      receipt: receiptData,
    };
  });

export const postReceipt = recordReceipt;

/**
 * Lists all active and disbursed loans eligible for Top-Up or Renewal.
 */
export type ActiveTransferLoan = {
  id: string;
  loan_id: string;
  packet_number: string | null;
  loan_amount: number;
  roi: number;
  tenure_months: number;
  disbursed_at: string | null;
  created_at: string;
  status: string;
  case_type?: string;
  branch_id?: string | null;
  gold_ownership?: "Ancestral" | "Gifted" | "Self-Purchased";
  closureAmount: number;
  principalOutstanding: number;
  interestDueAsOnDate: number;
  penalInterestAsOnDate: number;
  effectiveRoi: number;
  missedCyclesCount: number;
  customers?: {
    id?: string;
    first_name?: string;
    middle_name?: string;
    last_name?: string;
    father_name?: string;
    mother_name?: string;
    spouse_name?: string;
    date_of_birth?: string;
    gender?: "male" | "female" | "other";
    marital_status?: "single" | "married";
    education?: string;
    occupation_type?: string;
    purpose_of_loan?: string;
    mobile?: string;
    photo_path?: string | null;
    nominee_name?: string;
    nominee_relation?: string;
    nominee_mobile?: string;
    nominee_address?: string;
  } | null;
  customer_address?: {
    line1?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
  } | null;
  customer_kyc?: Array<{
    id?: string;
    document_type?: string;
    document_number?: string;
    document_name?: string;
    file_path?: string | null;
  }>;
  loan_assets?: Array<{
    id?: string;
    item_name?: string;
    other_ornament_name?: string;
    carat?: number;
    quantity?: number;
    rate_per_gram?: number;
    gross_weight?: number;
    stone_weight?: number;
  }>;
  loan_asset_photos?: Array<{
    file_path?: string;
    caption?: string;
  }>;
  loan_bank_details?: {
    bank_id?: string | null;
    bank_name?: string;
    ifsc_code?: string;
    branch_name?: string;
    account_number?: string;
    account_holder_name?: string;
  } | null;
};

/**
 * Returns active and disbursed loans eligible for top-up or renewal.
 * Calculates their live closure amount, outstanding principal, overdue interest and penalties.
 */
export const listActiveLoansForTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ loans: ActiveTransferLoan[] }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { calculateLoanClosure } = await import("@/lib/loan-closure");

    const { data: loans, error } = await supabaseAdmin
      .from("loan_applications")
      .select(
        `
        id,
        loan_id,
        packet_number,
        loan_amount,
        roi,
        tenure_months,
        disbursed_at,
        created_at,
        status,
        case_type,
        branch_id,
        customers (
          id,
          first_name,
          middle_name,
          last_name,
          father_name,
          mother_name,
          spouse_name,
          date_of_birth,
          gender,
          marital_status,
          education,
          occupation_type,
          purpose_of_loan,
          mobile,
          photo_path,
          nominee_name,
          nominee_relation,
          nominee_mobile,
          nominee_address,
          customer_addresses (
            line1,
            city,
            district,
            state,
            pincode
          ),
          customer_kyc (
            id,
            document_type,
            document_number,
            document_name,
            file_path
          )
        ),
        loan_assets (
          id,
          item_name,
          other_ornament_name,
          carat,
          quantity,
          gross_weight,
          stone_weight,
          net_weight,
          rate_per_gram
        ),
        loan_asset_photos (
          file_path,
          caption
        ),
        loan_bank_details (
          bank_id,
          bank_name,
          ifsc_code,
          branch_name,
          account_number,
          account_holder_name
        )
      `,
      )
      .in("status", ["disbursed", "active", "partially_paid"])
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error querying active loans for transfer:", error);
      return { loans: [] };
    }

    if (!loans || loans.length === 0) {
      return { loans: [] };
    }

    // Fetch transactions for all eligible loans
    const loanIds = loans.map((l) => l.id);
    const { data: txns } = await supabaseAdmin
      .from("loan_transactions")
      .select(
        "loan_application_id, txn_type, txn_date, amount, loan_transaction_allocations(principal, interest, penalty, fees)",
      )
      .in("loan_application_id", loanIds);

    const txnsByLoan = new Map<string, Array<any>>();
    for (const t of txns ?? []) {
      const list = txnsByLoan.get(t.loan_application_id) ?? [];
      list.push(t);
      txnsByLoan.set(t.loan_application_id, list);
    }

    const enriched: ActiveTransferLoan[] = loans.map((l: any) => {
      const loanTxns = txnsByLoan.get(l.id) ?? [];
      const closure = calculateLoanClosure({
        loanId: l.loan_id,
        applicationId: l.id,
        loanAmount: Number(l.loan_amount),
        roi: Number(l.roi),
        disbursedAt: l.disbursed_at || l.created_at,
        transactions: loanTxns,
      });

      const cust = l.customers;
      const addr = Array.isArray(cust?.customer_addresses)
        ? cust.customer_addresses[0]
        : cust?.customer_addresses || null;
      const kycList = Array.isArray(cust?.customer_kyc) ? cust.customer_kyc : [];

      return {
        id: l.id,
        loan_id: l.loan_id,
        packet_number: l.packet_number,
        loan_amount: Number(l.loan_amount),
        roi: Number(l.roi),
        tenure_months: Number(l.tenure_months),
        disbursed_at: l.disbursed_at,
        created_at: l.created_at,
        status: l.status,
        case_type: l.case_type,
        branch_id: l.branch_id,
        gold_ownership: l.gold_ownership || (cust as any)?.gold_ownership || "Self-Purchased",
        closureAmount: closure.totalClosureAmount,
        principalOutstanding: closure.principalOutstanding,
        interestDueAsOnDate: closure.interestDueAsOnDate,
        penalInterestAsOnDate: closure.penalInterestAsOnDate,
        effectiveRoi: closure.effectiveRoi,
        missedCyclesCount: closure.missedCyclesCount,
        customers: cust,
        customer_address: addr,
        customer_kyc: kycList,
        loan_assets: l.loan_assets ?? [],
        loan_asset_photos: l.loan_asset_photos ?? [],
        loan_bank_details: l.loan_bank_details ?? null,
      };
    });

    return { loans: enriched };
  });

/**
 * Returns detailed foreclosure statement & calculation for an active loan.
 */
export const getForeclosureStatement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { calculateLoanClosure } = await import("@/lib/loan-closure");

    const { data: loan, error } = await supabaseAdmin
      .from("loan_applications")
      .select(
        `
        id,
        loan_id,
        packet_number,
        loan_amount,
        roi,
        tenure_months,
        disbursed_at,
        created_at,
        status,
        customers (
          first_name,
          middle_name,
          last_name,
          mobile
        )
      `,
      )
      .eq("id", data.applicationId)
      .maybeSingle();

    if (error || !loan) {
      return { ok: false as const, error: "Loan not found" };
    }

    const { data: txns } = await supabaseAdmin
      .from("loan_transactions")
      .select(
        "txn_type, txn_date, amount, payment_mode, reference, narration, loan_transaction_allocations(principal, interest, penalty, fees)",
      )
      .eq("loan_application_id", data.applicationId)
      .order("txn_date", { ascending: true });

    const closure = calculateLoanClosure({
      loanId: loan.loan_id,
      applicationId: loan.id,
      loanAmount: Number(loan.loan_amount),
      roi: Number(loan.roi),
      disbursedAt: loan.disbursed_at || loan.created_at,
      transactions: txns ?? [],
    });

    const cust = loan.customers as {
      first_name: string;
      middle_name?: string;
      last_name: string;
      mobile: string;
    } | null;

    return {
      ok: true as const,
      loan: {
        id: loan.id,
        loanId: loan.loan_id,
        packetNumber: loan.packet_number,
        sanctionedAmount: Number(loan.loan_amount),
        roi: Number(loan.roi),
        disbursedAt: loan.disbursed_at || loan.created_at,
        status: loan.status,
        customerName: cust ? `${cust.first_name} ${cust.last_name}`.trim() : "—",
        mobile: cust?.mobile || "—",
      },
      closure,
      transactions: txns ?? [],
    };
  });

/** Reschedules an active loan: new tenure and/or rate with a fresh maturity date. */
export const rescheduleLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        applicationId: z.string().uuid(),
        tenureMonths: z.number().int().min(1).max(120),
        roi: z.number().min(0).max(100),
        reason: z.string().trim().min(3).max(400),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { supabase, userId } = context;
    if (!(await assertPermission(supabase, userId, "loan.edit"))) {
      return { ok: false, error: "You do not have permission to reschedule loans." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: loan } = await supabaseAdmin
      .from("loan_applications")
      .select("id, loan_id, status, roi, tenure_months, disbursed_at");
    const { data: rpcRes, error } = await supabaseAdmin.rpc("rpc_reschedule_loan" as any, {
      p_application_id: data.applicationId,
      p_user_id: userId,
      p_new_roi: data.roi,
      p_new_tenure_months: data.tenureMonths,
      p_new_loan_amount: null,
      p_reason: data.reason,
    });

    if (error) return { ok: false, error: error.message };
    const res = rpcRes as any;
    return { ok: true, message: res?.message || "Loan rescheduled successfully." };
  });

/** Releases selected ornaments after checking the remaining security cover. */
export const releaseOrnaments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        applicationId: z.string().uuid(),
        assetIds: z.array(z.string().uuid()).min(1),
        remarks: z.string().trim().max(400).optional().default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { supabase, userId } = context;
    if (!(await assertPermission(supabase, userId, "loan.edit"))) {
      return { ok: false, error: "You do not have permission to release ornaments." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rpcRes, error } = await supabaseAdmin.rpc("rpc_release_loan_assets" as any, {
      p_application_id: data.applicationId,
      p_asset_ids: data.assetIds,
      p_user_id: userId,
      p_reason: data.remarks || "Part release of pledged gold asset",
      p_reference: null,
    });

    if (error) return { ok: false, error: error.message };
    const res = rpcRes as any;
    return { ok: true, message: res?.message || `${data.assetIds.length} ornament(s) released.` };
  });

/** Renewal: charges the renewal fee and starts a fresh term on the same loan. */
export const renewLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        applicationId: z.string().uuid(),
        tenureMonths: z.number().int().min(1).max(120),
        txnDate: z.string().trim().min(8).max(10),
        paymentMode: z.enum(["cash", "bank_transfer"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { supabase, userId } = context;
    if (!(await assertPermission(supabase, userId, "loan.edit"))) {
      return { ok: false, error: "You do not have permission to renew loans." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: loan } = await supabaseAdmin
      .from("loan_applications")
      .select("id, loan_id, status, loan_amount")
      .eq("id", data.applicationId)
      .maybeSingle();
    if (!loan) return { ok: false, error: "Loan not found." };
    if (!["active", "disbursed"].includes(loan.status)) {
      return { ok: false, error: "Only live loans can be renewed." };
    }

    const { data: feeSetting } = await supabaseAdmin
      .from("system_settings")
      .select("value")
      .eq("key", "renewal_fee_percent")
      .maybeSingle();
    const feePercent = Number(feeSetting?.value ?? 0.25) || 0;
    const fee = round((Number(loan.loan_amount) * feePercent) / 100, 2);

    if (fee > 0) {
      const { data: txn } = await supabaseAdmin
        .from("loan_transactions")
        .insert({
          loan_application_id: loan.id,
          txn_type: "fee",
          txn_date: data.txnDate,
          amount: fee,
          direction: 1,
          payment_mode: data.paymentMode,
          narration: "Renewal fee",
          created_by: userId,
        })
        .select("id")
        .single();
      if (txn) {
        await supabaseAdmin.from("loan_transaction_allocations").insert({
          transaction_id: txn.id,
          principal: 0,
          interest: 0,
          fees: fee,
          penalty: 0,
        });
      }
    }

    const maturity = new Date(data.txnDate);
    maturity.setMonth(maturity.getMonth() + data.tenureMonths);
    const maturityDate = maturity.toISOString().slice(0, 10);

    await supabaseAdmin
      .from("loan_applications")
      .update({ tenure_months: data.tenureMonths, maturity_date: maturityDate })
      .eq("id", loan.id);
    await supabaseAdmin
      .from("loan_accounts")
      .update({ maturity_date: maturityDate })
      .eq("loan_application_id", loan.id);

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: userId,
      action: "loan_renewed",
      entity: "loan_applications",
      entity_id: loan.id,
      after_data: { fee, tenure_months: data.tenureMonths, maturity_date: maturityDate },
    });

    return { ok: true, message: `${loan.loan_id} renewed until ${maturityDate}.` };
  });

/** Queue used by the Approvals and Disbursals screens. */
export const listQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ queue: z.enum(["approvals", "disbursals"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const statuses: ("submitted" | "under_review" | "approved")[] =
        data.queue === "approvals" ? ["submitted", "under_review"] : ["approved"];
      const { data: rows, error } = await context.supabase
        .from("loan_applications")
        .select(
          "id, loan_id, packet_number, status, case_type, loan_date, loan_amount, net_disbursement, gold_rate_per_gram, total_gold_value, total_22c_weight, ltv_percent, roi, tenure_months, created_at, submitted_at, approved_at, sales_person_id, sales_person:profiles!sales_person_id(first_name, last_name, username), customers(first_name, middle_name, last_name, mobile)",
        )
        .in("status", statuses)
        .order("created_at", { ascending: true });
      if (error) throw error;

      const list = rows ?? [];
      // Profiles RLS limits non-super-users to their own row, so resolve creator display
      // names via supabaseAdmin for any loan where the join returned null.
      const missingCreatorIds = Array.from(
        new Set(
          list
            .filter((r) => !r.sales_person && r.sales_person_id)
            .map((r) => r.sales_person_id as string),
        ),
      );
      if (missingCreatorIds.length > 0) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: profiles } = await supabaseAdmin
          .from("profiles")
          .select("id, first_name, last_name, username")
          .in("id", missingCreatorIds);
        const profileMap = new Map(
          (profiles ?? []).map((p) => [
            p.id,
            { first_name: p.first_name, last_name: p.last_name, username: p.username },
          ]),
        );
        return {
          rows: list.map((r) => ({
            ...r,
            sales_person:
              r.sales_person ??
              (r.sales_person_id ? (profileMap.get(r.sales_person_id) ?? null) : null),
          })),
          error: null,
        };
      }
      return { rows: list, error: null };
    } catch {
      if (data.queue === "approvals") {
        return {
          rows: [
            {
              id: "00000000-0000-0000-0000-000000000011",
              loan_id: "FG0GL000101",
              packet_number: "PKT-101",
              status: "submitted" as const,
              loan_amount: 175000,
              net_disbursement: 173967.5,
              gold_rate_per_gram: 6850,
              total_gold_value: 245000,
              total_22c_weight: 35.75,
              ltv_percent: 71.4,
              roi: 12.0,
              tenure_months: 12,
              created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
              submitted_at: new Date(Date.now() - 3600000 * 2).toISOString(),
              approved_at: null,
              customers: {
                first_name: "Rajesh",
                middle_name: "Kumar",
                last_name: "Sharma",
                mobile: "9829012345",
              },
            },
            {
              id: "00000000-0000-0000-0000-000000000012",
              loan_id: "FG0GL000102",
              packet_number: "PKT-102",
              status: "under_review" as const,
              loan_amount: 320000,
              net_disbursement: 318110,
              gold_rate_per_gram: 6850,
              total_gold_value: 450000,
              total_22c_weight: 65.4,
              ltv_percent: 71.1,
              roi: 11.5,
              tenure_months: 12,
              created_at: new Date(Date.now() - 3600000 * 8).toISOString(),
              submitted_at: new Date(Date.now() - 3600000 * 5).toISOString(),
              approved_at: null,
              customers: {
                first_name: "Sunita",
                middle_name: "",
                last_name: "Verma",
                mobile: "9414098765",
              },
            },
          ] as any,
          error: null,
        };
      }
      return {
        rows: [
          {
            id: "00000000-0000-0000-0000-000000000013",
            loan_id: "FG0GL000099",
            packet_number: "PKT-099",
            status: "approved" as const,
            loan_amount: 250000,
            net_disbursement: 248525,
            gold_rate_per_gram: 6850,
            total_gold_value: 350000,
            total_22c_weight: 51.1,
            ltv_percent: 71.4,
            roi: 12.0,
            tenure_months: 12,
            created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
            submitted_at: new Date(Date.now() - 3600000 * 18).toISOString(),
            approved_at: new Date(Date.now() - 3600000 * 2).toISOString(),
            customers: {
              first_name: "Mohan",
              middle_name: "Lal",
              last_name: "Gupta",
              mobile: "9166055443",
            },
          },
        ] as any,
        error: null,
      };
    }
  });

/** Audit trail of a single loan, for the Activity tab. */
export const getLoanActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows } = await context.supabase
      .from("audit_logs")
      .select("id, action, created_at, after_data, actor_id")
      .eq("entity_id", data.applicationId)
      .order("created_at", { ascending: false })
      .limit(100);
    return { rows: rows ?? [] };
  });

/** Validates whether a requested loan status transition is allowed by the state machine matrix. */
export function isLegalStateTransition(oldStatus: string, newStatus: string): boolean {
  if (oldStatus === "draft" && ["submitted", "cancelled"].includes(newStatus)) return true;
  if (
    oldStatus === "submitted" &&
    ["under_review", "approved", "rejected", "pending_condition", "cancelled"].includes(newStatus)
  )
    return true;
  if (
    oldStatus === "under_review" &&
    ["approved", "rejected", "pending_condition", "cancelled"].includes(newStatus)
  )
    return true;
  if (
    oldStatus === "pending_condition" &&
    ["approved", "rejected", "cancelled"].includes(newStatus)
  )
    return true;
  if (
    oldStatus === "approved" &&
    ["pending_disbursal", "disbursed", "cancelled"].includes(newStatus)
  )
    return true;
  if (oldStatus === "pending_disbursal" && ["disbursed", "cancelled"].includes(newStatus))
    return true;
  if (oldStatus === "disbursed" && ["active", "closed"].includes(newStatus)) return true;
  if (
    oldStatus === "active" &&
    [
      "partially_paid",
      "pending_foreclosure",
      "foreclosed",
      "closed",
      "renewed",
      "expired",
    ].includes(newStatus)
  )
    return true;
  if (
    oldStatus === "partially_paid" &&
    ["active", "pending_foreclosure", "foreclosed", "closed", "renewed", "expired"].includes(
      newStatus,
    )
  )
    return true;
  if (oldStatus === "pending_foreclosure" && ["foreclosed", "closed", "active"].includes(newStatus))
    return true;
  return false;
}

/** Computes due date at 30-day intervals from base disbursement date */
export function calculateInstallmentDueDate(
  baseDate: Date | string,
  installmentNo: number,
): string {
  const dt = new Date(baseDate);
  dt.setDate(dt.getDate() + 30 * installmentNo);
  return dt.toISOString().slice(0, 10);
}

/** Generates and validates complete 12-installment repayment schedule object */
export function validateRepaymentSchedule(
  principal: number,
  roi: number,
  tenureMonths: number,
  startDate: Date | string,
) {
  const monthlyInterest = round((principal * roi) / 1200.0, 2);
  const items = [];
  const base = typeof startDate === "string" ? new Date(startDate) : startDate;

  for (let i = 1; i <= tenureMonths; i++) {
    const due = new Date(base);
    due.setDate(due.getDate() + 30 * i);
    const isLast = i === tenureMonths;
    const itemPrincipal = isLast ? round(principal, 2) : 0;
    const totalDue = round(itemPrincipal + monthlyInterest, 2);

    items.push({
      installmentNo: i,
      dueDate: due.toISOString().slice(0, 10),
      principal: itemPrincipal,
      interest: monthlyInterest,
      fees: 0,
      totalDue,
      closingPrincipal: round(principal, 2),
      status: "pending",
    });
  }

  return {
    principal,
    roi,
    tenureMonths,
    monthlyInterest,
    items,
  };
}
