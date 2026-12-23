import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Search, Wallet } from "lucide-react";
import { useState } from "react";

import { AccessGuard } from "@/components/app/access-guard";
import { EmptyState } from "@/components/app/empty-state";
import { PageToolbar } from "@/components/app/page-toolbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { LOAN_STATUS_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate, formatNumber, formatPercent, fullName } from "@/lib/format";
import { listLoans } from "@/lib/loans.functions";

export const Route = createFileRoute("/_authenticated/loans/")({
  head: () => ({
    meta: [
      { title: "Loans | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Search, filter and open gold loan cases with pledged weight, sanctioned amount and status.",
      },
      { property: "og:title", content: "Loans | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Search and manage every gold loan case in one register.",
      },
    ],
  }),
  component: () => (
    <AccessGuard permission="loan.view">
      <LoansPage />
    </AccessGuard>
  ),
});

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-warning/15 text-warning",
  under_review: "bg-warning/15 text-warning",
  approved: "bg-info/15 text-info",
  rejected: "bg-destructive/10 text-destructive",
  disbursed: "bg-success/15 text-success",
  active: "bg-success/15 text-success",
  closed: "bg-secondary text-secondary-foreground",
  foreclosed: "bg-secondary text-secondary-foreground",
};

type LoanRow = Awaited<ReturnType<typeof listLoans>>["rows"][number];

function LoansPage() {
  const fetchLoans = useServerFn(listLoans);
  const { can, isSuperUser, roles } = useStaff();
  const canSeeDrafts = isSuperUser || roles.includes("gold_loan_sales_person");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const { data, isLoading } = useQuery({
    queryKey: ["loans", search, status],
    queryFn: () => fetchLoans({ data: { search, status, limit: 50 } }),
  });

  const { rows, sort, toggle } = useTableSort<LoanRow>(
    data?.rows ?? [],
    {
      loan_id: (r) => r.loan_id,
      packet_number: (r) => Number(String(r.packet_number).replace(/\D/g, "")),
      customer: (r) => (r.customers ? fullName(r.customers) : ""),
      weight: (r) => Number(r.total_22c_weight),
      gold_value: (r) => Number(r.total_gold_value),
      loan_amount: (r) => Number(r.loan_amount),
      roi: (r) => Number(r.roi),
      created_at: (r) => r.created_at,
      status: (r) => LOAN_STATUS_LABELS[r.status] ?? r.status,
    },
    { key: "created_at", direction: "desc" },
  );

  return (
    <>
      {can("loan.create") ? (
        <PageToolbar>
          <Button asChild>
            <Link to="/loans/new" search={{ draftId: undefined }}>
              <Plus className="mr-2 size-4" />
              Create New Loan
            </Link>
          </Button>
        </PageToolbar>
      ) : null}

      <Card className="p-6 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="h-10 pl-10 rounded-xl bg-slate-50/80 border-slate-200/80 focus:bg-white text-xs text-slate-800 transition-all shadow-2xs"
              placeholder="Search by loan number or packet number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-10 w-48 rounded-xl border-slate-200/80 bg-slate-50/80 text-xs font-medium text-slate-700 shadow-2xs">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-slate-100 shadow-lg">
              <SelectItem value="all">All statuses</SelectItem>
              {Object.entries(LOAN_STATUS_LABELS)
                .filter(([val]) => canSeeDrafts || val !== "draft")
                .map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-4 overflow-x-auto">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No loans found"
              description={
                search || status !== "all"
                  ? "Try clearing the search or status filter."
                  : "No gold loans found matching the criteria."
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <SortHead label="Loan No." sortKey="loan_id" sort={sort} onToggle={toggle} />
                  <SortHead label="Packet" sortKey="packet_number" sort={sort} onToggle={toggle} />
                  <SortHead label="Customer" sortKey="customer" sort={sort} onToggle={toggle} />
                  <SortHead
                    label="22C Wt (g)"
                    sortKey="weight"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead
                    label="Gold Value"
                    sortKey="gold_value"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead
                    label="Loan Amount"
                    sortKey="loan_amount"
                    sort={sort}
                    onToggle={toggle}
                    align="right"
                  />
                  <SortHead label="ROI" sortKey="roi" sort={sort} onToggle={toggle} align="right" />
                  <SortHead label="Loan Date" sortKey="created_at" sort={sort} onToggle={toggle} />
                  <TableHead>Created By</TableHead>
                  <SortHead label="Status" sortKey="status" sort={sort} onToggle={toggle} />
                  <TableHead className="sr-only">Open</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((loan) => (
                  <TableRow key={loan.id}>
                    <TableCell className="num font-medium">
                      <Link
                        to="/loans/$loanId"
                        params={{ loanId: loan.loan_id }}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {loan.loan_id}
                      </Link>
                    </TableCell>
                    <TableCell className="num">{loan.packet_number}</TableCell>
                    <TableCell>{loan.customers ? fullName(loan.customers) : "—"}</TableCell>
                    <TableCell className="num text-right">
                      {formatNumber(Number(loan.total_22c_weight), 2)}
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatCurrency(Number(loan.total_gold_value))}
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatCurrency(Number(loan.loan_amount))}
                    </TableCell>
                    <TableCell className="num text-right">
                      {formatPercent(Number(loan.roi))}
                    </TableCell>
                    <TableCell>{formatDate(loan.loan_date || loan.created_at)}</TableCell>
                    <TableCell className="text-xs text-slate-600 font-medium">
                      {loan.sales_person
                        ? `${(loan.sales_person as unknown as { first_name: string; last_name: string; username: string }).first_name} ${(loan.sales_person as unknown as { first_name: string; last_name: string; username: string }).last_name}`.trim() ||
                          (
                            loan.sales_person as unknown as {
                              first_name: string;
                              last_name: string;
                              username: string;
                            }
                          ).username
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge className={STATUS_TONE[loan.status] ?? ""} variant="secondary">
                        {LOAN_STATUS_LABELS[loan.status] ?? loan.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {loan.status === "draft" ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs border-blue-200 text-blue-600 hover:bg-blue-50"
                          >
                            <Link to="/loans/new" search={{ draftId: loan.loan_id }}>
                              Edit
                            </Link>
                          </Button>
                          <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
                            <Link to="/loans/$loanId" params={{ loanId: loan.loan_id }}>
                              View
                            </Link>
                          </Button>
                        </div>
                      ) : (
                        <Button asChild variant="ghost" size="sm">
                          <Link to="/loans/$loanId" params={{ loanId: loan.loan_id }}>
                            View
                          </Link>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </Card>
    </>
  );
}
