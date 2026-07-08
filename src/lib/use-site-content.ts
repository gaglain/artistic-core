import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type SiteContent = Record<string, Record<string, any>>;

export function useSiteContent() {
  return useQuery<SiteContent>({
    queryKey: ["site-content"],
    queryFn: async () => {
      const { data } = await supabase.from("content_blocks").select("page,block_key,data");
      const map: SiteContent = {};
      for (const row of data ?? []) {
        const key = `${row.page}.${row.block_key}`;
        map[key] = (row.data as any) ?? {};
      }
      return map;
    },
    staleTime: 30_000,
  });
}

export function pick(map: SiteContent | undefined, key: string, field: string, fallback = ""): string {
  const v = map?.[key]?.[field];
  return (v === undefined || v === null || v === "") ? fallback : String(v);
}