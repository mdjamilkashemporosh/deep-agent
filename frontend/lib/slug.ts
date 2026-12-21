/** Mirrors backend/src/utils/slug.ts so the UI can predict researcher names. */
export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const researcherNameFor = (competitor: string): string => `researcher-${slugify(competitor)}`;
