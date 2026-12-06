"use client";

import { verifyEmailMutation } from "@ladderlab/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { openGuestHandoff } from "@/components/workspaces/guest-handoff-prompt";
import { currentAccountQueryKey } from "@/hooks/use-current-account";
import { apiErrorMessage } from "@/lib/api-error";
import { signUpWorkspaceName } from "@/lib/workspace/guest-handoff";

export function VerifyEmail() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams().get("token");
  const { mutate, isError, error } = useMutation({
    ...verifyEmailMutation(),
    onSuccess: async () => {
      const carried = await openGuestHandoff().keep(signUpWorkspaceName);
      await queryClient.invalidateQueries({ queryKey: currentAccountQueryKey });
      router.replace(
        carried.status === "saved" ? `/workspaces/${carried.id}` : "/account",
      );
    },
  });

  /** The link is single-use, so Strict Mode's second effect run must not send it again. */
  const sent = useRef(false);
  useEffect(() => {
    if (token && !sent.current) {
      sent.current = true;
      mutate({ body: { token } });
    }
  }, [token, mutate]);

  if (!token || isError) {
    return (
      <AuthCard
        title="This link doesn't work"
        description={
          token
            ? apiErrorMessage(error)
            : "The link is incomplete. Copy the whole link from the email."
        }
      >
        <p className="text-sm text-muted-foreground">
          <Link
            href="/sign-in"
            className="text-foreground underline underline-offset-4"
          >
            Sign in
          </Link>{" "}
          to get a new link sent to you.
        </p>
      </AuthCard>
    );
  }

  return <AuthCard title="Verifying your email…" />;
}
