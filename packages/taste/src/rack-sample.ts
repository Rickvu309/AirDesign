export type Mount = "device" | "filler" | "reserved"
export type Device = {
  readonly name: string
  readonly role: string
  readonly start: number
  readonly units: number
  readonly kind: Mount
}

export const edgeTitle = "Twelve units stay reserved above the power supplies"
export const edgeSubtitle =
  "Edge-site rack, front face, in rack units (U); uninterruptible power supply (UPS) units sit at the bottom"
export const edgeFace = "Front"
export const edgeHeight = 42

export const edgeDevices: readonly Device[] = [
  { name: "Panduit 48-port patch panel", role: "Patch panel", start: 42, units: 1, kind: "device" },
  { name: "Cisco Nexus 93180YC-FX", role: "Top-of-rack switch 02", start: 41, units: 1, kind: "device" },
  { name: "Cisco Nexus 93180YC-FX", role: "Top-of-rack switch 01", start: 40, units: 1, kind: "device" },
  { name: "Filler panel", role: "", start: 39, units: 1, kind: "filler" },
  { name: "Dell PowerEdge R760", role: "Server 03", start: 37, units: 2, kind: "device" },
  { name: "Dell PowerEdge R760", role: "Server 02", start: 35, units: 2, kind: "device" },
  { name: "Dell PowerEdge R760", role: "Server 01", start: 33, units: 2, kind: "device" },
  { name: "Filler panel", role: "", start: 32, units: 1, kind: "filler" },
  { name: "Dell PowerVault ME5084", role: "Storage shelf", start: 27, units: 5, kind: "device" },
  { name: "Reserved for expansion", role: "", start: 5, units: 12, kind: "reserved" },
  { name: "APC Smart-UPS SRT 3000", role: "UPS 02", start: 3, units: 2, kind: "device" },
  { name: "APC Smart-UPS SRT 3000", role: "UPS 01", start: 1, units: 2, kind: "device" },
]
