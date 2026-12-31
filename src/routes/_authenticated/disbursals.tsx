import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, BanknoteArrowUp, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { AccessGuard } from "@/components/app/access-guard";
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
import { SortHead, useTableSort } from "@/hooks/use-table-sort";
import { useStaff } from "@/hooks/use-staff";
import { formatCurrency, formatDate, fullName, toISODate } from "@/lib/format";
import { disburseLoan, listQueue } from "@/lib/servicing.functions";

export const Route = createFileRoute("/_authenticated/disbursals")({
  head: () => ({
    meta: [
      { title: "Disbursals | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Release sanctioned gold loans: confirm payout mode and reference, then activate the loan account.",
      },
      { property: "og:title", content: "Disbursals | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Pay out sanctioned gold loans and open their servicing accounts.",
      },
    ],
  }),
  component: () => (
    <AccessGuard permission="loan.disburse">
      <DisbursalsPage />
    </AccessGuard>
  ),
});

const NOTES = [500, 200, 100, 50, 20, 10] as const;

type Row = {
  id: string;
  loan_id: string;
  packet_number: string;
  loan_amount: number;
  net_disbursement: number;
  approved_at: string | null;
  loan_date?: string | null;
  created_at: string;
  case_type?: string | null;
  sales_person: { first_name: string; last_name: string; username: string } | null;
  customers: { first_name: string; middle_name: string | null; last_name: string } | null;
};

function DisbursalsPage() {
  const queryClient = useQueryClient();
  const { can, isSuperUser } = useStaff();
  const fetchQueue = useServerFn(listQueue);
  const disburse = useServerFn(disburseLoan);

  const [active, setActive] = useState<Row | null>(null);
  const [paymentMode, setPaymentMode] = useState<"cash" | "bank_transfer" | "split">(
    "bank_transfer",
  );
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(toISODate(new Date()));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [cashAmount, setCashAmount] = useState(0);
  const [bankAmount, setBankAmount] = useState(0);
  const [statutoryConfirmed, setStatutoryConfirmed] = useState(false);
  const [statutoryWarningOpen, setStatutoryWarningOpen] = useState(false);

  const payout = active ? Number(active.net_disbursement) : 0;
  const cashRequired = paymentMode === "cash" ? payout : paymentMode === "split" ? cashAmount : 0;
  const bankRequired =
    paymentMode === "bank_transfer" ? payout : paymentMode === "split" ? bankAmount : 0;
  const cashTotal = NOTES.reduce((acc, note) => acc + note * Number(notes[note] || 0), 0);

  function handleOpenDisburse(row: Row) {
    setActive(row);
    const net = Number(row.net_disbursement);
    setPaymentMode("bank_transfer");
    setCashAmount(0);
    setBankAmount(net);
    setReference("");
    setDate(row.loan_date ? String(row.loan_date).slice(0, 10) : toISODate(new Date()));
    setNotes({});
    setConfirming(false);
    setStatutoryConfirmed(false);
    setStatutoryWarningOpen(false);
  }

  const { data, isLoading } = useQuery({
    queryKey: ["queue", "disbursals"],
    queryFn: () => fetchQueue({ data: { queue: "disbursals" as const } }),
  });

  const mutation = useMutation({
    mutationFn: () => {
      if (!active) throw new Error("No loan selected");
      return disburse({
        data: {
          applicationId: active.id,
          paymentMode,
          reference: reference.trim(),
          disbursementDate: date,
          cashAmount: cashRequired,
          bankAmount: bankRequired,
          denominations:
            cashRequired > 0
              ? Object.fromEntries(
                  NOTES.filter((note) => Number(notes[note] || 0) > 0).map((note) => [
                    String(note),
                    Number(notes[note]),
                  ]),
                )
              : {},
        },
      });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setActive(null);
      setReference("");
      setNotes({});
      setConfirming(false);
      setStatutoryConfirmed(false);
      setStatutoryWarningOpen(false);

      queryClient.invalidateQueries({ queryKey: ["queue"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const allowed = can("loan.disburse") || isSuperUser;
  const { rows, sort, toggle } = useTableSort<Row>(
    (data?.rows ?? []) as unknown as Row[],
    {
      loan_id: (r) => r.loan_id,
      packet_number: (r) => Number(String(r.packet_number).replace(/\D/g, "")),
      case_type: (r) => r.case_type ?? "fresh",
      customer: (r) => (r.customers ? fullName(r.customers) : ""),
      created_by: (r) =>
        r.sales_person ? `${r.sales_person.first_name} ${r.sales_person.last_name}`.trim() : "",
      loan_amount: (r) => Number(r.loan_amount),
      net_disbursement: (r) => Number(r.net_disbursement),
      approved: (r) => r.approved_at ?? r.created_at,
    },
    { key: "approved", direction: "asc" },
  );

  function handleContinue() {
    // If cash payout exceeds statutory limit of Rs 20,000, ask for statutory confirmation
    if (cashRequired > 20000 && !statutoryConfirmed) {
      setStatutoryWarningOpen(true);
      return;
    }
    setConfirming(true);
  }

  const isFormValid =
    !mutation.isPending &&
    (paymentMode === "bank_transfer"
      ? reference.trim() !== ""
      : paymentMode === "cash"
        ? cashTotal === payout
        : Math.abs(cashAmount + bankAmount - payout) < 0.01 &&
          (cashAmount === 0 || cashTotal === cashAmount) &&
          reference.trim() !== "");

  return (
    <>
      <Card className="p-6 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={BanknoteArrowUp}
            title="No loans awaiting disbursal"
            description="Approved loans arrive here for payout with their net disbursement amount."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortHead label="Loan No." sortKey="loan_id" sort={sort} onToggle={toggle} />
                  <SortHead label="Packet" sortKey="packet_number" sort={sort} onToggle={toggle} />
                  <SortHead label="Case Type" sortKey="case_type" sort={sort} onToggle={toggle} />
                  <SortHead label="Customer" sortKey="customer" sort={sort} onToggle={toggle} />
                  <SortHead label="Created By" sortKey="created_by" sort={sort} onToggle={toggle} />
                  <SortHead
                    label="Sanctioned"
                    sortKey="loan_amount"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead
                    label="Net payout"
                    sortKey="net_disbursement"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead label="Approved" sortKey="approved" sort={sort} onToggle={toggle} />
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="num font-medium">
                      <Link
                        to="/loans/$loanId"
                        params={{ loanId: row.loan_id }}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {row.loan_id}
                      </Link>
                    </TableCell>
                    <TableCell className="num">{row.packet_number}</TableCell>
                    <TableCell>
                      {row.case_type === "topup" ? (
                        <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] py-0 font-semibold">
                          Top-Up
                        </Badge>
                      ) : row.case_type === "renewal" ? (
                        <Badge className="bg-blue-100 text-blue-900 border-blue-300 text-[10px] py-0 font-semibold">
                          Renewal
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-slate-700 text-[10px] py-0">
                          Fresh
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{row.customers ? fullName(row.customers) : "—"}</TableCell>
                    <TableCell className="text-xs text-slate-700">
                      {row.sales_person
                        ? `${row.sales_person.first_name} ${row.sales_person.last_name}`.trim() ||
                          row.sales_person.username
                        : "—"}
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatCurrency(Number(row.loan_amount))}
                    </TableCell>
                    <TableCell className="num text-right font-medium">
                      {formatCurrency(Number(row.net_disbursement))}
                    </TableCell>
                    <TableCell>{formatDate(row.approved_at ?? row.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" disabled={!allowed} onClick={() => handleOpenDisburse(row)}>
                        Disburse
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {!allowed ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Only an accountant or super user can release funds.
          </p>
        ) : null}
      </Card>

      {/* Primary Disbursal Dialog */}
      <Dialog
        open={active !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActive(null);
            setConfirming(false);
            setStatutoryWarningOpen(false);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Disburse {active?.loan_id}</DialogTitle>
            <DialogDescription>
              {active
                ? `${formatCurrency(payout)} will be disbursed to ${
                    active.customers ? fullName(active.customers) : "the customer"
                  }. This entry cannot be edited later.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Payment mode</Label>
              <Select
                value={paymentMode}
                onValueChange={(v) => {
                  const mode = v as "cash" | "bank_transfer" | "split";
                  setPaymentMode(mode);
                  setStatutoryConfirmed(false);
                  if (mode === "bank_transfer") {
                    setCashAmount(0);
                    setBankAmount(payout);
                  } else if (mode === "cash") {
                    setCashAmount(payout);
                    setBankAmount(0);
                  } else {
                    setCashAmount(Math.min(20000, payout));
                    setBankAmount(Math.max(0, payout - Math.min(20000, payout)));
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Bank transfer (NEFT / RTGS / IMPS)</SelectItem>
                  <SelectItem value="cash">Cash only</SelectItem>
                  <SelectItem value="split">Split (Cash + Bank Transfer)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="db-date">Disbursement date</Label>
              <Input
                id="db-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            {/* Split Amount Inputs */}
            {paymentMode === "split" ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:col-span-2 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Split Disbursal Breakdown</span>
                  <span className="num font-bold text-slate-900">
                    Net Payout: {formatCurrency(payout)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Cash Portion (₹)</Label>
                    <DecimalInput
                      decimals={2}
                      min={0}
                      max={payout}
                      value={cashAmount}
                      onValueChange={(val) => {
                        setCashAmount(val);
                        setBankAmount(Math.max(0, payout - val));
                        setStatutoryConfirmed(false);
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Bank Transfer Portion (₹)</Label>
                    <DecimalInput
                      decimals={2}
                      min={0}
                      max={payout}
                      value={bankAmount}
                      onValueChange={(val) => {
                        setBankAmount(val);
                        setCashAmount(Math.max(0, payout - val));
                        setStatutoryConfirmed(false);
                      }}
                    />
                  </div>
                </div>

                {Math.abs(cashAmount + bankAmount - payout) > 0.01 ? (
                  <p className="text-xs text-brand-red">
                    Cash ({formatCurrency(cashAmount)}) + Bank ({formatCurrency(bankAmount)}) must
                    equal {formatCurrency(payout)}.
                  </p>
                ) : (
                  <p className="text-xs text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="size-3.5" /> Sum perfectly matches net disbursal.
                  </p>
                )}
              </div>
            ) : null}

            {/* Bank Reference field */}
            {paymentMode === "bank_transfer" || paymentMode === "split" ? (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="db-ref">
                  Bank Transaction ID / UTR <span className="text-brand-red">*</span>
                </Label>
                <Input
                  id="db-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Enter the bank UTR or NEFT reference"
                  required
                />
                <p className="text-xs text-muted-foreground">
                  A valid transaction reference is required before the bank payout can be posted.
                </p>
              </div>
            ) : null}

            {/* Cash Denominations */}
            {cashRequired > 0 ? (
              <div className="space-y-3 sm:col-span-2 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-3">
                  <Label className="font-semibold text-slate-800">Cash handed over</Label>
                  <span className="text-xs text-muted-foreground">
                    Counted{" "}
                    <span className="num font-bold text-foreground">
                      {formatCurrency(cashTotal)}
                    </span>{" "}
                    of {formatCurrency(cashRequired)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {NOTES.map((note) => (
                    <div key={note} className="space-y-1">
                      <Label htmlFor={`note-${note}`} className="text-xs text-muted-foreground">
                        ₹{note}
                      </Label>
                      <Input
                        id={`note-${note}`}
                        className="num h-9"
                        inputMode="numeric"
                        value={notes[note] ?? ""}
                        placeholder="0"
                        onChange={(e) =>
                          setNotes({
                            ...notes,
                            [note]: e.target.value.replace(/\D/g, "").slice(0, 6),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
                {cashTotal !== cashRequired ? (
                  <p className="text-xs text-brand-red">
                    The notes counted must match the cash payout portion (
                    {formatCurrency(cashRequired)}) exactly.
                  </p>
                ) : (
                  <p className="text-xs text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="size-3.5" /> The counted notes match the cash payout
                    amount.
                  </p>
                )}
                {paymentMode === "cash" ? (
                  <div className="space-y-2 pt-1">
                    <Label htmlFor="db-voucher">Voucher number (optional)</Label>
                    <Input
                      id="db-voucher"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Cash voucher number"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {confirming ? (
            <p className="rounded-md border border-border bg-card p-3 text-sm">
              Pay {formatCurrency(payout)} by{" "}
              {paymentMode === "cash"
                ? "cash"
                : paymentMode === "bank_transfer"
                  ? "bank transfer"
                  : `split (Cash: ${formatCurrency(cashAmount)}, Bank: ${formatCurrency(bankAmount)})`}{" "}
              for {active?.loan_id}? The loan account will open immediately.
            </p>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => (confirming ? setConfirming(false) : setActive(null))}
            >
              {confirming ? "Go back" : "Cancel"}
            </Button>
            <Button
              disabled={!isFormValid}
              onClick={() => (confirming ? mutation.mutate() : handleContinue())}
            >
              {mutation.isPending ? "Saving…" : confirming ? "Yes, pay out now" : "Continue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Statutory Limit Warning Dialog (Section 269ST: Cash > ₹20,000) */}
      <Dialog open={statutoryWarningOpen} onOpenChange={setStatutoryWarningOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="size-5" />
              <DialogTitle className="text-base font-bold text-slate-900">
                Statutory Cash Limit Notice (Section 269ST)
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-600 pt-2 leading-relaxed">
              The cash payout portion of{" "}
              <strong className="text-slate-900 font-semibold">
                {formatCurrency(cashRequired)}
              </strong>{" "}
              exceeds the statutory ceiling of <strong>₹20,000</strong>. Under Income Tax Section
              269ST, loans and disbursements exceeding ₹20,000 are recommended to be settled through
              electronic banking channels (NEFT / RTGS / IMPS / Account Payee Cheque).
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">Compliance Note:</p>
            <p className="mt-1 text-[11px] text-amber-800">
              If cash is disbursed above ₹20,000, ensure an approved exception note and physical
              cash receipt voucher are maintained on record.
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStatutoryWarningOpen(false);
                setPaymentMode("bank_transfer");
                setCashAmount(0);
                setBankAmount(payout);
              }}
            >
              Switch to Bank Transfer
            </Button>
            <Button
              size="sm"
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              onClick={() => {
                setStatutoryConfirmed(true);
                setStatutoryWarningOpen(false);
                setConfirming(true);
              }}
            >
              Yes, Proceed with Cash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
