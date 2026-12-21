export type Level = 0 | 1 | 2;

export const LEVELS: { level: Level; title: string; sub: string }[] = [
  { level: 0, title: "Off", sub: "Ravel staff can't open your site." },
  { level: 1, title: "Read", sub: "Ravel staff can read your site and every member's chats, to help you." },
  { level: 2, title: "Read and fix", sub: "Staff can also change your site to fix a problem. Every call is logged." },
];

export const levelOf = (value: string): Level | undefined => {
  const n = Number(value);
  return value.trim() !== "" && (n === 0 || n === 1 || n === 2) ? n : undefined;
};
