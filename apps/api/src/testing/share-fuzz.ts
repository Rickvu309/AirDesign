function answered(fields: Record<string, unknown>, says = '"ok":true') {
  return [{ shape: "json" as const, answers: 200, says, fields }]
}

const missing = '"refusal":"missing"'

export function shareFuzzGood(deck: string) {
  const template = "fuzztemplate"
  return {
    "POST /decks/share/people": answered({ deck }),
    "POST /decks/share/set": answered({ deck, email: "friend@example.com", role: "can-view" }),
    "POST /decks/share/remove": answered({ deck, email: "friend@example.com" }),
    "POST /decks/share/link": answered({ deck, access: "restricted", role: "can-view" }),
    "POST /decks/shared": answered({}),
    "POST /decks/share/present": answered({ deck, on: false }),
    "GET /decks/present/fold": [
      { shape: "query" as const, answers: 404, says: missing, fields: { token: "A".repeat(22) } },
    ],
    "GET /decks/present/media": [
      { shape: "query" as const, answers: 404, fields: { token: "A".repeat(22), sha256: "0".repeat(64) } },
    ],
    "GET /decks/guest/fold": [{ shape: "query" as const, answers: 404, says: '"refusal":"deck"', fields: { deck } }],
    "GET /decks/guest/media": [{ shape: "query" as const, answers: 404, fields: { deck, sha256: "0".repeat(64) } }],
    "GET /decks/guest/card": [{ shape: "query" as const, answers: 404, says: '"refusal":"deck"', fields: { deck } }],
    "GET /decks/guest/card/picture": [{ shape: "query" as const, answers: 404, fields: { deck, rev: "1" } }],
    "POST /templates/get": answered({ template }, missing),
    "POST /templates/of-deck": answered({ deck }, missing),
    "POST /templates/make": answered({ deck, keepImages: false }),
    "POST /templates/list": answered({ scope: "community", limit: 10 }),
    "POST /templates/visibility": answered({ template, visibility: "everyone" }, missing),
    "POST /templates/people": answered({ template }, missing),
    "POST /templates/share": answered({ template, email: "friend@example.com" }, missing),
    "POST /templates/unshare": answered({ template, email: "friend@example.com" }, missing),
    "POST /templates/publish": answered({ template, name: "Review", tags: ["Plan"] }, missing),
    "POST /templates/use": answered({ template, name: "Copy" }, missing),
    "POST /templates/preview": answered({ template }, missing),
    "GET /decks/media/view": [{ shape: "query" as const, answers: 404, fields: { deck, sha256: "0".repeat(64) } }],
    "GET /templates/media": [{ shape: "query" as const, answers: 404, fields: { template, sha256: "0".repeat(64) } }],
    "POST /templates/published": answered({ template }, missing),
    "POST /creators/profile": answered({ handle: "nobody-here" }, missing),
  }
}
