import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Printer,
  ZoomIn,
} from "lucide-react";

import { LoanServicing } from "@/components/app/loan-servicing";
import { PageToolbar } from "@/components/app/page-toolbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LOAN_STATUS_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate, formatNumber, fullName } from "@/lib/format";
import { periodicInterest } from "@/lib/gold";
import { getLoan } from "@/lib/loans.functions";

export const Route = createFileRoute("/_authenticated/loans/$loanId")({
  head: () => ({
    meta: [
      { title: "Loan Details | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "View a gold loan application: pledged ornaments, appraisal, customer KYC, charges and the interest schedule.",
      },
      { property: "og:title", content: "Loan Details | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Full gold loan record with appraisal, charges and interest schedule.",
      },
    ],
  }),
  component: LoanDetailPage,
});

function LoanDetailPage() {
  const { loanId } = Route.useParams();
  const fetchLoan = useServerFn(getLoan);
  const query = useQuery({
    queryKey: ["loan", loanId],
    queryFn: () => fetchLoan({ data: { loanId } }),
  });

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const loan = query.data?.loan;
  if (!loan) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm text-muted-foreground">
          {query.data?.error
            ? `We could not open loan ${loanId} right now. ${query.data.error}`
            : `Loan ${loanId} is not available to you.`}
        </p>
        <Button asChild className="mt-4" variant="outline">
          <Link to="/loans">
            <ArrowLeft className="mr-2 size-4" />
            Back to loans
          </Link>
        </Button>
      </Card>
    );
  }

  const customer = loan.customers as {
    first_name: string;
    middle_name: string | null;
    last_name: string;
    mobile: string;
    date_of_birth: string | null;
    purpose_of_loan: string | null;
    photo_url?: string | null;
  } | null;
  type Asset = {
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
  type AssetPhoto = {
    id: string;
    file_path: string;
    file_name: string | null;
    file_size: number | null;
    caption: string | null;
    signed_url: string;
  };
  type KycDoc = {
    id: string;
    document_type: string;
    document_number: string;
    file_name: string | null;
    file_path: string | null;
    signed_url: string;
  };
  type Charge = { id: string; name: string; amount: number };
  type Bank = {
    bank_name: string | null;
    account_holder_name: string | null;
    account_number: string | null;
    ifsc_code: string | null;
  };
  const assets = (loan.loan_assets ?? []) as unknown as Asset[];
  const assetPhotos = (loan.loan_asset_photos ?? []) as unknown as AssetPhoto[];
  const kycDocs = (loan.customer_kyc ?? []) as unknown as KycDoc[];
  const charges = (loan.loan_charges ?? []) as unknown as Charge[];
  const bank = (Array.isArray(loan.loan_bank_details)
    ? loan.loan_bank_details[0]
    : loan.loan_bank_details) as unknown as Bank | null;
  const schedule = query.data?.schedule ?? [];

  type LoanProfile = {
    first_name: string;
    last_name: string;
    username: string;
  };
  type LoanApprovalItem = {
    id: string;
    decision: string;
    sanctioned_amount: number | null;
    roi: number | null;
    tenure_months: number | null;
    remarks: string | null;
    created_at: string;
    profiles: LoanProfile | null;
  };
  type LoanDetailExtension = {
    creator: LoanProfile | null;
    approver: LoanProfile | null;
    approvals: LoanApprovalItem[];
    approved_at?: string | null;
    remarks?: string | null;
  };

  const loanDetail = loan as unknown as typeof loan & LoanDetailExtension;
  const creator = loanDetail.creator;
  const approver = loanDetail.approver;
  const approvals = loanDetail.approvals ?? [];
  const latestApproval = approvals[0] || null;
  const approverRemarks = latestApproval?.remarks || loanDetail.remarks || null;
  const approvedDate = latestApproval?.created_at || loanDetail.approved_at || loan.updated_at;

  const creatorName = creator
    ? `${creator.first_name} ${creator.last_name}`.trim() || creator.username
    : null;
  const approverName = latestApproval?.profiles
    ? `${latestApproval.profiles.first_name} ${latestApproval.profiles.last_name}`.trim() ||
      latestApproval.profiles.username
    : approver
      ? `${approver.first_name} ${approver.last_name}`.trim() || approver.username
      : null;

  return (
    <div className="space-y-4">
      <PageToolbar>
        <div className="mr-auto">
          <p className="num text-base font-semibold text-foreground">Loan {loan.loan_id}</p>
          <p className="text-xs text-muted-foreground">
            Packet {loan.packet_number} · Loan Date {formatDate(loan.loan_date || loan.created_at)}
            {creatorName ? ` · Created by ${creatorName}` : ""}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/loans">
            <ArrowLeft className="mr-2 size-4" />
            Back to loans
          </Link>
        </Button>
        {loan.status === "draft" ? (
          <Button asChild className="bg-blue-600 hover:bg-blue-700 text-white">
            <Link to="/loans/new" search={{ draftId: loan.loan_id, type: undefined }}>
              <FileText className="mr-2 size-4" />
              Edit Draft
            </Link>
          </Button>
        ) : null}
        {["approved", "disbursed", "active", "closed"].includes(loan.status) ? (
          <Button asChild className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white">
            <Link to="/loan-print/$loanId" params={{ loanId: loan.loan_id }}>
              <Printer className="mr-2 size-4" />
              Get Sanction Letter
            </Link>
          </Button>
        ) : null}
      </PageToolbar>

      {/* Approval & Decision Notice */}
      {["approved", "disbursed", "active", "closed"].includes(loan.status) &&
      (latestApproval || approverName || approverRemarks) ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="size-5 text-emerald-600 mt-0.5 shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-emerald-900">
                  Loan Approved {approverName ? `by ${approverName}` : ""}
                </p>
                <span className="text-xs text-emerald-700">{formatDate(approvedDate)}</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 pt-1 text-xs text-emerald-800">
                <div>
                  <span className="text-emerald-600/90 font-medium block">Approved Amount</span>
                  <span className="font-bold text-sm text-emerald-950">
                    {formatCurrency(Number(latestApproval?.sanctioned_amount ?? loan.loan_amount))}
                  </span>
                </div>
                <div>
                  <span className="text-emerald-600/90 font-medium block">
                    Approved Interest Rate
                  </span>
                  <span className="font-bold text-sm text-emerald-950">
                    {formatNumber(Number(latestApproval?.roi ?? loan.roi))}% p.a.
                  </span>
                </div>
                <div>
                  <span className="text-emerald-600/90 font-medium block">Tenure</span>
                  <span className="font-bold text-sm text-emerald-950">
                    {latestApproval?.tenure_months ?? loan.tenure_months} months
                  </span>
                </div>
                <div>
                  <span className="text-emerald-600/90 font-medium block">EMI Amount</span>
                  <span className="num font-bold text-sm text-emerald-950">
                    {formatCurrency(
                      periodicInterest(
                        Number(latestApproval?.sanctioned_amount ?? loan.loan_amount),
                        Number(latestApproval?.roi ?? loan.roi),
                        1,
                      ),
                    )}
                  </span>
                </div>
              </div>
              {approverRemarks ? (
                <div className="mt-2 rounded-xl bg-white/80 p-2.5 border border-emerald-200/60 text-xs">
                  <span className="font-semibold text-emerald-900">Approver Remark: </span>
                  <span className="text-emerald-800">{approverRemarks}</span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : loan.status === "rejected" ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="size-5 text-rose-600 mt-0.5 shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-rose-900">
                  Loan Application Rejected {approverName ? `by ${approverName}` : ""}
                </p>
                <span className="text-xs text-rose-700">
                  {formatDate(latestApproval?.created_at || loan.updated_at)}
                </span>
              </div>
              {approverRemarks ? (
                <div className="mt-2 rounded-xl bg-white/80 p-2.5 border border-rose-200/60 text-xs">
                  <span className="font-semibold text-rose-900">Rejection Reason / Remark: </span>
                  <span className="text-rose-800">{approverRemarks}</span>
                </div>
              ) : (
                <p className="text-xs text-rose-800">No rejection remark was recorded.</p>
              )}
            </div>
          </div>
        </div>
      ) : loan.status === "submitted" ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <Clock className="size-5 text-amber-600 mt-0.5 shrink-0" />
            <div className="space-y-1 flex-1">
              <p className="text-sm font-semibold text-amber-900">Awaiting Credit Approval</p>
              <p className="text-xs text-amber-800">
                This application was submitted {creatorName ? `by ${creatorName}` : ""} and is
                pending review by the credit manager.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <Card className="p-5 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3.5">
            {customer?.photo_url ? (
              <a
                href={customer.photo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="relative group shrink-0"
                title="View customer photograph"
              >
                <img
                  src={customer.photo_url}
                  alt={fullName(customer)}
                  className="size-14 rounded-2xl object-cover border-2 border-white shadow-xs ring-1 ring-slate-200"
                />
                <span className="absolute inset-0 bg-slate-900/50 rounded-2xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[10px] font-semibold">
                  View
                </span>
              </a>
            ) : null}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="font-semibold">
                  {LOAN_STATUS_LABELS[loan.status] ?? loan.status}
                </Badge>
                <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#1e3a8a] border border-blue-200">
                  Loan ID: {loan.loan_id}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  Packet: {loan.packet_number}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  Loan Date: {formatDate(loan.loan_date || loan.created_at)}
                </span>
              </div>
              <p className="text-lg font-bold text-slate-800 mt-1.5">
                {customer ? fullName(customer) : "—"}
              </p>
            </div>
          </div>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Row label="Loan date" value={formatDate(loan.loan_date || loan.created_at)} />
          <Row label="Customer" value={customer ? fullName(customer) : "—"} />
          <Row label="Mobile" value={customer?.mobile ?? "—"} />
          <Row label="Created by" value={creatorName ?? "—"} />
          {approverName ? <Row label="Approved by" value={approverName} /> : null}
          <Row label="Loan amount" value={formatCurrency(Number(loan.loan_amount))} />
          <Row label="Net disbursement" value={formatCurrency(Number(loan.net_disbursement))} />
          <Row label="22C weight" value={`${formatNumber(Number(loan.total_22c_weight), 2)} g`} />
          <Row
            label="Gross weight"
            value={`${formatNumber(Number(loan.total_gross_weight), 2)} g`}
          />
          <Row label="RPG" value={`${formatCurrency(Number(loan.gold_rate_per_gram))}/g`} />
          <Row label="Gold value" value={formatCurrency(Number(loan.total_gold_value))} />
          <Row label="Rate of interest" value={`${formatNumber(Number(loan.roi))}% p.a.`} />
          <Row label="Tenure" value={`${loan.tenure_months} months`} />
          <Row label="Maturity" value={formatDate(loan.maturity_date)} />
          <Row label="Processing fees" value={formatCurrency(Number(loan.total_charges))} />
          <Row label="Purpose" value={customer?.purpose_of_loan ?? "—"} />
        </dl>
      </Card>

      <LoanServicing
        applicationId={loan.id}
        loanId={loan.loan_id}
        status={loan.status}
        sanctionedAmount={Number(loan.loan_amount)}
        roi={Number(loan.roi)}
        disbursedAt={loan.disbursed_at || loan.created_at}
        customerName={customer ? fullName(customer) : "—"}
        mobile={customer?.mobile || "—"}
      />

      <Card className="p-5 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <p className="field-label">Pledged ornaments</p>
        <div className="mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Ornament</TableHead>
                <TableHead className="w-20">Carat</TableHead>
                <TableHead className="w-16">Qty</TableHead>
                <TableHead className="text-right">Gross (g)</TableHead>
                <TableHead className="text-right">Net (g)</TableHead>
                <TableHead className="text-right">22C (g)</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assets.map((asset) => (
                <TableRow key={asset.id}>
                  <TableCell className="num">{asset.sr_no}</TableCell>
                  <TableCell>{asset.other_ornament_name || asset.item_name}</TableCell>
                  <TableCell className="num">{asset.carat}C</TableCell>
                  <TableCell className="num">{asset.quantity}</TableCell>
                  <TableCell className="num text-right">
                    {formatNumber(Number(asset.gross_weight), 2)}
                  </TableCell>
                  <TableCell className="num text-right">
                    {formatNumber(Number(asset.net_weight), 2)}
                  </TableCell>
                  <TableCell className="num text-right">
                    {formatNumber(Number(asset.weight_22c), 2)}
                  </TableCell>
                  <TableCell className="num text-right font-medium">
                    {formatCurrency(Number(asset.amount))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Attached Media & KYC Documents */}
      <Card className="p-6 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-6">
        <div>
          <h3 className="text-base font-semibold text-slate-800">Attached Media & KYC Documents</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Photographs and identity proofs uploaded during loan origination.
          </p>
        </div>

        {/* Ornament Photographs */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <ImageIcon className="size-4 text-amber-600" />
            <span>Pledged Ornament Photographs ({assetPhotos.length})</span>
          </div>

          {assetPhotos.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {assetPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="group relative rounded-xl border border-slate-200/80 bg-slate-50/50 overflow-hidden shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                    {photo.signed_url ? (
                      <img
                        src={photo.signed_url}
                        alt={photo.caption || photo.file_name || "Pledged ornament photo"}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <ImageIcon className="size-8" />
                      </div>
                    )}
                    {photo.signed_url ? (
                      <a
                        href={photo.signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 text-white text-xs font-semibold"
                      >
                        <ZoomIn className="size-4" />
                        <span>View</span>
                      </a>
                    ) : null}
                  </div>
                  {photo.caption || photo.file_name ? (
                    <div className="p-2 text-[11px] font-medium text-slate-600 truncate border-t border-slate-100">
                      {photo.caption || photo.file_name}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">
              No ornament photographs uploaded for this loan.
            </p>
          )}
        </div>

        {/* KYC Documents */}
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <FileText className="size-4 text-blue-600" />
            <span>Customer KYC Documents ({kycDocs.length})</span>
          </div>

          {kycDocs.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {kycDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-2xs hover:border-blue-200 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 capitalize truncate">
                        {doc.document_type ? doc.document_type.replace(/_/g, " ") : "Document"}
                      </p>
                      <p className="text-xs font-medium text-slate-600 num mt-0.5">
                        {doc.document_number || "—"}
                      </p>
                      {doc.file_name ? (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {doc.file_name}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {doc.signed_url ? (
                    <Button asChild size="sm" variant="outline" className="shrink-0 h-8 text-xs">
                      <a href={doc.signed_url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1 size-3.5" />
                        View
                      </a>
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-400">File missing</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">
              No KYC documents uploaded for this customer.
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <p className="field-label">Charges</p>
          {charges.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {charges.map((charge) => (
                <li key={charge.id} className="flex justify-between border-b border-border pb-2">
                  <span>{charge.name}</span>
                  <span className="num font-medium">{formatCurrency(Number(charge.amount))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No charges applied.</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="field-label">Disbursement account</p>
          {bank ? (
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              <Row label="Bank" value={bank.bank_name ?? "—"} />
              <Row label="Account holder" value={bank.account_holder_name ?? "—"} />
              <Row label="Account number" value={bank.account_number ?? "—"} />
              <Row label="IFSC" value={bank.ifsc_code ?? "—"} />
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              No bank account recorded — disbursal mode is {String(loan.disbursal_mode)}.
            </p>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <p className="field-label">Interest schedule</p>
        <div className="mt-3 max-h-96 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">#</TableHead>
                <TableHead>Due date</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Principal</TableHead>
                <TableHead className="text-right">Total due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedule.map((row) => (
                <TableRow key={row.installmentNo}>
                  <TableCell className="num">{row.installmentNo}</TableCell>
                  <TableCell>{formatDate(row.dueDate)}</TableCell>
                  <TableCell className="num text-right">{formatCurrency(row.interest)}</TableCell>
                  <TableCell className="num text-right">{formatCurrency(row.principal)}</TableCell>
                  <TableCell className="num text-right font-medium">
                    {formatCurrency(row.totalDue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="field-label">{label}</dt>
      <dd className="num mt-1 text-sm font-medium text-foreground">{value || "—"}</dd>
    </div>
  );
}
