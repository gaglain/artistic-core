import { useEffect, useRef } from "react";
import { Bold, Italic, Underline, List, ListOrdered, Link2, Undo2, Redo2, Strikethrough, CheckSquare, Heading1, Heading2, Heading3 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
};

export function RichTextEditor({ value, onChange, placeholder, minHeight = 160 }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // Only sync when the external value differs from the DOM (avoids caret jump on typing).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML !== value) el.innerHTML = value;
  }, [value]);

  function exec(cmd: string, arg?: string) {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function handleInput() {
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function addLink() {
    const url = window.prompt("URL du lien");
    if (!url) return;
    exec("createLink", url);
  }

  function insertTodo() {
    exec(
      "insertHTML",
      `<p data-todo="1"><input type="checkbox" data-todo/> <span>&nbsp;</span></p>`,
    );
  }

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target instanceof HTMLInputElement && target.type === "checkbox") {
      // Toggle checked in the DOM attribute so it persists in innerHTML.
      if (target.checked) target.setAttribute("checked", "");
      else target.removeAttribute("checked");
      if (ref.current) onChange(ref.current.innerHTML);
    }
  }

  const btn =
    "h-8 w-8 p-0 hover:bg-secondary text-muted-foreground hover:text-foreground";

  return (
    <div className="rounded-md border border-input bg-background">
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
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={addLink} aria-label="Lien"><Link2 className="h-4 w-4" /></Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("undo")} aria-label="Annuler"><Undo2 className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className={btn} onClick={() => exec("redo")} aria-label="Rétablir"><Redo2 className="h-4 w-4" /></Button>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={handleInput}
        onClick={onClick}
        data-placeholder={placeholder}
        className="prose prose-sm max-w-none px-3 py-2 text-sm focus:outline-none [&_a]:text-accent [&_a]:underline [&:empty:before]:content-[attr(data-placeholder)] [&:empty:before]:text-muted-foreground [&_p[data-todo]]:flex [&_p[data-todo]]:items-start [&_p[data-todo]]:gap-2 [&_p[data-todo]>input]:mt-1 [&_p[data-todo]>input:checked+span]:line-through [&_p[data-todo]>input:checked+span]:text-muted-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
        style={{ minHeight }}
      />
    </div>
  );
}