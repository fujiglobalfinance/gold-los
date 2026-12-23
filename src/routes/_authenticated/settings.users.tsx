import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, ShieldAlert, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useStaff } from "@/hooks/use-staff";
import { ROLE_LABELS } from "@/lib/constants";
import { USERNAME_RULES, isValidUsername } from "@/lib/format";
import {
  createStaffAccount,
  listStaff,
  setStaffStatus,
  updateStaffAccount,
} from "@/lib/masters.functions";

export const Route = createFileRoute("/_authenticated/settings/users")({
  component: UsersSettings,
});

const ROLE_VALUES = [
  "gold_loan_sales_person",
  "gold_loan_credit_manager",
  "accountant",
  "super_user",
] as const;

type Role = (typeof ROLE_VALUES)[number];

type FormState = {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  password: string;
  role: Role;
  status: "active" | "inactive";
};

const EMPTY_FORM: FormState = {
  username: "",
  firstName: "",
  lastName: "",
  email: "",
  mobile: "",
  password: "",
  role: "gold_loan_sales_person",
  status: "active",
};

function UsersSettings() {
  const queryClient = useQueryClient();
  const { isSuperUser, isLoading } = useStaff();
  const fetchStaff = useServerFn(listStaff);
  const createStaff = useServerFn(createStaffAccount);
  const editStaff = useServerFn(updateStaffAccount);
  const updateStatus = useServerFn(setStaffStatus);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  const staffQuery = useQuery({
    queryKey: ["staff-list"],
    queryFn: () => fetchStaff(),
    enabled: isSuperUser,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const { status: _status, ...payload } = form;
      const result = await createStaff({ data: { ...payload, branchId: null } });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      toast.success(`Account created for ${form.username}.`);
      setForm(EMPTY_FORM);
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["staff-list"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!editingId) return;
      const result = await editStaff({
        data: {
          userId: editingId,
          username: form.username,
          status: form.status,
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          mobile: form.mobile,
          role: form.role,
          branchId: null,
        },
      });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      toast.success("User details updated.");
      setEditingId(null);
      setForm(EMPTY_FORM);
      await queryClient.invalidateQueries({ queryKey: ["staff-list"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const statusMutation = useMutation({
    mutationFn: async (vars: { userId: string; status: "active" | "inactive" }) => {
      const result = await updateStatus({ data: vars });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      toast.success("Access updated.");
      await queryClient.invalidateQueries({ queryKey: ["staff-list"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  if (!isSuperUser) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Restricted area"
        description="Only a Super User can view and manage user accounts."
      />
    );
  }

  const staff = staffQuery.data ?? [];

  return (
    <Card className="gap-0 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="field-label">Users</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Create accounts, assign roles and control who can sign in.
          </p>
        </div>

        <Dialog
          open={createOpen}
          onOpenChange={(open) => {
            setCreateOpen(open);
            if (open) setForm(EMPTY_FORM);
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <UserPlus className="mr-2 size-4" />
              Add user
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Create user account</DialogTitle>
            </DialogHeader>
            <form
              id="create-user"
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!isValidUsername(form.username)) {
                  toast.error(USERNAME_RULES);
                  return;
                }
                if (form.mobile.length !== 10) {
                  toast.error("Enter the 10 digit mobile number.");
                  return;
                }
                if (form.password.length < 8) {
                  toast.error("The temporary password must be at least 8 characters.");
                  return;
                }
                createMutation.mutate();
              }}
            >
              <UserFields form={form} setForm={setForm} mode="create" />
            </form>
            <DialogFooter>
              <Button type="submit" form="create-user" disabled={createMutation.isPending}>
                {createMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Create account
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="mt-4">
        {staffQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : staff.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No user accounts yet"
            description="Add your first user to give them access to the system."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="data-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell className="font-medium">{person.username}</TableCell>
                    <TableCell>
                      {person.first_name} {person.last_name}
                    </TableCell>
                    <TableCell>
                      {person.roles.map((role) => ROLE_LABELS[role] ?? role).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="num">{person.mobile ?? "—"}</TableCell>
                    <TableCell className="max-w-[12rem] truncate">{person.email ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={person.status === "active" ? "default" : "outline"}>
                        {person.status === "active" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="space-x-1 text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingId(person.id);
                          setForm({
                            username: person.username,
                            firstName: person.first_name,
                            lastName: person.last_name,
                            email: person.email ?? "",
                            mobile: person.mobile ?? "",
                            password: "",
                            role: (person.roles[0] as Role) ?? "gold_loan_sales_person",
                            status: person.status === "active" ? "active" : "inactive",
                          });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            userId: person.id,
                            status: person.status === "active" ? "inactive" : "active",
                          })
                        }
                      >
                        {person.status === "active" ? "Deactivate" : "Activate"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog
        open={editingId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingId(null);
            setForm(EMPTY_FORM);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit user details</DialogTitle>
            <DialogDescription>
              Change the sign-in name, personal details, role or access for this user.
            </DialogDescription>
          </DialogHeader>
          <form
            id="edit-user"
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (form.mobile.length !== 10) {
                toast.error("Enter the 10 digit mobile number.");
                return;
              }
              if (!isValidUsername(form.username)) {
                toast.error(USERNAME_RULES);
                return;
              }
              editMutation.mutate();
            }}
          >
            <UserFields form={form} setForm={setForm} mode="edit" />
          </form>
          <DialogFooter>
            <Button type="submit" form="edit-user" disabled={editMutation.isPending}>
              {editMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function UserFields({
  form,
  setForm,
  mode,
}: {
  form: FormState;
  setForm: (value: FormState) => void;
  mode: "create" | "edit";
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label className="field-label">Username</Label>
        <Input
          value={form.username}
          onChange={(e) =>
            setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s/g, "") })
          }
          placeholder="e.g. rahul.sharma"
          maxLength={30}
        />
        <p className="text-xs text-muted-foreground">{USERNAME_RULES}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="field-label">First name</Label>
          <Input
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label className="field-label">Last name</Label>
          <Input
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            required
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="field-label">Email</Label>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label className="field-label">Mobile</Label>
          <Input
            className="num"
            inputMode="numeric"
            maxLength={10}
            value={form.mobile}
            onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, "") })}
            required
          />
        </div>
      </div>
      {mode === "create" ? (
        <div className="space-y-1.5">
          <Label className="field-label">Temporary password</Label>
          <Input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </div>
      ) : null}
      <div className="space-y-1.5">
        <Label className="field-label">Role</Label>
        <Select
          value={form.role}
          onValueChange={(value) => setForm({ ...form, role: value as Role })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLE_VALUES.map((role) => (
              <SelectItem key={role} value={role}>
                {ROLE_LABELS[role] ?? role}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {mode === "edit" ? (
        <div className="space-y-1.5">
          <Label className="field-label">Access</Label>
          <Select
            value={form.status}
            onValueChange={(value) => setForm({ ...form, status: value as "active" | "inactive" })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active — can sign in</SelectItem>
              <SelectItem value="inactive">Inactive — cannot sign in</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </>
  );
}
