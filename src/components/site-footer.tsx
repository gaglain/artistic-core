import { Link } from "@tanstack/react-router";
import { useSiteContent, pick } from "@/lib/use-site-content";
import { Linkedin, Facebook, Instagram } from "lucide-react";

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
  const linkedin = pick(content, "global.footer", "linkedin_url", "");
  const facebook = pick(content, "global.footer", "facebook_url", "");
  const instagram = pick(content, "global.footer", "instagram_url", "");
  const socials = [
    { url: linkedin, Icon: Linkedin, label: "LinkedIn" },
    { url: facebook, Icon: Facebook, label: "Facebook" },
    { url: instagram, Icon: Instagram, label: "Instagram" },
  ].filter((s) => s.url);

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
          {socials.length > 0 && (
            <div className="mt-5 flex items-center gap-3">
              {socials.map(({ url, Icon, label }) => (
                <a
                  key={label}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={label}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-border/60 text-muted-foreground hover:text-accent hover:border-accent transition-colors"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          )}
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
