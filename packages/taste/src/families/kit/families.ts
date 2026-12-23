export const families = {
  "architecture-diagrams": {
    title: "Architecture tables and maps",
    description:
      'Lay out duties, subnets, racks, tenants, capabilities and states. For parts and the calls between them, read airdesign_read_skill({ name: "diagram" }).',
  },
} as const

export type Family = keyof typeof families
