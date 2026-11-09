import type { NameLine } from '@/i18n/en';

let last = -1;

/** A random conversation from `lines`, never the same one twice in a row. */
export function pickNameLine(lines: NameLine[]): NameLine {
  let i = Math.floor(Math.random() * lines.length);
  if (i === last) i = (i + 1) % lines.length;
  last = i;
  return lines[i];
}
