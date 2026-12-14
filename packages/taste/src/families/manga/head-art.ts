import art from "./face.json" with { type: "json" }
import { type Paint, type Stroke, inkLine } from "./ink.js"

const { pens } = art
export const fill = (name: string, d: string, paint: Paint = "ink"): Stroke => ({ name, d, fill: paint })
export const line = (name: string, d: string, width = pens.detail, paint?: Paint): Stroke => ({
  ...inkLine(name, d, width),
  ...(paint ? { fill: paint } : {}),
})
const lip = fill("Lower lip", "M-.12 .14Q-.05 .21 .11 .15Z", "tone")
const teeth = (d: string) => fill("Teeth", d, "paper")
const tongue = (d: string) => fill("Tongue", d, "tone")
const mouth = (d: string) => [fill("Mouth", d, "ink"), line("Lip", d, pens.lip)]
const seam = (d: string, width = pens.lip) => line("Lip", d, width)
export const mouths = {
  neutral: [seam("M-.27 .02Q-.13 -.03 .05 0M.12 0L.24 .02"), lip],
  smile: [seam("M-.39 -.06Q-.1 .16 .32 -.03L.38 -.08"), lip],
  grin: [
    ...mouth("M-.55 -.14Q-.12 -.01 .54 -.17Q.25 .19 -.01 .22Q-.34 .2 -.55 -.14Z"),
    teeth("M-.45 -.09Q0 .02 .45 -.1Q.01 .4 -.45 -.09Z"),
    seam("M-.39 0L-.22 .04M.31 .01L.41 -.03", pens.soft),
  ],
  laugh: [
    ...mouth("M-.56 -.21Q-.03 -.13 .56 -.22Q.34 .45 .01 .47Q-.34 .46 -.56 -.21Z"),
    teeth("M-.51 -.18Q-.03 -.1 .51 -.19L.41 -.04Q0 .04 -.42 -.03Z"),
    tongue("M-.33 .2Q-.06 .05 .31 .22Q.01 .66 -.33 .2Z"),
  ],
  sad: [seam("M-.26 .08Q-.16 -.04 .1 -.02L.25 .04"), lip],
  cry: [
    ...mouth("M-.42 .15Q-.25 -.23 -.1 -.13Q0 -.09 .1 -.15Q.27 -.22 .45 .18Q.24 .13 .08 .23Q-.02 .3 -.2 .21Z"),
    teeth("M-.31 .03Q-.2 -.16 -.11 -.1Q0 -.05 .12 -.12Q.21 -.15 .33 .04Q.07 -.02 -.31 .03Z"),
    tongue("M-.23 .16Q0 .07 .23 .15Q.02 .31 -.23 .16Z"),
  ],
  angry: [
    line("Clenched teeth", "M-.47 .12Q-.39 -.11 -.02 -.09Q.39 -.14 .48 .1L.37 .11Q.04 .04 -.36 .14Z", pens.lip),
    seam("M-.42 .04L-.18 .01M.22 0L.41 .03", pens.detail),
  ],
  furious: [
    ...mouth("M-.59 .28Q-.53 -.13 -.31 -.19Q0 -.26 .32 -.19Q.53 -.12 .58 .29L.43 .35Q0 .52 -.46 .35Z"),
    teeth("M-.47 .01Q-.39 -.19 -.23 -.17Q.29 -.25 .4 -.1L.46 0Q.1 -.06 -.47 .01Z"),
    tongue("M-.36 .28Q-.07 .11 .36 .29Q.03 .47 -.36 .28Z"),
    teeth("M-.53 .24L-.36 .31Q0 .42 .39 .29L.54 .24L.44 .32Q.05 .49 -.45 .33Z"),
  ],
  shocked: [
    ...mouth(
      "M-.16 .05C-.16 -.08 -.09 -.18 0 -.18C.09 -.18 .16 -.08 .16 .05C.16 .18 .09 .28 0 .28C-.09 .28 -.16 .18 -.16 .05Z",
    ),
    tongue("M-.12 .17Q0 .07 .12 .17Q0 .34 -.12 .17Z"),
  ],
  scared: [
    ...mouth("M-.4 .12Q-.3 -.11 -.17 -.09Q-.06 -.04 .12 -.11Q.24 -.16 .4 .12Q.22 .11 .02 .17Q-.24 .11 -.4 .12Z"),
    teeth("M-.29 .02L-.19 -.06Q-.01 0 .15 -.09L.28 .01Z"),
    tongue("M-.2 .09Q.01 .04 .23 .1L0 .14Z"),
  ],
  determined: [seam("M-.31 .04L-.15 -.01L.28 -.04", pens.firm), lip],
  embarrassed: [seam("M-.21 .02Q-.11 -.06 -.04 0Q.03 .06 .09 0L.17 -.01"), lip],
  smug: [seam("M-.44 -.13Q-.33 .07 -.03 .05L.26 -.01"), seam("M-.45 -.15L-.46 -.06", pens.detail), lip],
  sleepy: [
    ...mouth(
      "M-.11 .04C-.11 0 -.06 -.04 0 -.04C.06 -.04 .11 0 .11 .04C.11 .08 .06 .12 0 .12C-.06 .12 -.11 .08 -.11 .04Z",
    ),
    lip,
  ],
}
export const extras = {
  cry: [
    line(
      "Tears",
      "M-.48 .13Q-.66 .13 -.61 .38C-.44 .77 -.68 1.02 -.4 1.16Q-.24 1.16 -.33 .92Q-.49 .64 -.31 .28Q-.13 .24 -.09 .13",
      pens.detail,
    ),
    fill("Tear shadow", "M-.56 .25Q-.41 .57 -.5 .84L-.48 1.03Q-.37 .93 -.42 .74Q-.33 .33 -.56 .25Z", "tone"),
    fill(
      "Tear bead",
      "M-.67 .66C-.67 .62 -.64 .58 -.62 .58C-.6 .58 -.57 .62 -.57 .66C-.57 .7 -.6 .74 -.62 .74C-.64 .74 -.67 .7 -.67 .66Z",
      "tone",
    ),
  ],
  embarrassed: [
    fill(
      "Flush",
      "M-.61 .54C-.61 .46 -.39 .39 -.12 .39C.15 .39 .37 .46 .37 .54C.37 .62 .15 .69 -.12 .69C-.39 .69 -.61 .62 -.61 .54Z",
      "tone",
    ),
    line(
      "Blush",
      "M-.55 .61L-.42 .41M-.45 .66L-.27 .39M-.31 .67L-.14 .41M-.15 .67L-.02 .44M.01 .64L.12 .45M.17 .61L.25 .48",
      pens.soft,
    ),
  ],
  smile: [line("Cheek", "M-.43 .44L-.36 .34M-.31 .46L-.24 .36M-.19 .45L-.15 .38", pens.soft)],
  laugh: [line("Cheek", "M-.43 .45L-.33 .31M-.32 .48L-.22 .34M-.19 .47L-.11 .35", pens.detail)],
  scared: [line("Sweat", "M-.61 .36Q-.83 .76 -.62 .76Q-.46 .74 -.61 .36Z", pens.detail)],
}
export const aged = [
  line("Age line", "M-.42 .44Q.02 .62 .42 .44M-.62 -.02L-.86 -.12M-.6 .1L-.84 .14", pens.soft),
  line("Age line", "M.46 .8Q.22 1.06 .2 1.46", pens.detail),
]
export const ear = [
  line("Ear", "M.04 -.05C-.01 -.15 -.1 -.09 -.06 .01Q-.04 .1 .01 .11Q.04 .11 .05 .07", pens.contour, "paper"),
  fill("Concha", "M-.04 -.02Q-.01 -.06 .02 .01L0 .07L-.02 .02Z", "tone"),
  line("Helix", "M-.05 0Q-.06 -.1 .01 -.04L.02 -.02M0 0Q-.03 .04 .01 .06", pens.contour),
]
