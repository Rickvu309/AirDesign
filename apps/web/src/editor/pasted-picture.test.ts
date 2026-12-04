import { expect, it } from "vitest"
import { pastedPicture } from "./pasted-picture"

const figma =
  '<svg width="120" height="40" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">\n<rect width="120" height="40" fill="navy"/>\n</svg>\n'

function clipboard(data: Readonly<Record<string, string>>, files: readonly File[] = []) {
  return { files: files as unknown as FileList, getData: (type: string) => data[type] ?? "" }
}

const text = async (blob: Blob | undefined) => (blob === undefined ? undefined : [blob.type, await blob.text()])

it("takes a pasted file first", async () => {
  const file = new File([new Uint8Array([1])], "a.png", { type: "image/png" })
  expect(pastedPicture(clipboard({ "text/plain": figma }, [file]))).toBe(file)
})

it("takes SVG markup copied from Figma or a browser as an SVG picture", async () => {
  expect(await text(pastedPicture(clipboard({ "text/plain": figma })))).toEqual(["image/svg+xml", figma.trim()])
  const html = `<meta charset='utf-8'>${figma.trim()}`
  expect(await text(pastedPicture(clipboard({ "text/html": html })))).toEqual(["image/svg+xml", figma.trim()])
})

it("leaves ordinary text, markup that is not one SVG, and an empty clipboard alone", () => {
  expect(pastedPicture(clipboard({ "text/plain": "Quarterly revenue <svg> notes" }))).toBeUndefined()
  expect(pastedPicture(clipboard({ "text/html": `<p>Logo</p>${figma}` }))).toBeUndefined()
  expect(pastedPicture(clipboard({}))).toBeUndefined()
  expect(pastedPicture(null)).toBeUndefined()
})
