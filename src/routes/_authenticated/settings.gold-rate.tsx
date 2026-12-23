import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Coins, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { InfoTip } from "@/components/app/info-tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useStaff } from "@/hooks/use-staff";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { getCurrentGoldRates, listGoldRateHistory, setGoldRate } from "@/lib/masters.functions";

export const Route = createFileRoute("/_authenticated/settings/gold-rate")({
  component: GoldRateSettings,
});

function GoldRateSettings() {
  const queryClient = useQueryClient();
  const { isSuperUser } = useStaff();
  const fetchRates = useServerFn(getCurrentGoldRates);
  const fetchHistory = useServerFn(listGoldRateHistory);
  const save = useServerFn(setGoldRate);

  const current = useQuery({ queryKey: ["current-gold-rates"], queryFn: () => fetchRates() });
  const history = useQuery({ queryKey: ["gold-rate-history"], queryFn: () => fetchHistory() });

  const [rate22k, setRate22k] = useState("");
  const [rate24k, setRate24k] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      const value22 = Number(rate22k);
      const value24 = rate24k === "" ? null : Number(rate24k);
      if (!Number.isFinite(value22) || value22 <= 0) {
        throw new Error("Enter a valid 22 carat rate per gram.");
      }
      if (value24 !== null && (!Number.isFinite(value24) || value24 <= 0)) {
        throw new Error("Enter a valid 24 carat rate per gram.");
      }
      const result = await save({ data: { rate22k: value22, rate24k: value24 } });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      toast.success("Gold rates updated. The previous rate has been kept in history.");
      setRate22k("");
      setRate24k("");
      await queryClient.invalidateQueries({ queryKey: ["current-gold-rates"] });
      await queryClient.invalidateQueries({ queryKey: ["gold-rate-history"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
      <div className="space-y-4">
        <Card className="gap-0 p-4">
          <p className="field-label">Rates currently in force</p>
          <dl className="mt-3 space-y-3">
            <div className="flex items-baseline justify-between">
              <dt className="text-[0.8125rem] text-muted-foreground">22K Gold Rate</dt>
              <dd className="num text-lg font-semibold">
                {current.data?.rate22k ? `${formatCurrency(current.data.rate22k)} / g` : "Not set"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between">
              <dt className="text-[0.8125rem] text-muted-foreground">24K Gold Rate</dt>
              <dd className="num text-lg font-semibold">
                {current.data?.rate24k ? `${formatCurrency(current.data.rate24k)} / g` : "Not set"}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">
            {current.data?.effectiveFrom
              ? `Effective ${formatDateTime(current.data.effectiveFrom)}`
              : "No rate recorded yet."}
          </p>
        </Card>

        {isSuperUser ? (
          <Card className="gap-0 p-4">
            <div className="flex items-center gap-1.5">
              <p className="field-label">Update rates</p>
              <InfoTip text="The gold rate is the market rate used to value pledged ornaments. The rate per gram entered against an individual ornament during appraisal is separate and may differ." />
            </div>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="rate22k">22 Carat rate per gram (₹)</Label>
                <Input
                  id="rate22k"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  className="num h-10"
                  value={rate22k}
                  onChange={(e) => setRate22k(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rate24k">24 Carat rate per gram (₹)</Label>
                <Input
                  id="rate24k"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  className="num h-10"
                  value={rate24k}
                  onChange={(e) => setRate24k(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Save rates
              </Button>
            </form>
          </Card>
        ) : null}
      </div>

      <Card className="gap-0 p-4">
        <p className="field-label">Rate history</p>
        {history.isLoading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Loading history…</p>
        ) : (history.data ?? []).length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={Coins}
            title="No gold rates recorded yet"
            description="Set today's 22K and 24K rates to begin appraising pledged ornaments."
          />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <Table className="data-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Effective from</TableHead>
                  <TableHead className="text-right">22K rate</TableHead>
                  <TableHead className="text-right">24K rate</TableHead>
                  <TableHead>Changed by</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(history.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDateTime(row.effective_from)}</TableCell>
                    <TableCell className="num text-right font-medium">
                      {formatCurrency(Number(row.rate_per_gram))}
                    </TableCell>
                    <TableCell className="num text-right">
                      {row.rate_per_gram_24k ? formatCurrency(Number(row.rate_per_gram_24k)) : "—"}
                    </TableCell>
                    <TableCell>{row.changedBy}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === "active" ? "default" : "secondary"}>
                        {row.status === "active" ? "In force" : "Superseded"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
