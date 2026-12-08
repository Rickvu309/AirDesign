import { service } from "./briefs.mjs"

const layer = (parent, text, textStyle, x, y, w, h, color) =>
  `insert(${JSON.stringify({
    parent,
    kind: "text",
    text,
    textStyle,
    box: { x, y, w, h },
    ...(color === undefined ? {} : { color }),
  })})`

export async function seedDeck(call, deck, fold, doom, brief) {
  const first = doom.slidesOf(fold)[0].id
  const existing = doom.childrenOf(fold, first).map(({ id }) => id)
  if (existing.length > 0) await call({ deck, script: `remove({ targets: ${JSON.stringify(existing)} })` })
  if (brief.fixture) {
    for (const [index, { title, label, value, footer }] of service.slides.entries()) {
      const slide = index === 0 ? first : (await call({ deck, script: 'insert({ kind: "slide" })' })).result
      await call({
        deck,
        script: [
          layer(slide, title, "title", 120, 110, 1670, 150),
          layer(slide, label, "body", 124, 420, 1250, 90),
          layer(slide, value, "title", 120, 550, 1250, 140, "accent1"),
          ...(footer ? [layer(slide, footer, "caption", 124, 945, 850, 55)] : []),
          layer(slide, String(index + 1).padStart(2, "0"), "caption", 1690, 945, 100, 55),
        ].join("\n"),
      })
    }
    return
  }
  if (!brief.long) {
    await call({ deck, script: layer(first, "Renewal forecast", "title", 120, 100, 1500, 120) })
  }
}
