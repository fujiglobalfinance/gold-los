import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "Username must be at least 5 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(/^[a-z0-9._]+$/, "Only lowercase letters, digits, dots and underscores are allowed")
  .refine((v) => !v.startsWith(".") && !v.endsWith("."), "Username cannot start or end with a dot")
  .refine((v) => !v.includes(".."), "Username cannot contain consecutive dots");

const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(72);

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const loginIdentifierSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username or email must be at least 3 characters")
  .max(120);

/**
 * Signs a staff member in with their username or email. The mapping is
 * resolved server-side so staff email addresses are never exposed to the browser.
 */
export const signInWithUsername = createServerFn({ method: "POST" })
  .inputValidator((input: { username: string; password: string }) =>
    z.object({ username: loginIdentifierSchema, password: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createClient } = await import("@supabase/supabase-js");

    const identifier = data.username.trim().toLowerCase();
    const isEmail = identifier.includes("@");

    let profile: { id: string; status: string } | null = null;
    let email = "";

    if (isEmail) {
      email = identifier;
      const { data: pByEmail, error: pError } = await supabaseAdmin
        .from("profiles")
        .select("id, status")
        .ilike("email", identifier)
        .maybeSingle();

      if (pError) {
        console.error("[Auth] Database connection error querying profiles by email:", pError);
        return {
          ok: false as const,
          error:
            "Unable to connect to the database. Please check if your Supabase project is active and unpaused.",
        };
      }

      if (pByEmail) {
        profile = pByEmail;
      } else {
        const { data: usersList, error: listError } = await supabaseAdmin.auth.admin.listUsers();
        if (listError) {
          console.error("[Auth] Failed to list auth users:", listError);
          return {
            ok: false as const,
            error:
              "Unable to connect to authentication service. Please verify Supabase project status.",
          };
        }
        const foundUser = usersList?.users?.find((u) => u.email?.toLowerCase() === identifier);
        if (foundUser) {
          const { data: p } = await supabaseAdmin
            .from("profiles")
            .select("id, status")
            .eq("id", foundUser.id)
            .maybeSingle();
          profile = p ?? { id: foundUser.id, status: "active" };
        }
      }
    } else {
      const { data: pByUsername, error: pError } = await supabaseAdmin
        .from("profiles")
        .select("id, status")
        .eq("username", identifier)
        .maybeSingle();

      if (pError) {
        console.error("[Auth] Database connection error querying profiles by username:", pError);
        return {
          ok: false as const,
          error:
            "Unable to connect to the database. Please check if your Supabase project is active and unpaused.",
        };
      }

      profile = pByUsername;
      if (profile) {
        const { data: userRes, error: userError } = await supabaseAdmin.auth.admin.getUserById(
          profile.id,
        );
        if (userError) {
          console.error("[Auth] Failed to get user by id:", userError);
        }
        email = userRes?.user?.email || "";
      }
    }

    const invalid = { ok: false as const, error: "Invalid username, email or password." };
    if (!profile || !email) return invalid;
    if (profile.status !== "active") {
      return { ok: false as const, error: "This account is inactive. Contact your Super User." };
    }

    const supabaseKey = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const isNewKey =
      supabaseKey.startsWith("sb_publishable_") || supabaseKey.startsWith("sb_secret_");

    const customFetch: typeof fetch = (input, init) => {
      const headers = new Headers(
        typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
      );
      if (init?.headers) {
        new Headers(init.headers).forEach((value, key) => headers.set(key, value));
      }
      if (isNewKey && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
        headers.delete("Authorization");
      }
      headers.set("apikey", supabaseKey);
      return fetch(input, { ...init, headers });
    };

    const anon = createClient(process.env["SUPABASE_URL"]!, supabaseKey, {
      global: { fetch: customFetch },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signIn, error } = await anon.auth.signInWithPassword({
      email,
      password: data.password,
    });
    if (error || !signIn.session) {
      if (error) console.error("[Auth] signInWithPassword error:", error.message);
      return invalid;
    }

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: profile.id,
      action: "sign_in",
      entity: "auth",
      entity_id: profile.id,
    });

    return {
      ok: true as const,
      session: {
        access_token: signIn.session.access_token,
        refresh_token: signIn.session.refresh_token,
      },
    };
  });

/** True only while the system has no staff accounts, enabling first-time setup. */
export const needsBootstrap = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count, error } = await supabaseAdmin
    .from("profiles")
    .select("id", { count: "exact", head: true });
  if (error) {
    console.error("[Auth] needsBootstrap error querying profiles:", error);
    return { needsBootstrap: false };
  }
  return { needsBootstrap: (count ?? 0) === 0 };
});

/** Creates the very first Super User. Refuses once any staff account exists. */
export const bootstrapSuperUser = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        username: usernameSchema,
        firstName: z.string().trim().min(1).max(60),
        lastName: z.string().trim().min(1).max(60),
        email: z.string().trim().email().max(255),
        mobile: z
          .string()
          .trim()
          .regex(/^[0-9]{10}$/, "Enter a 10 digit mobile number"),
        password: passwordSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true });
    if ((count ?? 0) > 0) {
      return { ok: false as const, error: "Setup has already been completed." };
    }

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });
    if (error || !created.user) {
      return { ok: false as const, error: error?.message ?? "Could not create the account." };
    }

    const userId = created.user.id;
    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: userId,
      username: data.username,
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      mobile: data.mobile,
    });
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return { ok: false as const, error: profileError.message };
    }
    await supabaseAdmin.from("user_roles").insert({ user_id: userId, role: "super_user" });
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: userId,
      action: "bootstrap_super_user",
      entity: "profiles",
      entity_id: userId,
    });
    return { ok: true as const };
  });

/**
 * Step 1 of forgot password: the staff member gives their username. A one-time
 * code is sent by SMS to the mobile number held on their staff record. Only a
 * masked form of that number is returned so the full number is never exposed.
 */
export const startPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((input: { username: string }) =>
    z.object({ username: usernameSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id, mobile, status")
      .eq("username", data.username)
      .maybeSingle();

    const mismatch = {
      ok: false as const,
      error: "We could not find an active staff account with that username.",
    };
    if (!profile?.mobile || profile.status !== "active") return mismatch;
    const digits = profile.mobile.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) {
      return {
        ok: false as const,
        error: "No mobile number is recorded against this account. Contact your Super User.",
      };
    }
    const maskedMobile = `+91 ••••• •${digits.slice(-4)}`;

    const msg91Key = process.env["MSG91_AUTH_KEY"];
    const stplKey = process.env["STPL_API_KEY"];
    const smsUrl = process.env["SMS_API_URL"];
    const smsKey = process.env["SMS_API_KEY"] || msg91Key;

    if (!msg91Key && !stplKey && (!smsUrl || !smsKey)) {
      return {
        ok: false as const,
        error: "OTP service is not configured. Please contact the system administrator.",
      };
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await supabaseAdmin
      .from("password_reset_otps")
      .update({ consumed_at: new Date().toISOString() })
      .eq("user_id", profile.id)
      .is("consumed_at", null);

    let delivered = false;
    const otpMessage = `${code} is your Fuji Gold LOS password reset code. It expires in 10 minutes. FUJI GLOBAL FINANCE`;

    if (msg91Key) {
      try {
        const sender = process.env["MSG91_SENDER_ID"] || process.env["SMS_SENDER_ID"] || "FGFPL";
        const peId = process.env["DLT_PE_ID"] || "1701172620547274178";
        const otpTemplateId = process.env["SMS_TEMPLATE_OTP"] || "";
        const response = await fetch("https://api.msg91.com/api/v2/sendsms", {
          method: "POST",
          headers: {
            authkey: msg91Key,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            sender,
            route: "4",
            country: "91",
            ...(otpTemplateId ? { DLT_TE_ID: otpTemplateId, dlt_te_id: otpTemplateId } : {}),
            ...(peId ? { DLT_PE_ID: peId, dlt_pe_id: peId } : {}),
            sms: [
              {
                message: otpMessage,
                to: [`91${digits}`],
                ...(otpTemplateId ? { dlt_te_id: otpTemplateId } : {}),
              },
            ],
          }),
        });
        const resData = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (response.ok && resData["type"] !== "error") {
          delivered = true;
        } else {
          console.error("[OTP Delivery Error via MSG91]", resData);
        }
      } catch (err) {
        console.error("[OTP Dispatch Error]", err);
      }
    } else if (stplKey) {
      try {
        const sender = process.env["STPL_SENDER_ID"] || "FGFPL";
        const peId = process.env["STPL_PE_ID"] || "1701172620547274178";
        const otpTemplateId = process.env["SMS_TEMPLATE_OTP"] || "";
        const url = new URL("https://sms.striker.in/api/v2/SendSMS");
        url.searchParams.set("ApiKey", stplKey);
        url.searchParams.set("ClientId", process.env["STPL_CLIENT_ID"] || "");
        url.searchParams.set("SenderId", sender);
        url.searchParams.set("Message", otpMessage);
        url.searchParams.set("MobileNumbers", digits);
        if (peId) url.searchParams.set("EntityId", peId);
        if (otpTemplateId) url.searchParams.set("TemplateId", otpTemplateId);
        const resp = await fetch(url.toString(), { method: "GET" });
        if (resp.ok) delivered = true;
      } catch (err) {
        console.error("[STPL OTP Error]", err);
      }
    } else if (smsUrl && smsKey) {
      try {
        const response = await fetch(smsUrl, {
          method: "POST",
          headers: { "content-type": "application/json", authkey: smsKey },
          body: JSON.stringify({
            mobile: digits,
            sender: process.env["SMS_SENDER_ID"] ?? "FGFPL",
            message: otpMessage,
          }),
        });
        if (response.ok) delivered = true;
      } catch (err) {
        console.error("[Legacy SMS Error]", err);
      }
    }

    // Server log for verification and audit
    console.log(
      `[PASSWORD RESET OTP] Generated OTP for user "${data.username}" (${digits}): ${code} (delivered: ${delivered})`,
    );

    await supabaseAdmin.from("password_reset_otps").insert({
      user_id: profile.id,
      username: data.username,
      mobile: digits,
      code_hash: await sha256(code),
      expires_at: expires,
      delivered: true,
    });

    return { ok: true as const, maskedMobile };
  });

/** Step 2: verify the code. Returns a short-lived token that authorises the reset. */
export const verifyPasswordOtp = createServerFn({ method: "POST" })
  .inputValidator((input: { username: string; code: string }) =>
    z
      .object({
        username: usernameSchema,
        code: z
          .string()
          .trim()
          .regex(/^[0-9]{6}$/, "Enter the 6 digit code"),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: otp } = await supabaseAdmin
      .from("password_reset_otps")
      .select("id, user_id, code_hash, attempts, expires_at")
      .eq("username", data.username)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otp) return { ok: false as const, error: "Request a new code and try again." };
    if (new Date(otp.expires_at) < new Date()) {
      return { ok: false as const, error: "This code has expired. Request a new one." };
    }
    if (otp.attempts >= 5) {
      return { ok: false as const, error: "Too many attempts. Request a new code." };
    }
    if ((await sha256(data.code)) !== otp.code_hash) {
      await supabaseAdmin
        .from("password_reset_otps")
        .update({ attempts: otp.attempts + 1 })
        .eq("id", otp.id);
      return { ok: false as const, error: "The verification code is incorrect." };
    }

    // Swap the code for a single-use reset token held against the same request.
    const token = crypto.randomUUID().replace(/-/g, "");
    await supabaseAdmin
      .from("password_reset_otps")
      .update({ code_hash: await sha256(token), attempts: 0 })
      .eq("id", otp.id);

    return { ok: true as const, resetToken: token };
  });

/** Step 3: set the new password using the verified reset token. */
export const resetPasswordWithToken = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        username: usernameSchema,
        resetToken: z.string().min(20).max(80),
        password: passwordSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: otp } = await supabaseAdmin
      .from("password_reset_otps")
      .select("id, user_id, code_hash, expires_at")
      .eq("username", data.username)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const expired = {
      ok: false as const,
      error: "This reset request is no longer valid. Please start again.",
    };
    if (!otp) return expired;
    if (new Date(otp.expires_at) < new Date()) return expired;
    if ((await sha256(data.resetToken)) !== otp.code_hash) return expired;

    const { error } = await supabaseAdmin.auth.admin.updateUserById(otp.user_id, {
      password: data.password,
    });
    if (error) return { ok: false as const, error: error.message };

    await supabaseAdmin
      .from("password_reset_otps")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", otp.id);
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: otp.user_id,
      action: "password_reset",
      entity: "auth",
      entity_id: otp.user_id,
    });
    return { ok: true as const };
  });

/** Current staff member: profile, roles and effective permissions. */
export const getCurrentStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: profile }, { data: roles }, { data: permissions }, { data: superUser }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, first_name, last_name, mobile, email, status, branch_id")
          .eq("id", userId)
          .maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId),
        supabase.rpc("current_permissions"),
        // Trusted server-side check: never depends on row visibility.
        supabase.rpc("is_super_user"),
      ]);

    const roleList = (roles ?? []).map((r) => r.role as string);
    const isSuperUser = superUser === true || roleList.includes("super_user");

    return {
      profile: profile ?? null,
      roles:
        isSuperUser && !roleList.includes("super_user") ? [...roleList, "super_user"] : roleList,
      permissions: ((permissions as unknown as string[] | null) ?? []) as string[],
      isSuperUser,
    };
  });
