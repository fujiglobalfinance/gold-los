import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Layers } from "lucide-react";
import { useState } from "react";

import avgInterestRateIcon from "@/assets/dashboard/avg-interest-rate.png";
import avgLtvRatioIcon from "@/assets/dashboard/avg-ltv-ratio.png";
import avgTicketSizeIcon from "@/assets/dashboard/avg-ticket-size.png";
import pendingApprovalsIcon from "@/assets/dashboard/pending-approvals.png";
import pendingDisbursalsIcon from "@/assets/dashboard/pending-disbursals.png";
import totalDisbursedIcon from "@/assets/dashboard/total-disbursed.png";
import totalGoldPledgeIcon from "@/assets/dashboard/total-gold-pledge.png";
import totalPortfolioIcon from "@/assets/dashboard/total-portfolio.png";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/app/empty-state";
import { InfoTip } from "@/components/app/info-tip";
import { StatCard } from "@/components/app/stat-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { getDashboardSummary } from "@/lib/dashboard.functions";
import { LOAN_STATUS_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate, formatNumber, formatPercent } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Portfolio overview of gold loan disbursements, pledged gold weight, live loans and pending approvals.",
      },
      { property: "og:title", content: "Dashboard | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Track disbursals, pledged gold and approvals across the gold loan portfolio.",
      },
    ],
  }),
  component: DashboardPage,
});

const PERIODS = [3, 5, 7, 15, 30, 60, 90, 180] as const;

const CHART_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-2)",
];

function DashboardPage() {
  const fetchSummary = useServerFn(getDashboardSummary);
  const { can, isSuperUser } = useStaff();
  const [days, setDays] = useState<number>(30);
  const [pendingDisbursalsOpen, setPendingDisbursalsOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard-summary", days],
    queryFn: () => fetchSummary({ data: { days } }),
  });

  const periodSelect = (
    <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
      <SelectTrigger className="h-8 w-[9.5rem] text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PERIODS.map((p) => (
          <SelectItem key={p} value={String(p)} className="text-xs">
            Last {p} Days
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (isError) {
    return (
      <>
        <EmptyState
          icon={Layers}
          title="The dashboard could not be loaded"
          description="There was a problem reading your portfolio data. Please try again."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </>
    );
  }

  const statusData = data
    ? Object.entries(data.byStatus).map(([status, count]) => ({
        name: LOAN_STATUS_LABELS[status] ?? status,
        value: count,
      }))
    : [];

  const hasSeriesData =
    !!data && data.series.some((p) => p.applications > 0 || p.disbursed > 0 || p.portfolio > 0);

  return (
    <>
      {isLoading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[6.5rem] w-full" />
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Total Portfolio"
                value={formatCurrency(data.totalPortfolio, true)}
                hint={`${formatNumber(data.activeLoans, 0)} live loans`}
                imageSrc={totalPortfolioIcon}
                tone="accent"
                info="Principal outstanding across all disbursed and active loans."
              />
              <StatCard
                label="Average Ticket Size"
                value={formatCurrency(data.averageTicketSize, true)}
                hint="Per disbursed loan"
                imageSrc={avgTicketSizeIcon}
                info="Total disbursed amount divided by the number of loans disbursed."
              />
              <StatCard
                label="Average Interest Rate"
                value={`${formatNumber(data.averageInterestRate)}%`}
                hint="Weighted across live loans"
                imageSrc={avgInterestRateIcon}
                info="Principal-weighted average ROI across disbursed and active loans: Σ(P × ROI) / Total Principal."
              />
              <StatCard
                label="Average LTV Ratio"
                value={formatPercent(data.averageLtv)}
                hint="Loan against gold value"
                imageSrc={avgLtvRatioIcon}
                info="Loan amount as a percentage of the appraised gold value on live loans."
              />
              <StatCard
                label="Total Net Gold Pledge"
                value={`${formatNumber(data.goldWeight22c, 2)} g`}
                hint="22C weight across live loans"
                imageSrc={totalGoldPledgeIcon}
                tone="gold"
              />
              <StatCard
                label="Total Disbursed This Month"
                value={formatCurrency(data.totalDisbursedThisMonth, true)}
                hint={`${formatNumber(data.disbursedThisMonthCount, 0)} loan${data.disbursedThisMonthCount === 1 ? "" : "s"} in ${data.currentMonthLabel}`}
                imageSrc={totalDisbursedIcon}
                info={`Total loan amount disbursed during ${data.currentMonthLabel}.`}
              />
              <StatCard
                label="Pending Approvals"
                value={formatNumber(data.pendingApprovals, 0)}
                hint="Awaiting credit decision"
                imageSrc={pendingApprovalsIcon}
                tone="warning"
              />
              <StatCard
                label="Pending Disbursals"
                value={formatNumber(data.pendingDisbursals, 0)}
                hint="Approved, awaiting payout · Click to view"
                imageSrc={pendingDisbursalsIcon}
                tone="success"
                onClick={() => setPendingDisbursalsOpen(true)}
              />
            </div>
          </section>

          <Dialog open={pendingDisbursalsOpen} onOpenChange={setPendingDisbursalsOpen}>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>Pending Disbursals ({data.pendingDisbursals})</DialogTitle>
                <DialogDescription>Approved loans currently awaiting payout.</DialogDescription>
              </DialogHeader>
              {data.pendingDisbursalLoans.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No loans are currently pending disbursal.
                </p>
              ) : (
                <div className="max-h-[60vh] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Loan ID</TableHead>
                        <TableHead>Packet</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead className="text-right">Loan Amount</TableHead>
                        <TableHead className="text-right">Net Payout</TableHead>
                        <TableHead>Approved</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.pendingDisbursalLoans.map((loan) => (
                        <TableRow key={loan.id}>
                          <TableCell className="num font-medium">
                            <Link
                              to="/loans/$loanId"
                              params={{ loanId: loan.loanId }}
                              className="text-primary hover:underline"
                              onClick={() => setPendingDisbursalsOpen(false)}
                            >
                              {loan.loanId}
                            </Link>
                          </TableCell>
                          <TableCell className="num">{loan.packetNumber}</TableCell>
                          <TableCell>{loan.customerName}</TableCell>
                          <TableCell className="num text-right">
                            {formatCurrency(loan.loanAmount, true)}
                          </TableCell>
                          <TableCell className="num text-right">
                            {formatCurrency(loan.netDisbursement, true)}
                          </TableCell>
                          <TableCell>{formatDate(loan.approvedAt)}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              asChild
                              variant="ghost"
                              size="sm"
                              onClick={() => setPendingDisbursalsOpen(false)}
                            >
                              <Link to="/loans/$loanId" params={{ loanId: loan.loanId }}>
                                View
                                <ExternalLink className="ml-1 size-3.5" />
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setPendingDisbursalsOpen(false)}>
                  Close
                </Button>
                {can("loan.disburse") || isSuperUser ? (
                  <Button asChild onClick={() => setPendingDisbursalsOpen(false)}>
                    <Link to="/disbursals">Go to Disbursals</Link>
                  </Button>
                ) : null}
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <section>
            <Card className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                    Collections &amp; EMI
                  </h2>
                  <InfoTip text="Demand ('to be collected') is summed from active repayment schedules due in each month. Collections are summed from posted, non-reversed repayment transactions." />
                </div>
                <span className="num text-xs text-slate-500">
                  As on {formatDate(data.collections.asOfDate)}
                </span>
              </div>

              <div className="grid divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                <CollectionColumn
                  period={`Last Month · ${data.collections.lastMonthLabel}`}
                  dueLabel="EMI to be collected"
                  collectedLabel="EMI collected"
                  balanceLabel="Shortfall"
                  metrics={data.collections.lastMonth}
                />
                <CollectionColumn
                  period={`This Month · ${data.collections.thisMonthLabel}`}
                  dueLabel="EMI to be collected"
                  collectedLabel="EMI collected as on date"
                  balanceLabel="Remaining"
                  metrics={data.collections.thisMonth}
                  isCurrent
                />
              </div>
            </Card>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="field-label">Trends</h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Period</span>
                {periodSelect}
              </div>
            </div>

            {!hasSeriesData ? (
              <EmptyState
                icon={Layers}
                title="No activity in this period"
                description="Once applications are created and loans are disbursed, trends for the selected period will appear here."
              />
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                <ChartPanel title="Disbursement Trend" caption={`Last ${days} days`}>
                  <AreaChart data={data.series}>
                    <defs>
                      <linearGradient id="disbursedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--color-border)" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      minTickGap={24}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      width={64}
                      tickFormatter={(v: number) => formatCurrency(v, true)}
                    />
                    <ChartTooltip
                      formatter={(v: number) => formatCurrency(v)}
                      contentStyle={TOOLTIP_STYLE}
                    />
                    <Area
                      type="monotone"
                      dataKey="disbursed"
                      name="Disbursed"
                      stroke="var(--color-chart-1)"
                      strokeWidth={2}
                      fill="url(#disbursedFill)"
                    />
                  </AreaChart>
                </ChartPanel>

                <ChartPanel title="Loan Applications Trend" caption={`Last ${days} days`}>
                  <BarChart data={data.series}>
                    <CartesianGrid vertical={false} stroke="var(--color-border)" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      minTickGap={24}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      width={32}
                      allowDecimals={false}
                    />
                    <ChartTooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="applications"
                      name="Applications"
                      fill="var(--color-chart-3)"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ChartPanel>

                <ChartPanel title="Portfolio Trend" caption="Cumulative disbursed principal">
                  <LineChart data={data.series}>
                    <CartesianGrid vertical={false} stroke="var(--color-border)" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      minTickGap={24}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      width={64}
                      tickFormatter={(v: number) => formatCurrency(v, true)}
                    />
                    <ChartTooltip
                      formatter={(v: number) => formatCurrency(v)}
                      contentStyle={TOOLTIP_STYLE}
                    />
                    <Line
                      type="monotone"
                      dataKey="portfolio"
                      name="Portfolio"
                      stroke="var(--color-chart-5)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ChartPanel>

                <ChartPanel title="Loan Status Distribution" caption="All applications">
                  <PieChart>
                    <ChartTooltip contentStyle={TOOLTIP_STYLE} />
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={54}
                      outerRadius={84}
                      paddingAngle={2}
                      strokeWidth={0}
                    >
                      {statusData.map((entry, index) => (
                        <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartPanel>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

const TOOLTIP_STYLE = {
  borderRadius: "0.375rem",
  border: "1px solid var(--color-border)",
  background: "var(--color-card)",
  fontSize: "0.75rem",
  boxShadow: "var(--shadow-panel)",
} as const;

function CollectionColumn({
  period,
  dueLabel,
  collectedLabel,
  balanceLabel,
  metrics,
  isCurrent = false,
}: {
  period: string;
  dueLabel: string;
  collectedLabel: string;
  balanceLabel: string;
  metrics: {
    due: number;
    dueInterest: number;
    duePrincipal: number;
    dueCount: number;
    collected: number;
    collectedCount: number;
  };
  isCurrent?: boolean;
}) {
  const hasActivity = metrics.due > 0 || metrics.collected > 0;
  const efficiency =
    metrics.due > 0 ? (metrics.collected / metrics.due) * 100 : metrics.collected > 0 ? 100 : 0;
  const barWidth = Math.min(100, Math.max(0, efficiency));
  const shortfall = Math.max(0, metrics.due - metrics.collected);
  const surplus = Math.max(0, metrics.collected - metrics.due);

  const dotColor = !hasActivity
    ? "bg-slate-300"
    : efficiency >= 90
      ? "bg-emerald-500"
      : isCurrent
        ? "bg-[#1e3a8a]"
        : efficiency >= 60
          ? "bg-amber-500"
          : "bg-rose-500";

  const barColor = !hasActivity
    ? "bg-slate-200"
    : efficiency >= 90
      ? "bg-emerald-600"
      : isCurrent
        ? "bg-[#1e3a8a]"
        : efficiency >= 60
          ? "bg-amber-500"
          : "bg-rose-500";

  return (
    <div className="px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          {period}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span className={`size-1.5 rounded-full ${dotColor}`} />
          <span className="num">
            {hasActivity ? `${formatNumber(efficiency, 1)}%` : "No demand"}
          </span>
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-6">
        <div>
          <p className="text-xs text-slate-500">{dueLabel}</p>
          <p className="num mt-1 text-[1.5rem] font-semibold leading-tight tracking-tight text-slate-900">
            {formatCurrency(metrics.due)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{collectedLabel}</p>
          <p className="num mt-1 text-[1.5rem] font-semibold leading-tight tracking-tight text-slate-900">
            {formatCurrency(metrics.collected)}
          </p>
        </div>
      </div>

      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>
          {!hasActivity ? (
            "No scheduled installments"
          ) : shortfall > 0 ? (
            <>
              {balanceLabel}{" "}
              <span className="num font-semibold text-slate-800">{formatCurrency(shortfall)}</span>
            </>
          ) : surplus > 0 ? (
            <>
              Excess{" "}
              <span className="num font-semibold text-emerald-700">{formatCurrency(surplus)}</span>
            </>
          ) : (
            <span className="font-medium text-emerald-700">Fully collected</span>
          )}
        </span>
        <span className="num">
          {metrics.dueCount} due · {metrics.collectedCount} receipt
          {metrics.collectedCount === 1 ? "" : "s"}
          {metrics.duePrincipal > 0 ? ` · Prin ${formatCurrency(metrics.duePrincipal, true)}` : ""}
        </span>
      </div>
    </div>
  );
}

function ChartPanel({
  title,
  caption,
  children,
}: {
  title: string;
  caption: string;
  children: React.ReactElement;
}) {
  return (
    <Card className="gap-0 p-6 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.05)] transition-all">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <p className="font-bold text-[0.9375rem] text-slate-800 tracking-tight">{title}</p>
          <p className="text-xs text-slate-400 mt-0.5">{caption}</p>
        </div>
        <div className="flex items-center">
          <span className="text-[10px] font-semibold text-slate-500 bg-slate-100/80 px-2 py-0.5 rounded-md uppercase tracking-wider">
            Live
          </span>
        </div>
      </div>
      <div className="mt-5 h-64">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
