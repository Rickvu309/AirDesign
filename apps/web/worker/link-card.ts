import { guestCardPath, guestCardPicturePath, guestRoutes } from "@airdesign/catalog"

const sharedPage = /^\/s\/([^/]+)$/
const reader =
  /bot\b|externalhit|facebot|whatsapp|slack-imgproxy|skypeuripreview|microsoftpreview|embedly|iframely|viber|zalo|mattermost|google-pagerenderer/i
const cardTags =
  /<meta\s+(?:property="og:(?:title|description)|name="(?:twitter:(?:title|description)|description))[^>]*>/g
const pictureTags = /<meta\s+(?:property="og:image|name="twitter:image)[^>]*>/g
const patience = 1_200

const marks: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }
const safe = (text: string) => text.replace(/[&<>"]/g, (mark) => marks[mark]!)

export function sharedDeckIn(request: Request): string | undefined {
  if (request.method !== "GET" || !reader.test(request.headers.get("user-agent") ?? "")) return undefined
  return sharedPage.exec(new URL(request.url).pathname)?.[1]
}

export async function cardOf(deck: string, apiOrigin: string) {
  try {
    const answer = await fetch(new URL(guestCardPath(deck), apiOrigin), { signal: AbortSignal.timeout(patience) })
    if (!answer.ok) return undefined
    const card = guestRoutes.card.result(await answer.json())
    return card.ok ? card : undefined
  } catch {
    return undefined
  }
}

type Card = NonNullable<Awaited<ReturnType<typeof cardOf>>>

export function withCard(page: string, { name, rev, picture }: Card, url: URL): string {
  const deck = sharedPage.exec(url.pathname)![1]!
  const title = safe(name)
  const image = safe(new URL(guestCardPicturePath(deck, rev), url.origin).href)
  const tags = [
    `<meta property="og:title" content="${title}" />`,
    `<meta name="twitter:title" content="${title}" />`,
    ...(picture === null
      ? []
      : [
          `<meta property="og:image" content="${image}" />`,
          `<meta property="og:image:type" content="image/jpeg" />`,
          `<meta property="og:image:width" content="${String(picture.width)}" />`,
          `<meta property="og:image:height" content="${String(picture.height)}" />`,
          `<meta property="og:image:alt" content="${title}" />`,
          `<meta name="twitter:image" content="${image}" />`,
        ]),
  ].join("\n    ")
  const bare = page.replace(cardTags, "")
  const cleared = picture === null ? bare : bare.replace(pictureTags, "")
  return cleared
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace("</head>", () => `${tags}\n  </head>`)
}
