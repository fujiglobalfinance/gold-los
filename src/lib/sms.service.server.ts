import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type DisbursalSmsParams = {
  customerName: string;
  mobile: string;
  loanAccountNo: string;
  disbursedAmount: string | number;
  disbursementDate: string;
  dueDate: string;
  loanApplicationId?: string | undefined;
};

export type PaymentDepositSmsParams = {
  customerName: string;
  mobile: string;
  loanAccountNo: string;
  amount: number;
  date: string;
  paymentMode: string;
  balancePrincipal: number;
  paymentType: "interest" | "principal";
  loanApplicationId?: string | undefined;
};

export type TopUpDisbursalSmsParams = {
  customerName: string;
  mobile: string;
  loanAccountNo: string;
  previousLoanAccountNo: string;
  disbursedAmount: string | number;
  disbursementDate: string;
  dueDate: string;
  loanApplicationId?: string | undefined;
};

export type RenewalDisbursalSmsParams = {
  customerName: string;
  mobile: string;
  loanAccountNo: string;
  previousLoanAccountNo: string;
  sanctionedAmount: string | number;
  disbursementDate: string;
  dueDate: string;
  loanApplicationId?: string | undefined;
};

export type LoanClosureSmsParams = {
  customerName: string;
  mobile: string;
  loanAccountNo: string;
  closureDate: string;
  loanApplicationId?: string | undefined;
};

/** Mapping of template types to TRAI approved DLT Template IDs */
const DLT_TEMPLATE_MAP: Record<string, string> = {
  disbursal: process.env["SMS_TEMPLATE_DISBURSAL"] || "1777179388108167404",
  payment_interest: process.env["SMS_TEMPLATE_PAYMENT"] || "1777179388181254636",
  payment_principal: process.env["SMS_TEMPLATE_PAYMENT"] || "1777179388181254636",
  topup_disbursal: process.env["SMS_TEMPLATE_TOPUP"] || "1777179388203654632",
  renewal_disbursal: process.env["SMS_TEMPLATE_RENEWAL"] || "1777179388226623699",
  loan_closure: process.env["SMS_TEMPLATE_CLOSURE"] || "1777179388254203859",
};

/** Core dispatcher handling MSG91, STPL and simulated SMS */
async function dispatchSms(params: {
  mobile: string;
  customerName: string;
  loanAccountNo: string;
  messageText: string;
  templateType: string;
  loanApplicationId?: string | undefined;
}): Promise<{
  ok: boolean;
  provider: string;
  status: "sent" | "failed" | "simulated";
  message: string;
}> {
  const cleanMobile = params.mobile.replace(/[^0-9]/g, "").slice(-10);
  const provider = (process.env["SMS_PROVIDER"] || "msg91").toLowerCase();
  const templateId =
    DLT_TEMPLATE_MAP[params.templateType] ||
    process.env["STPL_TEMPLATE_ID"] ||
    process.env["MSG91_TEMPLATE_ID"] ||
    "";
  const peId =
    process.env["DLT_PE_ID"] ||
    process.env["STPL_PE_ID"] ||
    process.env["MSG91_PE_ID"] ||
    "1701172620547274178";

  let status: "sent" | "failed" | "simulated" = "simulated";
  let responseData: Record<string, unknown> = {};

  try {
    const msg91AuthKey = process.env["MSG91_AUTH_KEY"];
    const stplApiKey = process.env["STPL_API_KEY"];

    if (provider === "msg91" && msg91AuthKey) {
      const sender = process.env["MSG91_SENDER_ID"] || "FGFPL";
      const resp = await fetch("https://api.msg91.com/api/v2/sendsms", {
        method: "POST",
        headers: {
          authkey: msg91AuthKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender: sender,
          route: "4",
          country: "91",
          ...(templateId ? { DLT_TE_ID: templateId, dlt_te_id: templateId } : {}),
          ...(peId ? { DLT_PE_ID: peId, dlt_pe_id: peId } : {}),
          sms: [
            {
              message: params.messageText,
              to: [`91${cleanMobile}`],
              ...(templateId ? { dlt_te_id: templateId } : {}),
            },
          ],
        }),
      });
      responseData = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      status = resp.ok && responseData["type"] !== "error" ? "sent" : "failed";
    } else if (provider === "stpl" && stplApiKey) {
      const sender = process.env["STPL_SENDER_ID"] || "FUJIGF";

      const url = new URL("https://sms.striker.in/api/v2/SendSMS");
      url.searchParams.set("ApiKey", stplApiKey);
      url.searchParams.set("ClientId", process.env["STPL_CLIENT_ID"] || "");
      url.searchParams.set("SenderId", sender);
      url.searchParams.set("Message", params.messageText);
      url.searchParams.set("MobileNumbers", cleanMobile);
      if (peId) url.searchParams.set("EntityId", peId);
      if (templateId) url.searchParams.set("TemplateId", templateId);

      const resp = await fetch(url.toString(), { method: "GET" });
      const textRes = await resp.text().catch(() => "");
      responseData = { rawResponse: textRes, status: resp.status };
      status = resp.ok ? "sent" : "failed";
    } else {
      status = "simulated";
      responseData = {
        notice:
          "Simulated SMS dispatched (set MSG91_AUTH_KEY or STPL_API_KEY in .env to send live)",
        recipient: cleanMobile,
        message: params.messageText,
      };
      console.log(
        `[SMS ${status.toUpperCase()} via ${provider}] To: ${cleanMobile}\n${params.messageText}`,
      );
    }
  } catch (err: unknown) {
    status = "failed";
    responseData = { error: err instanceof Error ? err.message : String(err) };
    console.error("[SMS Dispatch Error]", err);
  }

  // Record in sms_logs table
  try {
    await supabaseAdmin.from("sms_logs").insert({
      loan_application_id: params.loanApplicationId ?? null,
      loan_id: params.loanAccountNo,
      recipient_mobile: cleanMobile,
      recipient_name: params.customerName,
      template_type: params.templateType,
      message_text: params.messageText,
      provider: provider,
      status: status,
      response_payload: responseData as unknown as import("@/integrations/supabase/types").Json,
    });
  } catch (logErr) {
    console.error("Failed to insert sms_logs record:", logErr);
  }

  return {
    ok: status === "sent" || status === "simulated",
    provider,
    status,
    message: params.messageText,
  };
}

/** 1. Loan Disbursal SMS */
export async function sendDisbursalSms(params: DisbursalSmsParams) {
  const formattedAmount =
    typeof params.disbursedAmount === "number"
      ? params.disbursedAmount.toLocaleString("en-IN")
      : params.disbursedAmount;

  const messageText = `Dear ${params.customerName}, your Gold Loan A/c ${params.loanAccountNo} has been successfully disbursed with an amount of Rs. ${formattedAmount} on ${params.disbursementDate}. Your next payment due date is ${params.dueDate}. Thank you for choosing FUJI GLOBAL FINANCE.`;

  return dispatchSms({
    mobile: params.mobile,
    customerName: params.customerName,
    loanAccountNo: params.loanAccountNo,
    messageText,
    templateType: "disbursal",
    loanApplicationId: params.loanApplicationId,
  });
}

/** 2. Customer Payment Deposit SMS (Interest or Principal) */
export async function sendPaymentDepositSms(params: PaymentDepositSmsParams) {
  const formattedAmount = params.amount.toLocaleString("en-IN");
  const formattedBal = params.balancePrincipal.toLocaleString("en-IN");

  const messageText = `Dear ${params.customerName}, we have received your payment of Rs. ${formattedAmount} towards Gold Loan A/c ${params.loanAccountNo} on ${params.date} via ${params.paymentMode.toUpperCase()}. Outstanding principal is Rs. ${formattedBal}. Thank you for choosing FUJI GLOBAL FINANCE.`;

  return dispatchSms({
    mobile: params.mobile,
    customerName: params.customerName,
    loanAccountNo: params.loanAccountNo,
    messageText,
    templateType: params.paymentType === "principal" ? "payment_principal" : "payment_interest",
    loanApplicationId: params.loanApplicationId,
  });
}

/** 3. Top-Up Loan Disbursed SMS */
export async function sendTopUpDisbursalSms(params: TopUpDisbursalSmsParams) {
  const formattedAmount =
    typeof params.disbursedAmount === "number"
      ? params.disbursedAmount.toLocaleString("en-IN")
      : params.disbursedAmount;

  const messageText = `Dear ${params.customerName}, your Top-Up Gold Loan A/c ${params.loanAccountNo} has been successfully disbursed with net amount Rs. ${formattedAmount} on ${params.disbursementDate} (Previous Loan A/c ${params.previousLoanAccountNo} closed). Your next payment due date is ${params.dueDate}. Thank you for choosing FUJI GLOBAL FINANCE.`;

  return dispatchSms({
    mobile: params.mobile,
    customerName: params.customerName,
    loanAccountNo: params.loanAccountNo,
    messageText,
    templateType: "topup_disbursal",
    loanApplicationId: params.loanApplicationId,
  });
}

/** 4. Renewal Loan Disbursed SMS */
export async function sendRenewalDisbursalSms(params: RenewalDisbursalSmsParams) {
  const formattedAmount =
    typeof params.sanctionedAmount === "number"
      ? params.sanctionedAmount.toLocaleString("en-IN")
      : params.sanctionedAmount;

  const messageText = `Dear ${params.customerName}, your Gold Loan A/c ${params.previousLoanAccountNo} has been successfully renewed into New Loan A/c ${params.loanAccountNo} with sanctioned amount Rs. ${formattedAmount} on ${params.disbursementDate}. Your next payment due date is ${params.dueDate}. Thank you for choosing FUJI GLOBAL FINANCE.`;

  return dispatchSms({
    mobile: params.mobile,
    customerName: params.customerName,
    loanAccountNo: params.loanAccountNo,
    messageText,
    templateType: "renewal_disbursal",
    loanApplicationId: params.loanApplicationId,
  });
}

/** 5. Loan Closed SMS */
export async function sendLoanClosureSms(params: LoanClosureSmsParams) {
  const messageText = `Dear ${params.customerName}, your Gold Loan A/c ${params.loanAccountNo} has been successfully closed on ${params.closureDate}. You may collect your pledged gold ornaments from our branch. Thank you for choosing FUJI GLOBAL FINANCE.`;

  return dispatchSms({
    mobile: params.mobile,
    customerName: params.customerName,
    loanAccountNo: params.loanAccountNo,
    messageText,
    templateType: "loan_closure",
    loanApplicationId: params.loanApplicationId,
  });
}
