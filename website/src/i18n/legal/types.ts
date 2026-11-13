import type { Lang } from '../index';

/** A reading page: `html` may use {email} (contact address) and {base} (language prefix for links). */
export type LegalDoc = {
  title: string;
  description: string;
  lede: string;
  sections: { id: string; label: string; html: string }[];
};
export type LegalDocs = Record<Lang, LegalDoc>;
