import { imageUploadPath } from "@airdesign/catalog"
import { fontRevision, fontRoutes } from "@airdesign/fonts"

const sha256 = "a".repeat(64)

function storage(fields: Record<string, unknown>, refusal = "storage") {
  return [{ shape: "json" as const, answers: 200, says: `"refusal":"${refusal}"`, fields }]
}

export function storageFuzzGood(deck: string) {
  return {
    [`POST ${imageUploadPath}`]: [
      { shape: "query" as const, answers: 404, says: '"refusal":"link"', fields: { token: "unknown" } },
    ],
    [`GET ${fontRoutes.family.path}`]: [{ shape: "query" as const, answers: 404, fields: { family: "UnknownFont" } }],
    [`GET ${fontRoutes.file.path}`]: [
      {
        shape: "query" as const,
        answers: 404,
        fields: { family: "UnknownFont", file: "unknown.ttf", v: fontRevision },
      },
    ],
    "POST /decks/media/upload": storage({ deck, bytes: 4, sha256 }),
    "POST /decks/media": storage({ deck, sha256 }),
    "POST /decks/film/upload": storage({ deck, bytes: 4, sha256 }, "deck"),
    "POST /decks/film/keep": storage({ deck, sha256 }, "deck"),
    "POST /decks/film/bring": storage({ deck, from: deck, sha256s: [sha256] }, "deck"),
    "POST /decks/photo": storage({ deck, sha256, recipe: { light: "auto" } }),
    "POST /decks/photo/recipe": [{ shape: "json" as const, answers: 200, fields: { deck, sha256 } }],
    "POST /decks/photo/screen": [{ shape: "json" as const, answers: 200, fields: { deck, sha256 } }],
    "POST /decks/photo/parts": [{ shape: "json" as const, answers: 200, fields: { deck, sha256 } }],
    "POST /decks/photo/swap": [{ shape: "json" as const, answers: 200, fields: { deck, sha256, node: "s:1" } }],
  }
}
