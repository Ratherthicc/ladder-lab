import type { Metadata } from "next";
import { AccountDetails } from "@/components/auth/account-details";

export const metadata: Metadata = { title: "Your account · LadderLab" };

export default function AccountPage() {
  return <AccountDetails />;
}
