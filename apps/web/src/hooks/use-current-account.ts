import {
  type CurrentAccountResponse,
  getCurrentAccount,
  getCurrentAccountQueryKey,
} from "@ladderlab/api-client";
import { useQuery } from "@tanstack/react-query";

/** Query key to invalidate after signing in, or to set to `null` after signing out. */
export const currentAccountQueryKey = getCurrentAccountQueryKey();

/**
 * The signed-in Account, or `null` for guests. It only decides what the UI shows:
 * FastAPI checks every request itself (ADR 0003).
 */
export function useCurrentAccount() {
  return useQuery({
    queryKey: currentAccountQueryKey,
    queryFn: async ({ signal }): Promise<CurrentAccountResponse | null> => {
      const { data, response } = await getCurrentAccount({ signal });
      if (response?.status === 401) return null;
      if (!data)
        throw new Error(
          `Couldn't load the current account (${response?.status ?? "network error"}).`,
        );
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}
