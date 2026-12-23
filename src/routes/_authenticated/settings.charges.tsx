import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { InfoTip } from "@/components/app/info-tip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useStaff } from "@/hooks/use-staff";
import { getChargeSettings, updateChargeSettings } from "@/lib/masters.functions";

export const Route = createFileRoute("/_authenticated/settings/charges")({
  component: ChargesSettings,
});

function ChargesSettings() {
  const queryClient = useQueryClient();
  const { isSuperUser } = useStaff();
  const fetchSettings = useServerFn(getChargeSettings);
  const saveSettings = useServerFn(updateChargeSettings);

  const query = useQuery({ queryKey: ["charge-settings"], queryFn: () => fetchSettings() });

  const [form, setForm] = useState({
    processingFeePercent: "",
    renewalFeePercent: "",
    gstPercent: "",
    defaultBranchName: "",
  });

  useEffect(() => {
    if (!query.data) return;
    setForm({
      processingFeePercent: String(query.data.processingFeePercent),
      renewalFeePercent: String(query.data.renewalFeePercent),
      gstPercent: String(query.data.gstPercent),
      defaultBranchName: query.data.defaultBranchName,
    });
  }, [query.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        processingFeePercent: Number(form.processingFeePercent),
        renewalFeePercent: Number(form.renewalFeePercent),
        gstPercent: Number(form.gstPercent),
        defaultBranchName: form.defaultBranchName.trim(),
      };
      if (
        !Number.isFinite(payload.processingFeePercent) ||
        !Number.isFinite(payload.renewalFeePercent) ||
        !Number.isFinite(payload.gstPercent)
      ) {
        throw new Error("Enter valid percentage values.");
      }
      if (!payload.defaultBranchName) throw new Error("Enter the default branch name.");
      const result = await saveSettings({ data: payload });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      toast.success("Charges updated. New loans will use these values.");
      await queryClient.invalidateQueries({ queryKey: ["charge-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["wizard-masters"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (query.isLoading) return <Skeleton className="h-72 w-full max-w-xl" />;

  return (
    <Card className="max-w-xl gap-0 p-4">
      <div className="flex items-center gap-1.5">
        <p className="field-label">Charges and fees</p>
        <InfoTip text="These percentages are applied automatically when a loan is priced. Existing loans keep the charges recorded at the time of sanction." />
      </div>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <PercentField
          id="processing"
          label="Processing fee (% of loan amount)"
          value={form.processingFeePercent}
          onChange={(v) => setForm({ ...form, processingFeePercent: v })}
          disabled={!isSuperUser}
        />
        <PercentField
          id="renewal"
          label="Renewal fee (% of loan amount)"
          value={form.renewalFeePercent}
          onChange={(v) => setForm({ ...form, renewalFeePercent: v })}
          disabled={!isSuperUser}
        />
        <PercentField
          id="gst"
          label="GST on fees (%)"
          value={form.gstPercent}
          onChange={(v) => setForm({ ...form, gstPercent: v })}
          disabled={!isSuperUser}
        />
        <div className="space-y-2">
          <Label htmlFor="branch">Default branch name</Label>
          <Input
            id="branch"
            className="h-10"
            value={form.defaultBranchName}
            onChange={(e) => setForm({ ...form, defaultBranchName: e.target.value })}
            disabled={!isSuperUser}
          />
        </div>

        {isSuperUser ? (
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Save charges
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            Only a Super User can change these values.
          </p>
        )}
      </form>
    </Card>
  );
}

function PercentField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        step="0.01"
        min="0"
        max="100"
        inputMode="decimal"
        className="num h-10"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
    </div>
  );
}
