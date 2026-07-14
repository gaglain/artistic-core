import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { imageUrl, type Section } from "@/lib/site-blocks";

function RichText({ html, className }: { html?: string; className?: string }) {
  if (!html) return null;
  const isHtml = /<[a-z][\s\S]*>/i.test(html);
  if (isHtml) {
    return (
      <div
        className={`prose prose-neutral dark:prose-invert max-w-none ${className ?? ""}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return <div className={`whitespace-pre-wrap ${className ?? ""}`}>{html}</div>;
}

export function SiteBlocks({ sections }: { sections: Section[] }) {
  return (
    <>
      {sections.map((s) => (
        <BlockRenderer key={s.id} section={s} />
      ))}
    </>
  );
}

function BlockRenderer({ section }: { section: Section }) {
  const d = section.data || {};
  switch (section.block_type) {
    case "hero":
      return (
        <section className="container-studio py-24 md:py-32">
          <div className={`grid ${d.image_path ? "md:grid-cols-2 gap-12 items-center" : ""}`}>
            <div className={d.align === "center" ? "text-center mx-auto max-w-3xl" : ""}>
              {d.eyebrow && <p className="text-xs uppercase tracking-[0.2em] text-accent mb-6">{d.eyebrow}</p>}
              {d.title && <h1 className="font-serif text-5xl md:text-6xl leading-[1.05]">{d.title}</h1>}
              {d.subtitle && <RichText html={d.subtitle} className="mt-6 text-lg text-muted-foreground max-w-2xl" />}
              <div className="mt-8 flex flex-wrap gap-3">
                {d.cta_primary_label && (
                  <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
                    <Link to={d.cta_primary_href || "/contact"}>{d.cta_primary_label} <ArrowRight className="ml-2 h-4 w-4" /></Link>
                  </Button>
                )}
                {d.cta_secondary_label && (
                  <Button asChild size="lg" variant="outline">
                    <Link to={d.cta_secondary_href || "/portfolio"}>{d.cta_secondary_label}</Link>
                  </Button>
                )}
              </div>
            </div>
            {d.image_path && (
              <div className="rounded-lg overflow-hidden border border-border/60">
                <img src={imageUrl(d.image_path)} alt={d.title || ""} className="w-full h-auto object-cover" />
              </div>
            )}
          </div>
        </section>
      );

    case "text": {
      const bg = d.background === "muted" ? "bg-secondary/40" : d.background === "accent" ? "bg-accent/10" : "";
      return (
        <section className={`${bg}`}>
          <div className={`container-studio py-16 ${d.align === "center" ? "text-center max-w-3xl mx-auto" : "max-w-3xl"}`}>
            {d.title && <h2 className="font-serif text-3xl md:text-4xl mb-4">{d.title}</h2>}
            {d.body && <RichText html={d.body} className="text-muted-foreground" />}
          </div>
        </section>
      );
    }

    case "image":
      if (!d.image_path) return null;
      return (
        <section className="container-studio py-8">
          <figure className="rounded-lg overflow-hidden border border-border/60">
            <img src={imageUrl(d.image_path)} alt={d.caption || ""} className="w-full h-auto" />
            {d.caption && <figcaption className="text-xs text-muted-foreground text-center mt-2">{d.caption}</figcaption>}
          </figure>
        </section>
      );

    case "features": {
      const cols = Number(d.columns) || 3;
      const gridCls = cols === 4 ? "md:grid-cols-2 lg:grid-cols-4" : cols === 2 ? "md:grid-cols-2" : "md:grid-cols-3";
      return (
        <section className="border-t border-border/60 bg-secondary/30">
          <div className="container-studio py-20">
            {d.title && <h2 className="font-serif text-3xl md:text-4xl mb-12">{d.title}</h2>}
            <div className={`grid gap-6 ${gridCls}`}>
              {(d.items || []).map((it: any, i: number) => (
                <div key={i} className="p-6 bg-card border border-border/60 rounded-lg">
                  {it.image_path && <img src={imageUrl(it.image_path)} alt="" className="h-10 w-10 mb-4 object-contain" />}
                  <h3 className="font-serif text-xl mb-2">{it.title}</h3>
                  <RichText html={it.body} className="text-sm text-muted-foreground" />
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    case "cta": {
      const bg = d.background === "accent" ? "bg-accent text-accent-foreground" : d.background === "dark" ? "bg-foreground text-background" : "";
      return (
        <section className={bg}>
          <div className="container-studio py-20 text-center">
            {d.title && <h2 className="font-serif text-4xl md:text-5xl max-w-2xl mx-auto">{d.title}</h2>}
            {d.button_label && (
              <Button asChild size="lg" variant={d.background === "accent" ? "secondary" : "default"} className={d.background === "accent" ? "mt-8" : "mt-8 bg-accent hover:bg-accent/90 text-accent-foreground"}>
                <Link to={d.button_href || "/contact"}>{d.button_label}</Link>
              </Button>
            )}
          </div>
        </section>
      );
    }

    case "gallery":
      return (
        <section className="container-studio py-12">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {(d.images || []).filter((i: any) => i.image_path).map((img: any, i: number) => (
              <img key={i} src={imageUrl(img.image_path)} alt={img.alt || ""} className="w-full h-64 object-cover rounded-lg border border-border/60" />
            ))}
          </div>
        </section>
      );

    case "spacer":
      return <div style={{ height: `${Number(d.size) || 80}px` }} />;

    default:
      return null;
  }
}