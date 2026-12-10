const shape =
  /^(\()?([-−+])?([$€£¥])?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?:\s*(%|x|[kmb]n?|pts?|pp)(?:\s+([a-z]{1,4})\.?)?|\s+([a-z]{1,4})\.?|\s*)(\))?$/i
const year = /^(?:19|20)\d{2}$/
const blank = /^(?:[-\u2013\u2014]|n\/?a)?$/i
const total = /^(?:grand\s+)?total\b/iu

function numberValue(text: string): { readonly worded: boolean } | undefined {
  const found = shape.exec(text.trim())
  if (found === null) return undefined
  const [, open, , , , , , wordAfterUnit, word, close] = found
  if ((open === undefined) !== (close === undefined)) return undefined
  return { worded: (wordAfterUnit ?? word) !== undefined }
}

const isDataValue = (text: string): boolean => numberValue(text)?.worded === false && !year.test(text.trim())

const isBlankValue = (text: string): boolean => blank.test(text.trim())

export function numberColumn(body: readonly string[]): boolean {
  return body.some(isDataValue) && body.every((cell) => isBlankValue(cell) || numberValue(cell) !== undefined)
}

export const isTotal = (label: string): boolean => total.test(label.trim())

export const isTextColumn = (body: readonly string[]): boolean =>
  body.some((cell) => cell.trim().split(/\s+/u).length > 2)
