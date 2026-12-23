import { goldTotals, netWeight, weight22c } from "../src/lib/gold";
import { runPhase7IntegrityTests } from "../src/lib/phase7.test";
import { runPhase8ServicingTests } from "../src/lib/phase8.test";
import { runPhase9ReschedulingTests } from "../src/lib/phase9.test";
import { runPhase10PartReleaseTests } from "../src/lib/phase10.test";
import { runPhase11ForeclosureTests } from "../src/lib/phase11.test";
import { runPhase12RenewalTests } from "../src/lib/phase12.test";
import { runPhase123RenewalTests } from "../src/lib/phase123.test";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log("==================================================");
console.log("RUNNING ALL FUJI GOLD LOAN TEST SUITES (PHASES 7-12.3)");
console.log("==================================================");

// Gold Valuation Formulas
const net = netWeight({ grossWeight: 15.5, stoneWeight: 1.2 });
assert(net === 14.3, `Expected net weight 14.3, got ${net}`);

const w22c = weight22c({ grossWeight: 22, stoneWeight: 0, carat: 18 });
assert(w22c === 18.0, `Expected 22C weight 18.0, got ${w22c}`);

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

runPhase7IntegrityTests();
runPhase8ServicingTests();
runPhase9ReschedulingTests();
runPhase10PartReleaseTests();
runPhase11ForeclosureTests();
runPhase12RenewalTests();
runPhase123RenewalTests();

console.log("==================================================");
console.log("ALL INTEGRATION & BUSINESS SAFEGUARD TEST SUITES PASSED!");
console.log("==================================================");
