import { expect, it } from "vitest"
import {
  deckShare,
  templateShare,
  unpublished,
  type DeckPeople,
  type TemplatePeople,
  type TemplateSummary,
} from "./share-state"

const deckAnswer = (role: DeckPeople["role"], emails: boolean): DeckPeople => ({
  ok: true,
  deck: "deck1" as DeckPeople["deck"],
  role,
  link: { access: "everyone", role: "can-edit" },
  people: [
    { role: "owner", name: "Ada", ...(emails ? { email: "ada@example.com" } : {}) },
    { role: "can-view", name: null, ...(emails ? { email: "minh@example.com" } : {}) },
  ],
})

const summary = (publishedRev: number | null): TemplateSummary => ({
  template: "tmpl1",
  name: "Review",
  description: "",
  tags: ["Strategy"],
  visibility: "everyone",
  author: { name: "Ada", handle: "ada" },
  slideCount: 3,
  slideOutline: [],
  themeSummary: {},
  useCount: 0,
  publishedAt: null,
  publishedRev,
  mine: true,
})

const templatePeople: TemplatePeople = {
  ok: true,
  template: "tmpl1",
  people: [
    { role: "owner", name: "Ada", email: "ada@example.com" },
    { role: "can-use", name: "Linh", email: "linh@example.com" },
    { role: "can-use", name: null, email: "new@example.com" },
  ],
}

it("lets the owner manage a deck's sharing and copies the deck's own link", () => {
  const share = deckShare(deckAnswer("owner", true), "https://studio.example")
  expect(share).toMatchObject({ mode: "deck", manage: true, access: "everyone", deckLinkRole: "can-edit" })
  expect(share.linkUrl).toBe("https://studio.example/s/deck1")
  expect(share.people.map((person) => [person.role, person.you === true])).toEqual([
    ["owner", true],
    ["can-view", false],
  ])
})

it("shows someone shared with the deck the people without managing them", () => {
  const share = deckShare(deckAnswer("can-view", false), "https://studio.example")
  expect(share.manage).toBe(false)
  expect(share.people.every((person) => person.email === undefined && person.you !== true)).toBe(true)
  expect(new Set(share.people.map((person) => person.key)).size).toBe(2)
})

it("marks people who have not signed in yet as invited on a template", () => {
  const share = templateShare(summary(4), templatePeople, "https://studio.example", 4)
  expect(share.people.map((person) => person.role)).toEqual(["owner", "can-use", "invited"])
  expect(share.linkUrl).toBe("https://studio.example/t/tmpl1")
  expect(share.unpublished).toBe(false)
})

it("asks for an update once the template deck moves past what was published", () => {
  expect(unpublished({ publishedRev: 4 }, 4)).toBe(false)
  expect(unpublished({ publishedRev: 4 }, 5)).toBe(true)
  expect(unpublished({ publishedRev: null }, 1)).toBe(true)
})
