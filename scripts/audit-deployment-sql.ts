import fs from "fs";

const sqlFile = "docs/phase12.3-remote-deployment.sql";
const content = fs.readFileSync(sqlFile, "utf-8");

const lines = content.split("\n");
console.log(`Auditing ${sqlFile} (${lines.length} total lines)...`);

const summary = {
  createTable: [] as string[],
  createFunction: [] as string[],
  createPolicy: [] as string[],
  dropPolicy: [] as string[],
  dropTable: [] as string[],
  dropFunction: [] as string[],
  alterTable: [] as string[],
  alterType: [] as string[],
  insertInto: [] as string[],
  updateStmt: [] as string[],
  deleteStmt: [] as string[],
  grantStmt: [] as string[],
  revokeStmt: [] as string[],
  securityDefiner: [] as string[],
};

lines.forEach((line, idx) => {
  const trimmed = line.trim();
  const lineNo = idx + 1;

  if (/create\s+table/i.test(trimmed)) summary.createTable.push(`L${lineNo}: ${trimmed}`);
  if (/create\s+(or\s+replace\s+)?function/i.test(trimmed))
    summary.createFunction.push(`L${lineNo}: ${trimmed}`);
  if (/create\s+policy/i.test(trimmed)) summary.createPolicy.push(`L${lineNo}: ${trimmed}`);
  if (/drop\s+policy/i.test(trimmed)) summary.dropPolicy.push(`L${lineNo}: ${trimmed}`);
  if (/drop\s+table/i.test(trimmed)) summary.dropTable.push(`L${lineNo}: ${trimmed}`);
  if (/drop\s+function/i.test(trimmed)) summary.dropFunction.push(`L${lineNo}: ${trimmed}`);
  if (/alter\s+table/i.test(trimmed)) summary.alterTable.push(`L${lineNo}: ${trimmed}`);
  if (/alter\s+type/i.test(trimmed)) summary.alterType.push(`L${lineNo}: ${trimmed}`);
  if (/insert\s+into/i.test(trimmed)) summary.insertInto.push(`L${lineNo}: ${trimmed}`);
  if (/^update\s+/i.test(trimmed)) summary.updateStmt.push(`L${lineNo}: ${trimmed}`);
  if (/^delete\s+from/i.test(trimmed)) summary.deleteStmt.push(`L${lineNo}: ${trimmed}`);
  if (/grant\s+/i.test(trimmed)) summary.grantStmt.push(`L${lineNo}: ${trimmed}`);
  if (/revoke\s+/i.test(trimmed)) summary.revokeStmt.push(`L${lineNo}: ${trimmed}`);
  if (/security\s+definer/i.test(trimmed)) summary.securityDefiner.push(`L${lineNo}: ${trimmed}`);
});

console.log("=== STATEMENT CLASSIFICATION SUMMARY ===");
console.log(`CREATE TABLE statements: ${summary.createTable.length}`);
console.log(`CREATE OR REPLACE FUNCTION statements: ${summary.createFunction.length}`);
console.log(`CREATE POLICY statements: ${summary.createPolicy.length}`);
console.log(`DROP POLICY statements: ${summary.dropPolicy.length}`);
console.log(`DROP TABLE statements: ${summary.dropTable.length}`);
console.log(`DROP FUNCTION statements: ${summary.dropFunction.length}`);
console.log(`ALTER TABLE statements: ${summary.alterTable.length}`);
console.log(`ALTER TYPE statements: ${summary.alterType.length}`);
console.log(`INSERT INTO statements (Data Modifying): ${summary.insertInto.length}`);
console.log(`UPDATE statements (Data Modifying): ${summary.updateStmt.length}`);
console.log(`DELETE statements (Data Modifying): ${summary.deleteStmt.length}`);
console.log(`GRANT statements: ${summary.grantStmt.length}`);
console.log(`REVOKE statements: ${summary.revokeStmt.length}`);
console.log(`SECURITY DEFINER functions: ${summary.securityDefiner.length}`);

console.log("\n--- DETAILED DATA MODIFYING INSERTS ---");
summary.insertInto.forEach((s) => console.log(s));

console.log("\n--- DETAILED DATA MODIFYING UPDATES ---");
summary.updateStmt.forEach((s) => console.log(s));

console.log("\n--- DETAILED DATA MODIFYING DELETES ---");
summary.deleteStmt.forEach((s) => console.log(s));

console.log("\n--- DETAILED DROP STATEMENTS ---");
summary.dropTable.forEach((s) => console.log(`DROP TABLE: ${s}`));
summary.dropFunction.forEach((s) => console.log(`DROP FUNCTION: ${s}`));
summary.dropPolicy.forEach((s) => console.log(`DROP POLICY: ${s}`));

console.log("\n--- DETAILED ALTER TABLE STATEMENTS ---");
summary.alterTable.forEach((s) => console.log(s));

console.log("\n--- DETAILED ALTER TYPE STATEMENTS ---");
summary.alterType.forEach((s) => console.log(s));

console.log("\n--- DETAILED SECURITY DEFINER FUNCTIONS ---");
summary.securityDefiner.forEach((s) => console.log(s));
