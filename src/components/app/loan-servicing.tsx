import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Loader2,
  Printer,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import fujiLogoImg from "@/assets/fuji-logo.png";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DecimalInput } from "@/components/ui/decimal-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useStaff } from "@/hooks/use-staff";
import { formatCurrency, formatDate, toISODate } from "@/lib/format";
import { round } from "@/lib/gold";
import {
  getForeclosureStatement,
  getLoanPosition,
  postReceipt,
  type ReceiptData,
} from "@/lib/servicing.functions";

type LoanServicingProps = {
  applicationId: string;
  loanId: string;
  status: string;
  sanctionedAmount?: number;
  roi?: number;
  disbursedAt?: string;
  customerName?: string;
  mobile?: string;
};

type PaymentOption = "interest" | "principal";

export function LoanServicing({
  applicationId,
  loanId,
  status,
  sanctionedAmount = 0,
  roi = 12,
  disbursedAt,
  customerName = "Valued Customer",
  mobile = "—",
}: LoanServicingProps) {
  const queryClient = useQueryClient();
  const { can, isSuperUser } = useStaff();

  const fetchPosition = useServerFn(getLoanPosition);
  const recordPayment = useServerFn(postReceipt);
  const fetchForeclosure = useServerFn(getForeclosureStatement);

  // Modal states
  const [collectPaymentOpen, setCollectPaymentOpen] = useState(false);
  const [paymentOption, setPaymentOption] = useState<PaymentOption>("interest");
  const [amount, setAmount] = useState(0);
  const [txnDate, setTxnDate] = useState(toISODate(new Date()));
  const [paymentMode, setPaymentMode] = useState<"cash" | "bank_transfer">("cash");
  const [reference, setReference] = useState("");

  // Post-payment receipt modal state
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  // Statement modal state
  const [statementOpen, setStatementOpen] = useState(false);

  // Foreclosure modal state
  const [foreclosureOpen, setForeclosureOpen] = useState(false);
  const [forecloseConfirmOpen, setForecloseConfirmOpen] = useState(false);

  const query = useQuery({
    queryKey: ["loan-position", applicationId],
    queryFn: () => fetchPosition({ data: { applicationId } }),
  });

  const foreclosureQuery = useQuery({
    queryKey: ["loan-foreclosure", applicationId],
    queryFn: () => fetchForeclosure({ data: { applicationId } }),
    enabled: foreclosureOpen || forecloseConfirmOpen,
  });

  const canService = can("repayment.create") || isSuperUser;
  const live = ["active", "disbursed", "partially_paid"].includes(status);

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["loan-position", applicationId] });
    queryClient.invalidateQueries({ queryKey: ["loan-foreclosure", applicationId] });
    queryClient.invalidateQueries({ queryKey: ["loan", loanId] });
    queryClient.invalidateQueries({ queryKey: ["loans"] });
  }

  const paymentMutation = useMutation({
    mutationFn: async () => {
      const kind = paymentOption === "interest" ? "interest" : "principal";
      return recordPayment({
        data: {
          applicationId,
          kind,
          amount,
          txnDate,
          paymentMode,
          reference: reference.trim(),
        },
      });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setCollectPaymentOpen(false);
      setActiveReceipt(result.receipt);
      setReceiptModalOpen(true);
      setAmount(0);
      setReference("");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const forecloseMutation = useMutation({
    mutationFn: async () => {
      const fclAmt = foreclosureQuery.data?.closure?.totalClosureAmount ?? 0;
      return recordPayment({
        data: {
          applicationId,
          kind: "foreclosure",
          amount: fclAmt,
          txnDate,
          paymentMode,
          reference: reference.trim() || `FCL-SETTLE-${loanId}`,
        },
      });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setForecloseConfirmOpen(false);
      setForeclosureOpen(false);
      setActiveReceipt(result.receipt);
      setReceiptModalOpen(true);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (query.isLoading) return <Skeleton className="h-56 w-full rounded-2xl" />;
  const position = query.data?.position;
  if (!position) return null;
  const transactions = query.data?.transactions ?? [];

  // Monthly scheduled interest calculation
  const monthlyScheduledInterest = round(
    ((position.principalOutstanding || sanctionedAmount) * (roi || 12)) / 1200.0,
    2,
  );

  return (
    <Card className="p-5 rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      {/* Print target stylesheet */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .print-target, .print-target * {
            visibility: visible !important;
          }
          .print-target {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 12mm 15mm !important;
            background: white !important;
            color: #000 !important;
            z-index: 999999 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="text-base font-bold text-slate-900">Loan Servicing &amp; Ledger</p>
          <p className="text-xs text-slate-500">
            Real-time balance, interest accruals, repayments, and settlement calculator.
          </p>
        </div>

        {/* Action Buttons as requested: Collect Payment, Get Statement, Get Foreclosure */}
        <div className="flex flex-wrap items-center gap-2">
          {live && canService ? (
            <Button
              size="sm"
              onClick={() => {
                setPaymentOption("interest");
                setAmount(0);
                setCollectPaymentOpen(true);
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
            >
              <CreditCard className="mr-1.5 size-4" />
              Collect Payment
            </Button>
          ) : null}

          {["approved", "disbursed", "active", "partially_paid", "closed"].includes(status) ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStatementOpen(true)}
              className="border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
            >
              <FileText className="mr-1.5 size-4 text-blue-600" />
              Get Statement
            </Button>
          ) : null}

          {live ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setForeclosureOpen(true)}
              className="border-amber-300 text-amber-900 bg-amber-50/50 hover:bg-amber-100/60 font-medium"
            >
              <Calculator className="mr-1.5 size-4 text-amber-700" />
              Get Foreclosure
            </Button>
          ) : null}
        </div>
      </div>

      {/* Financial Position Stats Grid */}
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          label="Principal Outstanding"
          value={formatCurrency(position.principalOutstanding)}
          note="Reduced via Part Payments"
        />
        <Figure
          label="Interest Accrued as on Date"
          value={formatCurrency(position.interestAccrued)}
          note={`Accrued for ${position.accrualDays} day(s)`}
        />
        <Figure
          label="Total Interest Collected"
          value={formatCurrency(position.interestCollected)}
          note="Deposited by Customer"
        />
        <Figure
          label="Foreclosure Settlement Today"
          value={formatCurrency(position.settlementAmount)}
          highlight
          note="Principal + Live Interest"
        />
      </dl>

      <p className="mt-2 text-[11px] text-slate-500">
        Interest accrues continuously from {formatDate(position.accrualFromDate)}. Every figure is
        dynamically computed from double-entry ledger transactions.
      </p>

      {/* Ledger Transactions Table */}
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
        {transactions.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No ledger transactions posted yet.
          </p>
        ) : (
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="text-xs font-bold text-slate-700">Date</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Type</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Mode</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Reference</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 text-right">
                  Principal
                </TableHead>
                <TableHead className="text-xs font-bold text-slate-700 text-right">
                  Interest
                </TableHead>
                <TableHead className="text-xs font-bold text-slate-700 text-right">
                  Amount
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((t) => {
                const alloc = t.loan_transaction_allocations ?? [];
                const principal = alloc.reduce((s, a) => s + Number(a.principal ?? 0), 0);
                const interest = alloc.reduce((s, a) => s + Number(a.interest ?? 0), 0);
                return (
                  <TableRow key={t.id} className="text-xs hover:bg-slate-50/50">
                    <TableCell className="font-medium">{formatDate(t.txn_date)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-[10px] py-0 px-1.5 uppercase">
                        {t.txn_type.replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="capitalize text-slate-600">
                      {t.payment_mode ?? "—"}
                    </TableCell>
                    <TableCell className="num text-slate-600">{t.reference ?? "—"}</TableCell>
                    <TableCell className="num text-right font-medium text-emerald-700">
                      {principal > 0 ? formatCurrency(principal) : "—"}
                    </TableCell>
                    <TableCell className="num text-right font-medium text-blue-700">
                      {interest > 0 ? formatCurrency(interest) : "—"}
                    </TableCell>
                    <TableCell className="num text-right font-bold text-slate-900">
                      {formatCurrency(Number(t.amount))}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* 1. COLLECT PAYMENT MODAL */}
      <Dialog open={collectPaymentOpen} onOpenChange={setCollectPaymentOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900">
              Collect Loan Repayment
            </DialogTitle>
            <DialogDescription>
              Record customer payment against Gold Loan A/c <strong>{loanId}</strong>.
            </DialogDescription>
          </DialogHeader>

          {/* 2 Options: Deposit in Interest vs Deposit in Principal */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setPaymentOption("interest");
                setAmount(monthlyScheduledInterest);
              }}
              className={`rounded-xl border p-3 text-left transition-all ${
                paymentOption === "interest"
                  ? "border-blue-600 bg-blue-50/70 shadow-xs ring-1 ring-blue-600"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Deposit in Interest</span>
                {paymentOption === "interest" ? (
                  <CheckCircle2 className="size-4 text-blue-600" />
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                Upcoming Monthly Interest:{" "}
                <strong className="text-slate-800">
                  {formatCurrency(monthlyScheduledInterest)}
                </strong>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setPaymentOption("principal");
                setAmount(0);
              }}
              className={`rounded-xl border p-3 text-left transition-all ${
                paymentOption === "principal"
                  ? "border-emerald-600 bg-emerald-50/70 shadow-xs ring-1 ring-emerald-600"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Deposit in Principal</span>
                {paymentOption === "principal" ? (
                  <CheckCircle2 className="size-4 text-emerald-600" />
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                Balance Principal:{" "}
                <strong className="text-slate-800">
                  {formatCurrency(position.principalOutstanding)}
                </strong>
              </p>
            </button>
          </div>

          {/* Guidance note as instructed */}
          <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600 border border-slate-200/80">
            {paymentOption === "interest" ? (
              <p>
                <strong>Interest Rule:</strong> If payment is less than monthly interest of{" "}
                {formatCurrency(monthlyScheduledInterest)}, the remaining balance is marked as{" "}
                <span className="text-rose-600 font-semibold">Interest Due</span> (even a single
                paise short triggers penal interest). Payments exceeding monthly interest are
                credited as <span className="text-blue-600 font-semibold">Advance Interest</span>.
              </p>
            ) : (
              <p>
                <strong>Principal Reduction:</strong> Applied directly to reduce outstanding
                principal balance. System automatically recalculates the future interest schedule.
              </p>
            )}
          </div>

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amt" className="text-xs font-semibold">
                Amount Received (₹)
              </Label>
              <DecimalInput
                id="pay-amt"
                decimals={2}
                min={0}
                blankWhenZero
                value={amount}
                onValueChange={setAmount}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-dt" className="text-xs font-semibold">
                Receipt Date
              </Label>
              <Input
                id="pay-dt"
                type="date"
                value={txnDate}
                onChange={(e) => setTxnDate(e.target.value)}
                className="text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Payment Mode</Label>
              <Select
                value={paymentMode}
                onValueChange={(v) => setPaymentMode(v as "cash" | "bank_transfer")}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer / UPI / NEFT</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref" className="text-xs font-semibold">
                Reference / UTR
              </Label>
              <Input
                id="pay-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={
                  paymentMode === "cash" ? "Cash voucher (optional)" : "Mandatory UTR number"
                }
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" size="sm" onClick={() => setCollectPaymentOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={amount <= 0 || paymentMutation.isPending}
              onClick={() => paymentMutation.mutate()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {paymentMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" /> Recording…
                </>
              ) : (
                `Post ${paymentOption === "interest" ? "Interest" : "Principal"} Payment`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2. PAYMENT RECEIPT MODAL (Download / Print) */}
      <Dialog open={receiptModalOpen} onOpenChange={setReceiptModalOpen}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto p-0">
          <div className="p-6 bg-white print-target" id="printable-receipt">
            {/* Header with Fuji Logo and Company Name */}
            <div className="flex items-center justify-between border-b-2 border-[#1e3a8a] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="size-12 rounded-lg bg-white p-1 border border-slate-200 shrink-0">
                  <img
                    src={fujiLogoImg}
                    alt="Fuji Global Finance"
                    className="size-full object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-base font-black uppercase text-[#1e3a8a] tracking-tight">
                    FUJI GLOBAL FINANCE PRIVATE LIMITED
                  </h2>
                  <p className="text-[10px] font-semibold text-[#b45309] uppercase tracking-wider">
                    Payment Receipt
                  </p>
                  <p className="text-[9px] text-slate-500">
                    Registered Office: 1st Floor, Diamond Tower 2, New Market Trade Center, Bhilwara
                    - 311001
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block rounded bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#1e3a8a] border border-blue-200">
                  {activeReceipt?.receiptNo || "RECEIPT"}
                </span>
                <p className="mt-1 text-[10px] text-slate-500">
                  Date: {activeReceipt ? formatDate(activeReceipt.date) : "—"}
                </p>
              </div>
            </div>

            {/* Receipt Content Details */}
            {activeReceipt ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Customer Name:</span>
                    <strong className="text-slate-900 text-sm">{activeReceipt.customerName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Loan Account Number:</span>
                    <strong className="text-[#1e3a8a] text-sm">{activeReceipt.loanId}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Contact Mobile:</span>
                    <span className="font-semibold text-slate-800">{activeReceipt.mobile}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Payment Mode:</span>
                    <span className="font-semibold text-slate-800">
                      {activeReceipt.paymentMode}{" "}
                      {activeReceipt.reference ? `(Ref: ${activeReceipt.reference})` : ""}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-600 font-medium">Payment Transaction Type:</span>
                    <span className="font-bold text-[#1e3a8a]">{activeReceipt.paymentType}</span>
                  </div>

                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-600 font-medium">Amount Received:</span>
                    <strong className="text-base text-emerald-700">
                      {formatCurrency(activeReceipt.amount)}
                    </strong>
                  </div>

                  <div className="pt-1">
                    <span className="text-slate-500 text-[11px] block">Amount in Words:</span>
                    <strong className="text-slate-900 italic text-[11px]">
                      {activeReceipt.amountInWords}
                    </strong>
                  </div>
                </div>

                {/* Footer with Contact Details & System Generated Disclaimer */}
                <div className="pt-4 border-t border-slate-200 text-center space-y-1">
                  <p className="text-[10px] text-slate-500 italic">
                    This is a computer generated receipt and does not require a physical signature.
                  </p>
                  <p className="text-xs font-bold text-slate-800">Connect with us</p>
                  <p className="text-[11px] font-semibold text-[#1e3a8a]">
                    www.fujiglobalfinance.com | 01482-310176
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter className="p-4 bg-slate-50 border-t border-slate-200 no-print flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReceiptModalOpen(false)}
              className="text-xs"
            >
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              className="bg-[#1e3a8a] text-white hover:bg-[#1e40af] text-xs font-semibold"
            >
              <Printer className="mr-1.5 size-4" /> Print / Save as PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3. GET STATEMENT MODAL (Download / Print) */}
      <Dialog open={statementOpen} onOpenChange={setStatementOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0">
          <div className="p-6 bg-white print-target" id="printable-statement">
            {/* Same Header as Sanction Letter */}
            <div className="flex items-center justify-between border-b-2 border-[#1e3a8a] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="size-12 rounded-lg bg-white p-1 border border-slate-200 shrink-0">
                  <img
                    src={fujiLogoImg}
                    alt="Fuji Global Finance"
                    className="size-full object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-base font-black uppercase text-[#1e3a8a] tracking-tight">
                    FUJI GLOBAL FINANCE PRIVATE LIMITED
                  </h2>
                  <p className="text-[10px] font-semibold text-[#b45309] uppercase tracking-wider">
                    Statement of Account
                  </p>
                  <p className="text-[9px] text-slate-500">
                    Registered Office: 1st Floor, Diamond Tower 2, New Market Trade Center, Bhilwara
                    - 311001
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block rounded bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#1e3a8a] border border-blue-200">
                  Loan No: {loanId}
                </span>
                <p className="mt-1 text-[10px] text-slate-500">
                  Statement Date: {formatDate(new Date())}
                </p>
              </div>
            </div>

            {/* Basic Details in Content Area as requested */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px]">Customer Name:</span>
                <strong className="text-slate-900">{customerName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Contact Mobile:</span>
                <span className="font-semibold text-slate-800">{mobile}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Loan Account ID:</span>
                <strong className="text-[#1e3a8a]">{loanId}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Sanctioned Loan Amount:</span>
                <strong className="text-slate-900">{formatCurrency(sanctionedAmount)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Rate of Interest:</span>
                <span className="font-semibold text-slate-800">{roi} % p.a.</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Disbursement Date:</span>
                <span className="font-semibold text-slate-800">
                  {disbursedAt ? formatDate(disbursedAt) : "—"}
                </span>
              </div>
            </div>

            {/* Statement Table */}
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="text-[11px] font-bold text-slate-700">Date</TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-700">Type</TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-700">Mode</TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-700">
                      Reference
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-700 text-right">
                      Principal (₹)
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-700 text-right">
                      Interest (₹)
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-700 text-right">
                      Amount (₹)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-6 text-center text-xs text-slate-500">
                        No transactions recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    transactions.map((t) => {
                      const alloc = t.loan_transaction_allocations ?? [];
                      const p = alloc.reduce((s, a) => s + Number(a.principal ?? 0), 0);
                      const i = alloc.reduce((s, a) => s + Number(a.interest ?? 0), 0);
                      return (
                        <TableRow key={t.id} className="text-[11px]">
                          <TableCell className="font-medium">{formatDate(t.txn_date)}</TableCell>
                          <TableCell className="capitalize">
                            {t.txn_type.replace(/_/g, " ")}
                          </TableCell>
                          <TableCell className="capitalize">{t.payment_mode ?? "—"}</TableCell>
                          <TableCell className="num">{t.reference ?? "—"}</TableCell>
                          <TableCell className="num text-right text-emerald-700">
                            {p > 0 ? formatCurrency(p) : "—"}
                          </TableCell>
                          <TableCell className="num text-right text-blue-700">
                            {i > 0 ? formatCurrency(i) : "—"}
                          </TableCell>
                          <TableCell className="num text-right font-bold">
                            {formatCurrency(Number(t.amount))}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                  <TableRow className="bg-slate-50/90 font-bold text-[11px] border-t-2 border-slate-300">
                    <TableCell colSpan={4} className="text-slate-800">
                      Balance Position:
                    </TableCell>
                    <TableCell className="text-right text-emerald-800">
                      {formatCurrency(position.principalRepaid)}
                    </TableCell>
                    <TableCell className="text-right text-blue-800">
                      {formatCurrency(position.interestCollected)}
                    </TableCell>
                    <TableCell className="text-right text-slate-900">
                      {formatCurrency(position.principalOutstanding)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            {/* Same Footer as Sanction Letter */}
            <footer className="mt-6 pt-4 border-t border-[#1e3a8a] text-center text-[11px] text-slate-600 space-y-1">
              <p className="font-bold text-slate-800">Connect with us</p>
              <p className="font-semibold text-slate-700">
                www.fujiglobalfinance.com | 01482-310176
              </p>
            </footer>
          </div>

          <DialogFooter className="p-4 bg-slate-50 border-t border-slate-200 no-print flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStatementOpen(false)}
              className="text-xs"
            >
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              className="bg-[#1e3a8a] text-white hover:bg-[#1e40af] text-xs font-semibold"
            >
              <Printer className="mr-1.5 size-4" /> Print / Save as PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 4. GET FORECLOSURE MODAL (Download / Print / Settle) */}
      <Dialog open={foreclosureOpen} onOpenChange={setForeclosureOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0">
          <div className="p-6 bg-white print-target" id="printable-foreclosure">
            {/* Same Header as Sanction Letter */}
            <div className="flex items-center justify-between border-b-2 border-[#1e3a8a] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="size-12 rounded-lg bg-white p-1 border border-slate-200 shrink-0">
                  <img
                    src={fujiLogoImg}
                    alt="Fuji Global Finance"
                    className="size-full object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-base font-black uppercase text-[#1e3a8a] tracking-tight">
                    FUJI GLOBAL FINANCE PRIVATE LIMITED
                  </h2>
                  <p className="text-[10px] font-semibold text-[#b45309] uppercase tracking-wider">
                    Foreclosure Statement &amp; Settlement Quotation
                  </p>
                  <p className="text-[9px] text-slate-500">
                    Registered Office: 1st Floor, Diamond Tower 2, New Market Trade Center, Bhilwara
                    - 311001
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block rounded bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900 border border-amber-200">
                  Loan No: {loanId}
                </span>
                <p className="mt-1 text-[10px] text-slate-500">
                  As on Date: {formatDate(new Date())}
                </p>
              </div>
            </div>

            {foreclosureQuery.isLoading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <Loader2 className="mx-auto size-6 animate-spin text-amber-600 mb-2" />
                Calculating foreclosure breakdown as on date…
              </div>
            ) : foreclosureQuery.data?.closure ? (
              <div className="mt-4 space-y-4">
                {/* Basic Details in Content Area as requested */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Customer Name:</span>
                    <strong className="text-slate-900">{customerName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Mobile:</span>
                    <span className="font-semibold text-slate-800">{mobile}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Loan ID:</span>
                    <strong className="text-[#1e3a8a]">{loanId}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">
                      Sanctioned Loan Amount:
                    </span>
                    <strong className="text-slate-900">{formatCurrency(sanctionedAmount)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Base ROI:</span>
                    <span className="font-semibold text-slate-800">{roi} % p.a.</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Penal ROI Addition:</span>
                    <span className="font-bold text-amber-700">
                      +{foreclosureQuery.data.closure.penalRoiAddition} % p.a.
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Effective Closure ROI:</span>
                    <span className="font-bold text-slate-900">
                      {foreclosureQuery.data.closure.effectiveRoi} % p.a.
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Disbursement Date:</span>
                    <span className="font-semibold text-slate-800">
                      {disbursedAt ? formatDate(disbursedAt) : "—"}
                    </span>
                  </div>
                </div>

                {/* Foreclosure Calculation Overview */}
                <div className="rounded-xl border-2 border-amber-200 bg-amber-50/40 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 border-b border-amber-200 pb-2 flex items-center justify-between">
                    <span>Foreclosure Calculation as on Date</span>
                    <span className="text-[10px] text-amber-800">
                      Accrual Days: {foreclosureQuery.data.closure.accrualDays} Day(s)
                    </span>
                  </h3>

                  <div className="mt-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1 border-b border-amber-100">
                      <span className="text-slate-700">1. Principal Outstanding</span>
                      <strong className="num text-slate-900 font-semibold">
                        {formatCurrency(foreclosureQuery.data.closure.principalOutstanding)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-amber-100">
                      <span className="text-slate-700">
                        2. Interest as on Date (Base ROI {foreclosureQuery.data.closure.baseRoi}%)
                      </span>
                      <strong className="num text-slate-900 font-semibold">
                        {formatCurrency(foreclosureQuery.data.closure.interestDueAsOnDate)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-amber-100">
                      <span className="text-slate-700">
                        3. Penal Interest (+{foreclosureQuery.data.closure.penalRoiAddition}% penal
                        rate)
                      </span>
                      <strong className="num text-amber-800 font-semibold">
                        {formatCurrency(foreclosureQuery.data.closure.penalInterestAsOnDate)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between pt-2 text-sm font-bold">
                      <span className="text-slate-900">Total Foreclosure Settlement Amount:</span>
                      <strong className="num text-base font-black text-amber-900">
                        {formatCurrency(foreclosureQuery.data.closure.totalClosureAmount)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* 30-Day Installment Cycles Breakdown Overview */}
                <div>
                  <h4 className="text-xs font-bold text-slate-800 mb-1.5">
                    Installment Due Date Cycles &amp; Penal Status:
                  </h4>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-1 px-2">Cycle</th>
                          <th className="py-1 px-2">Due Date</th>
                          <th className="py-1 px-2 text-right">Interest Due</th>
                          <th className="py-1 px-2 text-right">Interest Paid</th>
                          <th className="py-1 px-2 text-center">Status</th>
                          <th className="py-1 px-2 text-right">Penal Addition</th>
                        </tr>
                      </thead>
                      <tbody>
                        {foreclosureQuery.data.closure.cycles.map((c) => (
                          <tr key={c.installmentNo} className="border-b border-slate-100">
                            <td className="py-1 px-2 font-medium">#{c.installmentNo}</td>
                            <td className="py-1 px-2">{formatDate(c.dueDate)}</td>
                            <td className="py-1 px-2 text-right num">
                              {formatCurrency(c.interestDue)}
                            </td>
                            <td className="py-1 px-2 text-right num text-emerald-700">
                              {formatCurrency(c.interestPaid)}
                            </td>
                            <td className="py-1 px-2 text-center">
                              {c.isOverdue ? (
                                <Badge variant="destructive" className="text-[9px] py-0">
                                  OVERDUE
                                </Badge>
                              ) : (
                                <Badge className="bg-emerald-100 text-emerald-800 text-[9px] py-0">
                                  CLEAR
                                </Badge>
                              )}
                            </td>
                            <td className="py-1 px-2 text-right num font-semibold text-amber-800">
                              {c.penalRateAddition > 0 ? `+${c.penalRateAddition}%` : "0%"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Same Footer as Sanction Letter */}
                <footer className="mt-6 pt-4 border-t border-[#1e3a8a] text-center text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">Connect with us</p>
                  <p className="font-semibold text-slate-700">
                    www.fujiglobalfinance.com | 01482-310176
                  </p>
                </footer>
              </div>
            ) : null}
          </div>

          <DialogFooter className="p-4 bg-slate-50 border-t border-slate-200 no-print flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setForeclosureOpen(false)}
              className="text-xs"
            >
              Close
            </Button>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => window.print()}
                variant="outline"
                className="text-xs font-semibold"
              >
                <Printer className="mr-1.5 size-4" /> Print / Save as PDF
              </Button>
              {canService ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setTxnDate(toISODate(new Date()));
                    setForecloseConfirmOpen(true);
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  Settle &amp; Close Loan
                </Button>
              ) : null}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Settle & Foreclose Confirmation Dialog */}
      <Dialog open={forecloseConfirmOpen} onOpenChange={setForecloseConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Confirm Foreclosure Settlement
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to record final closure payment for loan{" "}
              <strong>{loanId}</strong>?
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 border border-amber-200">
            <p className="font-semibold">
              Total Settlement Amount:{" "}
              {formatCurrency(foreclosureQuery.data?.closure?.totalClosureAmount ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-amber-800 leading-snug">
              This will mark the loan status as Closed, write the final settlement to the ledger,
              and dispatch the automated closure SMS to the customer.
            </p>
          </div>

          <div className="grid gap-2 pt-1 sm:grid-cols-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Payment Mode</Label>
              <Select
                value={paymentMode}
                onValueChange={(v) => setPaymentMode(v as "cash" | "bank_transfer")}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer / UPI</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Reference</Label>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR / Voucher"
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" size="sm" onClick={() => setForecloseConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={forecloseMutation.isPending}
              onClick={() => forecloseMutation.mutate()}
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              {forecloseMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" /> Closing Loan…
                </>
              ) : (
                "Confirm & Close Loan"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Figure({
  label,
  value,
  note,
  highlight = false,
}: {
  label: string;
  value: string;
  note?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 transition-all ${
        highlight ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-slate-50/60"
      }`}
    >
      <dt className="text-xs font-semibold text-slate-500 uppercase tracking-wider text-[10px]">
        {label}
      </dt>
      <dd
        className={`num mt-1 text-lg font-bold ${highlight ? "text-amber-900" : "text-slate-900"}`}
      >
        {value}
      </dd>
      {note ? <p className="text-[10px] text-slate-400 mt-0.5">{note}</p> : null}
    </div>
  );
}
