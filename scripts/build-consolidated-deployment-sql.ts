import fs from "fs";
import path from "path";

const migrationsDir = "supabase/migrations";
const outputFile = "docs/phase12.3-remote-deployment.sql";

const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

console.log(`Found ${files.length} migration files in ${migrationsDir}:`);
files.forEach((f, idx) => console.log(` ${idx + 1}. ${f}`));

let consolidatedSql = `-- ============================================================================
-- Fuji Gold Loan Management System — Consolidated Remote Deployment Package
-- Target Supabase Project Ref: eohaasukqrixgjqnefua
-- Includes All Migrations through Phase 12.3 (20260911000001)
-- SAFE / NON-DESTRUCTIVE: Preserves all existing data & schema
-- ============================================================================

`;

for (const file of files) {
  const filePath = path.join(migrationsDir, file);
  const content = fs.readFileSync(filePath, "utf-8");
  consolidatedSql += `\n-- ============================================================================\n`;
  consolidatedSql += `-- MIGRATION FILE: ${file}\n`;
  consolidatedSql += `-- ============================================================================\n\n`;
  consolidatedSql += content.trim();
  consolidatedSql += `\n\n`;
}

fs.writeFileSync(outputFile, consolidatedSql, "utf-8");
console.log(
  `Successfully generated consolidated SQL deployment file: ${outputFile} (${consolidatedSql.length} bytes)`,
);
