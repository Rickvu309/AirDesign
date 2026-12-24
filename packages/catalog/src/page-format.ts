export const pageFormats = ["a4", "poster", "square", "portrait", "story"] as const

export type PageFormat = (typeof pageFormats)[number]
