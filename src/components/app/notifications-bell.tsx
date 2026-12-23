import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bell, CheckCheck, Clock } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  getMyNotifications,
  markNotificationsRead,
  type NotificationItem,
} from "@/lib/notifications.functions";
import { cn } from "@/lib/utils";

function timeAgo(dateString: string): string {
  const diffMs = Date.now() - new Date(dateString).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDays = Math.floor(diffHour / 24);
  return `${diffDays}d ago`;
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const fetchNotifications = useServerFn(getMyNotifications);
  const markRead = useServerFn(markNotificationsRead);

  const { data } = useQuery({
    queryKey: ["my-notifications"],
    queryFn: () => fetchNotifications(),
    refetchInterval: 30_000,
  });

  const notifications = data?.notifications ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const markMutation = useMutation({
    mutationFn: (vars: { notificationId?: string; markAll?: boolean }) => markRead({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-notifications"] });
    },
  });

  function handleNotificationClick(item: NotificationItem) {
    if (!item.read) {
      markMutation.mutate({ notificationId: item.id });
    }
    setOpen(false);
  }

  function handleMarkAllRead() {
    markMutation.mutate({ markAll: true });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          aria-label="Notifications"
        >
          <Bell className="size-4.5" />
          {unreadCount > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white shadow-xs">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 sm:w-96 rounded-2xl border-slate-200/80 p-0 shadow-2xl overflow-hidden bg-white"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs uppercase tracking-wider text-slate-900">
              Notifications
            </span>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                {unreadCount} new
              </span>
            ) : null}
          </div>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition-colors"
            >
              <CheckCheck className="size-3.5" />
              Mark all read
            </button>
          ) : null}
        </div>

        <ScrollArea className="max-h-84 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <Bell className="mx-auto size-7 opacity-30 mb-2" />
              No notifications yet
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((item) => {
                const content = (
                  <div
                    className={cn(
                      "p-3.5 transition-colors cursor-pointer text-left hover:bg-slate-50/80",
                      !item.read ? "bg-blue-50/30" : "bg-white",
                    )}
                    onClick={() => handleNotificationClick(item)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          "text-xs leading-snug",
                          !item.read ? "font-bold text-slate-900" : "font-medium text-slate-700",
                        )}
                      >
                        {item.title}
                      </p>
                      {!item.read ? (
                        <span className="size-2 shrink-0 rounded-full bg-blue-600 mt-1" />
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {item.message}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400">
                      <Clock className="size-3" />
                      <span>{timeAgo(item.created_at)}</span>
                    </div>
                  </div>
                );

                if (item.loan_id) {
                  return (
                    <Link
                      key={item.id}
                      to="/loans/$loanId"
                      params={{ loanId: item.loan_id }}
                      className="block focus:outline-none"
                    >
                      {content}
                    </Link>
                  );
                }

                return <div key={item.id}>{content}</div>;
              })}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
