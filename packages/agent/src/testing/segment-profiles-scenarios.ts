import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const insert = (props: Readonly<Record<string, unknown>>, slide: string) =>
  `insert({ kind: "block", block: "segment-profiles", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const segments = [
  {
    name: "Commuters",
    who: "Daily riders on a monthly pass",
    customers: 22,
    value: 51,
    needs: ["Trains on time at peak", "A seat on longer trips"],
  },
  {
    name: "Leisure",
    who: "Weekend and holiday trips",
    customers: 46,
    value: 27,
    needs: ["Cheap fares booked early", "Room for bags and bikes"],
  },
  {
    name: "Business",
    who: "Trips billed to an employer",
    customers: 9,
    value: 16,
    needs: ["Wi-Fi that works", "Flexible tickets", "Receipts in one place"],
  },
  {
    name: "Occasional",
    who: "Fewer than four trips a year",
    customers: 23,
    value: 6,
    needs: ["Clear prices", "Help at the station"],
  },
]

const props = { worth: "fare revenue", segments, focus: "Commuters" }

const segmentProfiles: Scenario = {
  id: "segment-profiles-rail-riders",
  prompt:
    "Profile our four rider segments for the board. Commuters (daily riders on a monthly pass) are 22% of riders and 51% of fare revenue, and need trains on time at peak and a seat on longer trips. Leisure riders (weekend and holiday trips) are 46% and 27%, and need cheap fares booked early and room for bags and bikes. Business riders (trips billed to an employer) are 9% and 16%, and need Wi-Fi that works, flexible tickets and receipts in one place. Occasional riders (fewer than four trips a year) are 23% and 6%, and need clear prices and help at the station. The slide is about commuters.",
  theme: "consulting",
  script: (slide) => insert(props, slide),
  landed: (end) =>
    named(end, "Focus") &&
    segments.every(({ name }) => named(end, `Card: ${name}`) && named(end, `Value bar: ${name}`)),
  wrong: (slide) =>
    insert(
      {
        ...props,
        segments: segments.map((each, at) => ({ ...each, value: [412, 218, 129, 48][at]! })),
      },
      slide,
    ),
  reason: "tool",
}

export const segmentProfilesRow = diagramRow(segmentProfiles)
