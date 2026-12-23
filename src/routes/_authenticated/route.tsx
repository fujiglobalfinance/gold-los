import { useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AppShell } from "@/components/app/app-shell";
import { supabase } from "@/integrations/supabase/client";

import type { User } from "@supabase/supabase-js";

// Dev Bypass: set to false now that live Supabase DB is connected
export const DEV_BYPASS_AUTH = false;

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if (DEV_BYPASS_AUTH) {
      return {
        user: {
          id: "dev-preview-user-id",
          email: "admin@fujigold.local",
          app_metadata: {},
          user_metadata: {},
          aud: "authenticated",
          created_at: new Date().toISOString(),
        } as unknown as User,
      };
    }
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      try {
        const refreshed = await supabase.auth.refreshSession();
        if (refreshed.data.user) {
          return { user: refreshed.data.user };
        }
      } catch {
        // failed to refresh
      }
      throw redirect({ to: "/" });
    }
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  useEffect(() => {
    // Proactive keepalive every 3 minutes while the user has the app open
    const interval = setInterval(async () => {
      try {
        await supabase.auth.getSession();
      } catch {
        // ignore network error
      }
    }, 180_000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
