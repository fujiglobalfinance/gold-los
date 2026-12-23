import type { LucideIcon } from "lucide-react";

import { InfoTip } from "@/components/app/info-tip";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  info,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "accent" | "success" | "warning" | "gold";
  info?: string;
}) {
  const toneClass = {
    default: "bg-slate-100/80 text-slate-700 border-slate-200/60",
    accent: "bg-blue-50/90 text-blue-600 border-blue-100/80",
    success: "bg-emerald-50/90 text-emerald-600 border-emerald-100/80",
    warning: "bg-amber-50/90 text-amber-600 border-amber-100/80",
    gold: "bg-amber-50/90 text-amber-700 border-amber-200/60",
  }[tone];

  return (
    <Card className="group relative flex flex-col justify-between gap-0 rounded-2xl border border-slate-200/70 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03),0_1px_2px_rgba(15,23,42,0.02)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/80 hover:shadow-[0_10px_24px_-4px_rgba(15,23,42,0.06),0_2px_6px_rgba(15,23,42,0.02)]">
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 truncate">
              {label}
            </span>
            {info ? <InfoTip text={info} /> : null}
          </div>
          {Icon ? (
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-xl border transition-all duration-200 group-hover:scale-105",
                toneClass,
              )}
            >
              <Icon className="size-4" strokeWidth={2} />
            </span>
          ) : null}
        </div>

        <div className="mt-4">
          <p className="num text-[1.625rem] font-bold leading-none tracking-tight text-slate-900">
            {value}
          </p>
        </div>
      </div>

      {hint ? (
        <div className="mt-3 pt-2.5 border-t border-slate-100/80">
          <p className="text-[0.75rem] font-medium text-slate-500 truncate">{hint}</p>
        </div>
      ) : null}
    </Card>
  );
}
