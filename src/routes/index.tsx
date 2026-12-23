import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import ornamentArt from "@/assets/login-outline.jpg";
import fujiLogoImg from "@/assets/fuji-logo.png";
import { Logo } from "@/components/app/logo";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { needsBootstrap, signInWithUsername } from "@/lib/auth.functions";
import { APP_NAME, APP_VERSION, COMPANY_NAME } from "@/lib/constants";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign In | Fuji Gold LOS" },
      {
        name: "description",
        content: "Secure sign in for authorised Fuji Global Finance users to Fuji Gold LOS.",
      },
      { property: "og:title", content: "Sign In | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Secure gold loans. Simple, transparent and trusted.",
      },
    ],
  }),
  component: LoginPage,
});

const REMEMBER_KEY = "fuji.remembered-username";

function LoginPage() {
  const navigate = useNavigate();
  const signIn = useServerFn(signInWithUsername);
  const checkBootstrap = useServerFn(needsBootstrap);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const bootstrap = useQuery({
    queryKey: ["needs-bootstrap"],
    queryFn: () => checkBootstrap(),
  });

  useEffect(() => {
    const saved = window.localStorage.getItem(REMEMBER_KEY);
    if (saved) {
      setUsername(saved);
      setRemember(true);
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    const cleanUsername = username.trim().toLowerCase();
    try {
      const result = await signIn({ data: { username: cleanUsername, password } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { error } = await supabase.auth.setSession(result.session);
      if (error) {
        toast.error("Could not start your session. Please try again.");
        return;
      }
      if (remember) window.localStorage.setItem(REMEMBER_KEY, cleanUsername);
      else window.localStorage.removeItem(REMEMBER_KEY);
      navigate({ to: "/dashboard", replace: true });
    } catch {
      toast.error("Sign in failed. Please check your details and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_minmax(30rem,0.95fr)]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0c1527] px-14 py-12 lg:flex">
        <img
          src={ornamentArt}
          alt=""
          aria-hidden="true"
          width={1024}
          height={1536}
          className="pointer-events-none absolute inset-0 size-full object-cover opacity-35 mix-blend-luminosity"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0c1527] via-[#0f1f3d]/85 to-[#0c1527]/95"
        />

        <div className="relative flex items-center gap-3.5">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-lg">
            <img
              src={fujiLogoImg || "/fuji-logo.png"}
              alt="Fuji Global Finance"
              className="size-full object-contain"
            />
          </div>
          <div className="leading-tight">
            <p className="text-[1.125rem] font-bold tracking-[0.02em] text-white">
              FUJI GLOBAL FINANCE
            </p>
            <p className="mt-1 whitespace-nowrap text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-amber-400">
              AAPKA SAPNA HUMARA LAKSHYA
            </p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <h2 className="text-[2.25rem] font-bold leading-[1.18] text-white tracking-tight">
            Gold that stays yours.
            <br />
            <span className="text-amber-400">Money when you need it.</span>
          </h2>
          <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-slate-300">
            Honest weighing, a fair price for every gram and cash in hand the same day — with your
            ornaments kept safe until the last rupee is repaid.
          </p>
          <ul className="mt-7 space-y-3 text-[0.875rem] text-slate-200">
            {[
              "Today's rate, openly shown before you decide",
              "Every payment receipted the moment it is made",
              "Ornaments sealed, insured and returned as received",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-400" />
                {line}
              </li>
            ))}
          </ul>
        </div>

        {/* App details & credits on left side */}
        <div className="relative border-t border-white/10 pt-5 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {APP_NAME} • Version {APP_VERSION}
            </span>
            <span>
              © {new Date().getFullYear()} {COMPANY_NAME}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center bg-background px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-[24rem]">
          <div className="lg:hidden">
            <Logo className="mb-10" />
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sign in to access {APP_NAME}.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="username" className="text-[0.8125rem]">
                Username or Email
              </Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  autoComplete="username"
                  className="h-11 pl-9"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="Enter your username or email"
                  maxLength={120}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-[0.8125rem]">
                Password
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="h-11 px-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-[0.8125rem] text-muted-foreground">
                <Checkbox
                  checked={remember}
                  onCheckedChange={(value) => setRemember(value === true)}
                />
                Remember my username
              </label>
              <Link
                to="/forgot-password"
                className="text-[0.8125rem] font-medium text-primary underline-offset-4"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" size="lg" className="h-11 w-full text-sm" disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          {bootstrap.data?.needsBootstrap ? (
            <p className="mt-6 rounded-md border border-border bg-secondary/60 p-3 text-[0.8125rem] text-muted-foreground">
              No user accounts exist yet.{" "}
              <Link to="/setup" className="font-medium text-brand-red hover:underline">
                Complete first-time setup
              </Link>
              .
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
