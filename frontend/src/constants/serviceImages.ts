// Re-export services and map each to a confirmed hero image (StreamVans CDN /
// Unsplash URLs taken from the live website).
import { SERVICES, ServiceKey, HERO_IMAGE } from "@/src/constants/company";

export { SERVICES };
export type { ServiceKey };

const IMAGES: Record<string, string> = {
  removals: HERO_IMAGE,
  single_item: "https://www.streamvans.com/fleet/sv-luton.jpg",
  logistics: HERO_IMAGE,
  vehicle_transport:
    "https://images.unsplash.com/photo-1761917904658-2a9ecb84a169?crop=entropy&cs=srgb&fm=jpg&q=85&w=1000",
  van_hire: "https://www.streamvans.com/fleet/sv-transit.jpg",
  driving_school:
    "https://images.unsplash.com/photo-1630019636119-6f3b65ce35dd?crop=entropy&cs=srgb&fm=jpg&q=85&w=1000",
};

export const getServiceImage = (key: string) => IMAGES[key] || HERO_IMAGE;
