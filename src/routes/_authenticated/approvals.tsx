import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AccessGuard } from "@/components/app/access-guard";
import { EmptyState } from "@/components/app/empty-state";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { SortHead, useTableSort } from "@/hooks/use-table-sort";
import { formatCurrency, formatDate, formatNumber, formatPercent, fullName } from "@/lib/format";
import { decideLoan, listQueue } from "@/lib/servicing.functions";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({
    meta: [
      { title: "Loan Approvals | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Credit queue for submitted gold loan applications: review the appraisal, then sanction or reject.",
      },
      { property: "og:title", content: "Loan Approvals | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Sanction or reject submitted gold loan applications from one credit queue.",
      },
    ],
  }),
  component: () => (
    <AccessGuard permission="loan.approve">
      <ApprovalsPage />
    </AccessGuard>
  ),
});

type Row = {
  id: string;
  loan_id: string;
  packet_number: string;
  loan_amount: number;
  gold_rate_per_gram: number;
  total_gold_value: number;
  total_22c_weight: number;
  roi: number;
  tenure_months: number;
  submitted_at: string | null;
  created_at: string;
  sales_person: { first_name: string; last_name: string; username: string } | null;
  customers: { first_name: string; middle_name: string | null; last_name: string } | null;
};

function ApprovalsPage() {
  const queryClient = useQueryClient();
  const fetchQueue = useServerFn(listQueue);
  const decide = useServerFn(decideLoan);

  const [active, setActive] = useState<Row | null>(null);
  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  const [sanctioned, setSanctioned] = useState(0);
  const [roi, setRoi] = useState(0);
  const [remarks, setRemarks] = useState("");
  const [confirming, setConfirming] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["queue", "approvals"],
    queryFn: () => fetchQueue({ data: { queue: "approvals" as const } }),
  });

  const mutation = useMutation({
    mutationFn: () => {
      if (!active) throw new Error("No application selected");
      return decide({
        data: {
          applicationId: active.id,
          decision,
          sanctionedAmount: decision === "approve" ? sanctioned : undefined,
          roi: decision === "approve" ? roi : undefined,
          remarks,
        },
      });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        decision === "approve"
          ? `${active?.loan_id} is approved and ready for payout.`
          : `${active?.loan_id} has been rejected.`,
      );
      setActive(null);
      setConfirming(false);
      setRemarks("");
      queryClient.invalidateQueries({ queryKey: ["queue"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const { rows, sort, toggle } = useTableSort<Row>(
    (data?.rows ?? []) as unknown as Row[],
    {
      loan_id: (r) => r.loan_id,
      customer: (r) => (r.customers ? fullName(r.customers) : ""),
      loan_amount: (r) => Number(r.loan_amount),
      total_gold_value: (r) => Number(r.total_gold_value),
      rpg: (r) => Number(r.gold_rate_per_gram ?? 0),
      roi: (r) => Number(r.roi),
      submitted: (r) => r.submitted_at ?? r.created_at,
    },
    { key: "submitted", direction: "asc" },
  );

  function open(row: Row, next: "approve" | "reject") {
    setActive(row);
    setDecision(next);
    setSanctioned(Number(row.loan_amount));
    setRoi(Number(row.roi));
    setRemarks("");
    setConfirming(false);
  }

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
            icon={CheckCircle2}
            title="Nothing waiting for approval"
            description="Applications appear here as soon as a sales user submits them."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortHead label="Loan No." sortKey="loan_id" sort={sort} onToggle={toggle} />
                  <SortHead label="Customer" sortKey="customer" sort={sort} onToggle={toggle} />
                  <SortHead
                    label="Requested"
                    sortKey="loan_amount"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead
                    label="Gold value"
                    sortKey="total_gold_value"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead label="RPG" sortKey="rpg" sort={sort} onToggle={toggle} align="right" />
                  <SortHead label="ROI" sortKey="roi" sort={sort} onToggle={toggle} align="right" />
                  <SortHead label="Submitted" sortKey="submitted" sort={sort} onToggle={toggle} />
                  <TableHead>Created By</TableHead>
                  <TableHead className="text-right">Decision</TableHead>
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
                    <TableCell>{row.customers ? fullName(row.customers) : "—"}</TableCell>
                    <TableCell className="num text-right">
                      {formatCurrency(Number(row.loan_amount))}
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatCurrency(Number(row.total_gold_value))}
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatCurrency(Number(row.gold_rate_per_gram ?? 0))}/g
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatPercent(Number(row.roi))}
                    </TableCell>
                    <TableCell>{formatDate(row.submitted_at ?? row.created_at)}</TableCell>
                    <TableCell className="text-xs font-medium text-slate-700">
                      {row.sales_person
                        ? `${row.sales_person.first_name} ${row.sales_person.last_name}`.trim() ||
                          row.sales_person.username
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" onClick={() => open(row, "approve")}>
                          Approve
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => open(row, "reject")}>
                          Reject
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Dialog
        open={active !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActive(null);
            setConfirming(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {decision === "approve" ? "Approve loan" : "Reject application"} {active?.loan_id}
            </DialogTitle>
            <DialogDescription>
              {decision === "approve"
                ? "Check the amount and interest rate for this customer, then approve."
                : "Tell the sales team why this application is being turned down."}
            </DialogDescription>
          </DialogHeader>

          {active ? (
            <dl className="grid gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="field-label">Customer</dt>
                <dd className="mt-0.5 font-medium">
                  {active.customers ? fullName(active.customers) : "—"}
                </dd>
              </div>
              <div>
                <dt className="field-label">Packet number</dt>
                <dd className="num mt-0.5 font-medium">{active.packet_number}</dd>
              </div>
              <div>
                <dt className="field-label">Gold pledged (22C)</dt>
                <dd className="num mt-0.5 font-medium">
                  {formatNumber(Number(active.total_22c_weight ?? 0), 2)} g
                </dd>
              </div>
              <div>
                <dt className="field-label">Appraised value</dt>
                <dd className="num mt-0.5 font-medium">
                  {formatCurrency(Number(active.total_gold_value))}
                </dd>
              </div>
              <div>
                <dt className="field-label">RPG</dt>
                <dd className="num mt-0.5 font-medium">
                  {formatCurrency(Number(active.gold_rate_per_gram ?? 0))}/g
                </dd>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-border flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Created / Submitted by:</span>
                <span className="font-bold text-slate-900">
                  {active.sales_person
                    ? `${active.sales_person.first_name} ${active.sales_person.last_name}`.trim() ||
                      active.sales_person.username
                    : "Sales Staff"}
                </span>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Attached media & KYC</span>
                <Link
                  to="/loans/$loanId"
                  params={{ loanId: active.loan_id }}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline-offset-4 hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  Inspect Ornaments, Photos & Documents
                </Link>
              </div>
            </dl>
          ) : null}

          {decision === "approve" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ap-amount">Amount to approve (₹)</Label>
                <DecimalInput
                  id="ap-amount"
                  decimals={2}
                  min={1}
                  value={sanctioned}
                  onValueChange={setSanctioned}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ap-roi">Interest rate (% per year)</Label>
                <DecimalInput
                  id="ap-roi"
                  decimals={2}
                  min={0}
                  max={100}
                  value={roi}
                  onValueChange={setRoi}
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="ap-remarks">
              {decision === "approve" ? "Note (optional)" : "Reason for rejection"}
            </Label>
            <Textarea
              id="ap-remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                decision === "approve"
                  ? "Anything the team should know"
                  : "For example: papers incomplete"
              }
            />
          </div>

          {confirming ? (
            <p className="rounded-md border border-border bg-card p-3 text-sm">
              {decision === "approve"
                ? `Approve ${formatCurrency(sanctioned)} at ${formatPercent(roi)} for ${
                    active?.customers ? fullName(active.customers) : "this customer"
                  }?`
                : `Reject application ${active?.loan_id}? The sales team will see your reason.`}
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
              variant={decision === "reject" ? "destructive" : "default"}
              disabled={
                mutation.isPending ||
                (decision === "approve" ? sanctioned <= 0 : remarks.trim().length < 3)
              }
              onClick={() => (confirming ? mutation.mutate() : setConfirming(true))}
            >
              {mutation.isPending
                ? "Saving…"
                : confirming
                  ? decision === "approve"
                    ? "Yes, approve"
                    : "Yes, reject"
                  : decision === "approve"
                    ? "Approve loan"
                    : "Reject application"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
