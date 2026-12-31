import type { LucideIcon } from "lucide-react";

import { InfoTip } from "@/components/app/info-tip";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  imageSrc,
  tone = "default",
  info,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  imageSrc?: string;
  tone?: "default" | "accent" | "success" | "warning" | "gold";
  info?: string;
  onClick?: () => void;
}) {
  const toneClass = {
    default: "bg-slate-100/80 text-slate-700 border-slate-200/60",
    accent: "bg-blue-50/90 text-blue-600 border-blue-100/80",
    success: "bg-emerald-50/90 text-emerald-600 border-emerald-100/80",
    warning: "bg-amber-50/90 text-amber-600 border-amber-100/80",
    gold: "bg-amber-50/90 text-amber-700 border-amber-200/60",
  }[tone];

  return (
    <Card
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "group relative flex flex-col justify-between gap-0 rounded-2xl border border-slate-200/70 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03),0_1px_2px_rgba(15,23,42,0.02)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/80 hover:shadow-[0_10px_24px_-4px_rgba(15,23,42,0.06),0_2px_6px_rgba(15,23,42,0.02)]",
        onClick &&
          "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 leading-tight">
                {label}
              </span>
              {info ? <InfoTip text={info} /> : null}
            </div>
            <div className="mt-3">
              <p className="num text-[1.625rem] font-bold leading-none tracking-tight text-slate-900">
                {value}
              </p>
            </div>
          </div>
          {imageSrc ? (
            <img
              src={imageSrc}
              alt=""
              aria-hidden="true"
              className="h-14 w-[5.25rem] shrink-0 object-contain drop-shadow-[0_4px_8px_rgba(15,23,42,0.08)] transition-transform duration-200 group-hover:scale-105"
            />
          ) : Icon ? (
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
      </div>

      {hint ? (
        <div className="mt-3 pt-2.5 border-t border-slate-100/80">
          <p className="text-[0.75rem] font-medium text-slate-500 truncate">{hint}</p>
        </div>
      ) : null}
    </Card>
  );
}
