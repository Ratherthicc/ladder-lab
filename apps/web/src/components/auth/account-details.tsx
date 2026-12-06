"use client";

import { signOutMutation } from "@ladderlab/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import {
  currentAccountQueryKey,
  useCurrentAccount,
} from "@/hooks/use-current-account";

export function AccountDetails() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: account, isPending } = useCurrentAccount();
  const signOut = useMutation({
    ...signOutMutation(),
    onSuccess: () => {
      queryClient.setQueryData(currentAccountQueryKey, null);
      router.replace("/sign-in");
    },
  });

  if (isPending)
    return <AuthCard title="Your account" description="Loading…" />;

  if (!account) {
    return (
      <AuthCard title="You're signed out">
        <Link
          href="/sign-in?next=/account"
          className="text-sm underline underline-offset-4"
        >
          Sign in
        </Link>
      </AuthCard>
    );
  }

  const roles = [
    "Learner",
    account.is_author && "Author",
    account.is_admin && "Admin",
  ].filter(Boolean);

  return (
    <AuthCard title={account.display_name} description={account.email}>
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Roles: {roles.join(", ")}
        </p>
        <Button
          variant="secondary"
          onClick={() => signOut.mutate({})}
          disabled={signOut.isPending}
        >
          {signOut.isPending ? "Signing out…" : "Sign out"}
        </Button>
      </div>
    </AuthCard>
  );
}
