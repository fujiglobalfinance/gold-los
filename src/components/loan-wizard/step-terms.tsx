import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { InfoTip } from "@/components/app/info-tip";
import { Card } from "@/components/ui/card";
import { DecimalInput } from "@/components/ui/decimal-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  DISBURSAL_MODE_OPTIONS,
  INTEREST_FREQUENCY_OPTIONS,
  LOAN_ID_PREFIX,
  TENURE_TOOLTIP,
} from "@/lib/constants";
import { formatCurrency, toISODate } from "@/lib/format";
import { goldTotals, periodicInterest } from "@/lib/gold";
import { checkLoanIdAvailability, checkPacketNumberAvailability } from "@/lib/loans.functions";
import type { WizardState } from "@/components/loan-wizard/types";

type Props = {
  state: WizardState;
  update: (patch: Partial<WizardState>) => void;
  branches: { id: string; code: string; name: string }[];
  maxLtvPercent: number;
};

export function StepTerms({ state, update, branches, maxLtvPercent }: Props) {
  const l = state.loan;
  const totals = goldTotals(state.ornaments, maxLtvPercent);
  const eligibleAmount = totals.goldValue;
  const setLoan = (patch: Partial<WizardState["loan"]>) => update({ loan: { ...l, ...patch } });
  const overLimit = l.loanAmount > eligibleAmount;

  const checkAvailability = useServerFn(checkLoanIdAvailability);
  const checkPacket = useServerFn(checkPacketNumberAvailability);
  const [idStatus, setIdStatus] = useState<"idle" | "checking" | "free" | "taken">("idle");
  const [packetStatus, setPacketStatus] = useState<{
    state: "idle" | "checking" | "free" | "taken";
    existingLoanId?: string | null;
  }>({ state: "idle" });

  useEffect(() => {
    const packet = l.packetNumber.trim();
    if (!packet) {
      setPacketStatus({ state: "idle" });
      return;
    }
    let active = true;
    setPacketStatus({ state: "checking" });
    const timer = setTimeout(() => {
      void checkPacket({
        data: { packetNumber: packet, loanId: `${LOAN_ID_PREFIX}${l.loanIdSerial.trim()}` },
      })
        .then((result) => {
          if (active) {
            setPacketStatus({
              state: result.available ? "free" : "taken",
              existingLoanId: result.existingLoanId,
            });
          }
        })
        .catch(() => {
          if (active) setPacketStatus({ state: "idle" });
        });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [l.packetNumber, l.loanIdSerial, checkPacket]);

  useEffect(() => {
    const serial = l.loanIdSerial.trim();
    if (serial.length < 4) {
      setIdStatus("idle");
      return;
    }
    let active = true;
    setIdStatus("checking");
    const timer = setTimeout(() => {
      void checkAvailability({ data: { loanId: `${LOAN_ID_PREFIX}${serial}` } })
        .then((result) => {
          if (active) setIdStatus(result.available ? "free" : "taken");
        })
        .catch(() => {
          if (active) setIdStatus("idle");
        });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [l.loanIdSerial, checkAvailability]);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="field-label">Loan identification</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">
                Loan ID <span className="text-brand-red">*</span>
              </Label>
              <InfoTip text="The next free number is filled in for you. You may change it, but each loan number can be used only once." />
            </div>
            <div className="flex items-stretch">
              <span className="num inline-flex items-center rounded-l-md border border-r-0 border-input bg-secondary px-3 text-sm font-semibold text-muted-foreground">
                {LOAN_ID_PREFIX}
              </span>
              <Input
                className="num rounded-l-none"
                inputMode="numeric"
                maxLength={10}
                value={l.loanIdSerial}
                onChange={(e) => setLoan({ loanIdSerial: e.target.value.replace(/\D/g, "") })}
              />
            </div>
            {idStatus === "checking" ? (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Checking this number…
              </p>
            ) : null}
            {idStatus === "free" ? (
              <p className="flex items-center gap-1 text-xs text-success">
                <CheckCircle2 className="size-3" /> This loan number is available.
              </p>
            ) : null}
            {idStatus === "taken" ? (
              <p className="flex items-center gap-1 text-xs text-destructive">
                <AlertTriangle className="size-3" /> A loan already exists with this number. Choose
                another one.
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">
                Loan date <span className="text-brand-red">*</span>
              </Label>
              <InfoTip text="The date on which this loan is created / sanctioned." />
            </div>
            <Input
              type="date"
              className="text-xs"
              value={l.loanDate || toISODate(new Date())}
              onChange={(e) => setLoan({ loanDate: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">
                Packet number <span className="text-brand-red">*</span>
              </Label>
              <InfoTip text="Number written on the sealed packet holding the ornaments in the vault." />
            </div>
            <Input
              className="num"
              inputMode="numeric"
              maxLength={10}
              value={l.packetNumber}
              onChange={(e) => setLoan({ packetNumber: e.target.value.replace(/\D/g, "") })}
            />
            {packetStatus.state === "checking" ? (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Checking packet number…
              </p>
            ) : null}
            {packetStatus.state === "free" ? (
              <p className="flex items-center gap-1 text-xs text-success">
                <CheckCircle2 className="size-3" /> This packet number is available.
              </p>
            ) : null}
            {packetStatus.state === "taken" ? (
              <p className="flex items-center gap-1 text-xs text-destructive">
                <AlertTriangle className="size-3" /> Already used on loan{" "}
                {packetStatus.existingLoanId || "another loan"}. Choose another packet number.
              </p>
            ) : null}
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <p className="field-label">Loan terms</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">
                Loan amount <span className="text-brand-red">*</span>
              </Label>
              <InfoTip
                text={`Cannot be more than the eligible amount of ${formatCurrency(eligibleAmount)} from the ornaments appraised.`}
              />
            </div>
            <DecimalInput
              decimals={2}
              min={0}
              blankWhenZero
              placeholder="0.00"
              value={l.loanAmount}
              onValueChange={(loanAmount) => setLoan({ loanAmount })}
            />
            {overLimit ? (
              <p className="flex items-center gap-1 text-xs text-destructive">
                <AlertTriangle className="size-3" /> More than the eligible amount of{" "}
                {formatCurrency(eligibleAmount)}.
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">Tenure (months)</Label>
              <InfoTip text={TENURE_TOOLTIP} />
            </div>
            <DecimalInput
              decimals={0}
              min={1}
              max={120}
              value={l.tenureMonths}
              onValueChange={(tenureMonths) => setLoan({ tenureMonths })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">Rate of interest (% per year)</Label>
              <InfoTip text="Yearly interest rate applied on the loan amount." />
            </div>
            <DecimalInput
              decimals={2}
              min={0}
              max={100}
              value={l.roi}
              onValueChange={(roi) => setLoan({ roi })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">Interest servicing frequency</Label>
              <InfoTip text="How often the customer is expected to pay interest." />
            </div>
            <Select
              value={l.interestFrequency}
              onValueChange={(value) =>
                setLoan({ interestFrequency: value as typeof l.interestFrequency })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INTEREST_FREQUENCY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label className="field-label">Disbursal mode</Label>
              <InfoTip text="How the money will reach the customer." />
            </div>
            <Select
              value={l.disbursalMode}
              onValueChange={(value) => setLoan({ disbursalMode: value as typeof l.disbursalMode })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DISBURSAL_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <Label className="field-label">Remarks</Label>
            <Textarea
              rows={3}
              value={l.remarks}
              onChange={(e) => setLoan({ remarks: e.target.value })}
            />
          </div>
        </div>
      </Card>

      <Card className="grid gap-3 p-4 sm:grid-cols-3">
        <div className="rounded-md bg-primary-soft p-3">
          <p className="field-label">Eligible loan amount</p>
          <p className="num mt-1 text-lg font-semibold">{formatCurrency(eligibleAmount)}</p>
        </div>
        <div className="rounded-md bg-secondary p-3">
          <p className="field-label">Interest per month</p>
          <p className="num mt-1 text-lg font-semibold">
            {formatCurrency(periodicInterest(l.loanAmount, l.roi, 1))}
          </p>
        </div>
        <div className="rounded-md bg-secondary p-3">
          <p className="field-label">Total interest over tenure</p>
          <p className="num mt-1 text-lg font-semibold">
            {formatCurrency(periodicInterest(l.loanAmount, l.roi, l.tenureMonths))}
          </p>
        </div>
      </Card>
    </div>
  );
}
