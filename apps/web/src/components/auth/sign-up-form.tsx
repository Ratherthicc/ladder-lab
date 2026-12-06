"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { signUpMutation, zSignUpRequest } from "@ladderlab/api-client";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AuthCard } from "@/components/auth/auth-card";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/api-error";

type SignUpValues = z.input<typeof zSignUpRequest>;

export function SignUpForm() {
  const form = useForm<SignUpValues>({
    resolver: zodResolver(zSignUpRequest),
    defaultValues: { email: "", password: "", display_name: "" },
  });
  const signUp = useMutation(signUpMutation());
  const { errors } = form.formState;

  if (signUp.isSuccess) {
    return (
      <AuthCard
        title="Check your email"
        description={`We sent a link to ${signUp.variables.body.email}. Open it to verify your email and sign in.`}
      />
    );
  }

  return (
    <AuthCard
      title="Create your account"
      description="Save your Workspaces and track your Lesson progress."
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit((values) =>
          signUp.mutate({
            body: { ...values, display_name: values.display_name || null },
          }),
        )}
      >
        <FormField
          id="display_name"
          label="Name (optional)"
          autoComplete="name"
          error={errors.display_name?.message}
          {...form.register("display_name")}
        />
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
          autoComplete="new-password"
          hint="At least 10 characters."
          error={errors.password?.message}
          {...form.register("password")}
        />
        {signUp.isError ? (
          <p className="text-sm text-destructive">
            {apiErrorMessage(signUp.error)}
          </p>
        ) : null}
        <Button type="submit" variant="primary" disabled={signUp.isPending}>
          {signUp.isPending ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/sign-in"
            className="text-foreground underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
