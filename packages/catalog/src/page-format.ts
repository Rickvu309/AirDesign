export const pageFormats = ["portrait", "square", "story", "a4", "poster"] as const

export type PageFormat = (typeof pageFormats)[number]
