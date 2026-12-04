import path from "node:path"

const exported = (name, extension) => path.join(process.cwd(), "tests/browser", `exported-${name}.${extension}`)

export const sampleDeckPdf = exported("sample-deck", "pdf")
export const sampleDeckLines = exported("sample-deck", "json")
export const pathParityPdf = exported("path-parity", "pdf")
export const pathParityCanvas = exported("path-parity", "png")
export const logoPdf = exported("logos", "pdf")
export const logoBoxes = exported("logos", "json")
export const foundLogoPdf = exported("found-logos", "pdf")
export const foundLogoBoxes = exported("found-logos", "json")
export const tintStyles = ["consulting", "midnight"]
export const tintPdf = (style) => exported(`tint-${style}`, "pdf")
export const tintSlide = (style) => exported(`tint-${style}`, "json")
export const iconPdf = (style) => exported(`tech-icons-${style}`, "pdf")
export const iconPages = exported("tech-icons", "json")
