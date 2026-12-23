import { Link, Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";

import { AccessGuard } from "@/components/app/access-guard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings | Fuji Gold LOS" },
      {
        name: "description",
        content: "Manage users, gold rates, charges and system configuration for Fuji Gold LOS.",
      },
      { property: "og:title", content: "Settings | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Users, gold rates, charges and system configuration.",
      },
    ],
  }),
  component: () => (
    <AccessGuard superUserOnly>
      <SettingsLayout />
    </AccessGuard>
  ),
});

const TABS = [
  { label: "Users", to: "/settings/users" },
  { label: "Rate per Gram", to: "/settings/rate-per-gram" },
  { label: "Gold Rate", to: "/settings/gold-rate" },
  { label: "Charges", to: "/settings/charges" },
  { label: "System Configuration", to: "/settings/system" },
] as const;

function SettingsLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <>
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100/90 rounded-2xl w-fit border border-slate-200/60 shadow-2xs">
        {TABS.map((tab) => {
          const active = pathname === tab.to;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={cn(
                "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                active
                  ? "bg-white text-blue-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 hover:bg-white/50",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      <Outlet />
    </>
  );
}
