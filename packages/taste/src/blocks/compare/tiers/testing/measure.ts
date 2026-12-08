import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"
import { balanceOf, cardsOf } from "../../../../testing/measures/card-columns.js"

function paidTiers(layers: readonly Layer[]) {
  const texts = layers.filter(isText)
  const within = (cell: string) => {
    const holder = layers.find(({ name }) => name === cell)
    return (name: (text: TextLayer) => boolean) => texts.filter((text) => text.parent === holder?.id && name(text))
  }
  return cardsOf(layers).flatMap((_, at) => {
    const card = layers.filter(({ name }) => name.startsWith("Card: "))[at]!
    const key = card.name.slice("Card: ".length)
    const [price] = within(`Price in ${key}`)(({ name }) => name === "Price")
    const [name] = within(`Head in ${key}`)(({ name: layer }) => layer === "Name")
    const features = within(`Features in ${key}`)(({ name: layer }) => layer.startsWith("Feature: "))
    if (price === undefined || name === undefined || !/[1-9]/u.test(price.chars)) return []
    return [{ price: price.fontSize, name: name.fontSize, features: features.map(({ fontSize }) => fontSize) }]
  })
}

export const tiers = {
  "tiers-card-balance": (layers: readonly Layer[]) => balanceOf(cardsOf(layers)),
  "tiers-price-emphasis": (layers: readonly Layer[]) =>
    paidTiers(layers).flatMap(({ price, features }) => features.map((size) => price / size)),
  "tiers-price-to-name": (layers: readonly Layer[]) => paidTiers(layers).map(({ price, name }) => price / name),
}
