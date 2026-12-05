export const families = {
  "architecture-diagrams": {
    title: "Architecture and system diagrams",
    description: "Show how software systems fit together, communicate and store data.",
  },
} as const

export type Family = keyof typeof families
