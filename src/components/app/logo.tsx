import fujiLogoImg from "@/assets/fuji-logo.png";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  showWordmark?: boolean;
  /** "light" for dark navy backgrounds, "dark" for white surfaces. */
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
};

const SIZES = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-14 w-14",
} as const;

/** Fuji Global Finance brand block: mark, company name and tagline. */
export function Logo({ className, showWordmark = true, variant = "dark", size = "md" }: Props) {
  const logoSrc = fujiLogoImg || "/fuji-logo.png";

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className={cn(
          "shrink-0 rounded-xl bg-white border border-slate-200/80 p-1 shadow-2xs overflow-hidden flex items-center justify-center",
          SIZES[size],
        )}
      >
        <img src={logoSrc} alt="Fuji Global Finance" className="size-full object-contain" />
      </div>
      {showWordmark ? (
        <div className="min-w-0 leading-tight">
          <p
            className={cn(
              "truncate font-bold tracking-[0.02em]",
              size === "lg" ? "text-lg" : "text-[0.9375rem]",
              variant === "light" ? "text-white" : "text-slate-900",
            )}
          >
            FUJI GLOBAL FINANCE
          </p>
          <p
            className={cn(
              "mt-0.5 whitespace-nowrap text-[0.5625rem] font-semibold uppercase tracking-[0.16em]",
              variant === "light" ? "text-amber-400" : "text-slate-500",
            )}
          >
            AAPKA SAPNA HUMARA LAKSHYA
          </p>
        </div>
      ) : null}
    </div>
  );
}
