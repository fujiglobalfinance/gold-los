import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Search } from "lucide-react";

import { InfoTip } from "@/components/app/info-tip";
import { GST_PERCENT } from "@/lib/constants";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DecimalInput } from "@/components/ui/decimal-input";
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
import { formatCurrency } from "@/lib/format";
import { chargeAmount, round, withGstCharges } from "@/lib/gold";
import { lookupBankIfsc } from "@/lib/masters.functions";
import type { WizardState } from "@/components/loan-wizard/types";

type Props = {
  state: WizardState;
  update: (patch: Partial<WizardState>) => void;
  banks: { id: string; name: string; short_code: string | null }[];
  gstPercent?: number;
};

export function StepBankCharges({ state, update, banks, gstPercent = GST_PERCENT }: Props) {
  const b = state.bank;
  const setBank = (patch: Partial<WizardState["bank"]>) => update({ bank: { ...b, ...patch } });
  const isFresh = state.loan.caseType === "fresh";
  const visibleCharges = state.charges.filter((c) => !isFresh || !/renewal/i.test(c.name));
  const selected = visibleCharges.filter((c) => c.selected);
  const rows = withGstCharges(selected, state.loan.loanAmount, gstPercent);
  const totalCharges = round(
    rows.reduce((sum, row) => sum + chargeAmount(row, state.loan.loanAmount), 0),
    2,
  );
  const prevClosure = Number(state.loan.previousLoanClosureAmount ?? 0);
  const payout = Math.max(0, round(state.loan.loanAmount - totalCharges - prevClosure, 2));
  const cashMode = state.loan.disbursalMode === "cash";

  const fetchIfsc = useServerFn(lookupBankIfsc);
  const [ifscLoading, setIfscLoading] = useState(false);
  const [ifscError, setIfscError] = useState<string | null>(null);
  const [ifscVerified, setIfscVerified] = useState(false);

  async function handleVerifyIfsc(codeToVerify?: string) {
    const raw = (codeToVerify ?? b.ifscCode).trim().toUpperCase();
    if (!raw) {
      setIfscError(null);
      setIfscVerified(false);
      return;
    }
    if (raw.length < 11) {
      setIfscError("IFSC code must be 11 characters (e.g. SBIN0000300).");
      setIfscVerified(false);
      return;
    }

    setIfscLoading(true);
    setIfscError(null);
    try {
      const res = await fetchIfsc({ data: { ifsc: raw } });
      if (!res.ok) {
        setIfscError(res.error);
        setIfscVerified(false);
        setBank({ bankName: "", branchName: "", bankId: null });
        return;
      }

      // Match with known bank master if available
      const matchedBank = banks.find(
        (bank) =>
          res.bankName.toLowerCase().includes(bank.name.toLowerCase()) ||
          (bank.short_code && res.bankName.toLowerCase().includes(bank.short_code.toLowerCase())),
      );

      setBank({
        ifscCode: res.ifsc,
        bankName: res.bankName,
        branchName: res.branchName ? `${res.branchName}${res.city ? `, ${res.city}` : ""}` : "",
        bankId: matchedBank?.id ?? null,
      });
      setIfscVerified(true);
      setIfscError(null);
    } catch {
      setIfscError("Unable to verify IFSC code. Please check your network or re-enter.");
      setIfscVerified(false);
    } finally {
      setIfscLoading(false);
    }
  }

  function handleIfscChange(val: string) {
    const clean = val
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 11);
    setBank({ ifscCode: clean });
    setIfscVerified(false);
    if (ifscError) setIfscError(null);

    // Automatically trigger verification when all 11 characters are typed
    if (clean.length === 11) {
      handleVerifyIfsc(clean);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center gap-1.5">
          <p className="field-label">Charges</p>
          <InfoTip
            text={`Default fee percentages are set by an administrator under Settings and can be edited here for this loan. GST of ${gstPercent}% is added on every fee.`}
          />
        </div>
        <div className="mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Apply</TableHead>
                <TableHead>Charge</TableHead>
                <TableHead className="w-28">Type</TableHead>
                <TableHead className="w-32">Value</TableHead>
                <TableHead className="w-32 text-right">Amount</TableHead>
                <TableHead className="w-40">Deducted upfront</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleCharges.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No charges configured.
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {visibleCharges.map((charge) => {
                    const chargeIndex = state.charges.indexOf(charge);
                    const isProcessing = /processing/i.test(charge.name);
                    return (
                      <TableRow key={`${charge.name}-${chargeIndex}`}>
                        <TableCell>
                          <Checkbox
                            checked={charge.selected}
                            onCheckedChange={(checked) =>
                              update({
                                charges: state.charges.map((c, i) =>
                                  i === chargeIndex ? { ...c, selected: Boolean(checked) } : c,
                                ),
                              })
                            }
                          />
                        </TableCell>
                        <TableCell className="font-medium">{charge.name}</TableCell>
                        <TableCell>
                          {charge.chargeType === "percentage" ? "Percentage" : "Flat"}
                        </TableCell>
                        <TableCell className="num">
                          {charge.chargeType === "percentage" && isProcessing ? (
                            <div className="relative w-24">
                              <DecimalInput
                                decimals={2}
                                min={0}
                                max={100}
                                className="h-8 pr-6 text-xs"
                                value={charge.value}
                                onValueChange={(nextVal) =>
                                  update({
                                    charges: state.charges.map((c, i) =>
                                      i === chargeIndex ? { ...c, value: nextVal } : c,
                                    ),
                                  })
                                }
                              />
                              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                %
                              </span>
                            </div>
                          ) : charge.chargeType === "percentage" ? (
                            `${charge.value}%`
                          ) : (
                            formatCurrency(charge.value)
                          )}
                        </TableCell>
                        <TableCell className="num text-right">
                          {formatCurrency(chargeAmount(charge, state.loan.loanAmount))}
                        </TableCell>
                        <TableCell>{charge.deductAtDisbursement ? "Yes" : "No"}</TableCell>
                      </TableRow>
                    );
                  })}
                  {rows
                    .filter((row) => row.isGst)
                    .map((row) => (
                      <TableRow key={row.name} className="text-muted-foreground">
                        <TableCell />
                        <TableCell>{row.name}</TableCell>
                        <TableCell>GST</TableCell>
                        <TableCell className="num">{gstPercent}%</TableCell>
                        <TableCell className="num text-right">
                          {formatCurrency(row.value)}
                        </TableCell>
                        <TableCell>{row.deductAtDisbursement ? "Yes" : "No"}</TableCell>
                      </TableRow>
                    ))}
                </>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-md bg-secondary p-3">
            <p className="field-label">Total charges including GST</p>
            <p className="num mt-1 text-lg font-semibold">{formatCurrency(totalCharges)}</p>
          </div>
          {prevClosure > 0 || state.loan.previousLoanId ? (
            <div className="rounded-md bg-amber-500/10 border border-amber-500/20 p-3">
              <div className="flex items-center gap-1.5">
                <p className="field-label text-amber-700">Previous Loan Closure</p>
                <InfoTip
                  text={`Closure amount deducted for closing loan A/c ${state.loan.previousLoanId || ""}. (Principal: ${formatCurrency(state.loan.previousLoanOutstandingPrincipal || 0)}, Interest due: ${formatCurrency(state.loan.previousLoanInterestDue || 0)}, Penalty: ${formatCurrency(state.loan.previousLoanPenalty || 0)})`}
                />
              </div>
              <p className="num mt-1 text-lg font-semibold text-amber-800">
                - {formatCurrency(prevClosure)}
              </p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Loan A/c: {state.loan.previousLoanId}
              </p>
            </div>
          ) : null}
          <div className="rounded-md bg-primary-soft p-3">
            <div className="flex items-center gap-1.5">
              <p className="field-label font-semibold text-primary">
                Net Amount Disbursed to Customer
              </p>
              <InfoTip text="New loan amount less upfront charges and less previous loan settlement amount." />
            </div>
            <p className="num mt-1 text-xl font-bold text-primary">{formatCurrency(payout)}</p>
            {prevClosure > 0 ? (
              <p className="text-[11px] text-muted-foreground mt-0.5">
                ₹{state.loan.loanAmount.toLocaleString("en-IN")} - ₹
                {totalCharges.toLocaleString("en-IN")} (charges) - ₹
                {prevClosure.toLocaleString("en-IN")} (closure)
              </p>
            ) : null}
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <p className="field-label">Bank account for disbursement</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {cashMode
            ? "Disbursal mode is cash — bank details are optional."
            : "Required for NEFT, RTGS and IMPS disbursals. Enter IFSC to automatically fill bank & branch."}
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. IFSC Code with automatic API lookup */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="field-label">IFSC code</Label>
              {ifscLoading ? (
                <span className="flex items-center text-[11px] font-medium text-blue-600">
                  <Loader2 className="mr-1 size-3 animate-spin" /> Fetching...
                </span>
              ) : ifscVerified ? (
                <span className="flex items-center text-[11px] font-medium text-emerald-600">
                  <CheckCircle2 className="mr-1 size-3" /> Verified
                </span>
              ) : null}
            </div>
            <div className="relative">
              <Input
                className="num uppercase tracking-wider pr-9"
                maxLength={11}
                placeholder="e.g. SBIN0000300"
                value={b.ifscCode}
                onChange={(e) => handleIfscChange(e.target.value)}
                onBlur={() => {
                  if (b.ifscCode.length === 11 && !ifscVerified) {
                    handleVerifyIfsc();
                  }
                }}
              />
              <button
                type="button"
                onClick={() => handleVerifyIfsc()}
                disabled={ifscLoading || b.ifscCode.length < 4}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 disabled:opacity-40 transition-colors"
                title="Verify IFSC Code"
              >
                <Search className="size-4" />
              </button>
            </div>
            {ifscError ? (
              <p className="text-[11px] font-medium text-rose-500 mt-1 leading-tight">
                {ifscError}
              </p>
            ) : null}
          </div>

          {/* 2. Auto-filled Bank Name */}
          <div className="space-y-1.5">
            <Label className="field-label">Bank name</Label>
            <Input
              value={b.bankName}
              placeholder="Auto-filled via IFSC"
              onChange={(e) => setBank({ bankName: e.target.value })}
            />
          </div>

          {/* 3. Auto-filled Bank Branch */}
          <div className="space-y-1.5">
            <Label className="field-label">Bank branch</Label>
            <Input
              value={b.branchName}
              placeholder="Auto-filled via IFSC"
              onChange={(e) => setBank({ branchName: e.target.value })}
            />
          </div>

          {/* 4. Account Holder Name (Manual) */}
          <div className="space-y-1.5">
            <Label className="field-label">Account holder name</Label>
            <Input
              placeholder="Enter name as per bank records"
              value={b.accountHolderName}
              onChange={(e) => setBank({ accountHolderName: e.target.value })}
            />
          </div>

          {/* 5. Account Number (Manual) */}
          <div className="space-y-1.5">
            <Label className="field-label">Account number</Label>
            <Input
              className="num"
              inputMode="numeric"
              maxLength={20}
              placeholder="Digits only"
              value={b.accountNumber}
              onChange={(e) => setBank({ accountNumber: e.target.value.replace(/\D/g, "") })}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
