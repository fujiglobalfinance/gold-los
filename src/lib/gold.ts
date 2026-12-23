/** Gold asset valuation rules. All amounts are computed from these helpers only. */

export type OrnamentDraft = {
  clientId: string;
  itemName: string;
  otherOrnamentName: string;
  carat: number;
  quantity: number;
  ratePerGram: number;
  grossWeight: number;
  stoneWeight: number;
};

export function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round((Number.isFinite(value) ? value : 0) * f) / f;
}

/** Net Weight = Gross Weight - Stone Weight */
export function netWeight(o: Pick<OrnamentDraft, "grossWeight" | "stoneWeight">): number {
  return round(Math.max(0, (o.grossWeight || 0) - (o.stoneWeight || 0)), 3);
}

/** 22C Weight = Net Weight x Carat / 22 */
export function weight22c(o: Pick<OrnamentDraft, "grossWeight" | "stoneWeight" | "carat">): number {
  return round((netWeight(o) * (o.carat || 0)) / 22, 3);
}

/** Amount = 22C Weight x Rate Per Gram */
export function ornamentAmount(o: OrnamentDraft): number {
  return round(weight22c(o) * (o.ratePerGram || 0), 2);
}

export type GoldTotals = {
  grossWeight: number;
  stoneWeight: number;
  netWeight: number;
  weight22c: number;
  goldValue: number;
  indicativeLoanAmount: number;
};

export function goldTotals(ornaments: OrnamentDraft[], maxLtvPercent: number): GoldTotals {
  const totals = ornaments.reduce(
    (acc, o) => {
      acc.grossWeight += o.grossWeight || 0;
      acc.stoneWeight += o.stoneWeight || 0;
      acc.netWeight += netWeight(o);
      acc.weight22c += weight22c(o);
      acc.goldValue += ornamentAmount(o);
      return acc;
    },
    { grossWeight: 0, stoneWeight: 0, netWeight: 0, weight22c: 0, goldValue: 0 },
  );

  return {
    grossWeight: round(totals.grossWeight, 3),
    stoneWeight: round(totals.stoneWeight, 3),
    netWeight: round(totals.netWeight, 3),
    weight22c: round(totals.weight22c, 3),
    goldValue: round(totals.goldValue, 2),
    indicativeLoanAmount: round((totals.goldValue * maxLtvPercent) / 100, 2),
  };
}

export function ltvPercent(loanAmount: number, goldValue: number): number {
  if (!goldValue) return 0;
  return round((loanAmount / goldValue) * 100, 2);
}

export type ChargeInput = {
  name: string;
  chargeType: "percentage" | "flat";
  value: number;
  deductAtDisbursement: boolean;
};

export function chargeAmount(charge: ChargeInput, loanAmount: number): number {
  return charge.chargeType === "percentage"
    ? round((loanAmount * charge.value) / 100, 2)
    : round(charge.value, 2);
}

export function totalDeductibleCharges(charges: ChargeInput[], loanAmount: number): number {
  return round(
    charges
      .filter((c) => c.deductAtDisbursement)
      .reduce((sum, c) => sum + chargeAmount(c, loanAmount), 0),
    2,
  );
}

export function netDisbursement(loanAmount: number, charges: ChargeInput[]): number {
  return round(loanAmount - totalDeductibleCharges(charges, loanAmount), 2);
}

/** Simple interest instalment for the period, at the configured frequency. */
export function periodicInterest(loanAmount: number, roi: number, months: number): number {
  return round((loanAmount * roi * months) / (100 * 12), 2);
}

export type ScheduleRow = {
  installmentNo: number;
  dueDate: string;
  principal: number;
  interest: number;
  fees: number;
  totalDue: number;
  closingPrincipal: number;
};

/**
 * Interest-servicing schedule: interest every period on fixed intervals from the
 * loan date, principal repaid with the final instalment (standard gold loan).
 */
export function buildSchedule(opts: {
  loanAmount: number;
  roi: number;
  tenureMonths: number;
  startDate: Date;
  intervalDays: number;
}): ScheduleRow[] {
  const { loanAmount, roi, tenureMonths, startDate, intervalDays } = opts;
  const rows: ScheduleRow[] = [];
  const monthlyInterest = periodicInterest(loanAmount, roi, 1);

  for (let i = 1; i <= tenureMonths; i += 1) {
    const due = new Date(startDate.getTime());
    due.setDate(due.getDate() + intervalDays * i);
    const isLast = i === tenureMonths;
    const principal = isLast ? round(loanAmount, 2) : 0;
    rows.push({
      installmentNo: i,
      dueDate: due.toISOString().slice(0, 10),
      principal,
      interest: monthlyInterest,
      fees: 0,
      totalDue: round(principal + monthlyInterest, 2),
      closingPrincipal: isLast ? 0 : round(loanAmount, 2),
    });
  }
  return rows;
}

/**
 * Adds an 18% GST line for every fee-type charge (processing, renewal and any
 * other percentage based fee), so the GST always follows the fee it belongs to.
 */
export function withGstCharges<
  T extends {
    name: string;
    chargeType: "percentage" | "flat";
    value: number;
    deductAtDisbursement: boolean;
  },
>(charges: T[], loanAmount: number, gstPercent = 18) {
  const rows: {
    chargeMasterId?: string | null;
    name: string;
    chargeType: "percentage" | "flat";
    value: number;
    deductAtDisbursement: boolean;
    isGst: boolean;
  }[] = [];
  for (const charge of charges) {
    rows.push({
      chargeMasterId: (charge as { chargeMasterId?: string | null }).chargeMasterId ?? null,
      name: charge.name,
      chargeType: charge.chargeType,
      value: charge.value,
      deductAtDisbursement: charge.deductAtDisbursement,
      isGst: false,
    });
    const base = chargeAmount(charge, loanAmount);
    if (base > 0) {
      rows.push({
        chargeMasterId: null,
        name: `GST on ${charge.name} (${gstPercent}%)`,
        chargeType: "flat",
        value: round((base * gstPercent) / 100, 2),
        deductAtDisbursement: charge.deductAtDisbursement,
        isGst: true,
      });
    }
  }
  return rows;
}
