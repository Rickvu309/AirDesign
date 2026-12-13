import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const containerViewPrompt =
  "Draw a container diagram of Studio Bookings that shows how a musician reserves a rehearsal studio using the booking app on Cloud Run over HTTPS. The booking app saves reservations in PostgreSQL over SQL and sends confirmations through an external mail relay over SMTP. Mark the system boundary and keep the musician and mail relay outside it."

const bookings = {
  finding: "Bookings trigger email",
  zones: [{ name: "Studio Bookings", icon: "" }],
  elements: [
    {
      name: "Booking store",
      layer: "Studio Bookings",
      type: "Database",
      technology: "Postgres",
      does: "Stores bookings",
      icon: "tech/postgresql",
    },
    {
      name: "Booking app",
      layer: "Studio Bookings",
      type: "Web app",
      technology: "Cloud Run",
      does: "Reserves studios",
      icon: "gcp/cloud-run",
    },
    { name: "Musician", layer: "", type: "Person", technology: "", does: "Books studios" },
    { name: "Mail relay", layer: "", type: "Software System", technology: "", does: "Delivers emails" },
  ],
  links: [
    { from: "Musician", to: "Booking app", says: "Reserves studios", over: "HTTPS" },
    { from: "Booking app", to: "Booking store", says: "Saves bookings", over: "SQL" },
    { from: "Booking app", to: "Mail relay", says: "Sends emails", over: "SMTP" },
  ],
}

const containerViewScript = (slide: string) => `
const v = variables({})
const view = insert({ kind: "block", block: "container-view", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(bookings)} })
const { w, h } = get({ target: view }).box
move({ targets: [view], box: { x: v["layout.margin.side"] + (v["layout.region.body.w"] - w) / 2, y: v["layout.region.body.y"] + (v["layout.region.body.h"] - h) / 2 } })
void 0`

export type Placed = { readonly node: doom.Node; readonly text: string; readonly line: boolean; readonly icon: boolean }

export const placedOf = (end: doom.Doom): readonly Placed[] =>
  [...end.nodes.values()].flatMap((node) => {
    if (!doom.onDeck(end.nodes, node.id) || node.type === "deck" || node.type === "slide") return []
    const kind = doom.propOf(node, "geometry")?.kind
    return [{ node, text: wordsOn(end, node), line: kind === "line", icon: kind === "icon" }]
  })

export function wordsOn(end: doom.Doom, node: doom.Node) {
  const own = doom.propOf(node, "text")?.chars ?? ""
  if (own !== "" || doom.propOf(node, "geometry")?.kind !== "line") return own
  const label = `${doom.propOf(node, "name") ?? ""} label`
  const parent = doom.parentOf(node)
  const beside = parent === undefined || parent === null ? [] : doom.childrenOf(end, parent.id)
  const found = beside.find((each) => doom.propOf(each, "name") === label)
  return found === undefined ? "" : (doom.propOf(found, "text")?.chars ?? "")
}

export const isZone = (end: doom.Doom, holder: doom.Node | undefined) =>
  holder?.type === "frame" &&
  (doom.propOf(holder, "stroke")?.dash === "dash" ||
    doom
      .childrenOf(end, holder.id)
      .some((child) => doom.propOf(child, "name") === `${doom.propOf(holder, "name")} tab`))

export function depthOf(end: doom.Doom, id: doom.NodeId): number {
  let depth = 0
  for (let at = doom.parentOf(end.nodes.get(id))?.id; at !== undefined; at = doom.parentOf(end.nodes.get(at))?.id) {
    if (isZone(end, end.nodes.get(at))) depth += 1
  }
  return depth
}

export const containerView: Scenario = {
  id: "architecture-container-view",
  prompt: containerViewPrompt,
  theme: "technical",
  script: containerViewScript,
  landed: (end) => {
    const placed = placedOf(end)
    const icons = placed.filter(({ icon }) => icon)
    const labels = placed.filter(({ line, text }) => line && text !== "")
    return (
      icons.filter(({ node }) => depthOf(end, node.id) === 1).length === 2 &&
      placed.some(({ node, text }) => /(^|, )Person$/u.test(text) && depthOf(end, node.id) === 0) &&
      placed.some(({ node, text }) => text.includes("Mail relay") && depthOf(end, node.id) === 0) &&
      ["HTTPS", "SQL", "SMTP"].every((protocol) => labels.some(({ text }) => text.includes(protocol)))
    )
  },
  wrong: (_, script) => script.replace('"technology":"Cloud Run"', '"technology":""'),
  reason: "tool",
}
