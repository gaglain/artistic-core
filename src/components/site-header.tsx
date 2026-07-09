import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useSiteContent, pick } from "@/lib/use-site-content";
import { imageUrl } from "@/lib/site-blocks";
import { ThemeToggle } from "@/components/theme-toggle";

const defaultNav = [
  { to: "/", label: "Accueil" },
  { to: "/about", label: "À propos" },
  { to: "/services", label: "Services" },
  { to: "/portfolio", label: "Portfolio" },
  { to: "/contact", label: "Contact" },
] as const;

export function SiteHeader() {
  const { data: content } = useSiteContent();
  const brandName = pick(content, "global.brand", "name", "Studio OS");
  const initial = pick(content, "global.brand", "initial", "S");
  const logoUrl = pick(content, "global.brand", "logo_url", "");
  const resolvedLogo = logoUrl ? (logoUrl.startsWith("http") || logoUrl.startsWith("/") ? logoUrl : imageUrl(logoUrl)) : "";
  let nav: readonly { to: string; label: string }[] = defaultNav;
  const rawNav = content?.["global.nav"]?.items_json;
  if (rawNav) {
    try {
      const parsed = JSON.parse(String(rawNav));
      if (Array.isArray(parsed) && parsed.length) nav = parsed;
    } catch {}
  }
  return (
    <header className="border-b border-border/60 bg-background/80 backdrop-blur sticky top-0 z-40">
      <div className="container-studio flex items-center justify-between h-16">
        <Link to="/" className="flex items-center gap-2 group">
          {resolvedLogo ? (
            <img src={resolvedLogo} alt={brandName} className="h-8 w-8 rounded-full object-cover" />
          ) : (
            <span className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-accent-foreground font-serif text-lg">{initial}</span>
          )}
          <span className="font-serif text-xl tracking-tight">{brandName}</span>
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to as any}
              className="text-muted-foreground hover:text-foreground transition-colors"
              activeProps={{ className: "text-foreground" }}
              activeOptions={{ exact: n.to === "/" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth">Connexion</Link>
          </Button>
          <Button asChild size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Link to="/contact">Démarrer un projet</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
