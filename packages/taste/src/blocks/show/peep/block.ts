import { choice } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { drawPeep, peepChoices, type PeepLook } from "../../../families/peeps/index.js"

const choices = peepChoices()
const skins = ["light", "warm", "tan", "brown", "deep"] as const
const hairInks = ["black", "brown", "blonde", "auburn", "gray"] as const
const outfits = ["coral", "teal", "navy", "gold"] as const
const inks = ["soft", "black"] as const
const lights = ["none", "fire", "rain", "gate", "shadow", "dusk", "day"] as const
const flips = ["no", "yes"] as const

const guidance = [
  "A peep is a hand-drawn flat person. With no options it stands on two legs, with short hair and a smile.",
  'pose is "bust", "standing" or "sitting", or a named pose. face, hair, beard and accessory take a part name. beard and accessory take "none".',
  'skin, hairInk, clothes and ink are named colours. light names a colour script and recolours the clothes. flip "yes" mirrors the person.',
  "The person fits the box it is given, at any aspect. Standing and sitting poses sit on the bottom centre. A bust stays centred.",
  "Several peeps on one slide, inserted without a pose, hair or face, each take a different pose, hair, face and clothes. The answer names what each one got. A pose, hair, face or colour you set stays.",
  "Manga stays the ink character and the speech balloons.",
].join("\n\n")

export const peep = defineBlock({
  name: "peep",
  evidence: ["Names, photos and roles", "A clip or a sequence of scenes"],
  layout: "sequence",
  purpose: "Draw a hand-drawn flat person for a slide or a comic, with a pose, a face, hair and clothes.",
  guidance,
  minimum: { w: "{sizing.peep.minimum.w}", h: "{sizing.peep.minimum.h}" },
  props: {
    pose: choice(choices.pose, choices.defaults.pose, choices.alias.pose),
    face: choice(choices.face, choices.defaults.face, choices.alias.face),
    hair: choice(choices.hair, choices.defaults.hair, choices.alias.hair),
    beard: choice(["none", ...choices.beard], choices.defaults.beard, choices.alias.beard),
    accessory: choice(["none", ...choices.accessory], choices.defaults.accessory, choices.alias.accessory),
    skin: choice(skins, "warm"),
    hairInk: choice(hairInks, "brown"),
    clothes: choice(outfits, "coral"),
    ink: choice(inks, "soft"),
    light: choice(lights, "none"),
    flip: choice(flips, "no"),
  },
  variants: [],
  fitWidth: true,
  fitHeight: true,
  build: (props, kit, _form, width, height) => {
    const w = width ?? kit.number("{layout.region.body.w}")
    const h = height ?? kit.number("{layout.region.body.h}")
    const look: PeepLook = {
      pose: props.pose,
      face: props.face,
      hair: props.hair,
      beard: props.beard,
      accessory: props.accessory,
      skin: props.skin,
      hairInk: props.hairInk,
      clothes: props.clothes,
      ink: props.ink,
      light: props.light,
      flip: props.flip,
    }
    return drawPeep(look, w, h)
  },
})
