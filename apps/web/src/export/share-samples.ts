import type { ShareState } from "@/export/share-state"

const deck: ShareState = {
  key: "deck:sample",
  mode: "deck",
  manage: true,
  access: "everyone",
  deckLinkRole: "can-view",
  people: [
    { key: "ada", email: "ada@airdesign.app", name: "Ada Lovelace", role: "owner", you: true },
    { key: "linh", email: "linh@acme.com", name: "Linh Nguyen", role: "can-edit" },
    { key: "minh", email: "minh@acme.com", name: "Minh Tran", role: "can-view" },
  ],
  name: "",
  description: "",
  tags: [],
  linkUrl: "https://studio.airdesign.app/s/annual-strategy-review",
}

const template: ShareState = {
  key: "template:sample",
  mode: "template",
  manage: true,
  access: "community",
  people: [
    { key: "ada", email: "ada@airdesign.app", name: "Ada Lovelace", role: "owner", you: true },
    { key: "linh", email: "linh@acme.com", name: "Linh Nguyen", role: "can-use" },
    { key: "minh", email: "minh@acme.com", role: "invited" },
  ],
  name: "Strategy review",
  description: "",
  tags: ["Fundraising", "Strategy", "Editorial"],
  linkUrl: "https://studio.airdesign.app/t/strategy-growth",
}

export const shareSamples = {
  deck,
  makingTemplate: { ...deck, makingTemplate: true },
  viewer: {
    ...deck,
    manage: false,
    people: [
      { key: "owner-0", name: "Ada Lovelace", role: "owner" },
      { key: "can-edit-1", name: "Linh Nguyen", role: "can-edit" },
      { key: "can-view-2", name: "Minh Tran", role: "can-view" },
    ],
  },
  templateCommunity: template,
  templateEveryone: { ...template, access: "everyone" },
  templateUnpublished: { ...template, access: "restricted", unpublished: true },
} as const satisfies Record<string, ShareState>
