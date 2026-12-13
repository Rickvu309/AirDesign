import type { Paint } from "../shapes/index.js"
import { choice, creature, flag, mirror, moved, place, range, taper, type Move, type Pen, type Spot } from "./ink.js"
import { fur, limb, through } from "./limbs.js"

const coat = choice("shiba", "white", "black", "spotted")
const ears = choice("prick", "floppy")
const mood = choice("calm", "happy", "angry", "sad")
const paintOf = (coat: unknown): Paint => (coat === "black" ? "ink" : coat === "shiba" ? "tone" : "paper")

function dogHead(pen: Pen, move: Move, mood: string, coat: unknown, ears: unknown, flap = 0) {
  const put = (d: string) => moved(d, move)
  const paint = paintOf(coat),
    ink = coat === "black" ? "paper" : "ink"
  const ear = "M-17 -9L-18.6 -29Q-18.4 -32.4 -15.6 -30.4L-5 -20Z"
  const flop = moved("M-13 -19C-23 -21 -29 -8 -27 5C-26.4 9.6 -21.6 10 -20.6 5.6L-16 -6Z", (x, y) => [
    x - flap * (y + 19) * 0.3,
    y - flap * (y + 19) * 0.5,
  ])
  if (ears === "prick") {
    pen.body("Ears", put(ear + mirror(ear)), paint, 1.6)
    const inner = "M-15.6 -26L-14.6 -12L-7.6 -18.6Z"
    pen.fill("Inner ear", put(inner + mirror(inner)), coat === "black" ? "shade" : "paper")
    const hair =
      taper(
        [
          [-12, -14],
          [-13.4, -19],
          [-14.6, -23],
        ],
        0.8,
      ) +
      taper(
        [
          [-9.6, -16.4],
          [-11, -19.6],
          [-12.6, -22],
        ],
        0.6,
      )
    pen.fill("Ear fur", put(hair + mirror(hair)), coat === "black" ? "paper" : "ink")
  }
  const cheek: Spot[] = [
    [-18, -2],
    [-19.6, 6],
    [-15, 13],
  ]
  pen.body(
    "Head",
    put(
      "M0 -22C12 -22 20 -14 18 -2" +
        fur(
          [
            [18, -2],
            [19.6, 6],
            [15, 13],
          ],
          3,
          2.2,
          () => 0.5,
        ).replace(/^M[^Q]*/, "") +
        "C10 18 5 19 0 19C-5 19 -10 18 -15 13" +
        fur(cheek.slice().reverse(), 3, 2.2, () => 0.5).replace(/^M[^Q]*/, "") +
        "C-20 -14 -12 -22 0 -22Z",
    ),
    paint,
    1.5,
  )
  pen.fill(
    "Head weight",
    put(
      taper(
        [
          [17, -8],
          [19.6, 4],
          [14, 14],
          [4, 19.4],
          [-6, 19],
        ],
        2.6,
        0.2,
        0.1,
      ),
    ),
  )
  if (coat === "shiba" || coat === "black")
    pen.body(
      "Mask",
      put("M-9 -1C-14 -2 -16 6 -13 12C-9 17 -4 18.4 0 18.4C4 18.4 9 17 13 12C16 6 14 -2 9 -1Q4 0 0 -1Q-4 0 -9 -1Z"),
      "paper",
      0.6,
    )
  if (coat === "spotted") pen.fill("Patch", put("M4 -21.6C12 -21 18 -14 18 -6Q12 -2 6 -8Q2 -14 4 -21.6Z"))
  pen.line("Muzzle", put("M-9 4C-11 9 -8 14 -3 15M9 4C11 9 8 14 3 15"), 0.6)
  if (ears === "floppy") {
    pen.body("Ears", put(flop + mirror(flop)), coat === "white" ? "tone" : coat === "spotted" ? "ink" : paint, 1.6)
  }
  const glint = "M-6.4 -7.2Q-5.2 -7.2 -5.2 -6Q-5.2 -5 -6.2 -5Q-7.2 -5.6 -6.4 -7.2Z"
  if (mood === "happy") {
    const lid = taper(
      [
        [-11.6, -3.6],
        [-8, -7.6],
        [-4, -3.6],
      ],
      1.9,
      0.3,
      0.3,
    )
    pen.fill("Closed eyes", put(lid + mirror(lid)))
  } else {
    const eye =
      mood === "angry"
        ? "M-11.6 -6.4L-3.6 -4.4Q-4 0 -7.6 0Q-11.6 0 -11.6 -6.4Z"
        : "M-11.4 -4Q-11.4 -8.4 -7.6 -8.4Q-3.8 -8.4 -3.8 -4Q-3.8 0.2 -7.6 0.2Q-11.4 0.2 -11.4 -4Z"
    pen.fill("Eyes", put(eye + mirror(eye)), coat === "black" ? "paper" : "ink")
    if (coat === "black")
      pen.fill(
        "Pupils",
        put(
          "M-9.6 -4Q-9.6 -6.6 -7.6 -6.6Q-5.6 -6.6 -5.6 -4Q-5.6 -1.4 -7.6 -1.4Q-9.6 -1.4 -9.6 -4Z" +
            mirror("M-9.6 -4Q-9.6 -6.6 -7.6 -6.6Q-5.6 -6.6 -5.6 -4Q-5.6 -1.4 -7.6 -1.4Q-9.6 -1.4 -9.6 -4Z"),
        ),
      )
    pen.fill(
      "Glints",
      put(glint + mirror(glint) + "M-9.4 -2.2L-8.6 -1.8L-9.2 -1.2Z"),
      coat === "black" ? "ink" : "paper",
    )
    if (mood === "sad") pen.fill("Tear", put("M-11.2 0.6Q-10 3 -11 4.6Q-12.6 3.6 -11.2 0.6Z"), "tone")
  }
  const brow =
    mood === "angry"
      ? taper(
          [
            [-13, -11.6],
            [-8, -10],
            [-3.6, -7.6],
          ],
          1.7,
        )
      : mood === "sad"
        ? taper(
            [
              [-12.6, -9],
              [-8, -11],
              [-4, -12.6],
            ],
            1.4,
          )
        : taper(
            [
              [-11.6, -11.6],
              [-8, -12.6],
              [-4.6, -11.6],
            ],
            1.1,
          )
  pen.fill("Brows", put(brow + mirror(brow)), ink)
  pen.fill("Nose", put("M-4.4 3.4Q0 1.6 4.4 3.4Q4.4 7 0 8Q-4.4 7 -4.4 3.4Z"))
  pen.fill("Nose shine", put("M-2.4 3.4Q0 2.8 1.4 3.4Q0 4.4 -2.4 3.4Z"), "paper")
  if (mood === "happy") {
    pen.fill("Open mouth", put("M-7 10.4Q0 13.4 7 10.4Q6 18 0 18Q-6 18 -7 10.4Z"))
    pen.body("Tongue", put("M-3.6 14Q0 12.6 3.6 14Q4 21 0 22Q-4 21 -3.6 14Z"), "tone", 0.9)
    pen.line("Tongue seam", put("M0 14.4L0 19"), 0.5)
  } else if (mood === "angry") {
    pen.fill("Snarl", put("M-8 10Q0 7.6 8 10Q6.6 17 0 17Q-6.6 17 -8 10Z"))
    const fang = "M-6 10.2L-4.8 14L-3.6 10Z"
    pen.fill("Teeth", put(fang + mirror(fang) + "M-3 10L3 10L2.6 11.6L-2.6 11.6Z"), "paper")
    pen.line("Snout wrinkles", put("M-3 -0.6Q0 0.4 3 -0.6M-2.4 0.8Q0 1.6 2.4 0.8"), 0.5)
  } else pen.line("Mouth", put("M0 8L0 10.6Q-3 13.4 -6.4 11.4M0 10.6Q3 13.4 6.4 11.4"), 0.8)
}

const curlTail = (pen: Pen, points: readonly Spot[], paint: Paint) => {
  pen.body("Tail", taper(points, 9, 0.9, 0.5), paint, 1.6)
  pen.fill("Tail fur", taper(points.slice(1), 3.4, 0.4, 0.1), paint === "tone" ? "paper" : "tone")
}

export const dogs = {
  "dog-sit": creature(
    "A sitting dog facing the reader with prick or floppy ears, any mood",
    [102, 140],
    { coat, ears, mood, tail: choice("curl", "wag"), shadow: flag(true) },
    (pen, v) => {
      const paint = paintOf(v.coat),
        ink = v.coat === "black" ? "paper" : "ink"
      if (v.shadow) pen.fill("Ground shadow", "M-44 62Q0 57 44 62Q0 65.6 -44 62Z", "tone")
      curlTail(
        pen,
        v.tail === "curl"
          ? [
              [24, 44],
              [38, 36],
              [42, 24],
              [34, 18],
              [28, 24],
            ]
          : [
              [24, 44],
              [38, 40],
              [46, 30],
              [48, 20],
            ],
        paint,
      )
      pen.body(
        "Body",
        "M-14 -18C-22 -10 -26 4 -26 18C-26 30 -22 38 -22 46L-22 58Q-22 61 -18 61L28 61C38 61 40 50 37 40C34 28 26 18 20 10C16 2 15 -8 14 -18Z",
        paint,
        1.5,
      )
      if (v.coat === "shiba" || v.coat === "black")
        pen.body("Bib", "M-12 -16C-20 -2 -18 16 -12 30Q-4 36 4 30C10 16 12 -2 12 -16Z", "paper", 0.6)
      if (v.coat === "spotted")
        pen.fill("Spots", "M16 20C24 22 30 30 32 38Q24 40 18 32Q14 26 16 20ZM-22 30Q-16 28 -16 36Q-20 40 -23 38Z")
      if (v.coat !== "black")
        pen.fill(
          "Shade",
          "M14 -18C15 -8 16 2 20 10C26 18 34 28 37 40C39 50 38 58 32 61L26 61C32 52 31 40 25 30C18 20 13 6 11 -14Z",
          "tone",
        )
      pen.fill(
        "Chest fur",
        taper(
          [
            [-6, -6],
            [-5, 0],
            [-6.6, 6],
          ],
          1,
        ) +
          taper(
            [
              [2, -4],
              [3, 2],
              [1.6, 8],
            ],
            1,
          ) +
          taper(
            [
              [-2, 8],
              [-1, 14],
              [-2.6, 20],
            ],
            0.9,
          ),
        "ink",
      )
      pen.line("Haunch", "M16 16C26 22 31 36 28 50Q27 56 22 59", 1.1, ink)
      pen.line("Legs", "M-6 30L-6.4 57M6 26C7 36 7 48 7.2 56", 0.9, ink)
      pen.fill(
        "Contour weight",
        taper(
          [
            [14, -16],
            [17, 2],
            [24, 16],
            [34, 28],
            [38, 44],
            [35, 57],
            [26, 61.6],
          ],
          3.2,
          0.2,
          0.3,
        ) +
          taper(
            [
              [-20, 61.6],
              [-4, 62],
              [12, 61.8],
            ],
            2.4,
            0.3,
            0.2,
          ),
      )
      pen.body("Paw", "M-23 61Q-23 54 -14.6 54Q-6 54 -5 61Z", v.coat === "black" ? "ink" : "paper", 1.4)
      pen.body("Paw", "M-4.6 61Q-4.6 54 2 54Q9 54 9.4 61Z", v.coat === "black" ? "ink" : "paper", 1.4)
      pen.line("Toes", "M-17 58L-17 61M-11.6 58L-11.6 61M0 58L0 61M4.6 58L4.6 61", 0.6, ink)
      dogHead(pen, place(0, -36, 1.05), String(v.mood), v.coat, v.ears)
    },
  ),
  "dog-run": creature(
    "A dog at full gallop in side view, ears flying and tongue out",
    [168, 126],
    { coat, ears, mood: choice("happy", "angry", "calm", "sad"), stretch: range(0, 1, 1), dust: flag(true) },
    (pen, v) => {
      const paint = paintOf(v.coat),
        ink = v.coat === "black" ? "paper" : "ink",
        far: Paint = v.coat === "black" ? "ink" : "shade",
        s = Number(v.stretch)
      if (v.dust)
        pen.body(
          "Dust",
          "M-78 46C-84 44 -82 36 -74 38C-74 30 -64 28 -60 34C-56 28 -46 32 -48 40C-42 42 -46 50 -52 48C-56 52 -64 52 -66 48C-70 52 -78 50 -78 46Z" +
            "M-38 48C-42 46 -40 40 -34 42C-32 38 -24 38 -24 44C-20 46 -22 52 -28 50C-30 53 -36 52 -38 48Z",
          "tone",
          1.2,
        )
      const go = through(place(0, 0, 1, -4 * s))
      limb(
        pen,
        "Far hind leg",
        go([
          [-30, 4],
          [-42, 16 - 2 * s],
          [-54 - 4 * s, 22 - 4 * s],
        ]),
        10,
        far,
      )
      limb(
        pen,
        "Far foreleg",
        go([
          [24, 6],
          [36, 16 - 2 * s],
          [48 + 4 * s, 18 - 6 * s],
        ]),
        8.6,
        far,
      )
      curlTail(
        pen,
        go([
          [-36, -8],
          [-48, -18],
          [-58, -22],
          [-66, -20],
        ]),
        paint,
      )
      limb(
        pen,
        "Hind leg",
        go([
          [-32, 6],
          [-40, 22],
          [-52 - 2 * s, 30 - 2 * s],
          [-62 - 4 * s, 32 - 4 * s],
        ]),
        11,
        paint,
      )
      limb(
        pen,
        "Foreleg",
        go([
          [28, 8],
          [36, 24],
          [48 + 4 * s, 30 - 4 * s],
          [58 + 6 * s, 28 - 8 * s],
        ]),
        9.4,
        paint,
      )
      const torso = moved(
        "M38 -16C24 -20 -8 -20 -28 -16C-42 -12 -46 2 -40 12C-34 18 -24 16 -12 14C0 14 16 24 32 16Q42 10 42 -4Z",
        place(0, 0, 1, -4 * s),
      )
      pen.body("Body", torso, paint, 1.5)
      if (v.coat === "shiba" || v.coat === "black")
        pen.body(
          "Belly",
          moved(
            "M-40 10C-30 16 -16 12 -4 12C10 13 22 20 34 14Q40 10 42 4C30 12 14 8 -4 6C-18 6 -30 8 -40 10Z",
            place(0, 0, 1, -4 * s),
          ),
          "paper",
          0.6,
        )
      if (v.coat === "spotted")
        pen.fill("Spots", moved("M-24 -17C-14 -18 -6 -12 -8 -4Q-18 0 -24 -8Z", place(0, 0, 1, -4 * s)))
      pen.line("Muscle", moved("M-26 -6C-36 -4 -40 4 -38 12M24 -12C30 -4 32 4 28 12", place(0, 0, 1, -4 * s)), 1.1, ink)
      pen.fill(
        "Contour weight",
        moved(
          taper(
            [
              [-44, 12],
              [-26, 16],
              [0, 14],
              [20, 20],
              [36, 14],
            ],
            2.8,
            0.2,
            0.2,
          ),
          place(0, 0, 1, -4 * s),
        ),
      )
      dogHead(pen, place(46, -26, 1.08, -8), String(v.mood), v.coat, v.ears, 1)
    },
  ),
}
