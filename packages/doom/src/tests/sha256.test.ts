import { expect, it } from "vitest"
import { sha256 } from "../model/index.js"

const digests = [
  [0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
  [1, "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d"],
  [55, "27d3069ecafb8507f92fa750312a99afe0908525e67b2abe8942b51659945b1b"],
  [56, "3428ab653c0a1ac104ee80fd3bed55135da5556ca4c26da9c781ae56364a6969"],
  [63, "b5ec25bd1c4b7c94c9ea9d235272e43f644f561d7c8c7e58ec5fa9aefe95ef07"],
  [64, "a08f82c23e6c13629d8e33d0d2a13005fb104363eb793b5e8842044951d27764"],
  [65, "c0a0263ae1ab4e9dda9cd2ed6c44b23ee6ff75c90c640185f462fad7f24fcd6f"],
  [119, "b4639d08cdba917a7875088b4e05633a7812e14282482de937915c9799b17250"],
  [120, "e4fce14f6aa99657bdffe9f1da59ce85f0398479e9af7e9de6ccf53e174447ab"],
  [487331, "26a0c8adde2a6c06bf9e1c1025992b16928245ff52d80a420cd8fea8220e0e3c"],
] as const

it.each(digests)("names %i bytes by their SHA-256", (length, digest) => {
  expect(sha256(Uint8Array.from({ length }, (_, at) => (at * 31 + (at >> 7)) & 255))).toBe(digest)
})
