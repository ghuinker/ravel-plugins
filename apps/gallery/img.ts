const FROM = new URL("./img/", import.meta.url);
/** Where the pictures are served from; tests point it at a temp folder. */
export const target = { to: new URL("../../private/gallery/", import.meta.url) };

/** The screenshots ship in the app's folder; the page serves them from `private/gallery/`, copied when missing or a different size. */
export function syncImages(): void {
  try {
    const TO = target.to;
    Deno.mkdirSync(TO, { recursive: true });
    for (const entry of Deno.readDirSync(FROM)) {
      if (!entry.isFile || !/\.(webp|png|jpe?g)$/i.test(entry.name)) continue;
      const from = new URL(entry.name, FROM), to = new URL(entry.name, TO);
      let same = false;
      try {
        same = Deno.statSync(to).size === Deno.statSync(from).size;
      } catch { /* not copied yet */ }
      if (!same) Deno.copyFileSync(from, to);
    }
  } catch { /* no img folder, or private/ not writable: items fall back to icons */ }
}

export const imageSrc = (name: string) => `/private/gallery/${name}`;
