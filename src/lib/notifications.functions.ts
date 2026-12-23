import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  loan_id: string | null;
  application_id: string | null;
  read: boolean;
  created_at: string;
};

/** Get current user's notifications and unread count */
export const getMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data, error } = await supabase
      .from("notifications")
      .select("id, title, message, type, loan_id, application_id, read, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      return { notifications: [] as NotificationItem[], unreadCount: 0 };
    }

    const notifications = (data ?? []) as NotificationItem[];
    const unreadCount = notifications.filter((n) => !n.read).length;

    return { notifications, unreadCount };
  });

/** Mark one or all notifications as read */
export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { notificationId?: string; markAll?: boolean }) =>
    z
      .object({
        notificationId: z.string().uuid().optional(),
        markAll: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (data.markAll) {
      await supabase
        .from("notifications")
        .update({ read: true })
        .eq("user_id", userId)
        .eq("read", false);
    } else if (data.notificationId) {
      await supabase
        .from("notifications")
        .update({ read: true })
        .eq("id", data.notificationId)
        .eq("user_id", userId);
    }

    return { ok: true as const };
  });

/**
 * Server-side helper to trigger notifications to specific roles or users.
 */
export async function dispatchRoleNotification(params: {
  roles?: string[] | undefined;
  userIds?: string[] | undefined;
  title: string;
  message: string;
  type: "loan_submitted" | "loan_approved" | "loan_rejected" | "loan_disbursed" | "info";
  loanId?: string | undefined;
  applicationId?: string | undefined;
}) {
  try {
    await (
      supabaseAdmin as unknown as {
        rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>;
      }
    ).rpc("rpc_create_role_notifications", {
      p_roles: params.roles ?? [],
      p_specific_user_ids: params.userIds ?? [],
      p_title: params.title,
      p_message: params.message,
      p_type: params.type,
      p_loan_id: params.loanId ?? null,
      p_application_id: params.applicationId ?? null,
    });
  } catch (err) {
    console.error("Failed to dispatch notifications:", err);
  }
}
