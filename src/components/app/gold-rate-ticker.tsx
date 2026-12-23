import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { formatCurrency } from "@/lib/format";
import { getCurrentGoldRates } from "@/lib/masters.functions";

function GoldBarIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 16.5L6.5 7.5H17.5L20.5 16.5H3.5Z"
        fill="url(#goldBarGradient)"
        stroke="#d97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 7.5L8.5 16.5M17.5 7.5L15.5 16.5M7.5 12H16.5"
        stroke="#fef3c7"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.8"
      />
      <defs>
        <linearGradient
          id="goldBarGradient"
          x1="3.5"
          y1="7.5"
          x2="20.5"
          y2="16.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#fbbf24" />
          <stop offset="0.5" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Compact market-style display of the rates currently in force. */
export function GoldRateTicker() {
  const fetchRates = useServerFn(getCurrentGoldRates);
  const { data } = useQuery({
    queryKey: ["current-gold-rates"],
    queryFn: () => fetchRates(),
    staleTime: 60_000,
  });

  return (
    <div className="flex items-center gap-2">
      {/* Market Gold Rate Ticker */}
      <div className="hidden items-center gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50/60 px-3 py-1.5 sm:flex shadow-2xs">
        <GoldBarIcon className="size-4 shrink-0" />
        <div className="flex items-center gap-2.5 text-xs">
          <Rate label="22K" value={data?.rate22k ?? null} />
          <span aria-hidden="true" className="h-3 w-px bg-amber-200/80" />
          <Rate label="24K" value={data?.rate24k ?? null} />
        </div>
      </div>

      {/* Current RPG Badge */}
      <div className="hidden items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-2.5 py-1.5 md:flex shadow-2xs">
        <span className="font-bold text-[10.5px] uppercase tracking-wider text-blue-900/80">
          RPG:
        </span>
        <span className="num font-bold text-blue-950 text-xs">
          {data?.rpgRate ? `${formatCurrency(data.rpgRate)}/g` : "—"}
        </span>
      </div>
    </div>
  );
}

function Rate({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <span className="font-bold text-[11px] uppercase tracking-wider text-amber-900/70">
        {label}
      </span>
      <span className="num font-bold text-slate-800 text-xs">
        {value ? `${formatCurrency(value)}/g` : "—"}
      </span>
    </div>
  );
}
