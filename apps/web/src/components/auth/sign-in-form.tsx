"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { signInMutation, zSignInRequest } from "@ladderlab/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AuthCard } from "@/components/auth/auth-card";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { currentAccountQueryKey } from "@/hooks/use-current-account";
import { apiErrorMessage, safeRedirectPath } from "@/lib/api-error";

type SignInValues = z.input<typeof zSignInRequest>;

export function SignInForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const next = safeRedirectPath(useSearchParams().get("next"));
  const form = useForm<SignInValues>({
    resolver: zodResolver(zSignInRequest),
    defaultValues: { email: "", password: "" },
  });
  const signIn = useMutation({
    ...signInMutation(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: currentAccountQueryKey });
      router.replace(next);
    },
  });
  const { errors } = form.formState;

  return (
    <AuthCard title="Sign in" description="Welcome back to LadderLab.">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit((values) =>
          signIn.mutate({ body: values }),
        )}
      >
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register("email")}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register("password")}
        />
        {signIn.isError ? (
          <p className="text-sm text-destructive">
            {apiErrorMessage(signIn.error)}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          disabled={signIn.isPending || signIn.isSuccess}
        >
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          New to LadderLab?{" "}
          <Link
            href="/sign-up"
            className="text-foreground underline underline-offset-4"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
