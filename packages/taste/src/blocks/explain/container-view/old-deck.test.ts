import { describe, expect, it } from "vitest"
import { block } from "../../../catalog/index.js"
import { formats, styles } from "../../../variables/index.js"

const saved = {
  size: "auto",
  finding: "One worker saves every closure",
  zones: [{ name: "Trailwatch", icon: "" }],
  elements: [
    {
      name: "Ranger app",
      layer: "Trailwatch",
      type: "Web app",
      technology: "React",
      does: "Logs closures",
      icon: "tech/react",
    },
    {
      name: "Closure service",
      layer: "Trailwatch",
      type: "Service",
      technology: "Go",
      does: "Accepts closures",
      icon: "tech/go",
    },
    {
      name: "Closure store",
      layer: "Trailwatch",
      type: "Database",
      technology: "MySQL",
      does: "Holds closures",
      icon: "tech/mysql",
    },
    {
      name: "Alert worker",
      layer: "Trailwatch",
      type: "Worker",
      technology: "Go",
      does: "Saves closures",
      icon: "tech/go",
    },
    { name: "Ranger", layer: "", type: "Person", technology: "", does: "Patrols park" },
    { name: "Dispatcher", layer: "", type: "Person", technology: "", does: "Routes crews" },
    {
      name: "Identity service",
      layer: "",
      type: "Software System",
      technology: "",
      does: "Checks logins",
      icon: "aws/cognito",
    },
    { name: "Email relay", layer: "", type: "Software System", technology: "", does: "Sends alerts", icon: "aws/ses" },
  ],
  links: [
    { from: "Ranger", to: "Ranger app", says: "Logs closures", over: "HTTPS", protocolMeaning: "secure web" },
    { from: "Dispatcher", to: "Closure service", says: "Reads closures", over: "HTTPS" },
    { from: "Ranger app", to: "Closure service", says: "Posts closures", over: "HTTPS" },
    { from: "Closure service", to: "Alert worker", says: "Runs job", over: "HTTP", protocolMeaning: "web" },
    {
      from: "Alert worker",
      to: "Closure store",
      says: "Saves closures",
      over: "SQL",
      protocolMeaning: "database queries",
    },
    {
      from: "Closure service",
      to: "Identity service",
      says: "Checks logins",
      over: "OpenID Connect",
      protocolMeaning: "login",
    },
    { from: "Alert worker", to: "Email relay", says: "Sends alerts", over: "SMTP", protocolMeaning: "email" },
  ],
}

const rooms = { wide: { w: 1664, h: 663 }, standard: { w: 1248, h: 663 } } as const

describe("container-view with two people and two systems outside, as decks saved it on 2026-12-07", () => {
  for (const { name, size } of formats.filter(({ name }) => name in rooms))
    for (const { id, theme } of styles)
      it(`still draws in its saved box on a ${name} ${id} slide`, () => {
        const room = rooms[name as keyof typeof rooms]
        expect(() => block("container-view", saved, { theme, size, room })).not.toThrow()
      })
})
