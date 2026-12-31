import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Printer } from "lucide-react";

import fujiLogoImg from "@/assets/fuji-logo.png";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  fullName,
  numberToWordsIndian,
} from "@/lib/format";
import { getLoan } from "@/lib/loans.functions";

export const Route = createFileRoute("/_authenticated/loan-print/$loanId")({
  head: () => ({
    meta: [
      { title: "Sanction Letter | Fuji Global Finance" },
      {
        name: "description",
        content:
          "Official Gold Loan Sanction Letter, Agreement, Terms and Conditions, Promissory Note and Pledged Ornament Appraisal.",
      },
      { property: "og:title", content: "Sanction Letter | Fuji Global Finance" },
      {
        property: "og:description",
        content: "Official Gold Loan Sanction Letter & Appraisal Document.",
      },
    ],
  }),
  component: LoanPrintPage,
});

type CustomerType = {
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  father_name?: string | null;
  mother_name?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  mobile: string;
  purpose_of_loan?: string | null;
  photo_url?: string | null;
  nominee_name?: string | null;
  nominee_relation?: string | null;
  nominee_mobile?: string | null;
  nominee_address?: string | null;
};

type AddressType = {
  line1?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
};

type AssetType = {
  id: string;
  sr_no: number;
  item_name: string;
  other_ornament_name: string | null;
  carat: number;
  quantity: number;
  gross_weight: number;
  net_weight: number;
  weight_22c: number;
  amount: number;
};

type AssetPhotoType = {
  id: string;
  file_path: string;
  caption: string | null;
  signed_url?: string;
};

type KycDocType = {
  id: string;
  document_type: string;
  document_number: string;
  document_name?: string | null;
  file_path?: string | null;
  signed_url?: string;
};

type ChargeType = {
  id: string;
  name: string;
  charge_type?: string;
  amount: number;
};

type BankType = {
  bank_name?: string | null;
  account_holder_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  branch_name?: string | null;
};

function LoanPrintPage() {
  const { loanId } = Route.useParams();
  const fetchLoan = useServerFn(getLoan);

  const loanQuery = useQuery({
    queryKey: ["loan", loanId],
    queryFn: () => fetchLoan({ data: { loanId } }),
  });

  if (loanQuery.isLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-[40rem] w-full" />
      </div>
    );
  }

  const loan = loanQuery.data?.loan as Record<string, unknown> | null;
  if (!loan) {
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">
        <p>We could not find a loan application with number {loanId}.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/loans">
            <ArrowLeft className="mr-2 size-4" />
            Back to loans
          </Link>
        </Button>
      </div>
    );
  }

  const customer = loan["customers"] as CustomerType | null;
  const customerAddress = loan["customer_address"] as AddressType | null;
  const assets = (loan["loan_assets"] ?? []) as AssetType[];
  const assetPhotos = (loan["loan_asset_photos"] ?? []) as AssetPhotoType[];
  const kycDocs = (loan["customer_kyc"] ?? []) as KycDocType[];
  const charges = (loan["loan_charges"] ?? []) as ChargeType[];
  const rawBank = loan["loan_bank_details"];
  const bank = (Array.isArray(rawBank) ? rawBank[0] : rawBank) as BankType | null;

  const custName = customer ? fullName(customer) : "—";
  const fatherName = customer?.father_name?.trim() || "";
  const motherName = customer?.mother_name?.trim() || "";
  const dob = customer?.date_of_birth ? formatDate(customer.date_of_birth) : "—";
  const gender = customer?.gender ? customer.gender.toUpperCase() : "—";
  const mobile = customer?.mobile || "—";
  const purposeOfLoan = customer?.purpose_of_loan || "Personal / Consumption";

  const fullAddress = [
    customerAddress?.line1,
    customerAddress?.city,
    customerAddress?.district,
    customerAddress?.state,
    customerAddress?.pincode ? `PIN - ${customerAddress.pincode}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const nomineeName = customer?.nominee_name || (loan["nominee_name"] as string) || "";
  const nomineeRelation = customer?.nominee_relation || (loan["nominee_relation"] as string) || "";
  const nomineeMobile = customer?.nominee_mobile || (loan["nominee_mobile"] as string) || "";
  const nomineeAddress = customer?.nominee_address || (loan["nominee_address"] as string) || "";

  const goldOwnership = (loan["gold_ownership"] as string) || "Self-Purchased";

  const loanAmountNum = Number(loan["loan_amount"] ?? 0);
  const loanAmountDigits = formatNumber(loanAmountNum, 2);
  const loanAmountWords = numberToWordsIndian(loanAmountNum);
  const roi = formatNumber(Number(loan["roi"] ?? 12), 2);
  const tenureMonths = Number(loan["tenure_months"] ?? 12);
  const interestFrequency = String(loan["interest_frequency"] ?? "monthly")
    .replace(/_/g, " ")
    .toUpperCase();

  const rawLoanDate = String(loan["loan_date"] ?? loan["created_at"] ?? new Date().toISOString());
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawLoanDate.trim());
  const loanDate = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(rawLoanDate);
  const maturityDate = new Date(loanDate.getTime() + 360 * 86400000);

  const rawCaseType = String(loan["case_type"] ?? "fresh").toLowerCase();
  const prevLoanId = (loan["previous_loan_id"] as string) || null;
  const loanTypeDisplay =
    rawCaseType === "topup" || rawCaseType === "top_up"
      ? `Top-Up ${prevLoanId ? `(Previous Loan: ${prevLoanId})` : ""}`
      : rawCaseType === "renewal"
        ? `Renewal ${prevLoanId ? `(Previous Loan: ${prevLoanId})` : ""}`
        : "Fresh Loan";

  return (
    <div className="space-y-4 pb-12 print:p-0 print:m-0 print:space-y-0">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          body, html {
            background: white !important;
            color: #000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          header.print\\:hidden, aside.print\\:hidden, div.print\\:hidden, nav, button {
            display: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
          }
        }
      `}</style>

      {/* Action Toolbar (hidden during print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="outline">
          <Link to="/loans/$loanId" params={{ loanId }}>
            <ArrowLeft className="mr-2 size-4" />
            Back to Loan
          </Link>
        </Button>
        <Button
          onClick={() => window.print()}
          className="bg-[#1e3a8a] text-white hover:bg-[#1e40af] shadow-md"
        >
          <Printer className="mr-2 size-4" />
          Print / Save as PDF
        </Button>
      </div>

      {/* Printable Sanction Letter Sheet */}
      <div className="print-target print-flow mx-auto w-full max-w-[54rem] rounded-xl border border-slate-200 bg-white p-7 text-[0.8rem] leading-relaxed text-slate-900 shadow-xl print:m-0 print:w-full print:max-w-none print:border-none print:p-0 print:shadow-none">
        {/* Header with Company Logo & Name matching Logo Theme Color */}
        <header className="border-b-2 border-[#1e3a8a] pb-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-white p-1 border border-slate-200 shadow-xs overflow-hidden">
                <img
                  src={fujiLogoImg}
                  alt="Fuji Global Finance"
                  className="size-full object-contain"
                />
              </div>
              <div>
                <h1 className="text-xl font-black uppercase tracking-tight text-[#1e3a8a]">
                  FUJI GLOBAL FINANCE PRIVATE LIMITED
                </h1>
                <p className="text-[0.68rem] font-semibold tracking-wider text-[#b45309] uppercase">
                  Gold Loan Sanction Letter
                </p>
                <p className="text-[0.62rem] text-slate-500">
                  Registered Office: 1st Floor, Diamond Tower 2, New Market Trade Center, Bhilwara -
                  311001
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="inline-block rounded-md bg-[#eff6ff] px-2.5 py-1 text-[0.72rem] font-bold text-[#1e3a8a] border border-blue-200">
                Loan No: {String(loan["loan_id"])}
              </span>
              <p className="mt-1 text-[0.68rem] text-slate-600 font-medium">
                Packet:{" "}
                <span className="font-bold text-slate-800">{String(loan["packet_number"])}</span>
              </p>
              <p className="text-[0.68rem] text-slate-500">Date: {formatDate(loanDate)}</p>
              <div className="mt-1 inline-block rounded bg-amber-50 px-2 py-0.5 text-[0.68rem] font-bold text-amber-900 border border-amber-200">
                Loan Type: {loanTypeDisplay}
              </div>
            </div>
          </div>
        </header>

        <div className="mt-5 space-y-6">
          {/* CATEGORY 1: Applicant's Personal Details */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <h2 className="mb-3 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1.5 flex items-center justify-between">
              <span>1. Applicant's Personal Details</span>
            </h2>

            <div className="flex flex-col sm:flex-row gap-5 items-start justify-between">
              {/* Left Column: Details */}
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[0.78rem]">
                <div>
                  <span className="text-slate-500">Customer Name:</span>{" "}
                  <strong className="text-slate-900">{custName}</strong>
                </div>
                {fatherName ? (
                  <div>
                    <span className="text-slate-500">Father's Name:</span>{" "}
                    <span className="font-semibold text-slate-800">{fatherName}</span>
                  </div>
                ) : null}
                {motherName ? (
                  <div>
                    <span className="text-slate-500">Mother's Name:</span>{" "}
                    <span className="font-semibold text-slate-800">{motherName}</span>
                  </div>
                ) : null}
                <div>
                  <span className="text-slate-500">Date of Birth:</span>{" "}
                  <span className="font-semibold text-slate-800">{dob}</span>
                </div>
                <div>
                  <span className="text-slate-500">Gender:</span>{" "}
                  <span className="font-semibold text-slate-800">{gender}</span>
                </div>
                <div>
                  <span className="text-slate-500">Mobile:</span>{" "}
                  <span className="font-semibold text-slate-800">{mobile}</span>
                </div>
                <div>
                  <span className="text-slate-500">Purpose of Loan:</span>{" "}
                  <span className="font-semibold text-slate-800">{purposeOfLoan}</span>
                </div>

                <div className="sm:col-span-2 pt-1 border-t border-slate-200/60 mt-1">
                  <span className="text-slate-500">Residential Address:</span>{" "}
                  <span className="font-medium text-slate-800">{fullAddress || "—"}</span>
                </div>

                {/* KYC Details */}
                <div className="sm:col-span-2 pt-2 border-t border-slate-200/60 mt-1">
                  <span className="text-slate-500 block mb-1 font-semibold text-[0.75rem]">
                    KYC Identification:
                  </span>
                  {kycDocs.length ? (
                    <div className="flex flex-wrap gap-2">
                      {kycDocs.map((k) => (
                        <span
                          key={k.id}
                          className="inline-flex items-center gap-1.5 rounded bg-white px-2.5 py-1 text-[0.72rem] border border-slate-200"
                        >
                          <span className="font-medium text-slate-600">{k.document_type}:</span>
                          <strong className="text-slate-900">{k.document_number}</strong>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">
                      KYC documents verified and on record.
                    </span>
                  )}
                </div>
              </div>

              {/* Right Column: Customer Photograph in Side */}
              <div className="shrink-0 flex flex-col items-center">
                <div className="size-24 sm:size-28 rounded-lg border-2 border-slate-300 bg-white p-1 shadow-xs flex items-center justify-center overflow-hidden">
                  {customer?.photo_url ? (
                    <img
                      src={customer.photo_url}
                      alt={custName}
                      className="size-full object-cover rounded"
                    />
                  ) : (
                    <div className="text-center p-2 text-[0.68rem] text-slate-400">
                      Applicant Photograph
                    </div>
                  )}
                </div>
                <span className="mt-1 text-[0.62rem] text-slate-400 font-semibold uppercase">
                  Customer Photo
                </span>
              </div>
            </div>
          </section>

          {/* CATEGORY 2: Nomination */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              2. Nomination
            </h2>
            <div className="text-[0.76rem] leading-relaxed text-slate-800 space-y-2 text-justify">
              <p>
                Nomination in respect of gold jewellery/ornament/gold security pledged and in the
                custody of <strong>FUJI GLOBAL FINANCE PRIVATE LIMITED</strong>.
              </p>
              <p>
                I, <strong>{custName}</strong>, R/o <strong>{nomineeRelation}</strong>, nominate the
                following person to whom, in the event of my death, the gold security pledged and in
                the custody of <strong>FUJI GLOBAL FINANCE PRIVATE LIMITED</strong>, particulars
                whereof are given below, may be returned by{" "}
                <strong>FUJI GLOBAL FINANCE PRIVATE LIMITED</strong> upon payment of the full
                outstanding amount, subject to submission of all required documents at the time of
                claim by the nominee.
              </p>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5 my-2 space-y-1">
                <p>
                  <strong>Nominee’s Name:</strong> {nomineeName || "—"}{" "}
                  {nomineeRelation ? `(Relation: ${nomineeRelation})` : ""}
                </p>
                {nomineeMobile ? (
                  <p>
                    <strong>Nominee Mobile:</strong> {nomineeMobile}
                  </p>
                ) : null}
                <p>
                  <strong>Address:</strong> {nomineeAddress || "—"}
                </p>
              </div>
              <p>
                I confirm that this nomination shall override any other disposition made by me,
                whether testamentary or otherwise, and the nominee shall become entitled to the
                return of the gold security pledged and in the custody of FUJI GLOBAL FINANCE
                PRIVATE LIMITED upon payment of all dues, to the exclusion of all other persons.
              </p>
              <p>
                Further, I confirm that upon such return, FUJI GLOBAL FINANCE PRIVATE LIMITED shall
                stand fully released and discharged from all liabilities in this regard.
              </p>
            </div>
          </section>

          {/* CATEGORY 3: Ownership Declaration */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              3. Ownership Declaration
            </h2>
            <p className="text-[0.76rem] leading-relaxed text-slate-800 text-justify ">
              I, Mr./Ms. <strong>{custName}</strong> hereby declare that the ornament(s) referred to
              herewith belong to me and I am the rightful owner of the same. The gold provided is{" "}
              <strong>{goldOwnership}</strong>.
            </p>
          </section>

          {/* CATEGORY 4: Declaration and Acknowledgement of Loan */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              4. Declaration and Acknowledgement of Loan
            </h2>
            <div className="text-[0.76rem] leading-relaxed text-slate-800 space-y-2 text-justify ">
              <p>
                I accept the terms and conditions mentioned in the FUJI GLOBAL FINANCE PRIVATE
                LIMITED application form attached herewith. I undertake to repay the interest and
                principal amount on the stipulated date(s) without any delay.
              </p>
              <p>
                As security for the above loan, I have pledged the gold as detailed in the appraisal
                certificate provided by FUJI GLOBAL FINANCE PRIVATE LIMITED.
              </p>
              <p>
                I hereby accept and acknowledge the receipt of a sum of INR{" "}
                <strong>{loanAmountDigits}</strong> (Rupees <strong>{loanAmountWords}</strong> only)
                under the credit facility extended by FUJI GLOBAL FINANCE PRIVATE LIMITED.
              </p>
            </div>

            {/* Space / Line / Box for Customer Signature */}
            <div className="mt-4 pt-3 flex justify-end">
              <div className="w-56 text-center">
                <div className="h-14 border border-dashed border-slate-300 rounded bg-slate-50 flex items-center justify-center text-[0.65rem] text-slate-400">
                  Customer Signature / Thumb Impression
                </div>
                <div className="mt-1 border-t border-slate-700 pt-1 text-[0.72rem] font-bold text-slate-800">
                  Signature of Borrower
                </div>
              </div>
            </div>
          </section>

          {/* CATEGORY 5: Demand Promissory Note */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              5. Demand Promissory Note
            </h2>
            <p className="text-[0.76rem] leading-relaxed text-slate-800 text-justify ">
              On demand, I, <strong>{custName}</strong> unconditionally promise to pay{" "}
              <strong>FUJI GLOBAL FINANCE PRIVATE LIMITED</strong> or order, at its office, branch,
              or wherever else demanded, a sum of INR <strong>{loanAmountDigits}</strong> (Rupees{" "}
              <strong>{loanAmountWords}</strong> only) for value received, together with interest at
              the rate of <strong>{roi} %</strong> per annum, charged from the date hereof until
              payment is made in full, for value received.
            </p>

            {/* Right side box just below statement to paste stamp revenue ticket */}
            <div className="mt-4 flex justify-end">
              <div className="flex flex-col items-center">
                <div className="size-20 border-2 border-dashed border-[#b45309] rounded bg-amber-50/40 p-1 flex flex-col items-center justify-center text-center">
                  <span className="text-[0.58rem] font-bold text-[#b45309] leading-tight">
                    Affix ₹1
                    <br />
                    Revenue
                    <br />
                    Stamp
                  </span>
                  <span className="text-[0.5rem] text-slate-500 mt-1">Sign across</span>
                </div>
                <span className="mt-1 text-[0.65rem] font-semibold text-slate-700">
                  Borrower Signature
                </span>
              </div>
            </div>
          </section>

          {/* CATEGORY 6: Declaration cum Terms and Conditions of Loan Collateralized by Gold */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              6. Declaration cum Terms and Conditions of Loan Collateralized by Gold
            </h2>
            <p className="text-[0.74rem] font-semibold text-slate-700 mb-2">
              I hereby agree to abide by the following terms and conditions:
            </p>

            <div className="space-y-2 text-[0.68rem] leading-relaxed text-slate-700 text-justify ">
              <p>
                <strong>1.</strong> All particulars / information given in this Application Form are
                true and complete and no material information has been suppressed / withheld. The
                Borrower acknowledges that the Lender shall have no liability for any consequences
                arising out of any erroneous details provided by the Borrower. The Borrower
                authorizes the Lender to carry out such credit checks/background verifications and
                at such time as it may deem necessary. The Borrower understands that the sanction of
                the Loan is at the sole and absolute discretion of Lender and upon the Borrower
                executing necessary security and other formalities as required by Lender. The terms
                and conditions agreed under this Form shall be binding on the Parties on and from
                the date of execution hereof. It shall be in full force till the Loan is fully
                amortized/repaid along with any other amount due and payable to the Lender and fully
                settled under this Form as well as all other agreements, documents which may be
                subsisting/executed between the Parties. In case of any change in terms and
                conditions of this Form, such change shall be intimated to the Borrower in writing.
              </p>
              <p>
                <strong>2.</strong> In the Form, where the context admits: (i) Words importing the
                singular include the plural and vice versa; (ii) The words "include" and "including"
                are to be construed without limitation; (iii) In this Form, reference to statutes
                shall include any modification or amendment thereto and re-enactment or extension
                thereof for the time being in force; (iv) Headings to Clauses are only for
                convenience and shall be ignored for the purpose of interpretation of this Form;
                (vi) Time is of the essence in the performance of the Parties' respective
                obligations. If any time period specified herein is extended, such extended time
                shall also be of the essence; (vii) "In writing" includes any communication made by
                letter or e-mail or through mobile communication.
              </p>
              <p>
                <strong>3.</strong> The Borrower promises, assures, undertakes and confirms that the
                Borrower is the owner/joint-owner and is in possession of the Gold which the
                Borrower has created a first and exclusive charge by way of pledge in favour of the
                Lender during the tenor of the Loan as per the terms of this Form and no other
                person/entity will claim the ownership of the said security other than the Borrower
                who signed the Form. In the event the Borrower conceals any material fact(s) with or
                without an intention to deceive the Lender, then the Borrower shall be subject to
                penal liability and the Borrower shall also be personally liable to discharge or
                foreclose the Borrower's Dues without prejudice to the other rights of the Lender.
              </p>
              <p>
                <strong>4.</strong> To pay Interest which shall be computed on the basis of rate of
                interest as mentioned under sanction letter and is rounded off to the next rupee
                calculated on monthly rests and any other charges shall be computed on the basis of
                a year of 360 (Three Hundred and Sixty) days. In the event of foreclosure of the
                Loan, the Interest shall be calculated up to the date of actual foreclosure. The
                rate of interest shall be calculated for the principal outstanding amount to be
                payable by the Borrower. Additional Interest shall mean an interest which will start
                accruing on any amount which remains outstanding and payable by the Borrower to the
                Lender as per the Application Form, whether the amount is the principal amount of
                the loan, or the interest payable or any other dues and such accrual shall commence
                from the date of default. The Lender shall have the discretion of changing or
                revising such interest rate, interest payment dates or periods from time to time
                based on the Lender's internal policy decisions which decision(s) of the Lender
                shall be final and binding on the Borrower and the Lender shall not be required to
                give any reasons therefor and the Borrower hereby waives any objection it may have
                in that regard. The Borrower shall pay forthwith on demand to the Lender all costs
                and expenses (including stamp duties and legal costs if any). To fully indemnify the
                Lender for the costs incurred and/or to be incurred by the Lender for investigation
                of the Gold offered as security and for the preparation, execution, preservation,
                performance, enforcement and realization of the outstanding Loan amount, security
                documents and other instruments creating and/or evidencing the creation of any
                security for the Loan and any other instruments required in connection with the
                Loan. All the costs (including advocates' fees), charges, expenses, taxes, duties
                (including stamp duties) in connection with these terms and conditions mentioned
                under this Form and any documents executed pursuant thereto shall be borne and paid
                by the Borrower alone. If any such cost is incurred by the Lender on Borrower's
                account, then the Borrower shall forthwith reimburse the same to the Lender
                forthwith on demand.
              </p>
              <p>
                <strong>5.</strong> The Lender shall disburse the Loan to the Borrower at a lump sum
                amount in a single tranche or in suitable instalments depending upon the needs of
                the Borrower, against pledge of Gold based on certain representations as mentioned
                under this Form, made by the Borrower to the Lender. The decision of the Lender
                shall be final, conclusive and binding upon the Borrower, with respect to disbursal
                of the Loan, whether in a single tranche or in instalments. Disbursement shall be
                made in the mode suggested by the Lender, at its sole discretion and it shall be
                deemed to have been made to the Borrower on the date of the first disbursement by
                way of cheque or pay order or cash or electronic transfer or Borrower's e-wallet or
                on the date of setting up of the Loan account limit as per the regulatory guideline.
                Interest on the Loan will begin to accrue in favour of the Lender as and from the
                date of first disbursement of the Loan.
              </p>
              <p>
                <strong>6.</strong> To repay the Loan as stipulated in the application format
                attached hereto, subject to any other changes in such repayment as may be
                communicated subsequently in writing by the Lender to the Borrower. However, in the
                event of delay of advancement, for any reason whatsoever, in the disbursement of the
                Loan, the Due Date of payment shall in such case be the corresponding day of the
                following months to the day currently stated in the application form which is
                attached hereto. The Borrower shall repay the amount of the Loan together with
                interest, Additional Interest and all such other sums due and payable by the
                Borrower to the Lender, in the mode suggested by the Lender in its sole discretion,
                which may be by way of cash or standing instruction of National Automated Clearing
                House mandate or Cheque, at the place as agreed between the Parties which can be
                office of the Lender. Additional Interest shall mean an interest which will start
                accruing on any amount which remains outstanding and payable by the Borrower to the
                Lender as per this Application Form. Lender may confirm on such conditions as it may
                deem fit, including without limitation the payment of prepayment or part payment
                charges as the case may be, as stipulated by the Lender, which prepayment and/or
                part payment charges may be applied and collected by the Lender as the Lender may
                deem fit. In case of repayment by way of EMIs, in the event the Borrower prepays
                only part of the Loan and other Dues then outstanding, the EMI amounts shall
                continue to be the same as far as possible, with a proportionate reduction in the
                number of EMIs, unless the Lender decides otherwise. In case if any amount is
                prepaid by the Borrower, the same shall be adjusted firstly towards fees and
                charges, interest, Additional Interest and other outstanding amounts as mentioned
                under this Form and the balance towards principal outstanding of the Loan. Lender
                shall have the right to require the Borrower to furnish such information/documents
                concerning his employment, trade, business or profession at any time and the
                Borrower shall furnish such information/documents forthwith. In the event the Lender
                permits any pre-payment, the repayment schedule shall be altered by the Lender at
                the request of the Borrower and the Borrower shall adhere to the altered re-payment
                schedule. The Borrower may, before expiry of the date of signing the Form, request a
                renewal/enhancement of the Loan which Lender may grant the Borrower at its sole and
                absolute discretion, subject to the continuation of the pledge over the Gold
                security in favour of Lender and provision of such other security and in such form
                as Lender may require and such variations in the rate of interest as Lender may
                prescribe as per its policies prevailing at the time of such renewal/enhancement.
              </p>
              <p>
                <strong>7.</strong> To ensure timely payments of all the outstanding amounts, by the
                Borrower on the respective due dates in full and all other amounts payable under
                this Form without any demur, protest or default and without claiming any set-off or
                counter claim on the respective due dates. Notice, reminder or intimation in the
                manner as specified in the Form shall be served on the Borrower regarding his
                obligation and responsibility to ensure prompt and regular payment of interest and
                all other amounts payable by the Borrower to the Lender on the respective due dates.
                Failure to send notice, reminder or intimation by the Lender to the Borrower however
                does not preclude the Borrower from the liability of payment of interest and other
                dues.
              </p>
              <p>
                <strong>8.</strong> To create a first and exclusive charge on the Gold, as security
                by way of pledge in favour of Lender by depositing the same with Lender, to be kept
                with Lender during the tenor of the Loan or till settlement of all dues, in such
                form and manner as may be required by Lender to secure the principal amount of the
                Loan together with Interest, Additional Interest, costs, charges, expenses etc. due
                and payable by the Borrower to the Lender. In the event the security (Gold)
                furnished by the Borrower is subsequently found to be of inferior value to that as
                declared by the Borrower in this Application Form, the Loan may be
                recalled/repayment of the Loan may be accelerated by the Lender with immediate
                effect in that event and additionally, without prejudice to the right to declare an
                Event of Default as per the terms of this Form, under and/or to right to sell the
                Gold and/or exercise any other rights or remedies available with Lender hereunder or
                under law, the Borrower shall, within stipulated days which is mentioned in the
                notice from the Lender in this regard, deposit with the Lender, such additional
                security as may be required. To provide and furnish to the Lender, Additional
                Security acceptable to the satisfaction of the Lender to bridge deficiency. The
                pledged security shall stand pledged and created as underlying security in favour of
                the Lender by way of first and exclusive charge against the Loan and for all the
                indebtedness or liabilities of the Borrower to the Lender together with all
                interest, commissions, costs, charges and expenses payable to or incurred by Lender,
                including those for the enforcement of any of the security/ies. The Gold furnished
                by the Borrower to the Lender shall remain as continuing security to the Lender and
                will be released, only upon payment in full of the dues outstanding under Loan by
                the Borrower to Lender. The Borrower undertakes that the said security and any other
                security furnished by the Borrower to Lender shall not be discharged/released by
                mere repayment of the Loan and/or any settlement of accounts by the Borrower, till
                such time all the dues with respect to the Loan are fully paid to the satisfaction
                of the Lender, and the Lender consents in writing to discharge/release the security
                pledged to the Borrower.
              </p>
              <p>
                <strong>9.</strong> The Gold security created herein shall also be security for: (a)
                All other monies that may be due and payable by the Borrower to the Lender, on any
                account whatsoever, whether present or future, including any liability of the
                Borrower as a surety either singly or along with any other person; and (b) Loan
                granted/extended to any other entity related to the Borrower, including the group
                companies/associate of the Borrower as declared from time to time. The Borrower will
                create a first and exclusive charge by way of pledge of the Gold and other security
                in favour of the Lender and further that the Borrower shall not create any other
                charge or interest in the security which is pledged with the Lender, in favour of
                any other person or entity, except with the prior written consent of Lender. The
                Lender may at any time and without notice to the Borrower, combine or consolidate
                all or any of the Borrower's accounts with any liabilities to the Lender and set off
                or transfer any sum or sums standing to the credit of any one or more of such
                accounts in or towards satisfaction of any of the Borrower's liabilities to Lender
                on any other account or in any other respect, whether such liabilities be actual or
                contingent, primary or collateral and several or joint.
              </p>
              <p>
                <strong>10.</strong> The Borrower represents and warrants that he/she/it/they: (a)
                Shall observe and perform all its obligations under this Form; (b) Shall utilize the
                Loan solely for the purpose stated in the Application Form and will not be used for
                any speculative, unlawful, illegal or anti-social purpose; (c) Shall indemnify and
                hold the Lender saved and harmless from time to time and at all times from and
                against any and all loss, liabilities, damage, claim (including due to claims by a
                third party), expenses, charges, demands, penalties or other costs and consequences
                which may result from granting of the Loan to the Borrower or otherwise arising out
                of, in connection with, in relation to or pursuant to the terms and conditions of
                the Loan provided hereunder or arising out of any breach of representations,
                obligations or covenants of the Borrower including, without limitation, payment for
                any loss and damage which the Lender may make, suffer or sustain by reason of or on
                account of sanctioning the Loan and shall upon request appear and defend at the
                Borrower's own cost and expense any action, suit or other proceedings which may be
                brought against the Lender in connection therewith. The Borrower shall further be
                liable to indemnify the Lender in respect of any and all expenses incurred by the
                Lender in enforcing or attempting to enforce these terms and conditions including
                legal fees and disbursements on a full indemnity basis; (d) Shall furnish all
                documents/information as may be required by the Lender from time to time. The Lender
                may itself or through its agents verify any information given, check credit
                references, employment details and obtain credit reports or any other information
                deemed necessary by the Lender, from time to time; (e) The Borrower does not appear
                on the RBI list of defaulters and Export & Credit Guarantee Corporation's (ECGC)
                caution list. Further, if any such proceeding is initiated by any of such
                departments, the Lender shall be promptly informed of the same. In the event the
                Lender discovers that the said representation was incorrect at a later stage, or in
                case of non-reporting of any subsequent proceedings, the Lender shall be fully
                empowered to take any criminal action/other suitable proceedings against the
                Borrower. It is further represented that the Borrower's names does not appear on any
                lists, notifications or directions issued by the RBI with respect to anti-money
                laundering or combating financing of terrorism or any sanctions lists published by
                the United Nations Security Council with respect to terrorist related activities.
              </p>
              <p>
                <strong>11.</strong> The Lender is entitled to inspect any of the books and records
                maintained by the Borrower with respect to the Loan advanced to the Borrower. The
                Lender shall have the right to create charge over the pledged security of the
                Borrower, in favour of any bank, institution or body by way of security for any
                refinance facility or any loan availed by the Lender from such bank, institution or
                body. The Lender reserves the right to assign/sell/securitize the Loan with or
                without security, if any, in any manner by transferring and/or assigning or
                otherwise all its right, title and interest which the Lender deems appropriate and
                the Borrower hereby expressly agrees that in that event, the Lender is not required
                to obtain any permission or put any notice to the Borrower. The Borrower shall
                accept any such securitization and any such sale, assignment or transfer and the
                Borrower shall accept such other party(s) as creditors exclusively or as a joint
                creditor with the Lender, or as a creditor exclusively with the right of Lender to
                continue to exercise all powers hereunder on behalf of any such other party. The
                Lender shall also have the authority to seek and/or receive any information as it
                may deem fit in connection with the Loan and/or the Borrower from any source or
                person or entity to whom the Borrower hereby authorizes to furnish such information.
                The Borrower authorizes the Lender to disclose such required information/documents
                to RBI, Income Tax Authorities, Credit Bureau, third parties, Credit Rating
                Agencies, Databanks, Corporates, other banks, financial institutions or any other
                Government or Regulatory Authorities, Statutory authorities, quasi-judicial
                authorities for KYC information verification, credit risk analysis, or for any other
                purpose as may be required by the Lender. The Borrower waives the privilege of
                privacy and privity of contract.
              </p>
              <p>
                <strong>12.</strong> (a) The Borrower confirms that the Borrower's title to the Gold
                is not defective or challenged in any manner nor it is spurious or of inferior
                quality. (b) The valuation of the Gold as pledged under this Form in favour of the
                Lender shall be done by an assayer or person authorized and appointed by the Lender
                and the Loan amount shall be determined by Lender on the basis of the methodology
                under applicable master direction of non-deposit non-banking financial company. (c)
                The Borrower confirms that the value of the Gold as maintained in Lender's record is
                acceptable, conclusive and final and binding on Borrower. (d) It is understood that
                by virtue of the Loan being sanctioned by Lender to the Borrower, it does not mean,
                Lender confirms or accepts the Gold pledged to be of a particular carat purity. (e)
                If the Gold is found to be fake or spurious or of lesser purity, or stolen, Lender
                reserves the right to initiate appropriate investigation/criminal action as deemed
                fit. On account of this if any loss incurred by Lender, the Borrower shall be solely
                liable and responsible for the same. (f) It is clarified that only gold component of
                the pledged articles (if any) shall be considered for any valuation purposes and
                Lender will not consider the value of stone or diamond embedded in
                jewellery/ornaments at any time including at the time of loss replacement.
              </p>
              <p>
                <strong>13.</strong> (a) The Borrower shall ensure that at all times aggregate
                amounts outstanding under the Form is not more than 75% of value of Gold pledged or
                such other percentage as stipulated by Lender from time to time ("Margin"). (b) The
                value of the Pledged Articles shall be monitored on regular basis and if value of
                the Pledged Articles is less than the Margin requirements, the Lender may demand
                creation of additional security or repayment of Loan in part or full. The Borrower
                shall promptly upon such demand comply with the requirement. (c) In case of failure
                to comply with additional margin requirements by the Borrower, additional margin
                shortfall charges for every such breach shall be levied by the Lender. (d)
                Notwithstanding anything mentioned, if in the opinion of the Lender, value of the
                Gold or other pledged articles is not sufficient to discharge obligations of the
                Borrower or if there exists any circumstance which may materially affect the ability
                of Borrower to fulfil its obligations under the Form, the Lender may sell the Gold
                by auction at any time, even before the expiry of tenure.
              </p>
              <p>
                <strong>14.</strong> At the time of disbursal of the Loan to the Borrower and pledge
                of the Gold Security by the Borrower with the Lender, the Lender shall hand over:
                (a) A receipt to the Borrower acknowledging receipt of the Loan by the Borrower
                ("Customer copy"); (b) The Gold Deposit Receipt is to be produced by the Borrower
                upon repayment of the Loan and at the time of return of the Gold security by Lender
                to the Borrower. The Borrower may, at any time, request enhancement of the Loan
                which the Lender may grant at its sole and absolute discretion, subject to such
                terms and conditions as the Lender may deem fit to impose, including without
                limitation the continuation of the pledge over the Gold Security in favour of the
                Lender and provision of such other security and in such form as the Lender may
                require and such variations in the rate of interest as the Lender may prescribe as
                per its policies prevailing at the time of such enhancement.
              </p>
              <p>
                <strong>15.</strong> The Company may obtain post-dated cheques (PDCs)/SI/NACH from
                the Borrower to enable the payment/repayment of the Dues. The Borrower shall deposit
                with the Lender, such number of duly signed PDCs/SI/NACH with the Lender named as
                the payee therein as the Lender may in its absolute discretion require enabling the
                payment/repayment of the Dues. The Borrower agrees that the said PDCs/SI/NACH are to
                be used towards the Borrower's legal liability to the Lender pursuant to this Loan.
                The Borrower further agrees, acknowledges and confirms that the said PDCs/SI/NACH
                are intended to be used by the Lender to recover the Borrower's Dues to the Lender
                at any time as the Lender may consider fit and proper and hereby unconditionally and
                irrevocably authorizes the Lender for the said purpose. On the applicable due date
                the Lender shall have, in its discretion, unconditional and irrevocable authority
                and powers, as hereby given in favour of the Lender, to deposit the same towards
                payment/repayment of the Dues. The Borrower hereby confirms that to ensure that
                sufficient funds are available in the account to which the said PDCs/SI/NACH relate
                to enable the bank to present the same and recover the Dues. The Borrower hereby
                confirms of being aware of the fact that any dishonour of any cheque so issued by
                the Borrower and presented by the bank for payment would constitute an offence under
                Section 138 of the Negotiable Instruments Act, 1881 and the Lender may take such
                action against the Borrower as may be advised. Prior to the said PDCs/SI/NACH issued
                by the Borrower pursuant to this Form being exhausted, the Borrower shall issue
                fresh cheques mandate to the Lender, irrespective of whether being called upon by
                the Lender to do so, and the said instruments would be governed by the provisions
                hereof. The Borrower hereby undertakes to honour all the PDCs/SI/NACH when presented
                for payment by the Lender and not to take any steps, which in any way are likely to
                affect the payment thereunder to the Lender including without limitation issue any
                stop payment instructions. Further, the prior written consent of the Lender shall be
                required by the Borrower for changing the authorized signatories for the relevant
                bank account(s) of the Borrower and/or for changing or closing the bank account from
                which the PDCs/SI/NACH were issued. In the event the cheque mandate is lost in
                transit/misplaced or for any reason the Lender is not able to deposit any
                cheque/SI/NACH in clearing, or if otherwise so required by the Lender, the Borrower
                agrees to forthwith give replacement cheque(s)/SI/NACH to the Lender. The Lender
                shall not in any way be responsible for delay, omission or neglect in encashment,
                damage or loss of any cheques given/to be given by the Borrower to the Lender in
                terms hereof for any reasons whatsoever.
              </p>
              <p>
                <strong>16.</strong> Lender may, without assigning any reason and upon notice in
                writing to the Borrower, cancel in full or in part the Loan and demand repayment
                thereof. Upon such notice, all dues including outstanding Loan along with interest
                thereon and any other charges, shall become forthwith due and payable by the
                Borrower to Lender. The following events shall constitute events of default under
                this Form ("Events of Default"), upon the occurrence of which any dues shall become
                immediately due and payable by the Borrower to the Lender and further enable Lender
                to enforce the security and any other security furnished hereunder and sell the
                same: (a) If the Loan is not repaid on the date of maturity; (b) If the Loan or
                Interest/Additional Interest or any other charges, expenses, costs which are to be
                paid as per the terms mentioned herein are not paid on their respective due dates;
                (c) In the event of default in payment of any other amount payable by the Borrower
                to the Lender as agreed and/or may accrue on the terms of the Form; (d) If any
                representations or statements or particulars made in the Application Form for the
                Loan is found to be false, misleading or incorrect; (e) Upon detection of any
                systemic fraud in relation to the quality of the Gold pledged by the Borrower with
                the Lender; (f) If the value of the Gold security falls lower than the required
                margin of the Lender as applicable from time to time, due to change in market price
                or any other reason; (g) In the event of insolvency, failure in business, commission
                of an act of bankruptcy by the Borrower and in the event there is a reasonable
                apprehension that the Borrower would become the subject of proceedings under any
                bankruptcy or insolvency law; (h) Death of any Borrower, or the change of
                constitution of the Borrower without the consent of the Lender; (i) The security
                pledged and/or to be pledged with the Lender, for the Loan facility is in jeopardy
                or ceases to have effect; (j) If any of the PDCs/SI/NACH delivered or to be
                delivered by the Borrower to the Lender in terms and conditions hereof is
                dishonoured for any reason whatsoever on presentation; and (k) If any instruction is
                given by the Borrower to stop payment of any PDC/SI/NACH deposited by the Borrower
                with the Lender, for any reason whatsoever.
              </p>
              <p>
                <strong>17.</strong> In case of the Event of Default, the Lender shall have the
                right to take any of the following steps: (a) To call upon the Borrower to pay
                forthwith the outstanding balance of the Loan facility along with interest thereon
                and all sums payable by the Borrower as per the terms of the Form; (b) To call upon
                the Borrower to pay all claims, costs, losses and expenses, etc. that may be
                incurred by the Lender as a result of any act or default on the part of the Borrower
                with respect to the Loan facility and/or for the recovery of the outstanding dues
                (including legal/attorney fees) and/or on account of failure of the Borrower to
                fulfil any of the terms and conditions under the Form; (c) Upon the occurrence of an
                Event of Default, Lender shall be entitled to sell the Gold Security in the open
                market by auction or by any other means as permissible under applicable laws. The
                auction shall be conducted by the Lender in compliance with the applicable law, by
                giving public notification of auction/advertisement in compliance with the
                guidelines issued by RBI from time to time, after giving the Borrower a notice in
                writing of 15 (fifteen) business days which the Borrower agrees is a reasonable
                period for the purposes of Section 176 of the Contract Act, 1872. The proceeds so
                realized from the sale of the pledged articles shall be utilized towards the
                repayment of dues under the Loan. In the event that the proceeds so realized are
                insufficient to meet the amount of dues, then the Borrower will be personally liable
                to make good the deficit and the Lender reserves its right to take further action
                for loss recovery. In case an excess amount is left after adjusting the sale
                proceedings against the outstanding dues of all active loans of the Borrower, then
                the same shall be refunded to the Borrower through crossed account payee cheque/DD
                or electronic transfer. Such sale made by the Company cannot be disputed by the
                Borrower in any manner whatsoever and the Company will not be liable for any loss
                which may be incurred to the Borrower on such sale. (d) Disclose and publish the
                information about the Borrower and its default in the public domain including
                through social media; (e) Enforce any rights available to it under any law or
                contract.
              </p>
              <p>
                <strong>18.</strong> Any notice (including notice of sale of Gold security) shall be
                sent to the Borrower(s)' address mentioned in the Application Form which may be sent
                through: (a) Registered Post Acknowledgement Due (RPAD); or (b) Courier; or (c) Hand
                delivery; or (d) Via email at the email address mentioned in the Application Form.
                And to the Lender, it may be sent through the same means on the following address:
                FUJI GLOBAL FINANCE PRIVATE LIMITED, 1st Floor, Diamond Tower 2, New Market Trade
                Center, Bhilwara, RJ 311001, INDIA. Such services (to both Lender and the Borrower)
                shall be deemed to have been effected in case of delivery by hand on the date on
                which it is delivered, in case of delivery by RPAD/courier, post the expiry of the
                2nd day of such posting and in the case of email on receiving the delivery report of
                the same. Any notice or request required to be given under this Form to the Lender
                by the Borrower shall be given in writing. A Party may change or supplement the
                addresses given above, or designate additional addresses, for purposes of this
                Clause by giving the other Party written notice of the new address in the manner set
                forth above.
              </p>
              <p>
                <strong>19.</strong> The delay in exercising or omission in exercising any right,
                power or remedy accruing to Lender upon any default under these terms and
                conditions, security documents or any other agreement or document in relation to the
                Loan shall not impair any such right, power or remedy nor shall be construed to be a
                waiver thereof or any acquiescence in such default. The action or inaction of Lender
                in respect of any default or any acquiescence by it in default shall not affect or
                impair any right, power or remedy of Lender in respect of any other default. The
                waiver of any default or delay under these terms and conditions by Lender or the
                Borrower shall not constitute a waiver of any subsequent delay or default of a
                similar or different nature.
              </p>
              <p>
                <strong>20.</strong> This Form (which constitutes an agreement) shall be governed by
                and construed in all respects with the Laws in India and the Parties hereby mutually
                agree that any matter or issues arising hereunder or any dispute hereunder shall, at
                the option/discretion of the Lender, be subject to the exclusive jurisdiction of the
                Courts of the City of Bhilwara. This shall however, not limit the rights of the
                Lender to file/take proceedings in any other Court of Law or Tribunal of Competent
                Jurisdiction.
              </p>
              <p>
                <strong>21.</strong> Any provision of these terms and conditions which is prohibited
                or unenforceable in any jurisdiction shall, as to such jurisdiction, be ineffective
                only to the extent of prohibition or unenforceability but that shall not invalidate
                the remaining provisions of these terms and conditions nor affect such provision in
                any other jurisdiction.
              </p>
              <p>
                <strong>22.</strong> A Gold Loan account becomes eligible for a top-up only when
                there is no overdue in the account. The top-up process involves a revaluation of the
                existing pledged Gold ornaments, followed by the creation of a new Gold Loan number.
                Based on this revaluation, the additional eligible Loan amount is calculated and
                disbursed. A processing fee of 1% will be charged, but only on the additional amount
                disbursed under the top-up facility.
              </p>
              <p>
                <strong>23.</strong> A part release request can be processed only when there is no
                overdue amount pending in the Loan account. In this process, a new Gold Loan number
                is generated and the remaining pledged items are revalued. The item(s) intended for
                release must be verified and approved by an external valuer. Upon successful
                approval, the specified items are released. No processing fee will be charged for
                the part release; however, a charge of ₹299 plus GST will be applicable for the part
                release transaction.
              </p>
              <p>
                <strong>24.</strong> A part exchange request is eligible for processing only when
                the Gold Loan account has no overdue. This process includes the creation of a new
                Gold Loan number and the revaluation of both the incoming new Gold ornaments and the
                remaining pledged items. The external valuer must perform a mandatory check and
                provide comments on the items being exchanged. The exchange will proceed only if the
                valuation and Loan eligibility are confirmed. A charge of ₹2,999 plus GST will be
                applicable for the part exchange process.
              </p>
            </div>
          </section>

          {/* CATEGORY 7: Loan Details */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              7. Loan Details
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[0.76rem]">
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Sanctioned Loan Amount</span>
                <span className="font-bold text-slate-900 text-[0.85rem]">
                  {formatCurrency(loanAmountNum)}
                </span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Loan Account Number</span>
                <span className="font-bold text-[#1e3a8a]">{String(loan["loan_id"])}</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Loan Date</span>
                <span className="font-bold text-slate-900">{formatDate(loanDate)}</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Loan Tenure</span>
                <span className="font-bold text-slate-900">{tenureMonths} Months</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Rate of Interest</span>
                <span className="font-bold text-slate-900">{roi} % p.a.</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">
                  Interest Payment Frequency
                </span>
                <span className="font-bold text-slate-900">{interestFrequency}</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Loan Type</span>
                <span className="font-bold text-[#1e3a8a]">{loanTypeDisplay}</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50/70 p-2">
                <span className="text-slate-500 block text-[0.7rem]">Maturity Date (360 Days)</span>
                <span className="font-bold text-[#b45309]">{formatDate(maturityDate)}</span>
              </div>
            </div>
          </section>

          {/* CATEGORY 8: Applicant Bank Details */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              8. Applicant Bank Details
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[0.76rem]">
              <div>
                <span className="text-slate-500 block text-[0.7rem]">Account Holder Name</span>
                <span className="font-semibold text-slate-900">
                  {bank?.account_holder_name || custName}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[0.7rem]">Bank Account Number</span>
                <span className="font-semibold text-slate-900">{bank?.account_number || "—"}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[0.7rem]">Bank Name</span>
                <span className="font-semibold text-slate-900">{bank?.bank_name || "—"}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[0.7rem]">IFSC Code</span>
                <span className="font-semibold text-slate-900">{bank?.ifsc_code || "—"}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[0.7rem]">Branch</span>
                <span className="font-semibold text-slate-900">{bank?.branch_name || "—"}</span>
              </div>
            </div>
          </section>

          {/* CATEGORY 9: Schedule of Charges */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              9. Schedule of Charges
            </h2>
            {charges.length ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[0.74rem]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                      <th className="py-1.5 px-2 font-semibold">#</th>
                      <th className="py-1.5 px-2 font-semibold">Fee / Charge Name</th>
                      <th className="py-1.5 px-2 font-semibold text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {charges.map((charge, idx) => (
                      <tr key={charge.id || idx} className="border-b border-slate-100">
                        <td className="py-1 px-2 text-slate-500">{idx + 1}</td>
                        <td className="py-1 px-2 font-medium text-slate-800">{charge.name}</td>
                        <td className="py-1 px-2 text-right font-semibold text-slate-900">
                          {formatCurrency(Number(charge.amount))}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50/70 font-bold text-slate-900">
                      <td colSpan={2} className="py-1.5 px-2 text-right">
                        Total Charges:
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#1e3a8a]">
                        {formatCurrency(Number(loan["total_charges"] ?? 0))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[0.74rem] text-slate-500">
                No additional fees or upfront charges applied.
              </p>
            )}
          </section>

          {/* CATEGORY 10: Pledged Ornaments (with Ornament Images) */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-[0.82rem] font-bold uppercase tracking-wider text-[#1e3a8a] border-b border-slate-200 pb-1">
              10. Pledged Ornaments & Valuation
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[0.74rem]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                    <th className="py-1.5 px-2 font-semibold">#</th>
                    <th className="py-1.5 px-2 font-semibold">Item Description</th>
                    <th className="py-1.5 px-2 font-semibold">Purity</th>
                    <th className="py-1.5 px-2 font-semibold">Qty</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Gross Wt (g)</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Net Wt (g)</th>
                    <th className="py-1.5 px-2 font-semibold text-right">22C Wt (g)</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Appraised Value</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => (
                    <tr key={asset.id} className="border-b border-slate-100">
                      <td className="py-1 px-2 text-slate-500">{asset.sr_no}</td>
                      <td className="py-1 px-2 font-medium text-slate-800">
                        {asset.other_ornament_name || asset.item_name}
                      </td>
                      <td className="py-1 px-2">{asset.carat} Carat</td>
                      <td className="py-1 px-2">{asset.quantity}</td>
                      <td className="py-1 px-2 text-right">
                        {formatNumber(Number(asset.gross_weight), 2)}
                      </td>
                      <td className="py-1 px-2 text-right">
                        {formatNumber(Number(asset.net_weight), 2)}
                      </td>
                      <td className="py-1 px-2 text-right">
                        {formatNumber(Number(asset.weight_22c), 2)}
                      </td>
                      <td className="py-1 px-2 text-right font-semibold text-slate-900">
                        {formatCurrency(Number(asset.amount))}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50/80 font-bold text-slate-900 border-t border-slate-300">
                    <td colSpan={4} className="py-1.5 px-2">
                      Total Appraised Gold Security:
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {formatNumber(Number(loan["total_gross_weight"] ?? 0), 2)}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {formatNumber(Number(loan["total_net_weight"] ?? 0), 2)}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {formatNumber(Number(loan["total_22c_weight"] ?? 0), 2)}
                    </td>
                    <td className="py-1.5 px-2 text-right text-[#1e3a8a]">
                      {formatCurrency(Number(loan["total_gold_value"] ?? 0))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Pledged Ornament Photographs */}
            {assetPhotos.length ? (
              <div className="mt-3 pt-3 border-t border-slate-200">
                <span className="text-[0.72rem] font-bold text-slate-700 block mb-2 uppercase tracking-wider">
                  Ornament Photographs in Vault Custody:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                  {assetPhotos.map((p, i) => (
                    <div
                      key={p.id || i}
                      className="rounded border border-slate-200 p-1 bg-slate-50 text-center"
                    >
                      <div className="aspect-square w-full rounded overflow-hidden bg-slate-100 flex items-center justify-center">
                        {p.signed_url ? (
                          <img
                            src={p.signed_url}
                            alt={p.caption || `Pledged gold item ${i + 1}`}
                            className="size-full object-cover"
                          />
                        ) : (
                          <span className="text-[0.62rem] text-slate-400">Photo {i + 1}</span>
                        )}
                      </div>
                      <span className="mt-1 block truncate text-[0.6rem] text-slate-600">
                        {p.caption || `Ornament ${i + 1}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* SIGNATURES SECTION */}
          <div className="pt-6 border-t-2 border-slate-300 grid grid-cols-2 gap-8">
            <div className="text-center">
              <div className="h-16 border border-dashed border-slate-300 rounded bg-slate-50/50 flex items-end justify-center pb-2 text-[0.68rem] text-slate-400">
                (Sign / Thumb Impression)
              </div>
              <div className="mt-2 border-t-2 border-slate-800 pt-1">
                <p className="text-[0.76rem] font-bold text-slate-900">Customer Signature</p>
                <p className="text-[0.64rem] text-slate-500">{custName}</p>
              </div>
            </div>

            <div className="text-center">
              <div className="h-16 border border-dashed border-slate-300 rounded bg-slate-50/50 flex items-end justify-center pb-2 text-[0.68rem] text-slate-400">
                (Authorized Signatory & Seal)
              </div>
              <div className="mt-2 border-t-2 border-slate-800 pt-1">
                <p className="text-[0.76rem] font-bold text-[#1e3a8a]">
                  Appraiser / Branch Manager
                </p>
                <p className="text-[0.64rem] text-slate-500">
                  For FUJI GLOBAL FINANCE PRIVATE LIMITED
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer with Contact Details */}
        <footer className="mt-8 pt-4 border-t border-[#1e3a8a] text-center text-[0.72rem] text-slate-600 space-y-1">
          <p className="font-bold text-slate-800">Connect with us</p>
          <p className="font-semibold text-slate-700">www.fujiglobalfinance.com | 01482-310176</p>
        </footer>
      </div>
    </div>
  );
}
