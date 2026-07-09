import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Section } from "@/lib/site-blocks";
import { SiteBlocks } from "@/components/site-block-renderer";

export function PageSections({ page }: { page: string }) {
  const { data } = useQuery({
    queryKey: ["public-page-sections", page],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("page_sections")
        .select("*")
        .eq("page", page)
        .eq("is_published", true)
        .order("position", { ascending: true });
      return (data ?? []) as Section[];
    },
  });
  if (!data?.length) return null;
  return <SiteBlocks sections={data} />;
}