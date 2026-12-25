export type Size = { readonly w: number; readonly h: number }
type PlaceGroup = "social" | "google" | "zalo" | "banners"
export type PlaceId = "story" | "feed" | "square" | "wide" | "zalo" | "box" | "tall" | "narrow" | "strip" | "phone"
export type Place = { readonly id: PlaceId; readonly group: PlaceGroup; readonly size: Size }

export const places: readonly Place[] = [
  { id: "story", group: "social", size: { w: 1080, h: 1920 } },
  { id: "feed", group: "social", size: { w: 1440, h: 1800 } },
  { id: "square", group: "google", size: { w: 1200, h: 1200 } },
  { id: "wide", group: "google", size: { w: 1200, h: 628 } },
  { id: "zalo", group: "zalo", size: { w: 1024, h: 533 } },
  { id: "box", group: "banners", size: { w: 300, h: 250 } },
  { id: "tall", group: "banners", size: { w: 300, h: 600 } },
  { id: "narrow", group: "banners", size: { w: 160, h: 600 } },
  { id: "strip", group: "banners", size: { w: 728, h: 90 } },
  { id: "phone", group: "banners", size: { w: 320, h: 50 } },
]

export const placeGroups: readonly PlaceGroup[] = ["social", "google", "zalo", "banners"]

export const storyCover = { top: 288, right: 195, bottom: 672, left: 65 } as const

export const sameSize = (one: Size | undefined, other: Size | undefined) =>
  one !== undefined && other !== undefined && one.w === other.w && one.h === other.h

export const placeAt = (size: Size | undefined) => places.find((place) => sameSize(place.size, size))
