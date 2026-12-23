import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { History, Loader2, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { InfoTip } from "@/components/app/info-tip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DecimalInput } from "@/components/ui/decimal-input";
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
import { useStaff } from "@/hooks/use-staff";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { getRatePerGram, listRatePerGramHistory, setRatePerGram } from "@/lib/masters.functions";

export const Route = createFileRoute("/_authenticated/settings/rate-per-gram")({
  component: RatePerGramSettings,
});

function RatePerGramSettings() {
  const queryClient = useQueryClient();
  const { isSuperUser } = useStaff();
  const fetchRate = useServerFn(getRatePerGram);
  const fetchHistory = useServerFn(listRatePerGramHistory);
  const save = useServerFn(setRatePerGram);

  const current = useQuery({ queryKey: ["rate-per-gram"], queryFn: () => fetchRate() });
  const history = useQuery({
    queryKey: ["rate-per-gram-history"],
    queryFn: () => fetchHistory(),
  });

  const [value, setValue] = useState(0);

  useEffect(() => {
    if (current.data?.ratePerGram) setValue(current.data.ratePerGram);
  }, [current.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!value || value <= 0) throw new Error("Enter the rate per gram you want to apply.");
      const result = await save({ data: { ratePerGram: value } });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      toast.success("Rate per gram saved. New appraisals will use this rate.");
      await queryClient.invalidateQueries({ queryKey: ["rate-per-gram"] });
      await queryClient.invalidateQueries({ queryKey: ["rate-per-gram-history"] });
      await queryClient.invalidateQueries({ queryKey: ["wizard-masters"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (current.isLoading) return <Skeleton className="h-64 w-full" />;

  const effective = current.data?.ratePerGram ?? current.data?.marketRate22k ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-4">
        <Card className="gap-0 p-4">
          <div className="flex items-center gap-1.5">
            <p className="field-label">Rate applied to ornaments</p>
            <InfoTip text="Rate per gram values the gold a customer pledges. The Gold Rate tab holds the 22K and 24K market rates shown in the top bar — the two are separate on purpose." />
          </div>
          <p className="num mt-3 text-2xl font-semibold">
            {effective ? `${formatCurrency(effective)} / g` : "Not set"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {current.data?.ratePerGram
              ? current.data.updatedAt
                ? `Set on ${formatDateTime(current.data.updatedAt)}`
                : "Set by your team"
              : "Falling back to the 22K market rate until you set your own."}
          </p>
        </Card>

        <Card className="gap-0 p-4">
          <p className="field-label">Change the rate</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Every ornament added to a new loan starts at this rate. Older loans keep the rate they
            were valued at.
          </p>
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="rpg">Rate per gram (₹)</Label>
              <DecimalInput
                id="rpg"
                className="h-10"
                decimals={2}
                blankWhenZero

                value={value}
                onValueChange={setValue}
                disabled={!isSuperUser}
              />
            </div>
            {isSuperUser ? (
              <Button type="submit" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Save rate per gram
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ask an administrator to change this rate.
              </p>
            )}
          </form>
        </Card>
      </div>

      <Card className="gap-0 p-4">
        <p className="field-label">Change history</p>
        {history.isLoading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Loading history…</p>
        ) : (history.data ?? []).length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={History}
            title="No changes recorded yet"
            description="Once you save a rate per gram, every change appears here with the date and who made it."
          />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <Table className="data-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Changed on</TableHead>
                  <TableHead className="text-right">Previous</TableHead>
                  <TableHead className="text-right">New rate</TableHead>
                  <TableHead>Changed by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(history.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDateTime(row.changedAt)}</TableCell>
                    <TableCell className="num text-right text-muted-foreground">
                      {row.previousRate ? formatCurrency(row.previousRate) : "—"}
                    </TableCell>
                    <TableCell className="num text-right font-medium">
                      {formatCurrency(row.newRate)}
                    </TableCell>
                    <TableCell>{row.changedBy}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Scale className="size-3.5" />
          Weighing stays honest: the rate on record is the rate the customer is shown.
        </p>
      </Card>
    </div>
  );
}
