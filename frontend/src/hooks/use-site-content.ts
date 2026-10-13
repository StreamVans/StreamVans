import { useEffect, useState } from "react";
import { getContent } from "@/src/api/client";
import { SERVICES } from "@/src/constants/company";

export type SiteService = {
  key: string;
  title: string;
  tagline: string;
  description: string;
  features: string[];
  price?: string;
  icon: string;
};
export type Faq = { q: string; a: string };
export type SiteContent = {
  services: SiteService[];
  faqs: { default: Faq[]; byService: Record<string, Faq[]> };
  areas: Record<string, { intro?: string; neighbourhoods?: string[]; routes?: string[] }>;
  hiddenSections: string[];
  syncedAt: string | null;
  fromWebsite: boolean;
};

// Website service slug -> icon used in the app (icons aren't part of the website copy).
const ICONS: Record<string, string> = {
  removals: "home",
  "single-item": "cube",
  logistics: "swap-horizontal",
  "vehicle-transport": "car-sport",
  "van-hire": "bus",
  "driving-school": "school",
};

const FALLBACK: SiteContent = {
  services: SERVICES,
  faqs: { default: [], byService: {} },
  areas: {},
  hiddenSections: [],
  syncedAt: null,
  fromWebsite: false,
};

let cache: SiteContent | null = null;

/** Live copy from streamvans.com (services, FAQs, areas). Falls back to the
 *  built-in constants until the first sync — so screens never render empty. */
export function useSiteContent(): SiteContent {
  const [content, setContent] = useState<SiteContent>(cache || FALLBACK);
  useEffect(() => {
    let alive = true;
    getContent()
      .then((c: any) => {
        if (!alive || !Array.isArray(c?.services) || c.services.length === 0) return;
        const services: SiteService[] = c.services.map((s: any) => ({
          key: s.slug,
          title: s.nav || s.h1,
          tagline: s.tagline || "",
          description: s.intro || "",
          features: (s.offerings || []).map((o: any) => o.title),
          price: s.priceHint || undefined,
          icon: ICONS[s.slug] || "cube",
        }));
        cache = { services, faqs: c.faqs || FALLBACK.faqs, areas: c.areas || {}, hiddenSections: c.hiddenSections || [], syncedAt: c.syncedAt || null, fromWebsite: true };
        setContent(cache);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return content;
}
