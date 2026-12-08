import type { Sample } from "../../../../testing/fixture.js"

export const iconGridSample: Sample = {
  items: [
    { label: "Book a gate slot", detail: "Pick a 30-minute window up to two days ahead.", icon: "calendar-clock" },
    { label: "See the live queue", detail: "Wait times refresh every minute at both gates.", icon: "hourglass" },
    {
      label: "Check box release",
      detail: "Know it is released before leaving the depot.",
      icon: "package-check",
    },
    { label: "File customs papers", detail: "Upload them once; the gate reads them on arrival.", icon: "file-check" },
    { label: "Find the pickup bay", detail: "The app shows the bay and the road to it.", icon: "map-pin" },
    { label: "Get delay alerts", detail: "A message arrives when a crane falls behind.", icon: "bell-ring" },
  ],
}
