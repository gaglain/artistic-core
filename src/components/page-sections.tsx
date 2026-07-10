import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Section } from "@/lib/site-blocks";
import { SiteBlocks } from "@/components/site-block-renderer";

function usePageSectionsQuery(page: string) {
  return useQuery({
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
}

export function usePageHasSections(page: string): boolean {
  const { data } = usePageSectionsQuery(page);
  return (data?.length ?? 0) > 0;
}

export function PageSections({ page }: { page: string }) {
  const { data } = usePageSectionsQuery(page);
  if (!data?.length) return null;
  return <SiteBlocks sections={data} />;
}