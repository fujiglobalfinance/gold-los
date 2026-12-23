import fs from "fs";
import path from "path";

function scanDir(dir: string, fileList: string[] = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      scanDir(filePath, fileList);
    } else if (file.endsWith(".ts") || file.endsWith(".tsx")) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const files = scanDir("src");
console.log(`Scanning ${files.length} TypeScript/React source files...`);

const findings = {
  supabaseFrom: [] as string[],
  supabaseRpc: [] as string[],
  supabaseAuth: [] as string[],
  supabaseStorage: [] as string[],
  mockData: [] as string[],
  localStorage: [] as string[],
  sessionStorage: [] as string[],
  hardcodedRates: [] as string[],
  fakeOtp: [] as string[],
};

files.forEach((file) => {
  const content = fs.readFileSync(file, "utf-8");
  const lines = content.split("\n");

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const loc = `${file}:${lineNo}`;

    if (/\.from\s*\(/i.test(line)) findings.supabaseFrom.push(`${loc} -> ${line.trim()}`);
    if (/\.rpc\s*\(/i.test(line)) findings.supabaseRpc.push(`${loc} -> ${line.trim()}`);
    if (/\.auth\./i.test(line)) findings.supabaseAuth.push(`${loc} -> ${line.trim()}`);
    if (/\.storage\./i.test(line)) findings.supabaseStorage.push(`${loc} -> ${line.trim()}`);
    if (
      /\b(mock|dummy|sample|fake|placeholder)\b/i.test(line) &&
      !file.includes("test.ts") &&
      !line.includes("comment")
    ) {
      findings.mockData.push(`${loc} -> ${line.trim()}`);
    }
    if (/localStorage/i.test(line)) findings.localStorage.push(`${loc} -> ${line.trim()}`);
    if (/sessionStorage/i.test(line)) findings.sessionStorage.push(`${loc} -> ${line.trim()}`);
    if (/1234|0000|1111|9999/i.test(line) && /otp|code|pin/i.test(line))
      findings.fakeOtp.push(`${loc} -> ${line.trim()}`);
  });
});

console.log("\n=== AUDIT RESULTS SUMMARY ===");
console.log(`Supabase .from() queries: ${findings.supabaseFrom.length}`);
console.log(`Supabase .rpc() procedure calls: ${findings.supabaseRpc.length}`);
console.log(`Supabase .auth calls: ${findings.supabaseAuth.length}`);
console.log(`Supabase .storage calls: ${findings.supabaseStorage.length}`);
console.log(`Mock / Dummy / Fake references: ${findings.mockData.length}`);
console.log(`localStorage usages: ${findings.localStorage.length}`);
console.log(`sessionStorage usages: ${findings.sessionStorage.length}`);
console.log(`Fake OTP occurrences: ${findings.fakeOtp.length}`);

console.log("\n--- DETAILED SUPABASE RPC CALLS ---");
findings.supabaseRpc.forEach((s) => console.log(s));

console.log("\n--- DETAILED STORAGE USAGES ---");
findings.supabaseStorage.forEach((s) => console.log(s));

console.log("\n--- DETAILED LOCALSTORAGE USAGES ---");
findings.localStorage.forEach((s) => console.log(s));

console.log("\n--- DETAILED MOCK DATA OCCURRENCES ---");
findings.mockData.slice(0, 30).forEach((s) => console.log(s));
