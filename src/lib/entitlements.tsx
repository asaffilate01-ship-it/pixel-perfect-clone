import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { entitlementState } from "@/lib/entitlementState";

type Entitlements = ReturnType<typeof entitlementState> & { retry: () => void };
const Context = createContext<Entitlements>({ ...entitlementState(true, false, true, false), retry: () => {} });

export function EntitlementsProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const query = useQuery({
    queryKey: ["entitlements", userId],
    enabled: !authLoading && !!userId,
    gcTime: 0,
    retry: 1,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc("my_entitlement_status").abortSignal(signal);
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || typeof row.ad_free !== "boolean" || typeof row.pro_active !== "boolean") throw new Error("Membership status unavailable");
      return row;
    },
  });
  const value = entitlementState(authLoading, !!userId, query.isPending, query.isError, query.data);
  return <Context.Provider value={{ ...value, retry: () => { if (userId && !authLoading) void query.refetch(); } }}>{children}</Context.Provider>;
}

export const useEntitlements = () => useContext(Context);
