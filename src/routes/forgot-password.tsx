import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { InfoTip } from "@/components/app/info-tip";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  resetPasswordWithToken,
  startPasswordReset,
  verifyPasswordOtp,
} from "@/lib/auth.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset Password | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Reset your Fuji Global Finance password using a one time code sent to the mobile number on your user record.",
      },
      { property: "og:title", content: "Reset Password | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Verify your identity and choose a new password.",
      },
    ],
  }),
  component: ForgotPasswordPage,
});

type Step = "identify" | "code" | "password";

const STEPS: { key: Step; label: string; icon: typeof UserRound }[] = [
  { key: "identify", label: "Your account", icon: UserRound },
  { key: "code", label: "One time code", icon: KeyRound },
  { key: "password", label: "New password", icon: Lock },
];

const PASSWORD_RULES =
  "Use at least 8 characters. A mix of upper and lower case letters, a number and a symbol is strongest.";

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const start = useServerFn(startPasswordReset);
  const verify = useServerFn(verifyPasswordOtp);
  const reset = useServerFn(resetPasswordWithToken);

  const [step, setStep] = useState<Step>("identify");
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState("");
  const [maskedMobile, setMaskedMobile] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);

  const cleanUsername = username.trim().toLowerCase();
  const activeIndex = STEPS.findIndex((s) => s.key === step);

  async function handleIdentify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await start({ data: { username: cleanUsername } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setMaskedMobile(result.maskedMobile);
      setCode("");
      toast.success(`A one time code has been sent to ${result.maskedMobile}.`);
      setStep("code");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await verify({ data: { username: cleanUsername, code } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setResetToken(result.resetToken);
      toast.success("Code verified. Now choose your new password.");
      setStep("password");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      toast.error("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const result = await reset({ data: { username: cleanUsername, resetToken, password } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Your password has been updated.");
      setDone(true);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md">
        <Logo className="mb-8" />

        <Card className="p-7 shadow-raised">
          <ol className="flex items-center gap-1.5">
            {STEPS.map((s, index) => {
              const state =
                index < activeIndex ? "done" : index === activeIndex ? "active" : "todo";
              return (
                <li key={s.key} className="flex flex-1 flex-col gap-1.5">
                  <span
                    className={cn(
                      "h-1 rounded-full",
                      state === "todo"
                        ? "bg-border"
                        : state === "active"
                          ? "bg-primary"
                          : "bg-success",
                    )}
                  />
                  <span
                    className={cn(
                      "flex items-center gap-1.5 text-[0.6875rem] font-medium",
                      state === "todo"
                        ? "text-muted-foreground/60"
                        : state === "active"
                          ? "text-primary"
                          : "text-success",
                    )}
                  >
                    <s.icon className="size-3.5" />
                    <span className="truncate">{s.label}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <h1 className="mt-6 text-lg font-semibold text-foreground">
            {step === "identify"
              ? "Forgot your password?"
              : step === "code"
                ? "Check your phone"
                : "Choose a new password"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {step === "identify"
              ? "Tell us your username and we will text a one time code to the mobile number on your staff record."
              : `We sent a 6 digit code to ${maskedMobile}. It stays valid for 10 minutes.`}
          </p>

          {step === "identify" ? (
            <form onSubmit={handleIdentify} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  className="h-10"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="Your sign in username"
                  autoComplete="username"
                  required
                />
              </div>
              <Button type="submit" className="h-10 w-full" disabled={busy}>
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Send one time code
              </Button>
            </form>
          ) : null}

          {step === "code" ? (
            <form onSubmit={handleVerify} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="code">One time code</Label>
                <Input
                  id="code"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  className="num h-11 text-center text-lg tracking-[0.5em]"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>
              <Button type="submit" className="h-10 w-full" disabled={busy || code.length !== 6}>
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Verify and continue
              </Button>
              <button
                type="button"
                className="w-full text-center text-[0.8125rem] text-muted-foreground hover:text-foreground"
                onClick={() => setStep("identify")}
              >
                Code not received? Start again
              </button>
            </form>
          ) : null}

          {step === "password" ? (
            <form onSubmit={handleReset} className="mt-6 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="password">New password</Label>
                  <InfoTip text={PASSWORD_RULES} />
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    className="h-10 pr-9"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">Confirm new password</Label>
                <Input
                  id="confirm"
                  type="password"
                  className="h-10"
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
              <Button type="submit" className="h-10 w-full" disabled={busy}>
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Update password
              </Button>
            </form>
          ) : null}
        </Card>

        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to sign in
        </Link>
      </div>

      <Dialog open={done}>
        <DialogContent className="max-w-sm text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-success/10 text-success">
            <CheckCircle2 className="size-6" />
          </span>
          <h2 className="text-lg font-semibold text-foreground">Password updated</h2>
          <p className="text-sm text-muted-foreground">
            Your new password is active. Please sign in again to continue.
          </p>
          <Button className="mt-2 w-full" onClick={() => navigate({ to: "/", replace: true })}>
            <ShieldCheck className="mr-2 size-4" />
            Go to sign in
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
