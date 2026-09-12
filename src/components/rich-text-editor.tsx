import { useEffect, useRef, useState } from "react";
import {
  Bold, Italic, Underline, List, ListOrdered, Link2, Undo2, Redo2, Strikethrough,
  CheckSquare, Heading1, Heading2, Heading3, Type, Quote, Minus, Code2, Image as ImageIcon, Table as TableIcon,
  Plus, Trash2, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, ArrowDownToLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { uploadEditorImage } from "@/lib/editor.functions";
import { toast } from "sonner";

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
};

type SlashItem = {
  key: string;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  run: (ctx: { exec: (cmd: string, arg?: string) => void; insertHTML: (html: string) => void; pickImage: () => void }) => void;
};

const SLASH_ITEMS: SlashItem[] = [
  { key: "text", label: "Texte", hint: "Paragraphe simple", keywords: "text texte paragraphe p", icon: Type,
    run: ({ exec }) => exec("formatBlock", "P") },
  { key: "h1", label: "Titre 1", hint: "Grand titre", keywords: "h1 heading titre 1 grand", icon: Heading1,
    run: ({ exec }) => exec("formatBlock", "H1") },
  { key: "h2", label: "Titre 2", hint: "Titre moyen", keywords: "h2 heading titre 2", icon: Heading2,
    run: ({ exec }) => exec("formatBlock", "H2") },
  { key: "h3", label: "Titre 3", hint: "Petit titre", keywords: "h3 heading titre 3", icon: Heading3,
    run: ({ exec }) => exec("formatBlock", "H3") },
  { key: "ul", label: "Liste à puces", hint: "• Élément", keywords: "bullet ul liste puces", icon: List,
    run: ({ exec }) => exec("insertUnorderedList") },
  { key: "ol", label: "Liste numérotée", hint: "1. Élément", keywords: "ordered ol numerotee numérotée", icon: ListOrdered,
    run: ({ exec }) => exec("insertOrderedList") },
  { key: "todo", label: "À faire", hint: "Case à cocher", keywords: "todo tache task check case cocher", icon: CheckSquare,
    run: ({ insertHTML }) => insertHTML(`<p data-todo="1"><input type="checkbox" data-todo/> <span>&nbsp;</span></p>`) },
  { key: "quote", label: "Citation", hint: "Bloc de citation", keywords: "quote citation blockquote", icon: Quote,
    run: ({ exec }) => exec("formatBlock", "BLOCKQUOTE") },
  { key: "divider", label: "Séparateur", hint: "Ligne horizontale", keywords: "hr divider separateur ligne", icon: Minus,
    run: ({ insertHTML }) => insertHTML("<hr/><p><br/></p>") },
  { key: "code", label: "Code", hint: "Bloc de code", keywords: "code pre bloc", icon: Code2,
    run: ({ insertHTML }) => insertHTML("<pre><code>&nbsp;</code></pre><p><br/></p>") },
  { key: "image", label: "Image", hint: "Depuis votre appareil", keywords: "image photo picture img", icon: ImageIcon,
    run: ({ pickImage }) => pickImage() },
  { key: "table", label: "Tableau", hint: "Insérer un tableau", keywords: "table tableau tableur grid", icon: TableIcon,
    run: ({ insertHTML }) => insertHTML(buildTableHTML(3, 3)) },
];

function buildTableHTML(rows: number, cols: number): string {
  const head = `<tr>${Array.from({ length: cols }, (_, i) => `<th>Col ${i + 1}</th>`).join("")}</tr>`;
  const body = Array.from({ length: rows }, () =>
    `<tr>${Array.from({ length: cols }, () => `<td><br/></td>`).join("")}</tr>`
  ).join("");
  return `<table><thead>${head}</thead><tbody>${body}</tbody></table><p><br/></p>`;
}

function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

const ALLOWED_TAGS = new Set([
  "P","BR","STRONG","B","EM","I","U","S","STRIKE","CODE","PRE","BLOCKQUOTE","HR",
  "H1","H2","H3","H4","H5","H6","UL","OL","LI","A","IMG","TABLE","THEAD","TBODY","TR","TD","TH","SPAN","DIV",
]);
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  A: new Set(["href","title","target","rel"]),
  IMG: new Set(["src","alt","title","width","height"]),
  INPUT: new Set(["type","checked"]),
  P: new Set(["data-todo"]),
};

function sanitizeHtml(html: string): string {
  if (typeof document === "undefined") return "";
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const walk = (node: Element) => {
    // Iterate a snapshot because we mutate children.
    const children = Array.from(node.children);
    for (const child of children) {
      const tag = child.tagName;
      if (!ALLOWED_TAGS.has(tag)) {
        // Unwrap: replace with its children
        while (child.firstChild) node.insertBefore(child.firstChild, child);
        child.remove();
        continue;
      }
      // Strip attributes
      const allowed = ALLOWED_ATTRS[tag] ?? new Set<string>();
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith("on") || name === "style" || name === "class") {
          child.removeAttribute(attr.name);
          continue;
        }
        if (!allowed.has(name)) child.removeAttribute(attr.name);
      }
      // Neutralize dangerous URLs
      const href = child.getAttribute("href");
      if (href && /^\s*javascript:/i.test(href)) child.removeAttribute("href");
      const src = child.getAttribute("src");
      if (src && /^\s*javascript:/i.test(src)) child.removeAttribute("src");
      walk(child);
    }
  };
  walk(tpl.content as unknown as Element);
  const container = document.createElement("div");
  container.appendChild(tpl.content);
  return container.innerHTML;
}

export function RichTextEditor({ value, onChange, placeholder, minHeight = 160 }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashPos, setSlashPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const slashRangeRef = useRef<Range | null>(null);
  const [tableUI, setTableUI] = useState<{ top: number; left: number } | null>(null);
  const upload = useServerFn(uploadEditorImage);

  // Only sync when the external value differs from the DOM (avoids caret jump on typing).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML !== value) el.innerHTML = value;
  }, [value]);

  // Reposition the table toolbar on scroll/resize so it doesn't drift.
  useEffect(() => {
    if (!tableUI) return;
    const handler = () => updateTableUI();
    window.addEventListener("scroll", handler, true);
    window.addEventListener("resize", handler);
    return () => {
      window.removeEventListener("scroll", handler, true);
      window.removeEventListener("resize", handler);
    };
  }, [tableUI]);

  // Close the slash menu when clicking outside the editor.
  useEffect(() => {
    if (!slashOpen) return;
    const handler = (e: MouseEvent) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setSlashOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [slashOpen]);

  function exec(cmd: string, arg?: string) {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function insertHTML(html: string) {
    exec("insertHTML", html);
  }

  function handleInput() {
    if (ref.current) onChange(ref.current.innerHTML);
    updateSlashState();
    updateTableUI();
  }

  function addLink() {
    const url = window.prompt("URL du lien");
    if (!url) return;
    exec("createLink", url);
  }

  function insertTodo() {
    insertHTML(`<p data-todo="1"><input type="checkbox" data-todo/> <span>&nbsp;</span></p>`);
  }

  const savedRangeRef = useRef<Range | null>(null);

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && ref.current?.contains(sel.getRangeAt(0).startContainer)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    const r = savedRangeRef.current;
    if (!r) return;
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  function pickImage() {
    saveSelection();
    fileRef.current?.click();
  }

  function rememberSlashImagePosition() {
    const range = slashRangeRef.current;
    if (range) savedRangeRef.current = range.cloneRange();
  }

  function removeSlashCommand() {
    const range = savedRangeRef.current;
    if (range) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.execCommand("delete", false);
      saveSelection();
      if (ref.current) onChange(ref.current.innerHTML);
    }
    setSlashOpen(false);
    setSlashQuery("");
  }

  // Recompress large images client-side (photos de téléphone dépassent souvent la limite d'envoi).
  async function fileToDataUrl(file: File): Promise<string> {
    if (file.size <= 1024 * 1024) {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Format d'image non lisible"));
        i.src = url;
      });
      const MAX = 1920;
      const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Cette image ne peut pas être préparée");
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.85);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function uploadAndInsert(file: File, trailing = "") {
    const t = toast.loading("Envoi de l'image…");
    try {
      const dataUrl = await fileToDataUrl(file);
      if (!dataUrl) return;
      const res = await upload({ data: { dataUrl, filename: file.name } });
      restoreSelection();
      insertHTML(`<p><img src="${res.url}" alt=""/></p>${trailing}`);
      toast.success("Image insérée.", { id: t });
    } catch (err: any) {
      toast.error(err?.message || "Échec du téléversement de l'image", { id: t });
    }
  }

  function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void uploadAndInsert(file, "<p><br/></p>");
  }

  function onSlashImageChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    removeSlashCommand();
    void uploadAndInsert(file, "<p><br/></p>");
  }

  function onPaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const items = Array.from(e.clipboardData?.items ?? []);
    const img = items.find((i) => i.type.startsWith("image/"));
    if (img) {
      e.preventDefault();
      const file = img.getAsFile();
      if (file) void uploadAndInsert(file);
      return;
    }
    const html = e.clipboardData?.getData("text/html");
    if (html) {
      e.preventDefault();
      const safe = sanitizeHtml(html);
      insertHTML(safe);
    }
  }

  // ---- Slash command menu ----
  function currentLineTextBeforeCaret(): { text: string; range: Range | null } {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return { text: "", range: null };
    const range = sel.getRangeAt(0).cloneRange();
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return { text: "", range: null };
    const text = (node.textContent ?? "").slice(0, range.startOffset);
    return { text, range };
  }

  function updateSlashState() {
    const { text } = currentLineTextBeforeCaret();
    const m = /(?:^|\s)\/([^\s/]{0,30})$/.exec(text);
    if (!m) {
      if (slashOpen) setSlashOpen(false);
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const r = sel.getRangeAt(0);
    // Build a range covering the "/query"
    const startOffset = r.startOffset - (m[1].length + 1);
    const range = document.createRange();
    range.setStart(r.startContainer, Math.max(0, startOffset));
    range.setEnd(r.startContainer, r.startOffset);
    slashRangeRef.current = range;

    const rect = r.getClientRects()[0] ?? r.getBoundingClientRect();
    const host = ref.current?.getBoundingClientRect();
    if (host) {
      setSlashPos({ top: rect.bottom - host.top + 4, left: rect.left - host.left });
    }
    setSlashQuery(m[1].toLowerCase());
    setSlashIndex(0);
    setSlashOpen(true);
  }

  function filteredItems() {
    const q = normalize(slashQuery.trim());
    if (!q) return SLASH_ITEMS;
    return SLASH_ITEMS.filter((i) =>
      normalize(i.label).includes(q) || normalize(i.keywords).includes(q),
    );
  }

  function runSlash(item: SlashItem) {
    const range = slashRangeRef.current;
    if (range) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      // Delete the "/query" text
      document.execCommand("delete", false);
    }
    setSlashOpen(false);
    setSlashQuery("");
    item.run({ exec, insertHTML, pickImage });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!slashOpen) return;
    const items = filteredItems();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSlashIndex((i) => (i + 1) % Math.max(1, items.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSlashIndex((i) => (i - 1 + items.length) % Math.max(1, items.length));
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (items.length === 0) return;
      e.preventDefault();
      runSlash(items[slashIndex] ?? items[0]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setSlashOpen(false);
    }
  }

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target instanceof HTMLInputElement && target.type === "checkbox") {
      // Toggle checked in the DOM attribute so it persists in innerHTML.
      if (target.checked) target.setAttribute("checked", "");
      else target.removeAttribute("checked");
      if (ref.current) onChange(ref.current.innerHTML);
    }
    updateTableUI();
  }

  // ---- Table editing ----
  function currentCell(): HTMLTableCellElement | null {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    let node: Node | null = sel.getRangeAt(0).startContainer;
    while (node && node !== ref.current) {
      if (node instanceof HTMLElement && (node.tagName === "TD" || node.tagName === "TH")) {
        return node as HTMLTableCellElement;
      }
      node = node.parentNode;
    }
    return null;
  }

  function updateTableUI() {
    const cell = currentCell();
    const host = ref.current?.getBoundingClientRect();
    if (!cell || !host) {
      if (tableUI) setTableUI(null);
      return;
    }
    const table = cell.closest("table");
    if (!table) {
      if (tableUI) setTableUI(null);
      return;
    }
    const rect = table.getBoundingClientRect();
    setTableUI({ top: rect.top - host.top - 34, left: rect.left - host.left });
  }

  function commit() {
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function focusCell(cell: HTMLTableCellElement | null) {
    if (!cell) return;
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    updateTableUI();
  }

  function addRow(where: "above" | "below") {
    const cell = currentCell();
    if (!cell) return;
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest("table");
    if (!row || !table) return;
    const cols = row.cells.length;
    const newRow = document.createElement("tr");
    for (let i = 0; i < cols; i++) {
      const td = document.createElement("td");
      td.innerHTML = "<br/>";
      newRow.appendChild(td);
    }
    row.parentElement?.insertBefore(newRow, where === "above" ? row : row.nextSibling);
    commit();
    focusCell(newRow.cells[0]);
  }

  function addCol(where: "left" | "right") {
    const cell = currentCell();
    if (!cell) return;
    const table = cell.closest("table");
    const row = cell.parentElement as HTMLTableRowElement | null;
    if (!table || !row) return;
    const idx = cell.cellIndex + (where === "right" ? 1 : 0);
    const rows = table.querySelectorAll("tr");
    rows.forEach((tr) => {
      const isHead = tr.parentElement?.tagName === "THEAD" || tr.cells[0]?.tagName === "TH";
      const newCell = document.createElement(isHead ? "th" : "td");
      newCell.innerHTML = isHead ? "Col" : "<br/>";
      const ref = tr.cells[idx] ?? null;
      tr.insertBefore(newCell, ref);
    });
    commit();
    focusCell(row.cells[idx] as HTMLTableCellElement);
  }

  function deleteRow() {
    const cell = currentCell();
    if (!cell) return;
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest("table");
    if (!row || !table) return;
    const allRows = table.querySelectorAll("tr");
    if (allRows.length <= 1) return deleteTable();
    const next = (row.nextElementSibling ?? row.previousElementSibling) as HTMLTableRowElement | null;
    row.remove();
    commit();
    focusCell(next?.cells[cell.cellIndex] ?? null);
  }

  function deleteCol() {
    const cell = currentCell();
    if (!cell) return;
    const table = cell.closest("table");
    if (!table) return;
    const idx = cell.cellIndex;
    const rows = table.querySelectorAll("tr");
    if (rows[0]?.cells.length <= 1) return deleteTable();
    rows.forEach((tr) => tr.cells[idx]?.remove());
    commit();
    updateTableUI();
  }

  function clearCell() {
    const cell = currentCell();
    if (!cell) return;
    cell.innerHTML = "<br/>";
    commit();
    focusCell(cell);
  }

  function deleteTable() {
    const cell = currentCell();
    if (!cell) return;
    const table = cell.closest("table");
    if (!table) return;
    const p = document.createElement("p");
    p.innerHTML = "<br/>";
    table.parentElement?.replaceChild(p, table);
    commit();
    setTableUI(null);
  }

  const btn =
    "h-8 w-8 p-0 hover:bg-secondary text-muted-foreground hover:text-foreground";

  const items = filteredItems();

  return (
    <div ref={rootRef} className="relative rounded-md border border-input bg-background">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border/60 px-1 py-1">
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("bold")} aria-label="Gras"><Bold className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("italic")} aria-label="Italique"><Italic className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("underline")} aria-label="Souligné"><Underline className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("strikeThrough")} aria-label="Barré"><Strikethrough className="h-4 w-4" /></Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("formatBlock", "H1")} aria-label="Titre 1"><Heading1 className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("formatBlock", "H2")} aria-label="Titre 2"><Heading2 className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("formatBlock", "H3")} aria-label="Titre 3"><Heading3 className="h-4 w-4" /></Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("insertUnorderedList")} aria-label="Liste"><List className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("insertOrderedList")} aria-label="Liste numérotée"><ListOrdered className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={insertTodo} aria-label="Case à cocher"><CheckSquare className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("insertHTML", buildTableHTML(3, 3))} aria-label="Tableau"><TableIcon className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={pickImage} aria-label="Image"><ImageIcon className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={addLink} aria-label="Lien"><Link2 className="h-4 w-4" /></Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("undo")} aria-label="Annuler"><Undo2 className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("redo")} aria-label="Rétablir"><Redo2 className="h-4 w-4" /></Button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFileChosen} />
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={handleInput}
        onKeyDown={onKeyDown}
        onKeyUp={() => { updateSlashState(); updateTableUI(); }}
        onPaste={onPaste}
        onClick={onClick}
        data-placeholder={placeholder}
        className="prose prose-sm max-w-none px-3 py-2 text-sm focus:outline-none [&_a]:text-accent [&_a]:underline [&:empty:before]:content-[attr(data-placeholder)] [&:empty:before]:text-muted-foreground [&_p[data-todo]]:flex [&_p[data-todo]]:items-start [&_p[data-todo]]:gap-2 [&_p[data-todo]>input]:mt-1 [&_p[data-todo]>input:checked+span]:line-through [&_p[data-todo]>input:checked+span]:text-muted-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:rounded-md [&_img]:max-w-full [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:italic [&_pre]:bg-secondary [&_pre]:rounded-md [&_pre]:p-2 [&_pre]:text-xs [&_hr]:my-2 [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-border [&_th]:bg-secondary [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:font-medium [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_td:focus]:outline-2 [&_td:focus]:outline-accent [&_th:focus]:outline-2 [&_th:focus]:outline-accent"
        style={{ minHeight }}
      />
      {tableUI && (
        <div
          className="absolute z-40 flex items-center gap-0.5 rounded-md border border-border bg-popover px-1 py-1 shadow-md"
          style={{ top: Math.max(0, tableUI.top), left: tableUI.left }}
          onMouseDown={(e) => {
            // Preserve the editor selection for commands, but never cancel the
            // native file input action: desktop browsers otherwise suppress
            // the image chooser entirely.
            if (!(e.target instanceof HTMLInputElement && e.target.type === "file")) {
              e.preventDefault();
            }
          }}
        >
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => addRow("above")} aria-label="Ligne au-dessus" title="Ligne au-dessus"><ArrowUpToLine className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => addRow("below")} aria-label="Ligne en-dessous" title="Ligne en-dessous"><ArrowDownToLine className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => addCol("left")} aria-label="Colonne à gauche" title="Colonne à gauche"><ArrowLeftToLine className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => addCol("right")} aria-label="Colonne à droite" title="Colonne à droite"><ArrowRightToLine className="h-4 w-4" /></Button>
          <span className="mx-1 h-5 w-px bg-border" />
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={clearCell} aria-label="Vider la cellule" title="Vider la cellule"><Plus className="h-4 w-4 rotate-45" /></Button>
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={deleteRow} aria-label="Supprimer la ligne" title="Supprimer la ligne"><span className="text-xs font-medium">−L</span></Button>
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={deleteCol} aria-label="Supprimer la colonne" title="Supprimer la colonne"><span className="text-xs font-medium">−C</span></Button>
          <Button type="button" variant="ghost" size="sm" className={btn} onClick={deleteTable} aria-label="Supprimer le tableau" title="Supprimer le tableau"><Trash2 className="h-4 w-4" /></Button>
        </div>
      )}
      {slashOpen && items.length > 0 && (
        <div
          className="absolute z-50 w-64 rounded-md border border-border bg-popover shadow-lg overflow-hidden"
          style={{ top: slashPos.top, left: slashPos.left }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="max-h-72 overflow-y-auto py-1">
            {items.map((it, i) => {
              const Icon = it.icon;
              const active = i === slashIndex;
              return (
                it.key === "image" ? (
                  <label
                    key={it.key}
                    onMouseEnter={() => setSlashIndex(i)}
                    className={`relative w-full flex cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-sm ${active ? "bg-accent/10" : "hover:bg-secondary"}`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      onPointerDown={rememberSlashImagePosition}
                      onChange={onSlashImageChosen}
                      aria-label="Choisir une image depuis votre appareil"
                    />
                    <span className="flex h-7 w-7 items-center justify-center rounded border border-border/60 bg-background">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                    </span>
                    <span className="flex-1">
                      <span className="block leading-tight">{it.label}</span>
                      <span className="block text-xs text-muted-foreground leading-tight">{it.hint}</span>
                    </span>
                  </label>
                ) : (
                  <button
                    key={it.key}
                    type="button"
                    onMouseEnter={() => setSlashIndex(i)}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      runSlash(it);
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 text-left text-sm ${active ? "bg-accent/10" : "hover:bg-secondary"}`}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded border border-border/60 bg-background">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                    </span>
                    <span className="flex-1">
                      <span className="block leading-tight">{it.label}</span>
                      <span className="block text-xs text-muted-foreground leading-tight">{it.hint}</span>
                    </span>
                  </button>
                )
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}