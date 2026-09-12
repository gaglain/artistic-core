import { useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import { toast } from "sonner";

export function PdfPreviewDialog({
  html,
  title,
  onClose,
}: {
  html: string;
  title: string;
  onClose: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  function printNow() {
    // On imprime depuis un cadre dédié et invisible : cela évite la page
    // blanche générée par le cadre d'aperçu (hauteur fixe / mise en page écran).
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    frame.style.visibility = "hidden";
    document.body.appendChild(frame);

    const doc = frame.contentDocument;
    if (!doc) {
      document.body.removeChild(frame);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    const run = () => {
      const w = frame.contentWindow;
      if (!w) return;
      w.focus();
      w.print();
      setTimeout(() => frame.remove(), 1000);
    };
    // Laisse le temps aux polices et images de se charger.
    if (frame.contentWindow?.document.readyState === "complete") setTimeout(run, 150);
    else frame.onload = () => setTimeout(run, 150);
  }

  function openInNewTab() {
    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Ouverture bloquée. Autorisez les pop-ups.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] h-[92vh] p-0 flex flex-col gap-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/60 flex-row items-center justify-between space-y-0">
          <DialogTitle className="font-serif text-xl">Aperçu — {title}</DialogTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={openInNewTab}>Ouvrir dans un onglet</Button>
            <Button
              size="sm"
              className="bg-accent hover:bg-accent/90 text-accent-foreground"
              onClick={printNow}
            >
              <Printer className="h-4 w-4 mr-1" /> Imprimer / Enregistrer en PDF
            </Button>
          </div>
        </DialogHeader>
        <div className="flex-1 min-h-0 bg-[#e9e6df] p-4 overflow-auto">
          <iframe
            ref={iframeRef}
            title="Aperçu PDF"
            srcDoc={html}
            className="w-full h-full min-h-[600px] bg-white shadow-lg mx-auto"
            style={{ maxWidth: 900 }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Convertit une description HTML riche en HTML sûr pour impression. */
function descriptionHtml(html: string | null | undefined): string {
  if (!html) return "";
  // Le contenu vient du RichTextEditor interne : on le réinjecte tel quel.
  return html;
}

export function buildTasksPdfHtml(tasks: any[], statusLabel: Record<string, string>): string {
  const generatedAt = new Date().toLocaleString("fr-FR");
  const rows = tasks
    .map((t: any) => {
      const desc = descriptionHtml(t.description);
      const minutes = (t.time_entries ?? []).reduce((s: number, e: any) => s + (e.minutes ?? 0), 0);
      const meta: string[] = [];
      meta.push(`Statut : ${esc(statusLabel[t.status] ?? t.status ?? "—")}`);
      meta.push(`Priorité : ${esc(t.priority ?? "—")}`);
      if (t.due_date) meta.push(`Échéance : ${new Date(t.due_date).toLocaleDateString("fr-FR")}`);
      if (t.project?.title) meta.push(`Projet : ${esc(t.project.title)}`);
      if (t.project?.client?.name) meta.push(`Client : ${esc(t.project.client.name)}`);
      if (minutes > 0) {
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        meta.push(`Temps : ${h > 0 ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`}`);
      }
      return `
        <div class="task">
          <div class="task-head">
            <h2>${esc(t.title ?? "Sans titre")}</h2>
            <span class="badge">${esc(statusLabel[t.status] ?? t.status ?? "—")}</span>
          </div>
          <p class="meta">${meta.join(" &middot; ")}</p>
          ${desc ? `<div class="desc">${desc}</div>` : ""}
        </div>`;
    })
    .join("");

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>Export des tâches</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Georgia, 'Times New Roman', serif; color: #1c1917; padding: 40px 48px; background: #fff; }
  body > *:first-child { margin-top: 0; break-before: avoid-page; page-break-before: avoid; }
  h1 { font-size: 26px; margin: 0 0 4px; break-after: avoid-page; page-break-after: avoid; }
  .sub { color: #78716c; font-size: 12px; margin: 0 0 28px; }
  .task { border: 1px solid #e7e5e4; border-radius: 8px; padding: 16px 20px; margin-bottom: 14px; break-inside: auto; page-break-inside: auto; }
  .task:first-of-type { break-before: avoid-page; page-break-before: avoid; }
  .desc > *:first-child { margin-top: 0; }
  .desc > *:empty { display: none; }
  .task-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; break-inside: avoid-page; page-break-inside: avoid; break-after: avoid-page; page-break-after: avoid; }
  h2 { font-size: 17px; margin: 0; }
  .badge { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; background: #f5f5f4; border: 1px solid #e7e5e4; border-radius: 999px; padding: 2px 10px; white-space: nowrap; }
  .meta { font-size: 11px; color: #78716c; margin: 6px 0 0; }
  .desc { font-size: 13px; line-height: 1.55; margin-top: 10px; border-top: 1px dashed #e7e5e4; padding-top: 10px; }
  .desc table { border-collapse: collapse; width: 100%; margin: 8px 0; }
  .desc td, .desc th { border: 1px solid #d6d3d1; padding: 4px 8px; font-size: 12px; }
  .desc ul, .desc ol { padding-left: 20px; margin: 6px 0; }
  .desc h1, .desc h2, .desc h3 { font-size: 15px; margin: 10px 0 4px; }
  .desc img { max-width: 100%; height: auto; }
  .desc p, .desc li, .desc table, .desc img { break-inside: avoid-page; page-break-inside: avoid; }
  @page { size: A4; margin: 12mm; }
  @media print {
    html, body { height: auto; }
    body { padding: 0; }
    .task { border-radius: 0; }
  }
</style>
</head>
<body>
  <h1>Tâches</h1>
  <p class="sub">${tasks.length} tâche(s) — exporté le ${generatedAt}</p>
  ${rows || "<p>Aucune tâche.</p>"}
</body>
</html>`;
}
