import { Link } from "@tanstack/react-router";
import { useSiteContent, pick } from "@/lib/use-site-content";

type FooterLink = { label: string; href: string };
type FooterColumn = { title: string; links: FooterLink[] };

const DEFAULT_COLUMNS: FooterColumn[] = [
  { title: "Studio", links: [
    { label: "À propos", href: "/about" },
    { label: "Services", href: "/services" },
    { label: "Portfolio", href: "/portfolio" },
    { label: "Contact", href: "/contact" },
  ]},
  { title: "Légal", links: [
    { label: "Mentions légales", href: "/legal" },
    { label: "Espace client", href: "/auth" },
  ]},
];

export function SiteFooter() {
  const { data: content } = useSiteContent();
  const brandName = pick(content, "global.brand", "name", "Studio OS");
  const tagline = pick(
    content,
    "global.footer",
    "tagline",
    "Studio créatif indépendant — direction artistique, marketing, community management et booking pour groupes de musique.",
  );
  const copyright = pick(
    content,
    "global.footer",
    "copyright",
    `© ${new Date().getFullYear()} ${brandName}. Tous droits réservés.`,
  );
  const signature = pick(content, "global.footer", "signature", "Fait avec soin.");

  let columns: FooterColumn[] = DEFAULT_COLUMNS;
  const raw = content?.["global.footer"]?.columns_json;
  if (raw) {
    try {
      const parsed = JSON.parse(String(raw));
      if (Array.isArray(parsed) && parsed.length) columns = parsed;
    } catch {}
  }

  return (
    <footer className="border-t border-border/60 bg-secondary/40 mt-24">
      <div className="container-studio py-12 grid gap-8 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="font-serif text-2xl">{brandName}</div>
          <p className="text-sm text-muted-foreground mt-3 max-w-md">{tagline}</p>
        </div>
        {columns.map((col, i) => (
          <div key={i}>
            <h4 className="text-xs uppercase tracking-widest text-muted-foreground mb-3">{col.title}</h4>
            <ul className="space-y-2 text-sm">
              {col.links.map((l, j) => (
                <li key={j}>
                  {l.href.startsWith("http") ? (
                    <a href={l.href} className="hover:text-accent" target="_blank" rel="noreferrer">{l.label}</a>
                  ) : (
                    <Link to={l.href as any} className="hover:text-accent">{l.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container-studio py-6 border-t border-border/60 text-xs text-muted-foreground flex justify-between">
        <span>{copyright}</span>
        <span>{signature}</span>
      </div>
    </footer>
  );
}
