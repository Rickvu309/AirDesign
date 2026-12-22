const imageAddressLength = 2048

const imageAddressPattern = "^https://\\S+$"

const imageAddress = new RegExp(imageAddressPattern)

const dataImageHeader = /^data:[^,]{0,200},/

export function webImage(text: string): boolean {
  return text.length <= imageAddressLength && imageAddress.test(text)
}

export function dataImage(text: string): boolean {
  return dataImageHeader.test(text)
}

export const imageUploadPath = "/decks/images/upload"

export function imageUploadUrl(origin: string, token: string): string {
  return `${origin}${imageUploadPath}?token=${encodeURIComponent(token)}`
}
