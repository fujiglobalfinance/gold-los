import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Coins, Download, FileSpreadsheet, Scale, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AccessGuard } from "@/components/app/access-guard";
import { EmptyState } from "@/components/app/empty-state";
import { PageToolbar } from "@/components/app/page-toolbar";
import { StatCard } from "@/components/app/stat-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { SortHead, useTableSort } from "@/hooks/use-table-sort";
import { LOAN_STATUS_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { getReportRows, type ReportRow } from "@/lib/reports.functions";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Reports | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Build gold loan reports by picking the customer, loan, ornament and date details you need, then download them as a spreadsheet.",
      },
      { property: "og:title", content: "Reports | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Pick the details you need and download a gold loan report spreadsheet.",
      },
    ],
  }),
  component: () => (
    <AccessGuard permission="loan.view_all">
      <ReportsPage />
    </AccessGuard>
  ),
});

type FieldKind = "text" | "money" | "number" | "date" | "status";

type Field = { key: string; label: string; group: string; kind: FieldKind };

const FIELDS: Field[] = [
  { key: "loan_id", label: "Loan number", group: "Loan", kind: "text" },
  { key: "packet_number", label: "Packet number", group: "Loan", kind: "text" },
  { key: "status", label: "Status", group: "Loan", kind: "status" },
  { key: "case_type", label: "Case type", group: "Loan", kind: "text" },
  { key: "first_name", label: "First name", group: "Customer", kind: "text" },
  { key: "middle_name", label: "Middle name", group: "Customer", kind: "text" },
  { key: "last_name", label: "Last name", group: "Customer", kind: "text" },
  { key: "father_name", label: "Father's name", group: "Customer", kind: "text" },
  { key: "mobile", label: "Mobile", group: "Customer", kind: "text" },
  { key: "date_of_birth", label: "Date of birth", group: "Customer", kind: "date" },
  { key: "gender", label: "Gender", group: "Customer", kind: "text" },
  { key: "occupation_type", label: "Occupation", group: "Customer", kind: "text" },
  { key: "purpose_of_loan", label: "Purpose of loan", group: "Customer", kind: "text" },
  { key: "address_line", label: "Address", group: "Address", kind: "text" },
  { key: "city", label: "City / town", group: "Address", kind: "text" },
  { key: "district", label: "District", group: "Address", kind: "text" },
  { key: "state", label: "State", group: "Address", kind: "text" },
  { key: "pincode", label: "Pincode", group: "Address", kind: "text" },
  { key: "kyc_documents", label: "KYC documents", group: "KYC", kind: "text" },
  { key: "kyc_status", label: "KYC status", group: "KYC", kind: "text" },
  { key: "rate_per_gram", label: "Rate per gram", group: "Money", kind: "money" },
  { key: "roi", label: "Interest rate (%)", group: "Money", kind: "number" },
  { key: "loan_amount", label: "Loan amount", group: "Money", kind: "money" },
  { key: "total_charges", label: "Charges", group: "Money", kind: "money" },
  { key: "net_disbursement", label: "Net paid out", group: "Money", kind: "money" },
  { key: "interest_for_tenure", label: "Interest for tenure", group: "Money", kind: "money" },
  { key: "tenure_months", label: "Tenure (months)", group: "Money", kind: "number" },
  { key: "interest_frequency", label: "Interest frequency", group: "Money", kind: "text" },
  { key: "disbursal_mode", label: "Payout mode", group: "Money", kind: "text" },
  { key: "created_date", label: "Created date", group: "Dates", kind: "date" },
  { key: "sanction_date", label: "Sanction date", group: "Dates", kind: "date" },
  { key: "disbursement_date", label: "Disbursement date", group: "Dates", kind: "date" },
  { key: "maturity_date", label: "Maturity / renewal date", group: "Dates", kind: "date" },
  { key: "close_date", label: "Close date", group: "Dates", kind: "date" },
  { key: "total_gross_weight", label: "Gross weight (g)", group: "Gold", kind: "number" },
  { key: "total_stone_weight", label: "Stone weight (g)", group: "Gold", kind: "number" },
  { key: "total_net_weight", label: "Net weight (g)", group: "Gold", kind: "number" },
  { key: "total_22c_weight", label: "22C weight (g)", group: "Gold", kind: "number" },
  { key: "total_gold_value", label: "Appraised value", group: "Gold", kind: "money" },
  { key: "ornament_count", label: "Ornament count", group: "Gold", kind: "number" },
  { key: "ornament_details", label: "Ornament details", group: "Gold", kind: "text" },
  { key: "remarks", label: "Remarks", group: "Loan", kind: "text" },
];

const DEFAULT_KEYS = [
  "loan_id",
  "first_name",
  "last_name",
  "mobile",
  "status",
  "loan_amount",
  "roi",
  "total_22c_weight",
  "created_date",
];

const GROUPS = ["Loan", "Customer", "Address", "KYC", "Money", "Dates", "Gold"];

function display(value: string | number | null, kind: FieldKind): string {
  if (value === null || value === "") return "—";
  if (kind === "money") return formatCurrency(Number(value));
  if (kind === "number") return formatNumber(Number(value), 2);
  if (kind === "date") return formatDate(String(value));
  if (kind === "status") return LOAN_STATUS_LABELS[String(value)] ?? String(value);
  return String(value);
}

function raw(value: string | number | null, kind: FieldKind): string {
  if (value === null) return "";
  if (kind === "status") return LOAN_STATUS_LABELS[String(value)] ?? String(value);
  if (kind === "money" || kind === "number") return Number(value).toFixed(2);
  return String(value);
}

function ReportsPage() {
  const fetchRows = useServerFn(getReportRows);
  const [status, setStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selected, setSelected] = useState<string[]>(DEFAULT_KEYS);

  const { data, isLoading } = useQuery({
    queryKey: ["report-rows", status, fromDate, toDate],
    queryFn: () => fetchRows({ data: { status, fromDate, toDate, limit: 500 } }),
  });

  const columns = useMemo(() => FIELDS.filter((f) => selected.includes(f.key)), [selected]);

  const accessors = useMemo(() => {
    const map: Record<string, (row: ReportRow) => string | number | null> = {};
    for (const field of FIELDS) map[field.key] = (row) => row[field.key] ?? null;
    return map;
  }, []);

  const { rows, sort, toggle } = useTableSort<ReportRow>(data?.rows ?? [], accessors, {
    key: "created_date",
    direction: "desc",
  });

  const totals = useMemo(
    () =>
      rows.reduce<{ count: number; sanctioned: number; weight: number; goldValue: number }>(
        (acc, r) => ({
          count: acc.count + 1,
          sanctioned: acc.sanctioned + Number(r["loan_amount"] ?? 0),
          weight: acc.weight + Number(r["total_22c_weight"] ?? 0),
          goldValue: acc.goldValue + Number(r["total_gold_value"] ?? 0),
        }),
        { count: 0, sanctioned: 0, weight: 0, goldValue: 0 },
      ),
    [rows],
  );

  function toggleField(key: string) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function download() {
    if (!columns.length) {
      toast.error("Choose at least one detail to include.");
      return;
    }
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      columns.map((c) => escape(c.label)).join(","),
      ...rows.map((row) => columns.map((c) => escape(raw(row[c.key] ?? null, c.kind))).join(",")),
    ];
    const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fuji-loan-report-${status}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Report downloaded with ${rows.length} loans.`);
  }

  return (
    <>
      <PageToolbar>
        <Button onClick={download} disabled={rows.length === 0}>
          <Download className="mr-2 size-4" />
          Download report
        </Button>
      </PageToolbar>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Loans in report"
          value={formatNumber(totals.count, 0)}
          hint="Filtered matching records"
          icon={FileSpreadsheet}
          tone="accent"
        />
        <StatCard
          label="Sanctioned value"
          value={formatCurrency(totals.sanctioned, true)}
          hint="Total sanctioned loan amount"
          icon={Wallet}
          tone="default"
        />
        <StatCard
          label="Appraised gold value"
          value={formatCurrency(totals.goldValue, true)}
          hint="Appraised collateral value"
          icon={Coins}
          tone="gold"
        />
        <StatCard
          label="Pledged 22C weight"
          value={`${formatNumber(totals.weight, 2)} g`}
          hint="Total 22C collateral weight"
          icon={Scale}
          tone="warning"
        />
      </div>

      <Card className="p-6 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label className="field-label">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.entries(LOAN_STATUS_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="field-label" htmlFor="rep-from">
              Created from
            </Label>
            <Input
              id="rep-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="field-label" htmlFor="rep-to">
              Created up to
            </Label>
            <Input
              id="rep-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="field-label">Details to include</p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelected(FIELDS.map((f) => f.key))}
              >
                Select all
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected(DEFAULT_KEYS)}>
                Reset
              </Button>
            </div>
          </div>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {GROUPS.map((group) => (
              <div key={group} className="space-y-2">
                <p className="text-xs font-semibold text-foreground">{group}</p>
                {FIELDS.filter((f) => f.group === group).map((field) => (
                  <label
                    key={field.key}
                    className="flex cursor-pointer items-center gap-2 text-[0.8125rem] text-muted-foreground"
                  >
                    <Checkbox
                      checked={selected.includes(field.key)}
                      onCheckedChange={() => toggleField(field.key)}
                    />
                    {field.label}
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <p className="field-label">
          Preview — {rows.length} loans, {columns.length} details
        </p>
        <div className="mt-4 overflow-x-auto">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title="Nothing to report yet"
              description={
                data?.error ??
                "Once loans are created they appear here and can be downloaded as a spreadsheet."
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((c) => (
                    <SortHead
                      key={c.key}
                      label={c.label}
                      sortKey={c.key}
                      sort={sort}
                      onToggle={toggle}
                      align={c.kind === "money" || c.kind === "number" ? "right" : "left"}
                    />
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={`${row["loan_id"] ?? index}`}>
                    {columns.map((c) => (
                      <TableCell
                        key={c.key}
                        className={
                          c.kind === "money" || c.kind === "number"
                            ? "num text-right"
                            : c.kind === "text"
                              ? "max-w-[16rem] truncate"
                              : undefined
                        }
                      >
                        {display(row[c.key] ?? null, c.kind)}
                      </TableCell>
                    ))}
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
