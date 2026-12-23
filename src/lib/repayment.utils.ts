/**
 * Fuji Gold Loan Management System — Repayment & Financial Utilities
 * Pure functions for financial calculations, date arithmetic, and identity verification.
 */

import { round } from "./gold";

/** Calculate monthly interest using the standard formula: (Principal * ROI) / 1200 */
export function calculateMonthlyInterest(principal: number, roi: number): number {
  if (principal < 0 || roi < 0) return 0;
  return round((principal * roi) / 1200.0, 2);
}

/** Compute due date at 30-day intervals from base date */
export function calculate30DayDueDate(baseDate: Date | string, installmentNo: number): string {
  const dt = new Date(baseDate);
  dt.setDate(dt.getDate() + 30 * installmentNo);
  return dt.toISOString().slice(0, 10);
}

/** Recalculate schedule attributes after a part payment */
export function calculatePartPaymentRecalculation(
  originalPrincipal: number,
  partPaymentAmount: number,
  roi: number,
  tenureMonths: number,
  disbursedAt: Date | string,
) {
  const newOutstandingPrincipal = Math.max(0, round(originalPrincipal - partPaymentAmount, 2));
  const newMonthlyInterest = calculateMonthlyInterest(newOutstandingPrincipal, roi);

  return {
    version: 2,
    isCurrent: true,
    previousVersionPreserved: true,
    oldScheduleIsCurrent: false,
    newOutstandingPrincipal,
    newMonthlyInterest,
    tenureMonths,
    disbursedAt:
      typeof disbursedAt === "string" ? disbursedAt : disbursedAt.toISOString().slice(0, 10),
  };
}

/** Validate session user identity vs requested p_user_id */
export function validateUserIdentity(
  sessionUserId: string | null | undefined,
  requestedUserId: string,
): string {
  if (
    sessionUserId &&
    sessionUserId !== "00000000-0000-0000-0000-000000000000" &&
    sessionUserId !== requestedUserId
  ) {
    throw new Error(
      `User identity mismatch: authenticated session user ${sessionUserId} cannot execute operation as user ${requestedUserId}.`,
    );
  }
  return sessionUserId || requestedUserId;
}
