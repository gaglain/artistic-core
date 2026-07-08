import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-secondary/40 mt-24">
      <div className="container-studio py-12 grid gap-8 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="font-serif text-2xl">Studio OS</div>
          <p className="text-sm text-muted-foreground mt-3 max-w-md">
            Studio créatif indépendant — direction artistique, marketing, community management et booking pour groupes de musique.
          </p>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Studio</h4>
          <ul className="space-y-2 text-sm">
            <li><Link to="/about" className="hover:text-accent">À propos</Link></li>
            <li><Link to="/services" className="hover:text-accent">Services</Link></li>
            <li><Link to="/portfolio" className="hover:text-accent">Portfolio</Link></li>
            <li><Link to="/contact" className="hover:text-accent">Contact</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Légal</h4>
          <ul className="space-y-2 text-sm">
            <li><Link to="/legal" className="hover:text-accent">Mentions légales</Link></li>
            <li><Link to="/auth" className="hover:text-accent">Espace client</Link></li>
          </ul>
        </div>
      </div>
      <div className="container-studio py-6 border-t border-border/60 text-xs text-muted-foreground flex justify-between">
        <span>© {new Date().getFullYear()} Studio OS. Tous droits réservés.</span>
        <span>Fait avec soin.</span>
      </div>
    </footer>
  );
}
