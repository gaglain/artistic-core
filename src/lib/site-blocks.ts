export type BlockType = "hero" | "text" | "image" | "features" | "cta" | "gallery" | "spacer";

export type BlockData = Record<string, any>;

export interface Section {
  id: string;
  page: string;
  position: number;
  block_type: BlockType;
  data: BlockData;
  is_published: boolean;
}

export const BLOCK_LIBRARY: Array<{ type: BlockType; label: string; description: string; defaults: BlockData }> = [
  { type: "hero", label: "Hero", description: "Grand titre, sous-titre, image et boutons.", defaults: {
    eyebrow: "Studio indépendant",
    title: "Un studio, quatre métiers, une seule signature.",
    subtitle: "Direction artistique, marketing, community management et booking.",
    image_path: "",
    cta_primary_label: "Démarrer un projet",
    cta_primary_href: "/contact",
    cta_secondary_label: "Voir le portfolio",
    cta_secondary_href: "/portfolio",
    align: "left",
  }},
  { type: "text", label: "Texte", description: "Bloc de texte riche avec titre.", defaults: {
    title: "Titre du bloc",
    body: "Rédigez ici votre texte…",
    align: "left",
    background: "transparent",
  }},
  { type: "image", label: "Image", description: "Une image pleine largeur avec légende.", defaults: {
    image_path: "",
    caption: "",
    aspect: "16/9",
  }},
  { type: "features", label: "Grille de cartes", description: "Grille 2/3/4 colonnes avec titre + description.", defaults: {
    title: "Nos expertises",
    columns: 3,
    items: [
      { title: "Item 1", body: "Description courte." },
      { title: "Item 2", body: "Description courte." },
      { title: "Item 3", body: "Description courte." },
    ],
  }},
  { type: "cta", label: "Appel à l'action", description: "Section centrée avec titre et bouton.", defaults: {
    title: "Prêt à démarrer ?",
    button_label: "Nous contacter",
    button_href: "/contact",
    background: "accent",
  }},
  { type: "gallery", label: "Galerie d'images", description: "Grille d'images (3 colonnes).", defaults: {
    images: [] as Array<{ image_path: string; alt?: string }>,
  }},
  { type: "spacer", label: "Espace", description: "Séparateur / marge verticale.", defaults: { size: 80 } },
];

export function imageUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (path.startsWith("http")) return path;
  return `/api/public/site-image/${path}`;
}