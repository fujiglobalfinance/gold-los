import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getCurrentStaff } from "@/lib/auth.functions";
import { DEV_BYPASS_AUTH } from "@/routes/_authenticated/route";

export type StaffContext = Awaited<ReturnType<typeof getCurrentStaff>>;

const DEV_MOCK_STAFF: StaffContext = {
  profile: {
    id: "dev-preview-user-id",
    username: "admin.preview",
    first_name: "Admin",
    last_name: "Preview",
    mobile: "9876543210",
    email: "admin@fujigold.local",
    status: "active" as const,
    branch_id: null,
  },
  roles: ["super_user", "credit_manager", "branch_manager", "sales_person", "accountant"],
  permissions: [
    "dashboard.view",
    "loan.view",
    "loan.view_all",
    "loan.create",
    "loan.approve",
    "loan.disburse",
    "superuser.access",
    "master.manage",
    "user.manage",
    "audit.view",
  ],
  isSuperUser: true,
};

/** Signed-in staff member with roles and effective permissions. */
export function useStaff() {
  const fetchStaff = useServerFn(getCurrentStaff);
  const query = useQuery<StaffContext>({
    queryKey: ["current-staff"],
    queryFn: () => (DEV_BYPASS_AUTH ? Promise.resolve(DEV_MOCK_STAFF) : fetchStaff()),
    staleTime: 60_000,
  });

  const staffData: StaffContext | null = DEV_BYPASS_AUTH ? DEV_MOCK_STAFF : (query.data ?? null);
  const permissions = staffData?.permissions ?? [];
  const roles = staffData?.roles ?? [];

  return {
    ...query,
    staff: staffData,
    roles,
    permissions,
    /** True while we still do not know who the user is. */
    isIdentityPending: DEV_BYPASS_AUTH ? false : query.isPending || query.isError,
    can: (_permission: string) => (DEV_BYPASS_AUTH ? true : permissions.includes(_permission)),
    isSuperUser: DEV_BYPASS_AUTH
      ? true
      : staffData?.isSuperUser === true || roles.includes("super_user"),
  };
}
