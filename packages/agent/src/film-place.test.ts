import { expect, it } from "vitest"

import { photosIn } from "./film-photos.js"
import { brandHex as paint } from "./testing/deck-values-art.js"
import { openFilm } from "./testing/open-film.js"
import { type PhotoStandIn, photoStandIn } from "./testing/photo-stand-in.js"

const [thing, street] = ['"brand:stripe.com"', '"brand:figma.com"']
const photos = `const product = insert({ kind: "photo", name: "Flask", image: ${thing}, cutOut: true })
const street = insert({ kind: "photo", name: "Street", image: ${street}, cutOut: false })
`
const standing = (more: string) =>
  `const shot = insert({ kind: "shot", photo: product, set: { name: "place", props: { in: street, height: 0.2${more} } } })\n`
const tall = async () => ({
  rgba: Uint8Array.from({ length: 40 * 40 * 4 }, (_, at) =>
    at % 4 < 3 ? 90 : Math.floor(at / 4) % 40 >= 10 && Math.floor(at / 4) % 40 < 20 ? 255 : 0,
  ),
  width: 40,
  height: 40,
})

async function opened(found: Readonly<Record<string, string>> = {}) {
  const standIn = photoStandIn()
  const photo: PhotoStandIn = {
    ...standIn,
    place: async (...asked) => {
      const placed = await standIn.place(...asked)
      return placed.ok && placed.works ? { ...placed, props: { ...placed.props, ...found } } : placed
    },
  }
  const film = await openFilm({ photo, traceImage: tall })
  const materials = () => [...photosIn(film.fold()).keys()]
  return { ...film, places: photo.places, materials }
}

it("reads the photo of the place once, and stands the product there with the size and views it found", async () => {
  const { landed, places, materials } = await opened()
  const { result } = await landed(`${photos}${standing("")}get({ target: shot })`)
  expect(places).toEqual([
    { wide: 0.05, tall: 0.2, deep: expect.any(Number), size: "monument", move: "still", ratio: 1.778 },
  ])
  expect(result.set).toMatchObject({
    name: "place",
    props: { size: "monument", height: 0.2, camera: "still", tall: 8, spot: "0 -1.5 -12", view1: expect.any(String) },
  })
  const known = (await landed("get().photos")).result as readonly { id: string; name: string }[]
  expect(known).toHaveLength(2)
  expect(result.actors.map(({ photo }: { photo: string }) => photo)).toEqual(known.map(({ id }) => id))
  expect(result.set.props.in).toBe(known[1]!.id)
  expect(materials()).toHaveLength(3)
})

it("keeps what it read while the event changes, and reads again for another camera", async () => {
  const { landed, places, materials } = await opened()
  const shot = (await landed(`${photos}${standing("")}shot`)).result as string
  const update = async (props: string) =>
    (
      await landed(
        `update({ target: "${shot}", set: { name: "place", props: ${props} } }); get({ target: "${shot}" }).set.props`,
      )
    ).result
  expect(await update("{ lands: 2 }")).toMatchObject({ lands: 2, tall: 8 })
  await landed(`update({ target: "${shot}", words: "FLASK" })`)
  expect(places).toHaveLength(1)
  expect(await update('{ camera: "found" }')).toMatchObject({ lands: 2, camera: "found", view2: expect.any(String) })
  expect(places).toHaveLength(2)
  expect(materials()).toHaveLength(3)
  expect(await update('{ camera: "still" }')).not.toHaveProperty("view2")
  expect(await update("{ lands: null }")).not.toHaveProperty("lands")
})

it("says why a photo cannot carry the product, what would work, and adds no shot", async () => {
  const { run, landed, materials } = await opened()
  const refused = await run(`${photos}${standing(', size: "true"')}`)
  expect(refused).toMatchObject({ ok: false, field: "set.props.in" })
  expect(refused.note).toMatch(/lost in this place.*size: "monument"/)
  expect((await landed("get().photos")).result).toEqual([])
  expect(materials()).toEqual([])
})

it.each([
  ["set.props.height", `insert({ kind: "shot", photo: product, set: { name: "place", props: { in: street } } })`],
  ["set.props.in", `insert({ kind: "shot", photo: product, set: { name: "place", props: { height: 1 } } })`],
  [
    "set.props.in",
    `insert({ kind: "shot", photo: product, set: { name: "place", props: { in: product, height: 1 } } })`,
  ],
  ["set.props.size", standing(', size: "huge"')],
  ["set.props.camera", standing(', camera: "orbit"')],
])("asks for %s when it is missing or wrong", async (field, script) => {
  const { run, places } = await opened()
  expect(await run(photos + script)).toMatchObject({ ok: false, field })
  expect(places).toEqual([])
})

it("reads the place again for another product, and for the same one cut or shaped anew", async () => {
  const { landed, places } = await opened()
  const shot = (await landed(`${photos}${standing("")}shot`)).result as string
  await landed(
    `const other = insert({ kind: "photo", name: "Kite", image: "brand:acme.example", cutOut: true })
     update({ target: "${shot}", actors: [{ photo: other }] })`,
  )
  expect(places).toHaveLength(2)
  await landed(`update({ target: get().photos.find(({ name }) => name === "Kite").id, thick: 0.9 })`)
  expect(places).toHaveLength(3)
  expect(places[2]!.deep).toBeGreaterThan(places[1]!.deep)
  await landed(`update({ target: get().photos.find(({ name }) => name === "Flask").id, thick: 0.9 })`)
  expect(places).toHaveLength(3)
  await landed(`update({ target: "${shot}", actors: [{ clone: { paint: "${paint}" } }] })
    insert({ kind: "photo", name: "Kite", image: "brand:acme.example", cutOut: true, thick: 0.2 })`)
  expect(places).toHaveLength(4)
  expect(places[3]!.deep).toBeLessThan(places[2]!.deep)
})

it.each(["[{}, null]", "[{}, { photo: product }]", "[null]"])(
  "keeps the product and the place together when actors are %s",
  async (actors) => {
    const { landed, run, materials } = await opened()
    await landed(`${photos}${standing("")}`)
    const refused = await run(
      `const [{ id: product }] = get().photos; update({ target: get().shots[0].id, actors: ${actors} })`,
    )
    expect(refused).toMatchObject({ ok: false, field: "actors", note: expect.stringContaining("set.props.in") })
    expect(materials()).toHaveLength(3)
  },
)

it("takes the place along when the shot leaves it, and brings no crowd into it", async () => {
  const { landed, materials } = await opened()
  const { result } = await landed(`${photos}
    const shot = insert({ kind: "shot", photo: product, actors: [{ clone: "ring" }, { photo: street }, { x: 1 }] })
    update({ target: shot, set: { name: "place", props: { in: street, height: 0.2 } } })
    const standing = get({ target: shot }).actors
    update({ target: shot, set: null })
    ;({ standing, after: get({ target: shot }).actors, product })`)
  expect(result.standing).toHaveLength(2)
  expect(result.standing[0].clone).toMatchObject({ how: "one", n: 1 })
  expect(result.after.map(({ photo }: { photo: string }) => photo)).toEqual([result.product])
  expect(materials()).toHaveLength(2)
})

it("stands in the same place after a paste into a film without the photo of the place", async () => {
  const { landed, places, forget } = await opened()
  const { result } = await landed(`${photos}${standing("")};({ shot, street })`)
  forget(result.street)
  const known = (await landed("get().photos")).result as readonly { name: string }[]
  expect(known.map(({ name }) => name)).toEqual(["Flask"])
  await landed(`update({ target: "${result.shot}", words: "FLASK" })`)
  await landed(`update({ target: "${result.shot}", set: { name: "place", props: { camera: "closer" } } })`)
  expect(places.map(({ move }) => move)).toEqual(["still", "closer"])
})

it("asks where the sun is when the photo does not tell, and passes the answer on", async () => {
  const { landed, run, places } = await opened({ light: "unsure" })
  const first = await landed(`${photos}${standing("")}shot`)
  expect(first.problems).toMatchObject([{ code: "shot-sun", note: expect.stringContaining("behind-left low") }])
  const told = async (light: string) =>
    run(`update({ target: "${first.result}", set: { name: "place", props: { light: "${light}" } } })`)
  expect(await told("behind-left low")).toMatchObject({ ok: true, problems: [] })
  expect(await told("right")).toMatchObject({ ok: true, problems: [] })
  expect(await told("soft")).toMatchObject({ ok: true, problems: [] })
  expect(places.map(({ sun }) => sun)).toEqual([undefined, [-135, 15], [90, 35], "soft"])
  await told("behind-left low")
  await landed(
    `const { in: place } = get({ target: "${first.result}" }).set.props
     update({ target: "${first.result}", set: { name: "place", props: { in: place, camera: "closer" } } })`,
  )
  expect(places.at(-1)).toMatchObject({ move: "closer", sun: [-135, 15] })
  expect(await told("above")).toMatchObject({ ok: false, field: "set.props.light" })
})

it("warns when people stand near the product", async () => {
  const { landed } = await opened({ people: "near" })
  const { problems } = await landed(`${photos}${standing("")}`)
  expect(problems).toMatchObject([{ code: "shot-people" }])
})
