import { type FilmFile, type Product, limits, products } from "@airdesign/doom"
import * as z from "zod/v4"
import { creditsRoutes } from "./credits-routes.js"
import {
  decode,
  mediaRoutes,
  mediaViewRoute,
  recordAnswer,
  type Signed,
  uploadAnswer,
  wholeAnswer,
} from "./media-routes.js"
import { oauthRoutes } from "./oauth-routes.js"
import { type PhotoRecipe, readPhotoAsk, readPhotoEdit, readPhotoRecipe } from "./photo-recipe.js"
import { readScreenSwap, screenAnswers } from "./screen-wire.js"
import { readStoredPicture, type StoredPicture } from "./stored-picture.js"
import {
  fieldRefusal,
  readCapture,
  readDecks,
  readFilmBring,
  readInput,
  readNoFields,
  readMediaRequest,
  readMediaUpload,
  readStar,
  type DeckId,
} from "./wire.js"

type Listed = {
  readonly deck: DeckId
  readonly name: string
  readonly edited: string
  readonly created: string
  readonly starred?: boolean
  readonly product?: Product
  readonly size?: { readonly w: number; readonly h: number }
  readonly copiedFrom?: string
  readonly doom: { readonly rev: number }
}
type ListedTrash = Listed & { readonly trashed: string }

function sizeAnswer(raw: unknown): boolean {
  return recordAnswer(raw) && [raw.w, raw.h].every((side) => typeof side === "number" && side > 0)
}

function listed(raw: unknown): raw is Listed & Record<string, unknown> {
  return (
    recordAnswer(raw) &&
    readCapture({ deck: raw.deck }).ok &&
    typeof raw.name === "string" &&
    typeof raw.edited === "string" &&
    typeof raw.created === "string" &&
    (raw.starred === undefined || typeof raw.starred === "boolean") &&
    (raw.product === undefined || products.some((product) => product === raw.product)) &&
    (raw.size === undefined || sizeAnswer(raw.size)) &&
    (raw.copiedFrom === undefined || typeof raw.copiedFrom === "string") &&
    recordAnswer(raw.doom) &&
    wholeAnswer(raw.doom.rev)
  )
}

function listedTrash(raw: unknown): raw is ListedTrash {
  return listed(raw) && typeof raw.trashed === "string"
}

function listAnswer(raw: unknown): raw is {
  readonly account: { readonly email: string; readonly videos?: boolean }
  readonly decks: Listed[]
  readonly trash: ListedTrash[]
} {
  return (
    recordAnswer(raw) &&
    recordAnswer(raw.account) &&
    typeof raw.account.email === "string" &&
    Array.isArray(raw.decks) &&
    raw.decks.every(listed) &&
    Array.isArray(raw.trash) &&
    raw.trash.every(listedTrash)
  )
}

function deckAnswer(raw: unknown): raw is { readonly deck: DeckId } & Record<string, unknown> {
  return recordAnswer(raw) && readCapture({ deck: raw.deck }).ok
}

function starAnswer(raw: unknown): raw is { readonly deck: DeckId; readonly starred: boolean } {
  return deckAnswer(raw) && typeof raw.starred === "boolean"
}

function trashAnswer(raw: unknown): raw is { readonly deck: DeckId; readonly trashed: string } {
  return deckAnswer(raw) && typeof raw.trashed === "string"
}

function deleteAnswer(raw: unknown): raw is { readonly deleted: string[] } {
  return (
    recordAnswer(raw) && Array.isArray(raw.deleted) && raw.deleted.every((id: unknown) => readCapture({ deck: id }).ok)
  )
}

function filmFile(raw: unknown): raw is FilmFile {
  if (!recordAnswer(raw) || typeof raw.type !== "string" || typeof raw.seconds !== "number") return false
  return raw.kind === "sound" || (raw.kind === "video" && wholeAnswer(raw.width) && wholeAnswer(raw.height))
}

function filmAnswer(raw: unknown): raw is { readonly file: FilmFile } {
  return recordAnswer(raw) && filmFile(raw.file)
}

function filmBringAnswer(raw: unknown): raw is { readonly files: readonly string[] } {
  return (
    recordAnswer(raw) && Array.isArray(raw.files) && raw.files.every((each) => readStoredPicture(each) !== undefined)
  )
}

function filmUploadAnswer(
  raw: unknown,
): raw is { readonly file: FilmFile } | (Signed & { readonly headers: Readonly<Record<string, string>> }) {
  return filmAnswer(raw) || uploadAnswer(raw)
}

function photoAnswer(raw: unknown): raw is {
  readonly asset: StoredPicture
  readonly recipe: PhotoRecipe
  readonly width: number
  readonly height: number
  readonly alpha: boolean
} {
  return (
    recordAnswer(raw) &&
    readStoredPicture(raw.asset) !== undefined &&
    readPhotoRecipe(raw.recipe).ok &&
    wholeAnswer(raw.width) &&
    wholeAnswer(raw.height) &&
    typeof raw.alpha === "boolean"
  )
}

function recipeAnswer(raw: unknown): raw is { readonly original: StoredPicture; readonly recipe: PhotoRecipe } {
  return recordAnswer(raw) && readStoredPicture(raw.original) !== undefined && readPhotoRecipe(raw.recipe).ok
}

type ScreenAnswer = { readonly screen: boolean; readonly lines: number; readonly name: string | null }

function screenAnswer(raw: unknown): raw is ScreenAnswer {
  if (!recordAnswer(raw) || typeof raw.screen !== "boolean" || typeof raw.lines !== "number") return false
  return raw.name === null || typeof raw.name === "string"
}

export const deckRoutes = {
  list: { path: "/decks/list", read: readNoFields, result: decode(listAnswer) },
  star: { path: "/decks/star", read: readStar, result: decode(starAnswer) },
  trash: { path: "/decks/trash", read: readCapture, result: decode(trashAnswer) },
  restore: { path: "/decks/restore", read: readCapture, result: decode(deckAnswer) },
  delete: { path: "/decks/delete", read: readDecks, result: decode(deleteAnswer) },
  ...mediaRoutes,
  filmUpload: { path: "/decks/film/upload", read: readMediaUpload, result: decode(filmUploadAnswer) },
  filmKeep: { path: "/decks/film/keep", read: readMediaRequest, result: decode(filmAnswer) },
  filmBring: { path: "/decks/film/bring", read: readFilmBring, result: decode(filmBringAnswer) },
  photo: { path: "/decks/photo", read: readPhotoEdit, result: decode(photoAnswer) },
  photoRecipe: { path: "/decks/photo/recipe", read: readPhotoAsk, result: decode(recipeAnswer) },
  photoScreen: { path: "/decks/photo/screen", read: readPhotoAsk, result: decode(screenAnswer) },
  photoParts: { path: "/decks/photo/parts", read: readPhotoAsk, result: screenAnswers.found },
  photoSwap: { path: "/decks/photo/swap", read: readScreenSwap, result: screenAnswers.swapped },
} as const

export const deckExportRoute = {
  path: "/decks/export",
  method: "POST",
  read: readInput(
    z.strictObject({ slides: z.number().int().min(1).max(limits.slides), format: z.enum(["pdf", "pptx"]).optional() }),
    () => fieldRefusal,
  ),
} as const

export const airaRoutes = {
  turn: { path: "/aira/turn", method: "POST" },
  usage: { path: "/aira/usage", method: "POST" },
  stop: { path: "/aira/stop", method: "POST" },
} as const

export const countryHeader = "visitor-country"
export const forwardSecretHeader = "forward-secret"
export const visitorAddressHeader = "visitor-address"

export const signInRoutes = {
  email: { path: "/sign-in/email", method: "POST" },
  code: { path: "/sign-in/code", method: "POST" },
  link: { path: "/sign-in/link", method: "GET" },
} as const

export const waitlistRoutes = {
  join: { path: "/waitlist/join", method: "POST" },
  leave: { path: "/waitlist/leave", method: "POST" },
} as const

export const signOutRoutes = {
  session: { path: "/sign-out", method: "POST" },
} as const

export const accountRoutes = {
  profile: { path: "/account/profile", method: "POST" },
  name: { path: "/account/name", method: "POST" },
  format: { path: "/account/format", method: "POST" },
  delete: { path: "/account/delete", method: "POST" },
  agents: { path: "/account/agents", method: "POST" },
  revokeAgent: { path: "/account/agents/revoke", method: "POST" },
} as const

export const signInElsewherePath = "/sign-in/elsewhere"

export const frontRoute = { path: "/front", method: "GET" } as const

export const signInPaths: readonly string[] = Object.values(signInRoutes).map((route) => route.path)
export const signOutPaths: readonly string[] = Object.values(signOutRoutes).map((route) => route.path)
export const waitlistPaths: readonly string[] = Object.values(waitlistRoutes).map((route) => route.path)
export const accountPaths: readonly string[] = Object.values(accountRoutes).map((route) => route.path)
export const deckPaths: readonly string[] = [...Object.values(deckRoutes), deckExportRoute, mediaViewRoute].map(
  (route) => route.path,
)
export const oauthPaths: readonly string[] = Object.values(oauthRoutes).map((route) => route.path)
export const airaPaths: readonly string[] = [...Object.values(airaRoutes), ...Object.values(creditsRoutes)].map(
  (route) => route.path,
)
