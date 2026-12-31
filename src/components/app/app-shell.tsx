import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  CheckCircle2,
  Folder,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import fujiLogoImg from "@/assets/fuji-logo.png";
import { GoldRateTicker } from "@/components/app/gold-rate-ticker";
import { NotificationsBell } from "@/components/app/notifications-bell";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useStaff } from "@/hooks/use-staff";
import { supabase } from "@/integrations/supabase/client";
import { listQueue } from "@/lib/servicing.functions";
import { cn } from "@/lib/utils";

type NavItem = {
  label: string;
  to: string;
  icon: typeof LayoutGrid;
  permission?: string;
  superUserOnly?: boolean;
  exact?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    to: "/dashboard",
    icon: LayoutGrid,
    permission: "dashboard.view",
  },
  {
    label: "Loans",
    to: "/loans",
    icon: Folder,
    permission: "loan.view",
  },
  {
    label: "Approvals",
    to: "/approvals",
    icon: CheckCircle2,
    permission: "loan.approve",
  },
  {
    label: "Disbursals",
    to: "/disbursals",
    icon: Wallet,
    permission: "loan.disburse",
  },
  {
    label: "Reports",
    to: "/reports",
    icon: BarChart3,
    permission: "loan.view_all",
  },
];

const LOAN_ORIGINATION_ITEMS = [
  {
    label: "Create Fresh Loan",
    type: "fresh" as const,
    icon: Sparkles,
    description: "New gold loan with appraisal, KYC, and full payout.",
    activeClass: "bg-emerald-50 text-emerald-700 font-semibold",
    iconActiveClass: "text-emerald-600",
  },
  {
    label: "Create Top-Up Loan",
    type: "topup" as const,
    icon: TrendingUp,
    description: "Enhance an active loan; settles prior dues from payout.",
    activeClass: "bg-amber-50 text-amber-800 font-semibold",
    iconActiveClass: "text-amber-600",
  },
  {
    label: "Renew Loan",
    type: "renewal" as const,
    icon: RefreshCw,
    description: "Renew an active loan for a new term and loan ID.",
    activeClass: "bg-blue-50 text-blue-700 font-semibold",
    iconActiveClass: "text-blue-600",
  },
];

function useVisibleItems() {
  const { can, isSuperUser, isIdentityPending } = useStaff();

  const items = NAV_ITEMS.filter((item) =>
    item.superUserOnly ? isSuperUser : !item.permission || can(item.permission) || isSuperUser,
  );

  return { items, isIdentityPending };
}

function isItemActive(pathname: string, item: { to: string; exact?: boolean }) {
  if (item.exact) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

/** Live pending counts so approvers and accountants see work waiting for them. */
function usePendingCounts() {
  const { can, isSuperUser } = useStaff();
  const fetchQueue = useServerFn(listQueue);
  const canApprove = can("loan.approve") || isSuperUser;
  const canDisburse = can("loan.disburse") || isSuperUser;

  const approvals = useQuery({
    queryKey: ["queue-count", "approvals"],
    queryFn: () => fetchQueue({ data: { queue: "approvals" as const } }),
    enabled: canApprove,
    refetchInterval: 60_000,
  });
  const disbursals = useQuery({
    queryKey: ["queue-count", "disbursals"],
    queryFn: () => fetchQueue({ data: { queue: "disbursals" as const } }),
    enabled: canDisburse,
    refetchInterval: 60_000,
  });

  return {
    "/approvals": approvals.data?.rows?.length ?? 0,
    "/disbursals": disbursals.data?.rows?.length ?? 0,
  } as Record<string, number>;
}

function PendingBadge({ count, dotOnly }: { count: number; dotOnly?: boolean }) {
  if (count <= 0) return null;
  if (dotOnly) {
    return (
      <span className="absolute -top-0.5 -right-0.5 flex size-2.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-500/70" />
        <span className="relative inline-flex size-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
      </span>
    );
  }
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ef4444] px-1.5 text-[11px] font-bold leading-none text-white shadow-xs">
      {count}
    </span>
  );
}

function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { items, isIdentityPending } = useVisibleItems();
  const { can, isSuperUser } = useStaff();
  const canCreateLoan = can("loan.create") || isSuperUser;
  const pending = usePendingCounts();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const locationSearch = useRouterState({
    select: (s) => s.location.search as Record<string, unknown>,
  });
  const activeLoanType =
    pathname === "/loans/new" && typeof locationSearch["type"] === "string"
      ? (locationSearch["type"] as string)
      : null;

  if (isIdentityPending) {
    return (
      <nav className="flex-1 overflow-hidden px-3 py-2 space-y-2" aria-busy="true">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="h-9 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </nav>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <nav className="flex-1 overflow-hidden px-3 py-3 space-y-1">
        {items.map((item) => {
          const active =
            item.to === "/loans" && pathname === "/loans/new" && activeLoanType
              ? false
              : isItemActive(pathname, item);
          const hasPending = (pending[item.to] ?? 0) > 0;

          const link = (
            <Link
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center rounded-xl text-[0.84rem] transition-all duration-150 select-none",
                collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5",
                active
                  ? "bg-[#eff6ff] text-[#2563eb] font-semibold shadow-xs"
                  : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 font-medium",
              )}
            >
              {/* Collapsed left active pill bar */}
              {collapsed && active ? (
                <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#2563eb]" />
              ) : null}

              <div className="relative shrink-0">
                <item.icon
                  className={cn(
                    "size-[1.125rem] transition-colors",
                    active ? "text-[#2563eb]" : "text-slate-500 group-hover:text-slate-800",
                  )}
                  strokeWidth={active ? 2.2 : 1.8}
                />
                {collapsed && hasPending ? (
                  <PendingBadge count={pending[item.to] ?? 0} dotOnly />
                ) : null}
              </div>

              {!collapsed ? (
                <>
                  <span className="truncate flex-1">{item.label}</span>
                  <PendingBadge count={pending[item.to] ?? 0} />
                </>
              ) : null}
            </Link>
          );

          return (
            <div key={item.to}>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right" className="rounded-lg shadow-md font-medium text-xs">
                    {item.label}
                  </TooltipContent>
                </Tooltip>
              ) : (
                link
              )}

              {item.to === "/loans" && canCreateLoan ? (
                <div
                  className={cn(
                    collapsed
                      ? "mt-1 flex flex-col items-center gap-0.5"
                      : "mt-1 ml-5 space-y-0.5 border-l border-slate-200/80 pl-2.5",
                  )}
                >
                  {LOAN_ORIGINATION_ITEMS.map((sub) => {
                    const subActive = activeLoanType === sub.type;
                    const subLink = (
                      <Link
                        to="/loans/new"
                        search={{ draftId: undefined, type: sub.type }}
                        onClick={onNavigate}
                        aria-current={subActive ? "page" : undefined}
                        className={cn(
                          "group flex items-center rounded-lg text-[0.78rem] transition-all duration-150 select-none",
                          collapsed ? "justify-center p-2" : "gap-2.5 px-2.5 py-1.5",
                          subActive
                            ? sub.activeClass
                            : "text-slate-500 hover:bg-slate-100/70 hover:text-slate-900 font-medium",
                        )}
                      >
                        <sub.icon
                          className={cn(
                            "size-3.5 shrink-0 transition-colors",
                            subActive
                              ? sub.iconActiveClass
                              : "text-slate-400 group-hover:text-slate-700",
                          )}
                          strokeWidth={subActive ? 2.2 : 1.8}
                        />
                        {!collapsed ? <span className="truncate">{sub.label}</span> : null}
                      </Link>
                    );

                    return (
                      <Tooltip key={sub.type}>
                        <TooltipTrigger asChild>{subLink}</TooltipTrigger>
                        <TooltipContent
                          side="right"
                          sideOffset={8}
                          className="max-w-56 rounded-lg shadow-md text-xs leading-snug"
                        >
                          {collapsed ? <p className="font-semibold mb-0.5">{sub.label}</p> : null}
                          <p className={collapsed ? "text-[11px] opacity-90" : "font-normal"}>
                            {sub.description}
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
    </TooltipProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { staff, isSuperUser } = useStaff();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [headerSearch, setHeaderSearch] = useState("");
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const stored = window.localStorage.getItem("fuji.sidebar.collapsed");
    if (stored === "1") setCollapsed(true);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      window.localStorage.setItem("fuji.sidebar.collapsed", prev ? "0" : "1");
      return !prev;
    });
  }

  const displayName = staff?.profile
    ? `${staff.profile.first_name} ${staff.profile.last_name}`
    : "Staff Member";

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  function handleHeaderSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (headerSearch.trim()) {
      navigate({
        to: "/loans",
        search: (prev: Record<string, unknown>) => ({ ...prev, search: headerSearch.trim() }),
      });
    }
  }

  const isSettingsActive = pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <div className="flex min-h-screen bg-[#f8fafc] print:bg-white">
      {/* Desktop macOS-style clean white sidebar */}
      <aside
        className={cn(
          "sticky top-0 h-screen overflow-hidden hidden shrink-0 flex-col border-r border-slate-200/70 bg-white transition-[width] duration-200 lg:flex select-none shadow-[1px_0_12px_rgba(0,0,0,0.02)] print:hidden",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        {/* Brand block + Collapse toggle */}
        <div
          className={cn(
            "flex items-center border-b border-slate-100 pb-3 pt-3",
            collapsed ? "justify-center px-2" : "justify-between px-3.5",
          )}
        >
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <Link
                to="/dashboard"
                className="flex size-9 items-center justify-center rounded-xl bg-white border border-slate-200/80 p-0.5 shadow-xs transition-transform hover:scale-105 overflow-hidden"
              >
                <img
                  src={fujiLogoImg}
                  alt="Fuji Global Finance"
                  className="size-full object-contain"
                />
              </Link>
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleCollapsed}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                      aria-label="Expand sidebar"
                    >
                      <PanelLeftOpen className="size-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="rounded-lg shadow-md font-medium text-xs">
                    Expand Sidebar
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-1">
                <Link
                  to="/dashboard"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/80 p-0.5 shadow-xs overflow-hidden"
                >
                  <img
                    src={fujiLogoImg}
                    alt="Fuji Global Finance"
                    className="size-full object-contain"
                  />
                </Link>
                <div className="min-w-0 leading-tight">
                  <span className="block truncate font-bold text-[0.875rem] text-slate-900 tracking-tight">
                    Fuji Global Finance
                  </span>
                  <span className="block mt-0.5 whitespace-nowrap text-[0.52rem] font-semibold uppercase tracking-wider text-slate-400">
                    AAPKA SAPNA HUMARA LAKSHYA
                  </span>
                </div>
              </div>

              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleCollapsed}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                      aria-label="Collapse sidebar"
                    >
                      <PanelLeftClose className="size-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="rounded-lg shadow-md font-medium text-xs">
                    Collapse Sidebar
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </>
          )}
        </div>

        {/* Main navigation (direct options, no groups) */}
        <SidebarNav collapsed={collapsed} />

        {/* Sidebar bottom: Settings (Super User Only) */}
        {isSuperUser ? (
          <div className="mt-auto border-t border-slate-100 p-2.5">
            <TooltipProvider delayDuration={150}>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/settings"
                      aria-current={isSettingsActive ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center justify-center rounded-xl p-2.5 text-[0.84rem] transition-all duration-150 select-none",
                        isSettingsActive
                          ? "bg-[#eff6ff] text-[#2563eb] font-semibold shadow-xs"
                          : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 font-medium",
                      )}
                    >
                      {isSettingsActive && (
                        <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#2563eb]" />
                      )}
                      <Settings
                        className={cn(
                          "size-[1.125rem] transition-colors",
                          isSettingsActive
                            ? "text-[#2563eb]"
                            : "text-slate-500 group-hover:text-slate-800",
                        )}
                        strokeWidth={isSettingsActive ? 2.2 : 1.8}
                      />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="rounded-lg shadow-md font-medium text-xs">
                    Settings
                  </TooltipContent>
                </Tooltip>
              ) : (
                <Link
                  to="/settings"
                  aria-current={isSettingsActive ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.84rem] transition-all duration-150 select-none",
                    isSettingsActive
                      ? "bg-[#eff6ff] text-[#2563eb] font-semibold shadow-xs"
                      : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 font-medium",
                  )}
                >
                  <Settings
                    className={cn(
                      "size-[1.125rem] transition-colors",
                      isSettingsActive
                        ? "text-[#2563eb]"
                        : "text-slate-500 group-hover:text-slate-800",
                    )}
                    strokeWidth={isSettingsActive ? 2.2 : 1.8}
                  />
                  <span className="truncate flex-1">Settings</span>
                </Link>
              )}
            </TooltipProvider>
          </div>
        ) : null}
      </aside>

      {/* Mobile Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-72 flex-col bg-white p-0">
          <div className="flex h-16 items-center border-b border-slate-100 px-4">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/80 p-0.5 shadow-xs overflow-hidden">
                <img
                  src={fujiLogoImg}
                  alt="Fuji Global Finance"
                  className="size-full object-contain"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block truncate font-bold text-[0.9375rem] text-slate-900 tracking-tight">
                  Fuji Global Finance
                </span>
                <span className="block mt-0.5 whitespace-nowrap text-[0.52rem] font-semibold uppercase tracking-wider text-slate-400">
                  AAPKA SAPNA HUMARA LAKSHYA
                </span>
              </div>
            </div>
          </div>
          <SidebarNav onNavigate={() => setMobileOpen(false)} />
          {isSuperUser ? (
            <div className="mt-auto border-t border-slate-100 p-3">
              <Link
                to="/settings"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.84rem] transition-all duration-150",
                  isSettingsActive
                    ? "bg-[#eff6ff] text-[#2563eb] font-semibold shadow-xs"
                    : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 font-medium",
                )}
              >
                <Settings className="size-[1.125rem]" strokeWidth={1.8} />
                <span className="truncate flex-1">Settings</span>
              </Link>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Modern floating top header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur-md lg:px-6 shadow-[0_1px_8px_rgba(0,0,0,0.02)] print:hidden">
          {/* Left: Mobile trigger & Topbar Search Input */}
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden rounded-xl text-slate-600 hover:bg-slate-100"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </Button>

            {/* Global Search in Topbar Header */}
            <form onSubmit={handleHeaderSearchSubmit} className="relative w-52 sm:w-72 md:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search loans, customers, packets..."
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                className="h-8.5 w-full rounded-xl bg-slate-50 border border-slate-200/70 pl-8.5 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
              {headerSearch ? (
                <button
                  type="button"
                  onClick={() => setHeaderSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="size-3" />
                </button>
              ) : null}
            </form>
          </div>

          {/* Right: Gold Rate Ticker, Notifications & Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            <GoldRateTicker />
            <NotificationsBell />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-9 gap-2 px-2 rounded-xl hover:bg-slate-100/80 transition-colors"
                >
                  <span className="flex size-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white shadow-xs">
                    {displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline text-xs font-semibold text-slate-800">
                    {displayName}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-48 rounded-2xl border-slate-100 shadow-xl p-1.5"
              >
                {isSuperUser ? (
                  <>
                    <DropdownMenuItem asChild>
                      <Link
                        to="/settings"
                        className="rounded-xl text-xs font-medium py-2 text-slate-700 hover:text-slate-900 cursor-pointer"
                      >
                        <UserRound className="mr-2 size-3.5 text-blue-600" />
                        Manage Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-1 bg-slate-100" />
                  </>
                ) : null}
                <DropdownMenuItem
                  onSelect={handleSignOut}
                  className="rounded-xl text-xs font-medium text-rose-600 py-2 cursor-pointer focus:text-rose-600 focus:bg-rose-50"
                >
                  <LogOut className="mr-2 size-3.5" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Content Canvas */}
        <main className="flex-1 px-4 py-6 lg:px-8 print:p-0 print:m-0">
          <div className="mx-auto w-full max-w-[88rem] space-y-6 print:m-0 print:w-full print:max-w-none">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
