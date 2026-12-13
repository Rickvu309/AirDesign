import { faceArt } from "../manga/index.js"
import { choice, part, pen, range, resize, toggle, wash } from "./pen.js"
const depth = range(0.5, 1.4, 1)
const polish = toggle()
const { warp } = faceArt
const paired = (d: string) => d + warp(d, (x, y) => [-x, y])
export const details = {
  moustache: part(
    "A parted moustache with swept ends and a split highlight",
    [100, 38],
    { curl: range(-1, 1, 0.5), depth, polish },
    (v) => {
      const sweep = (d: string) => paired(warp(d, (x, y) => [x, y - Number(v.curl) * 18 * (x / 49) ** 3]))
      const whiskers = sweep("M1 -5Q7 -17 22 -5Q38 10 49 -2Q47 8 36 10L41 11Q27 16 17 10L19 14Q7 12 1 3Z")
      const glint = sweep("M6 -6Q14 -10 25 1Q14 -6 6 -6ZM15 -2L21 4L12 -2ZM24 4L37 8L31 8Z")
      return resize(
        [wash("Whiskers", whiskers), ...(v.polish ? [wash("Hair light", glint, "paper")] : [])],
        1,
        0,
        0,
        1,
        Number(v.depth),
      )
    },
  ),
  goatee: part(
    "A pointed chin beard with forked tufts and fine light cuts",
    [92, 100],
    { length: range(0.6, 1.23, 1), breadth: range(0.6, 1.2, 1), polish },
    (v) => {
      const silhouette =
        "M-42 -36Q-22 -21 -12 -39L-14 -33L-2 -47L2 -41L7 -45Q15 -17 41 -37L34 -6L37 -10Q28 9 14 23L14 15Q11 31 0 48L-7 30L-7 40L-24 11L-23 19Q-37 4 -42 -36Z"
      const shine =
        "M-31 -19L-19 10L-29 -7ZM-18 -22L-8 14L-15 -2ZM-5 -36L-2 -4L-6 -20ZM5 -29L3 12L9 -13ZM26 -16L13 10L23 -2Z"
      return resize(
        [wash("Chin tuft", silhouette), ...(v.polish ? [wash("Split hairs", shine, "paper")] : [])],
        1,
        0,
        0,
        Number(v.breadth),
        Number(v.length),
      )
    },
  ),
  fang: part(
    "A pointed canine just visible at the corner of a dark lip",
    [100, 54],
    { length: range(0.65, 1.35, 1), shadow: toggle(), curve: range(-1, 1, 0.4) },
    (v) => {
      const bend = (d: string) =>
        warp(d, (x, y) => [
          x + Math.max(0, y + 6) ** 2 * 0.009 * Number(v.curve),
          y < -6 ? y : -6 + (y + 6) * Number(v.length),
        ])
      return [
        wash("Lip corner", "M-49 -5Q4 -2 43 -19L49 -23Q44 -9 32 -7L26 6Q16 -2 1 -1Q-28 1 -49 -5Z"),
        pen("Canine", bend("M5 -5Q21 -7 34 -13Q31 13 23 23Q17 11 5 -5Z"), 2.25, "paper"),
        ...(v.shadow ? [wash("Enamel", bend("M8 -5L32 -11L31 -6Q19 -5 13 -1L21 14Z"), "tone")] : []),
        wash("Corner crease", "M38 -6Q44 -7 49 -15Q46 -7 38 -6Z"),
      ]
    },
  ),
  tongue: part(
    "A curled tongue over the dark inner edge of a lip",
    [100, 94],
    { length: range(0.6, 1.25, 1), polish, shade: choice(["tone", "paper", "shade"]) },
    (v) => {
      const lip = "M-49 -18Q-4 -50 49 -20Q37 16 1 12Q-27 15 -49 -18Z"
      const tongue = "M-33 -9Q-19 -21 -2 -15C24 -27 41 3 28 23Q13 44 -11 34Q-33 27 -33 -9Z"
      return resize(
        [
          wash("Open lip", lip),
          pen("Tongue", tongue, 2.5, "paper"),
          ...(v.shade !== "paper" ? [wash("Tongue shadow", tongue, v.shade as "tone" | "shade")] : []),
          wash("Crease", "M-6 -13Q0 -15 -3 7Q-2 -6 -6 -13ZM-29 6Q-19 33 7 32Q-21 38 -29 6Z"),
          ...(v.polish ? [wash("Shine", "M5 -10Q19 -15 24 -2Q16 -8 5 -10ZM23 1Q29 3 25 9Q20 6 23 1Z", "paper")] : []),
        ],
        1,
        0,
        0,
        1,
        Number(v.length),
      )
    },
  ),
  "lip-gloss": part(
    "Lower lip with sharp white shine and a broken edge",
    [100, 47],
    { depth, shine: toggle(), shade: choice(["shade", "tone", "ink"]) },
    (v) =>
      resize(
        [
          wash(
            "Lower lip",
            "M-48 -12Q-31 -5 -9 -9L0 -7L11 -11Q28 -7 48 -14C33 20 -12 26 -35 7Z",
            v.shade as "tone" | "shade" | "ink",
          ),
          wash(
            "Seam",
            "M-49 -13Q-25 -6 -7 -11L0 -8L12 -12Q38 -10 49 -15Q33 -7 10 -8L0 -6L-9 -8Q-33 -4 -49 -13ZM-25 11Q-2 19 12 15Q-2 22 -25 11Z",
          ),
          ...(v.shine
            ? [wash("Gloss", "M-26 0Q-20 -3 -10 -1L-17 5L-23 4ZM-7 0L6 -2L0 5L-13 6ZM7 4L11 -2L15 -2L11 3Z", "paper")]
            : []),
        ],
        1,
        0,
        0,
        1,
        Number(v.depth),
      ),
  ),
  glasses: part(
    "A pair of inked frames with a bridge, hinge studs and lens flare",
    [100, 48],
    { frame: choice(["angular", "round", "rimless"]), depth, glare: toggle() },
    (v) => {
      const lens =
        v.frame === "round"
          ? "M4 -4C8 -26 48 -27 45 0C42 26 1 25 4 -4Z"
          : "M4 -8Q10 -15 45 -14L42 7Q38 17 17 13Q6 12 4 -8Z"
      return resize(
        [
          ...(v.frame === "rimless" ? [pen("Lens edge", paired(lens), 0.8)] : [pen("Rims", paired(lens), 2.6)]),
          wash("Bridge", "M-7 -5Q0 -9 7 -5L7 0Q0 -6 -7 0Z" + paired("M42 -11L50 -12L49 -5L43 -3Z")),
          wash("Rivets", paired("M46 -10L48 -10L48 -8L46 -8Z"), "paper"),
          ...(v.glare ? [wash("Glass", paired("M11 3L22 -10L29 -10L15 7ZM20 8L34 -10L36 -10L23 8Z"), "paper")] : []),
        ],
        1,
        0,
        0,
        1,
        Number(v.depth),
      )
    },
  ),
}
