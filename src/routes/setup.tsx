import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/app/logo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bootstrapSuperUser, needsBootstrap } from "@/lib/auth.functions";
import { USERNAME_RULES, isValidUsername } from "@/lib/format";

export const Route = createFileRoute("/setup")({
  head: () => ({
    meta: [
      { title: "First-Time Setup | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Create the first Super User account for the Fuji Global Finance gold loan management system.",
      },
      { property: "og:title", content: "First-Time Setup | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Create the first Super User account to begin configuring the system.",
      },
    ],
  }),
  component: SetupPage,
});

function SetupPage() {
  const navigate = useNavigate();
  const checkBootstrap = useServerFn(needsBootstrap);
  const create = useServerFn(bootstrapSuperUser);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    username: "",
    firstName: "",
    lastName: "",
    email: "",
    mobile: "",
    password: "",
    confirm: "",
  });

  const bootstrap = useQuery({
    queryKey: ["needs-bootstrap"],
    queryFn: () => checkBootstrap(),
  });

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidUsername(form.username)) {
      toast.error(USERNAME_RULES);
      return;
    }
    if (form.password !== form.confirm) {
      toast.error("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const result = await create({
        data: {
          username: form.username,
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          mobile: form.mobile,
          password: form.password,
        },
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Super User created. Please sign in.");
      navigate({ to: "/", replace: true });
    } finally {
      setBusy(false);
    }
  }

  if (bootstrap.data && !bootstrap.data.needsBootstrap) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <Card className="w-full max-w-md p-6">
          <Logo className="mb-6" />
          <Alert>
            <AlertTitle>Setup already completed</AlertTitle>
            <AlertDescription>
              Staff accounts already exist. Ask your Super User to create an account for you.
            </AlertDescription>
          </Alert>
          <Link
            to="/"
            className="mt-6 inline-block text-sm text-primary underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-lg p-6">
        <Logo className="mb-6" />
        <h1 className="text-lg font-semibold text-foreground">Create the first Super User</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This account can configure branches, gold rates, charges and all other staff accounts.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="firstName">First name</Label>
            <Input
              id="firstName"
              value={form.firstName}
              onChange={(e) => set("firstName")(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lastName">Last name</Label>
            <Input
              id="lastName"
              value={form.lastName}
              onChange={(e) => set("lastName")(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={form.username}
              onChange={(e) => set("username")(e.target.value.toLowerCase())}
              placeholder="Your sign in username"
              maxLength={30}
              required
            />
            <p className="text-xs text-muted-foreground">{USERNAME_RULES}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => set("email")(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mobile">Mobile number</Label>
            <Input
              id="mobile"
              inputMode="numeric"
              maxLength={10}
              className="num"
              value={form.mobile}
              onChange={(e) => set("mobile")(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              minLength={8}
              value={form.password}
              onChange={(e) => set("password")(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm">Confirm password</Label>
            <Input
              id="confirm"
              type="password"
              minLength={8}
              value={form.confirm}
              onChange={(e) => set("confirm")(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Create Super User
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
