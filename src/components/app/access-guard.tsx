import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useStaff } from "@/hooks/use-staff";

/**
 * Screen-level gate. A user who reaches a page by typing the address sees a
 * plain message instead of the page, and the page's data is never requested.
 */
export function AccessGuard({
  permission,
  superUserOnly,
  children,
}: {
  permission?: string;
  superUserOnly?: boolean;
  children: ReactNode;
}) {
  const { can, isSuperUser, isIdentityPending } = useStaff();

  if (isIdentityPending) return <Skeleton className="h-64 w-full" />;

  const allowed = superUserOnly ? isSuperUser : isSuperUser || !permission || can(permission);
  if (!allowed) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="You do not have access to this page"
        description="Ask an administrator if you need this added to your account."
      />
    );
  }
  return <>{children}</>;
}
