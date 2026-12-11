import { SITE } from "@/lib/site.mjs";

// One-page portfolio: the home page carries every section; the CV is its own indexable document.
export default function sitemap() {
  const lastModified = new Date();
  return [
    { url: SITE.url, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE.url}${SITE.cv}`, lastModified, changeFrequency: "yearly", priority: 0.6 },
  ];
}
