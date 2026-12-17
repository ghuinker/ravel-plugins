/// <reference lib="dom" />
declare const ravel: { close(): void };

const message = (el: Element, which: string) =>
  el.closest("[data-checks-panel]")?.querySelector<HTMLTextAreaElement>(`[data-ck=${which}]`)?.value ?? "";

async function copy(el: Element): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(message(el, "fix"));
    return true;
  } catch {
    const box = el.closest("[data-checks-panel]")?.querySelector<HTMLTextAreaElement>("[data-ck=fix]");
    if (!box) return false;
    box.hidden = false;
    box.select();
    const ok = document.execCommand("copy");
    box.hidden = true;
    return ok;
  }
}

function explain(el: Element) {
  const text = message(el, "explain");
  ravel.close();
  setTimeout(() => (globalThis as unknown as { ravelChat?: RavelChatClient }).ravelChat?.ask(text), 300);
}

Object.assign(globalThis, { checksPanel: { copy, explain } });
