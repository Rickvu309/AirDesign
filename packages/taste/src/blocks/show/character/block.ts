import { type Property, choice, columnFrame, drawBlock, keyed, list, number, originBox } from "../../../tree/index.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  type CharacterSpec,
  type Fields,
  bodyNames,
  buildNames,
  characterCast,
  characterAliases,
  characterCap,
  characterNear,
  characterCaps,
  characterLayers,
  drawCharacter,
  expressionNames,
  eyeStyles,
  faceNames,
  fxNames,
  hairInks,
  hairStyles,
  headwearNames,
  handShapes,
  heldNames,
  markNames,
  outfitNames,
  poseJoints,
  poseNames,
  poseRefusal,
  shots,
  isScript,
  scriptNames,
  thingNames,
  touches,
} from "../../../families/manga/index.js"

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const inRange = (value: unknown, most: number) =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= most
const named = (value: unknown, names: readonly string[]) => typeof value === "string" && names.includes(value)

const lookNames = {
  build: buildNames,
  hair: hairStyles,
  eyes: eyeStyles,
  outfit: outfitNames,
  hairInk: hairInks,
  face: faceNames,
  headwear: headwearNames,
  body: bodyNames,
} as const
const { look: lookDefault, fresh: castLook } = characterCast
const lookAliases = { outfit: characterAliases.outfit, hair: characterAliases.hair }
const castName = (value: unknown): value is string =>
  typeof value === "string" && /^[\p{L}\p{N}][\p{L}\p{N} '.-]{0,39}$/u.test(value)
const unnamed = ({ name: _name, ...rest }: Fields) => rest
const withName = (value: Fields, read: unknown) =>
  value.name === undefined ? read : { name: value.name, ...(read as Fields) }

function castable(inner: Property<Readonly<Record<string, string>>>, type: string): Property<string | Fields> {
  const near = characterNear.look(lookNames)
  return {
    type,
    default: inner.default,
    accepts: (value): value is string | Fields =>
      castName(value) ||
      (isObject(value) && (value.name === undefined || castName(value.name)) && inner.accepts(unnamed(value))),
    read: (value) => (isObject(value) ? withName(value, inner.read?.(unnamed(value)) ?? unnamed(value)) : value),
    fault: (value) => (isObject(value) ? inner.fault?.(unnamed(value)) : undefined),
    near: (value, field) => {
      if (!isObject(value)) return undefined
      const found = near(unnamed(value), field)
      return found === undefined ? undefined : { ...found, value: withName(value, found.value) }
    },
    cast: characterCast,
  }
}

const lookKeys = Object.entries(lookNames)
  .map(([key, each]) => `${key}?: ${each.join(" | ")}`)
  .join(", ")
const look = castable(
  keyed(lookNames, lookDefault, lookAliases),
  `a cast name such as "Mai", or { name?, ${lookKeys} }`,
)
const drawn = (value: string | Fields): Fields => (typeof value === "string" ? castLook(value) : unnamed(value))

const isJoints = (value: unknown) =>
  isObject(value) &&
  Object.keys(value).length <= characterCaps.joints &&
  Object.entries(value).every(
    ([key, each]) =>
      named(key, poseJoints) &&
      Array.isArray(each) &&
      each.length === characterCaps.axes &&
      each.every((angle) => inRange(angle, characterCaps.angle)),
  )
const isHands = (value: unknown) =>
  isObject(value) &&
  Object.entries(value).every(([key, each]) => (key === "left" || key === "right") && named(each, handShapes))
const pose: Property<string | Fields> = {
  type: `${poseNames.join(" | ")}, or { name?, joints?: { joint: [forward, twist, out] degrees }, hands?: { left?, right?: ${handShapes.join(" | ")} } } with joints ${poseJoints.join(", ")}`,
  default: "stand",
  accepts: (value): value is string | Fields =>
    named(value, poseNames) ||
    (isObject(value) &&
      Object.keys(value).every((key) => key === "name" || key === "joints" || key === "hands") &&
      (value.name === undefined || named(value.name, poseNames)) &&
      (value.joints === undefined || isJoints(value.joints)) &&
      (value.hands === undefined || isHands(value.hands))),
  read: (value) => {
    const canonical = (each: unknown) =>
      typeof each === "string" && Object.hasOwn(characterAliases.pose, each)
        ? characterAliases.pose[each as keyof typeof characterAliases.pose]
        : each
    return isObject(value) && value.name !== undefined ? { ...value, name: canonical(value.name) } : canonical(value)
  },
}

const hands = ["left", "right"] as const
const handNames = Object.fromEntries(hands.map((side) => [side, heldNames]))
const holding = {
  ...keyed(
    handNames,
    {},
    Object.fromEntries(hands.map((side) => [side, characterAliases.held])),
    `{ left?, right?: ${heldNames.join(" | ")} }: a prop held in that hand`,
  ),
  near: characterNear.held(handNames),
}

const things = ["auto", ...thingNames, "none"] as const
const acting: Property<(typeof things)[number]> = {
  ...choice(things, "auto"),
  type: `${things.join(" | ")}: what the pose acts with, drawn under or in the hands. auto, or a thing the pose cannot use, takes the pose's own; none leaves it out`,
  near: characterNear.thing(things),
}
const partner = castable(
  keyed(lookNames, {}, lookAliases),
  `a cast name, or { name?, ${lookKeys} }: the second person's look in hug, holdHands, piggyback and a sword fight`,
)

const touchNames = ["none", ...touches] as const
const touch: Property<(typeof touchNames)[number]> = {
  ...choice(touchNames, "none"),
  type: `${touchNames.join(" | ")}: the right palm rests on the person's own cheek, shoulder or hand, or on a partner's, who is drawn beside them`,
}

const view: Property<Readonly<Record<string, number>>> = {
  type: "{ turn: -360 to 360, tilt: -60 to 60, lean: -45 to 45 } in degrees, each optional",
  default: { turn: 0, tilt: 0, lean: 0 },
  accepts: (value): value is Readonly<Record<string, number>> =>
    isObject(value) &&
    Object.entries(value).every(
      ([key, each]) =>
        (key === "turn" && inRange(each, characterCaps.turn)) ||
        (key === "tilt" && inRange(each, characterCaps.tilt)) ||
        (key === "lean" && inRange(each, characterCaps.lean)),
    ),
}

const gaze: Property<readonly number[]> = {
  type: "[x, y], each -1 to 1: where the eyes look, [0, 0] straight ahead",
  default: [0, 0],
  accepts: (value): value is readonly number[] =>
    Array.isArray(value) && value.length === 2 && value.every((each) => inRange(each, characterCaps.gaze)),
}

const guidance = [
  'Draw a manga person in one line: insert({ kind: "block", block: "character", parent: panel, box, look: { build, hair, eyes, face, outfit, hairInk }, pose: "walk", view: { turn: 35, tilt: -10 }, shot: "full", expression: "smile" }). Every prop has a default, so the block alone draws a standing teen.',
  'Cast each person once: look: { name: "Mai", hair: "braid", outfit: "dress" } names her look, and look: "Mai" (or partner: "Mai") in any later panel draws the same person. Changing Mai\'s look in one panel redraws her in every panel. A name with no look yet gets hair and a face unlike the rest of the cast, and the answer says which face and when two cast members draw alike. outfit "school" is the girls\' uniform with a bow and a pleated skirt; dress a schoolboy in "schoolboy" (white shirt, belt and trousers) or "gakuran" (dark stand-collar jacket). Change pose, view, shot, expression and gaze per panel. turn 0 faces the reader, 90 shows the profile, 180 the back; tilt above 0 looks down on the person. shot crops to face, bust, waist, knees or full.',
  'Redraw in place with update({ target, props: { expression: "angry", pose: "point" } }). A pose is a name or { name, joints: { rightShoulder: [80, 0, 20] } } in degrees, forward, twist and out, replacing that joint of the named pose. Name a hand per side with hands: { right: "fist" }. marks adds blush, sweat or anger to the face.',
  "Set flow to sweep the hair tips in degrees from vertical. Negative angles sweep left and positive angles sweep right.",
  'Put a prop in a hand with holding: { right: "katana", left: "katana-sheath" }. The hand closes around the prop\'s grip at every pose and turn. A sword, a furled umbrella, chopsticks or a pen follows the fist; a cup, a bag or an open umbrella stays upright. An open umbrella lifts a hanging arm to hold it overhead and leans its shaft clear of the face. A left hand shaped "grip", as in swordReady, cut and slash, closes on the same hilt below the right hand. cut raises the blade overhead and slash follows through after the swing; both draw a katana, or a sword with with: "sword".',
  'A pilot wears outfit: "flightSuit" with headwear: "helmet". A look, holding or with value the block lacks draws the nearest one it has, and the answer names the swap and the choices, so fix it with update instead of sending the page again.',
  'body: "male" broadens the shoulders and "female" narrows the waist and widens the hips on any build; leave it out for the plain shape. build: "elderly" is shorter and stooped, with age lines on the face, and wears outfit: "home" (a loose buttoned blouse and trousers) unless you name another; give it hairInk: "tone" or "white" for grey hair.',
  'One pose acts with a thing or a second person at every turn: ride draws a bicycle under the rider (with: "scooter" or "motorbike"), push walks one, fallOff throws it down, sitOn draws a chair (with: "bench" or "step"), carry holds a box, shoulderBag, piggyback carries a child, hug and holdHands draw a partner (partner: { build, hair, outfit }). clash, parry and lunge with: "katana" or "sword" draw a partner in a sword fight, the two blades crossing at one point; turn 90 shows both in profile. lunge alone draws one person. bowDeep, bowFolded, confess, confessLetter, kneel and reachOut need nothing. with: "none" leaves the thing out when the panel already draws it; a thing the pose cannot use draws the pose\'s own.',
  'touch lays the right hand open on a cheek, a shoulder or a hand: "cheek", "shoulder" and "hand" touch the person, "partnerCheek", "partnerShoulder" and "partnerHand" draw a partner (partner: { build, hair, outfit }) beside them, turned toward them. It frees the right hand of any prop; turn -35 shows both faces. A cup, a phone, a book or a pen lifts a hanging hand to the chest, and each prop gets its own grip: fingers around a cup, a pinch for a pen.',
  'shot: "hands" is a close-up of the hands and what they hold, or of the touch. Two hands on one umbrella: pose: "holdBoth", holding: { right: "umbrella-open", left: "umbrella-open" } draws one umbrella with both hands on its shaft. shot: "eyes" or "mouth" is an extreme crop of that feature.',
  'light: "fire", "rain", "gate", "shadow", "dusk" or "day" paints this figure in that scene: a flat base for skin, hair, eyes and each garment, a hard shadow along the unlit cheek, brow, nose, neck and cloth, a thin rim in the script rim, and spot blacks as black, so the figure sits in the same light as the backdrop. A white shirt stays lighter than skin. Black hair keeps a few sharp marks. A number, the default, stays ink and is the light direction, 0 from the right and 90 from above. fx draws streak, swoosh, slash, bolt, debris, burst, flash or eyes in that script.',
].join("\n\n")

export const character = defineBlock({
  name: "character",
  evidence: ["A clip or a sequence of scenes"],
  layout: "plot",
  purpose: "Draw a manga person in clean ink with a build, hair, outfit, pose, view and expression.",
  guidance,
  minimum: ({ shot }) =>
    shot === "hands" || shot === "face" || shot === "bust" || shot === "eyes" || shot === "mouth"
      ? { w: "{sizing.character.minimum.closeW}", h: "{sizing.character.minimum.closeH}" }
      : { w: "{sizing.character.minimum.w}", h: "{sizing.character.minimum.h}" },
  props: {
    look,
    pose,
    view,
    shot: choice(shots, "full"),
    expression: choice(expressionNames, "neutral", characterAliases.expression),
    gaze,
    holding,
    with: acting,
    partner,
    touch,
    marks: list(choice(markNames, "blush"), [], characterCaps.marks),
    flow: number(0, "hair flow in degrees from -90 to 90", (value) => inRange(value, characterCaps.flow)),
    light: {
      type: `a direction in degrees, 0 from the right and 90 from above, or a colour script: ${scriptNames.join(", ")}. A name paints the shadow and the rim from that script`,
      default: 45,
      accepts: (value): value is number | (typeof scriptNames)[number] =>
        (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= characterCaps.turn) ||
        isScript(value),
    } satisfies Property<number | (typeof scriptNames)[number]>,
    fx: list(choice(fxNames, "streak"), [], fxNames.length),
  },
  variants: [],
  fitWidth: true,
  growsToMinimum: true,
  fitHeight: true,
  build: (props, kit, _form, width, height) => {
    const w = width ?? kit.number("{layout.region.body.w}")
    const h = height ?? kit.number("{layout.region.body.h}")
    const posed: Fields = typeof props.pose === "string" ? { name: props.pose } : props.pose
    const own = drawn(props.look)
    const named = isScript(props.light) ? props.light : undefined
    const spec: CharacterSpec = {
      look: {
        ...lookDefault,
        outfit: own.build === "elderly" ? "home" : lookDefault.outfit,
        ...own,
      } as CharacterSpec["look"],
      pose: {
        name: (posed.name ?? "stand") as CharacterSpec["pose"]["name"],
        joints: (posed.joints ?? {}) as CharacterSpec["pose"]["joints"],
        hands: (posed.hands ?? {}) as NonNullable<CharacterSpec["pose"]["hands"]>,
      },
      view: { turn: 0, tilt: 0, lean: 0, ...props.view },
      shot: props.shot,
      expression: props.expression,
      gaze: [props.gaze[0] ?? 0, props.gaze[1] ?? 0],
      marks: props.marks,
      flow: props.flow,
      light: typeof props.light === "number" ? props.light : characterCaps.scriptLight,
      ...(named === undefined ? {} : { script: named, fx: props.fx }),
      holding: props.holding as NonNullable<CharacterSpec["holding"]>,
      ...(props.with === "auto" ? {} : { with: props.with }),
      partner: drawn(props.partner) as NonNullable<CharacterSpec["partner"]>,
      ...(props.touch === "none" ? {} : { touch: props.touch }),
    }
    const refusal = poseRefusal(spec.pose.joints)
    if (refusal !== undefined) throw new BlockPropertyError("pose", `character: ${refusal}`)
    const layers = characterLayers(drawCharacter(spec, { w, h }), w, h)
    const most = characterCap(spec) + (spec.script === undefined ? 0 : characterCaps.colourLayers)
    if (layers.length > most)
      throw new BlockPropertyError(
        "look",
        `character: this character draws ${String(layers.length)} layers and a character holds ${String(most)}`,
      )
    const drawing = columnFrame(
      "Character",
      { box: originBox(w, h), sizing: { w: "fixed", h: "fixed" }, clip: true },
      layers,
    )
    return columnFrame("Character block", { box: originBox(w, h), sizing: { w: "fixed", h: "fixed" } }, [
      drawBlock(drawing),
    ])
  },
})
