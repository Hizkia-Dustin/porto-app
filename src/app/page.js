import Portfolio from "@/components/Portfolio";
import PageLoader from "@/components/PageLoader";
import SiteIndex from "@/components/SiteIndex";
import { SITE } from "@/lib/site.mjs";

// Structured data for search: who the site is about, and the site itself.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${SITE.url}/#person`,
      name: SITE.name,
      alternateName: "Hizkia Dustin",
      jobTitle: SITE.jobTitle,
      url: SITE.url,
      image: `${SITE.url}/opengraph-image`,
      sameAs: SITE.sameAs,
      address: { "@type": "PostalAddress", addressLocality: "Bogor", addressCountry: "ID" },
      alumniOf: { "@type": "CollegeOrUniversity", name: "IPB University" },
      knowsAbout: ["UI/UX Design", "Frontend Development", "Three.js", "Next.js", "WebGIS", "Computer Vision", "Motion Design"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      url: SITE.url,
      name: SITE.name,
      inLanguage: "id-ID",
      author: { "@id": `${SITE.url}/#person` },
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageLoader />
      <Portfolio />
      <SiteIndex />
    </>
  );
}
