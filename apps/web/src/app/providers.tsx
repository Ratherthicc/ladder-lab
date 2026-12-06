"use client";

import { client } from "@ladderlab/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { type ReactNode, Suspense, useState } from "react";
import { GuestHandoffPrompt } from "@/components/workspaces/guest-handoff-prompt";

/** Same-origin path, forwarded to FastAPI by the rewrite in next.config.ts (ADR 0004). */
client.setConfig({ baseUrl: "/api" });

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Suspense>
        <GuestHandoffPrompt />
      </Suspense>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
