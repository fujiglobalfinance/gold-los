import { round } from "@/lib/gold";

export type RepaymentCycleInfo = {
  installmentNo: number;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  interestPaid: number;
  principalPaid: number;
  isOverdue: boolean;
  penalRateAddition: number;
};

export type LoanClosureCalculation = {
  loanId: string;
  applicationId: string;
  asOfDate: string;
  sanctionedAmount: number;
  principalRepaid: number;
  principalOutstanding: number;
  baseRoi: number;
  penalRoiAddition: number;
  effectiveRoi: number;
  missedCyclesCount: number;
  interestCollectedTotal: number;
  interestDueAsOnDate: number;
  penalInterestAsOnDate: number;
  totalInterestAsOnDate: number;
  totalClosureAmount: number;
  accrualFromDate: string;
  accrualDays: number;
  cycles: RepaymentCycleInfo[];
};

/**
 * Calculates the exact closure / settlement amount of an active gold loan as on a specific date.
 *
 * Logic:
 * - Principal Outstanding = Sanctioned Loan Amount - Total Principal Repaid.
 * - Due Dates occur at 30-day intervals from disbursal.
 * - If on any past due date the interest amount was not fully deposited (even 1 paise short),
 *   it is marked as an Overdue Cycle.
 * - Each overdue cycle adds +3% to the ROI (base ROI + 3% for 1st missed cycle, +6% for 2nd, etc.)
 *   capped at a maximum of 36% ROI.
 * - Total Closure Amount = Principal Outstanding + Interest As On Date + Penal Interest.
 */
export function calculateLoanClosure(params: {
  loanId: string;
  applicationId: string;
  loanAmount: number;
  roi: number;
  disbursedAt: string;
  asOfDate?: string;
  transactions: Array<{
    txn_type: string;
    txn_date: string;
    amount: number;
    loan_transaction_allocations?: Array<{
      principal: number | null;
      interest: number | null;
      penalty: number | null;
      fees: number | null;
    }>;
  }>;
}): LoanClosureCalculation {
  const asOf = params.asOfDate ? new Date(params.asOfDate) : new Date();
  const startDate = new Date(params.disbursedAt || Date.now());

  // Derive repayments from ledger transaction allocations
  let totalPrincipalRepaid = 0;
  let totalInterestCollected = 0;
  let lastInterestTxnDate: string | null = null;

  for (const t of params.transactions) {
    const allocs = t.loan_transaction_allocations ?? [];
    for (const a of allocs) {
      const p = Number(a.principal ?? 0);
      const i = Number(a.interest ?? 0);
      totalPrincipalRepaid += p;
      totalInterestCollected += i;
      if (i > 0) {
        if (!lastInterestTxnDate || new Date(t.txn_date) > new Date(lastInterestTxnDate)) {
          lastInterestTxnDate = t.txn_date;
        }
      }
    }
  }

  const principalOutstanding = Math.max(0, round(params.loanAmount - totalPrincipalRepaid, 2));
  const baseRoi = Number(params.roi) || 12;

  // Build cycles (30 days interval)
  const monthlyScheduledInterest = round((params.loanAmount * baseRoi) / 1200.0, 2);
  const diffDaysTotal = Math.max(0, Math.floor((asOf.getTime() - startDate.getTime()) / 86400000));
  const totalCyclesPassed = Math.floor(diffDaysTotal / 30);

  let missedCyclesCount = 0;
  let remainingInterestPool = totalInterestCollected;
  const cycles: RepaymentCycleInfo[] = [];

  for (let c = 1; c <= Math.max(1, totalCyclesPassed + 1); c++) {
    const cycleDueDate = new Date(startDate.getTime() + c * 30 * 86400000);
    const isPastDue = cycleDueDate <= asOf;

    // How much interest was covered for this cycle
    const interestCovered = Math.min(monthlyScheduledInterest, remainingInterestPool);
    remainingInterestPool = Math.max(0, remainingInterestPool - interestCovered);

    // If past due date and not 100% covered (even 1 paise short is treated as overdue)
    const isOverdue = isPastDue && interestCovered < monthlyScheduledInterest - 0.009;

    if (isOverdue) {
      missedCyclesCount++;
    }

    cycles.push({
      installmentNo: c,
      dueDate: cycleDueDate.toISOString().slice(0, 10),
      principalDue: 0,
      interestDue: monthlyScheduledInterest,
      totalDue: monthlyScheduledInterest,
      interestPaid: interestCovered,
      principalPaid: 0,
      isOverdue,
      penalRateAddition: isOverdue ? Math.min(24, missedCyclesCount * 3) : 0,
    });
  }

  // Penal calculation: +3% per missed cycle, max cap 36%
  const penalRoiAddition = Math.min(Math.max(0, 36 - baseRoi), missedCyclesCount * 3);
  const effectiveRoi = Math.min(36, baseRoi + penalRoiAddition);

  // Accrual days calculation
  const accrualFrom = lastInterestTxnDate ? new Date(lastInterestTxnDate) : startDate;
  const accrualDays = Math.max(0, Math.floor((asOf.getTime() - accrualFrom.getTime()) / 86400000));

  // Interest as on date at base rate
  const interestDueAsOnDate = round((principalOutstanding * baseRoi * accrualDays) / 36500.0, 2);

  // Penal Interest portion (+3% per missed cycle)
  const penalInterestAsOnDate =
    penalRoiAddition > 0
      ? round((principalOutstanding * penalRoiAddition * accrualDays) / 36500.0, 2)
      : 0;

  const totalInterestAsOnDate = round(interestDueAsOnDate + penalInterestAsOnDate, 2);
  const totalClosureAmount = round(principalOutstanding + totalInterestAsOnDate, 2);

  return {
    loanId: params.loanId,
    applicationId: params.applicationId,
    asOfDate: asOf.toISOString().slice(0, 10),
    sanctionedAmount: params.loanAmount,
    principalRepaid: totalPrincipalRepaid,
    principalOutstanding,
    baseRoi,
    penalRoiAddition,
    effectiveRoi,
    missedCyclesCount,
    interestCollectedTotal: totalInterestCollected,
    interestDueAsOnDate,
    penalInterestAsOnDate,
    totalInterestAsOnDate,
    totalClosureAmount,
    accrualFromDate: accrualFrom.toISOString().slice(0, 10),
    accrualDays,
    cycles,
  };
}
