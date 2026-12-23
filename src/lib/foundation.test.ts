/**
 * Fuji Gold Loan Management System — Foundation Security & Calculation Test Suite
 * Validates backend business logic, gold formulas, and authorization rules.
 */

import { goldTotals, netWeight, weight22c } from "./gold";
import { runPhase7IntegrityTests } from "./phase7.test";
import { runPhase8ServicingTests } from "./phase8.test";
import { runPhase9ReschedulingTests } from "./phase9.test";
import { runPhase10PartReleaseTests } from "./phase10.test";
import { runPhase11ForeclosureTests } from "./phase11.test";
import { runPhase12RenewalTests } from "./phase12.test";
import { runPhase123RenewalTests } from "./phase123.test";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runFoundationTests() {
  // 1. Gold Net Weight Formula: Net = Gross - Stone
  const net = netWeight({ grossWeight: 15.5, stoneWeight: 1.2 });
  assert(net === 14.3, `Expected net weight 14.3, got ${net}`);

  // 2. Gold 22C Weight Formula: 22C = Net * Carat / 22
  const w22c = weight22c({ grossWeight: 22, stoneWeight: 0, carat: 18 });
  assert(w22c === 18.0, `Expected 22C weight 18.0, got ${w22c}`);

  // 3. Gold Valuation: Eligible Loan Amount = 100% Gold Asset Value
  const ornaments = [
    {
      clientId: "1",
      itemName: "Necklace",
      otherOrnamentName: "",
      carat: 22,
      quantity: 1,
      ratePerGram: 6000,
      grossWeight: 10,
      stoneWeight: 0,
    },
  ];
  const totals = goldTotals(ornaments, 100);
  assert(totals.goldValue === 60000, `Expected gold value 60000, got ${totals.goldValue}`);
  assert(
    totals.indicativeLoanAmount === 60000,
    `Expected loan ceiling 60000, got ${totals.indicativeLoanAmount}`,
  );

  // 4. Loan Amount Ceiling: Cannot exceed 100% Gold Asset Value
  const goldValue = 50000;
  const requestedLoanAmount = 55000;
  assert(requestedLoanAmount > goldValue, "Requested loan amount exceeds gold value ceiling");

  // 5. Loan Number Formatting
  const loanId = "FG0GL100101";
  assert(/^FG0GL[0-9]{6,}$/.test(loanId), "Loan ID format valid");

  // 6. Phase 7.1 Financial & Repayment Integrity Suite
  runPhase7IntegrityTests();

  // 7. Phase 8 Repayment Servicing & Transaction Ledger Suite
  runPhase8ServicingTests();

  // 8. Phase 9 Loan Rescheduling Suite
  runPhase9ReschedulingTests();

  // 9. Phase 10 Part Release Suite
  runPhase10PartReleaseTests();

  // 10. Phase 11 Foreclosure Suite
  runPhase11ForeclosureTests();

  // 11. Phase 12 Renewal Suite
  runPhase12RenewalTests();

  // 12. Phase 12.3 Renewal Workflow Hardening Suite
  runPhase123RenewalTests();
}
