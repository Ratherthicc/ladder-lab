"use client";

import { LogIn } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { useCurrentAccount } from "@/hooks/use-current-account";

export function AccountLink() {
  const { data: account, isPending } = useCurrentAccount();

  if (isPending) return null;

  if (account) {
    return (
      <Link href="/account" className={buttonVariants()}>
        {account.display_name}
      </Link>
    );
  }

  return (
    <Link href="/sign-in" className={buttonVariants()}>
      <LogIn data-icon="inline-start" aria-hidden="true" />
      Sign In
    </Link>
  );
}
