import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CASE_TYPE_OPTIONS,
  DISBURSAL_MODE_OPTIONS,
  GST_PERCENT,
  INTEREST_FREQUENCY_OPTIONS,
  LOAN_ID_PREFIX,
  MARITAL_OPTIONS,
} from "@/lib/constants";
import { formatCurrency, formatDate, formatNumber, fullName } from "@/lib/format";
import {
  buildSchedule,
  chargeAmount,
  goldTotals,
  ornamentAmount,
  round,
  weight22c,
  withGstCharges,
} from "@/lib/gold";
import type { WizardState } from "@/components/loan-wizard/types";

type Props = {
  state: WizardState;
  maxLtvPercent: number;
  gstPercent?: number;
};

const FREQUENCY_DAYS: Record<WizardState["loan"]["interestFrequency"], number> = {
  monthly: 30,
  quarterly: 91,
  semi_annually: 182,
  annually: 365,
};

export function StepReview({ state, maxLtvPercent, gstPercent = GST_PERCENT }: Props) {
  const totals = goldTotals(state.ornaments, maxLtvPercent);
  const selectedCharges = state.charges.filter(
    (c) => c.selected && (state.loan.caseType !== "fresh" || !/renewal/i.test(c.name)),
  );
  const chargeRows = withGstCharges(selectedCharges, state.loan.loanAmount, gstPercent);
  const totalCharges = round(
    chargeRows.reduce((sum, row) => sum + chargeAmount(row, state.loan.loanAmount), 0),
    2,
  );
  const prevClosure = Number(state.loan.previousLoanClosureAmount ?? 0);
  const payout = Math.max(0, round(state.loan.loanAmount - totalCharges - prevClosure, 2));
  const schedule = buildSchedule({
    loanAmount: state.loan.loanAmount,
    roi: state.loan.roi,
    tenureMonths: state.loan.tenureMonths,
    startDate: state.loan.loanDate ? new Date(state.loan.loanDate) : new Date(),
    intervalDays: FREQUENCY_DAYS[state.loan.interestFrequency],
  });

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="field-label">Applicant</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Row
            label="Name"
            value={
              fullName({
                first_name: state.customer.firstName,
                middle_name: state.customer.middleName,
                last_name: state.customer.lastName,
              }) || "—"
            }
          />

          <Row label="Mobile" value={state.customer.mobile || "—"} />
          <Row label="Date of birth" value={formatDate(state.customer.dateOfBirth) || "—"} />
          <Row
            label="Address"
            value={[
              state.address.line1,
              state.address.city,
              state.address.state,
              state.address.pincode,
            ]
              .filter(Boolean)
              .join(", ")}
          />
          <Row label="Father's name" value={state.customer.fatherName} />
          <Row label="Mother's name" value={state.customer.motherName} />
          <Row
            label="Marital status"
            value={
              MARITAL_OPTIONS.find((o) => o.value === state.customer.maritalStatus)?.label ?? "—"
            }
          />
          {state.customer.maritalStatus === "married" ? (
            <Row label="Spouse name" value={state.customer.spouseName} />
          ) : null}
          <Row label="Occupation" value={state.customer.occupationType} />
          <Row label="Purpose of loan" value={state.customer.purposeOfLoan} />
          <Row label="Photograph" value={state.customer.photoPath ? "Attached" : "Not attached"} />
          <Row label="Ornament photographs" value={String(state.assetPhotos.length)} />
          {state.nominee.name ? (
            <>
              <Row label="Nominee name" value={state.nominee.name} />
              <Row label="Nominee relation" value={state.nominee.relation || "—"} />
              <Row label="Nominee mobile" value={state.nominee.mobile || "—"} />
              <Row label="Nominee address" value={state.nominee.address || "—"} />
            </>
          ) : null}
        </dl>
      </Card>

      <Card className="p-4">
        <p className="field-label">Loan identification</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Row label="Loan ID" value={`${LOAN_ID_PREFIX}${state.loan.loanIdSerial}`} />
          <Row label="Loan date" value={formatDate(state.loan.loanDate)} />
          <Row label="Packet number" value={state.loan.packetNumber} />
          <Row label="Gold ownership" value={state.loan.goldOwnership || "Self-Purchased"} />
          <Row label="Remarks" value={state.loan.remarks} />
        </dl>
      </Card>

      <Card className="p-4">
        <p className="field-label">Ornaments pledged</p>
        <div className="mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="w-20">Carat</TableHead>
                <TableHead className="w-16">Qty</TableHead>
                <TableHead className="w-28 text-right">Gross wt</TableHead>
                <TableHead className="w-28 text-right">Stone wt</TableHead>
                <TableHead className="w-28 text-right">22C wt</TableHead>
                <TableHead className="w-32 text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.ornaments.map((o) => (
                <TableRow key={o.clientId}>
                  <TableCell className="font-medium">
                    {o.itemName === "Other" && o.otherOrnamentName
                      ? o.otherOrnamentName
                      : o.itemName || "—"}
                  </TableCell>
                  <TableCell className="num">{o.carat}</TableCell>
                  <TableCell className="num">{o.quantity}</TableCell>
                  <TableCell className="num text-right">{formatNumber(o.grossWeight, 2)}</TableCell>
                  <TableCell className="num text-right">{formatNumber(o.stoneWeight, 2)}</TableCell>
                  <TableCell className="num text-right">{formatNumber(weight22c(o), 2)}</TableCell>
                  <TableCell className="num text-right font-medium">
                    {formatCurrency(ornamentAmount(o))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Card className="p-4">
        <p className="field-label">KYC documents</p>
        {state.kyc.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {state.kyc.map((doc) => (
              <li
                key={doc.clientId}
                className="flex flex-wrap justify-between gap-2 border-b border-border pb-2"
              >
                <span className="font-medium">{doc.documentType || "Document"}</span>
                <span className="num text-muted-foreground">{doc.documentNumber || "—"}</span>
                <span
                  className={
                    doc.filePath
                      ? "text-emerald-600 font-medium text-xs"
                      : "text-muted-foreground text-xs"
                  }
                >
                  {doc.filePath ? "File attached" : "No file"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No KYC documents added.</p>
        )}
      </Card>

      <Card className="p-4">
        <p className="field-label">Ornament photographs</p>
        {state.assetPhotos.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {state.assetPhotos.map((photo, i) => (
              <li
                key={photo.filePath || i}
                className="flex items-center justify-between border-b border-border pb-2"
              >
                <span className="font-medium text-slate-700">
                  {photo.caption || `Photo ${i + 1}`}
                </span>
                <span className="text-xs text-emerald-600 font-medium">Attached</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No ornament photographs attached.</p>
        )}
      </Card>

      <Card className="p-4">
        <p className="field-label">Gold & valuation</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Row label="Ornaments" value={String(state.ornaments.length)} />
          <Row label="Net weight" value={`${formatNumber(totals.netWeight, 2)} g`} />
          <Row label="22C weight" value={`${formatNumber(totals.weight22c, 2)} g`} />
          <Row label="Gold value" value={formatCurrency(totals.goldValue)} />
          <Row label="Loan date" value={formatDate(state.loan.loanDate || new Date())} />
          <Row label="Loan amount" value={formatCurrency(state.loan.loanAmount)} />
          <Row label="Rate of interest" value={`${formatNumber(state.loan.roi)}% p.a.`} />
          <Row label="Tenure" value={`${state.loan.tenureMonths} months`} />
          <Row
            label="Case type"
            value={CASE_TYPE_OPTIONS.find((o) => o.value === state.loan.caseType)?.label ?? "—"}
          />
          <Row
            label="Interest frequency"
            value={
              INTEREST_FREQUENCY_OPTIONS.find((o) => o.value === state.loan.interestFrequency)
                ?.label ?? "—"
            }
          />
          <Row
            label="Disbursal mode"
            value={
              DISBURSAL_MODE_OPTIONS.find((o) => o.value === state.loan.disbursalMode)?.label ?? "—"
            }
          />
          <Row label="Total charges with GST" value={formatCurrency(totalCharges)} />
          {prevClosure > 0 || state.loan.previousLoanId ? (
            <Row
              label={`Previous Loan Closure (${state.loan.previousLoanId || ""})`}
              value={`- ${formatCurrency(prevClosure)}`}
            />
          ) : null}
          <Row label="Net amount payable to customer" value={formatCurrency(payout)} />
        </dl>
      </Card>

      <Card className="p-4">
        <p className="field-label">Repayment Schedule</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Final dates are generated by the system on disbursement.
        </p>
        <div className="mt-3 max-h-80 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">#</TableHead>
                <TableHead>Due date</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Principal</TableHead>
                <TableHead className="text-right">Total due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedule.map((row) => (
                <TableRow key={row.installmentNo}>
                  <TableCell className="num">{row.installmentNo}</TableCell>
                  <TableCell>{formatDate(row.dueDate)}</TableCell>
                  <TableCell className="num text-right">{formatCurrency(row.interest)}</TableCell>
                  <TableCell className="num text-right">{formatCurrency(row.principal)}</TableCell>
                  <TableCell className="num text-right font-medium">
                    {formatCurrency(row.totalDue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {chargeRows.length ? (
        <Card className="p-4">
          <p className="field-label">Charges applied</p>
          <ul className="mt-3 space-y-2 text-sm">
            {chargeRows.map((charge) => (
              <li key={charge.name} className="flex justify-between border-b border-border pb-2">
                <span className={charge.isGst ? "text-muted-foreground" : ""}>{charge.name}</span>
                <span className="num font-medium">
                  {formatCurrency(chargeAmount(charge, state.loan.loanAmount))}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="p-4">
        <p className="field-label">Bank account for disbursement</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Row label="Bank" value={state.bank.bankName} />
          <Row label="Account holder" value={state.bank.accountHolderName} />
          <Row label="Account number" value={state.bank.accountNumber} />
          <Row label="IFSC code" value={state.bank.ifscCode} />
          <Row label="Bank branch" value={state.bank.branchName} />
        </dl>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="field-label">{label}</dt>
      <dd className="num mt-1 text-sm font-medium text-foreground">{value || "—"}</dd>
    </div>
  );
}
