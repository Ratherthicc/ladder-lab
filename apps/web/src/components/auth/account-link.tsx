"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { useCurrentAccount } from "@/hooks/use-current-account";

export function AccountLink() {
  const { data: account, isPending } = useCurrentAccount();

  if (isPending) return null;

  if (account) {
    return (
      <Link href="/account" className={buttonVariants({ variant: "outline" })}>
        {account.display_name}
      </Link>
    );
  }

  return (
    <div className="flex gap-2">
      <Link href="/sign-in" className={buttonVariants({ variant: "ghost" })}>
        Sign in
      </Link>
      <Link href="/sign-up" className={buttonVariants()}>
        Sign up
      </Link>
    </div>
  );
}
