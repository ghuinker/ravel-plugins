/** Text that came from the site's data, made safe to put in a sentence or a prompt: one line, no control or direction characters, capped. */
export function clean(value: unknown, cap = 40): string {
  const line = String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ").trim();
  return line.length > cap ? `${line.slice(0, cap - 1)}…` : line;
}
