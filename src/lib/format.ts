/** Shared display + input formatting helpers. */

export function toSentenceCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s'\-.])([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase());
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const inrCompact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatCurrency(value: number | null | undefined, compact = false): string {
  const n = Number(value ?? 0);
  return compact ? inrCompact.format(n) : inr.format(n);
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value ?? 0));
}

export function formatWeight(value: number | null | undefined): string {
  return `${formatNumber(value, 2)} g`;
}

export function formatPercent(value: number | null | undefined, digits = 2): string {
  return `${formatNumber(value, digits)}%`;
}

/** DD/MM/YYYY — the display format used across the application. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** DD/MM/YYYY, HH:MM — used where the exact time of a change matters. */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${formatDate(d)}, ${hh}:${mi}`;
}

export function toISODate(value: Date): string {
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${mm}-${dd}`;
}

export function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `${"•".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

export const USERNAME_RULES =
  "5–30 characters, lowercase letters, digits, dots and underscores. Dots cannot be first, last or consecutive.";

export function isValidUsername(username: string): boolean {
  if (username.length < 5 || username.length > 30) return false;
  if (!/^[a-z0-9._]+$/.test(username)) return false;
  if (username.startsWith(".") || username.endsWith(".")) return false;
  if (username.includes("..")) return false;
  return true;
}

export function fullName(parts: {
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
}): string {
  return [parts.first_name, parts.middle_name, parts.last_name].filter(Boolean).join(" ");
}

export function numberToWordsIndian(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return "Zero";

  const a = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function convertTwoDigits(val: number): string {
    if (val < 20) return a[val] ?? "";
    const tens = b[Math.floor(val / 10)] ?? "";
    const units = a[val % 10] ?? "";
    return tens + (units ? " " + units : "");
  }

  function convertThreeDigits(val: number): string {
    const hundred = Math.floor(val / 100);
    const rest = val % 100;
    let res = "";
    if (hundred > 0) res += a[hundred] + " Hundred";
    if (rest > 0) res += (res ? " " : "") + convertTwoDigits(rest);
    return res;
  }

  let words = "";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundredAndRest = n % 1000;

  if (crore > 0) words += convertTwoDigits(crore) + " Crore ";
  if (lakh > 0) words += convertTwoDigits(lakh) + " Lakh ";
  if (thousand > 0) words += convertTwoDigits(thousand) + " Thousand ";
  if (hundredAndRest > 0) words += convertThreeDigits(hundredAndRest);

  return words.trim();
}
