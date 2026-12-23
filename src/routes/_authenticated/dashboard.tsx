import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BadgePercent,
  Banknote,
  Coins,
  FileClock,
  Layers,
  Percent,
  Scale,
  Send,
  Wallet,
} from "lucide-react";
import { useState } from "react";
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
import { StatCard } from "@/components/app/stat-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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
  const [days, setDays] = useState<number>(30);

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
                icon={Wallet}
                tone="accent"
                info="Principal outstanding across all disbursed and active loans."
              />
              <StatCard
                label="Average Ticket Size"
                value={formatCurrency(data.averageTicketSize, true)}
                hint="Per disbursed loan"
                icon={Banknote}
                info="Total disbursed amount divided by the number of loans disbursed."
              />
              <StatCard
                label="Average Interest Rate"
                value={`${formatNumber(data.averageInterestRate)}%`}
                hint="Weighted across live loans"
                icon={Percent}
                info="Principal-weighted average ROI across disbursed and active loans: Σ(P × ROI) / Total Principal."
              />
              <StatCard
                label="Average LTV Ratio"
                value={formatPercent(data.averageLtv)}
                hint="Loan against gold value"
                icon={BadgePercent}
                info="Loan amount as a percentage of the appraised gold value on live loans."
              />
              <StatCard
                label="Total Net Gold Pledge"
                value={`${formatNumber(data.netGoldPledge, 2)} g`}
                hint={`22C equivalent ${formatNumber(data.goldWeight22c, 2)} g`}
                icon={Scale}
                tone="gold"
              />
              <StatCard
                label="Total Disbursed"
                value={formatCurrency(data.totalDisbursed, true)}
                hint="All sanctioned and disbursed cases"
                icon={Coins}
              />
              <StatCard
                label="Pending Approvals"
                value={formatNumber(data.pendingApprovals, 0)}
                hint="Awaiting credit decision"
                icon={FileClock}
                tone="warning"
              />
              <StatCard
                label="Pending Disbursals"
                value={formatNumber(data.pendingDisbursals, 0)}
                hint="Approved, awaiting payout"
                icon={Send}
                tone="success"
              />
            </div>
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
