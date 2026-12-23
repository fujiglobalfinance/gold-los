import { createMiddleware } from "@tanstack/react-start";
import { supabase } from "./client";

// Must be registered as a global `functionMiddleware` in `src/start.ts`; otherwise
// the browser never attaches the bearer token to serverFn RPCs.
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    let session = (await supabase.auth.getSession()).data.session;
    if (session) {
      // Proactively refresh if expiring within 2 minutes (120 seconds)
      const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
      if (expiresAt && Date.now() > expiresAt - 120_000) {
        try {
          const refreshed = await supabase.auth.refreshSession();
          if (refreshed.data.session) {
            session = refreshed.data.session;
          }
        } catch (e) {
          console.warn("[Auth] Proactive session refresh failed:", e);
        }
      }
    }
    const token = session?.access_token;
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);
