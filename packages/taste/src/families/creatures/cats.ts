import type { Values } from "../shapes/index.js"
import { choice, coat, creature, flag, moved, place, range, seed, taper, type Pen, type Spot } from "./ink.js"
import { catHead, coatPaint, detail, mood } from "./head.js"
import { bristle, fur, limb, tail, through } from "./limbs.js"

const look = range(-1, 0, 1)
const shadow = (pen: Pen, w: number, y: number) =>
  pen.fill("Ground shadow", `M${-w} ${y}Q0 ${y - 5} ${w} ${y}Q0 ${y + 3.6} ${-w} ${y}Z`, "tone")

const swing = (kind: unknown): Spot[] =>
  kind === "low"
    ? [
        [-42, 2],
        [-54, 10],
        [-62, 24],
        [-68, 30],
      ]
    : kind === "hook"
      ? [
          [-42, -6],
          [-54, -18],
          [-58, -34],
          [-54, -42],
          [-48, -40],
        ]
      : [
          [-42, -6],
          [-54, -18],
          [-60, -32],
          [-66, -42],
        ]

export const cats = {
  "cat-walk": creature(
    "A cat walking in side view, head turned to the reader, tail up or low",
    [146, 100],
    { coat, mood, stride: range(0, 1, 1), tail: choice("up", "hook", "low"), shadow: flag(true) },
    (pen, v) => {
      const s = Number(v.stride)
      if (v.shadow) shadow(pen, 58, 46)
      side(
        pen,
        v,
        0,
        0,
        [
          [
            [-34, 6],
            [-30 + 8 * s, 24],
            [-28 + 12 * s, 42],
          ],
          [
            [24, 6],
            [22 - 4 * s, 24],
            [20 - 8 * s, 42],
          ],
          [
            [-36, 8],
            [-34, 24],
            [-40 - 4 * s, 30],
            [-44 - 6 * s, 42],
          ],
          [
            [30, 6],
            [34 + 2 * s, 24],
            [36 + 8 * s, 42],
          ],
        ],
        swing(v.tail),
      )
      catHead(pen, place(46, -24, 0.82, 4), 0.6, String(v.mood), v.coat)
    },
  ),
  "cat-pounce": creature(
    "A cat in mid leap, forepaws stretched with claws out, tail streaming",
    [170, 114],
    { coat, mood: choice("angry", "happy", "shocked", "calm"), speed: flag(true), claws: flag(true) },
    (pen, v) => {
      if (v.speed)
        pen.fill(
          "Speed lines",
          [-14, -4, 6, 16, 26]
            .map((y, i) =>
              taper(
                [
                  [-82, y + 10],
                  [-56 + i * 4, y + 4],
                  [-34 + i * 6, y],
                ],
                1.2,
                0.05,
                0.05,
              ),
            )
            .join(""),
        )
      side(
        pen,
        v,
        -14,
        6,
        [
          [
            [-36, 8],
            [-52, 18],
            [-66, 22],
          ],
          [
            [24, 2],
            [48, 0],
            [70, -6],
          ],
          [
            [-38, 10],
            [-54, 24],
            [-70, 30],
          ],
          [
            [28, 6],
            [52, 8],
            [74, 4],
          ],
        ],
        [
          [-42, 0],
          [-56, -2],
          [-68, 2],
          [-80, -4],
        ],
      )
      if (v.claws)
        pen.fill(
          "Claws",
          [
            [70, -26, -30],
            [76, -14, -14],
          ]
            .map(([x, y, a]) =>
              moved("M0 -3Q5 -4 7 -1Q4 -2 2 0ZM1 0Q6 0 8 3Q4 2 2 2ZM0 2Q4 4 5 7Q2 5 0 4Z", place(x!, y!, 1, a!)),
            )
            .join(""),
        )
      catHead(pen, place(40, -30, 0.8, -10), 0.4, String(v.mood), v.coat)
    },
  ),
  "cat-sleep": creature(
    "A cat curled up asleep with its tail around its nose",
    [138, 68],
    { coat, curl: range(0.85, 1, 1.15), dream: flag(true), shadow: flag(true) },
    (pen, v) => {
      const paint = coatPaint(v.coat),
        ink = detail(v.coat),
        k = Number(v.curl)
      if (v.shadow) shadow(pen, 56, 31)
      const curl = place(6, 2, 1, 0, k)
      const back: Spot[] = [
        [-36, -14],
        [-16, -24],
        [8, -25],
        [32, -18],
        [48, -4],
      ]
      pen.body(
        "Body",
        moved(
          "M" + fur(back, 8, 1.8, pen.random).slice(1) + "C54 8 48 24 24 27C0 30 -30 29 -42 22C-50 14 -46 -4 -36 -14Z",
          curl,
        ),
        paint,
        1.6,
      )
      if (v.coat !== "black")
        pen.fill(
          "Shade",
          moved("M-40 20C-26 27 0 27 24 25C40 22 49 14 50 4C46 16 36 21 22 22C0 24 -26 24 -40 20Z", curl),
          v.coat === "tabby" ? "shade" : "tone",
        )
      if (v.coat === "tabby")
        pen.fill(
          "Stripes",
          moved(
            [-12, 4, 20, 34]
              .map((x, i) =>
                taper(
                  [
                    [x, -24 + i * 2],
                    [x + 3, -16],
                    [x + 2, -8],
                  ],
                  3,
                  0.6,
                  0.1,
                ),
              )
              .join(""),
            curl,
          ),
        )
      if (v.coat === "calico")
        pen.fill("Patch", moved("M4 -25C20 -24 36 -16 44 -4Q30 0 18 -8Q6 -14 4 -25Z", curl), "shade")
      pen.line("Haunch", moved("M20 -10C34 -6 40 6 34 16", curl), 1.1, ink)
      pen.fill(
        "Contour weight",
        moved(
          taper(
            [
              [48, 0],
              [44, 16],
              [24, 26.4],
              [-12, 28.4],
              [-40, 22],
            ],
            3,
            0.2,
            0.2,
          ),
          curl,
        ),
      )
      catHead(pen, place(-30, 6, 0.78, -14), 0, "sleepy", v.coat)
      pen.body("Paw", "M-22 20Q-22 14 -14 14Q-6 14 -6 20Q-6 23 -10 23L-18 23Q-22 23 -22 20Z", paint, 1.3)
      tail(
        pen,
        through(curl)([
          [48, 4],
          [42, 18],
          [24, 24],
          [2, 24.4],
          [-16, 23],
          [-28, 19],
          [-36, 12],
        ]),
        6,
        paint,
        v.coat === "tabby",
      )
      if (v.dream)
        pen.fill(
          "Sleep letters",
          moved("M0 0L7 0L7 1.6L2.6 6.4L7 6.4L7 8L0 8L0 6.4L4.4 1.6L0 1.6Z", place(-40, -30, 1)) +
            moved("M0 0L7 0L7 1.6L2.6 6.4L7 6.4L7 8L0 8L0 6.4L4.4 1.6L0 1.6Z", place(-50, -22, 0.7)),
        )
    },
  ),
  "cat-startled": creature(
    "A startled cat with arched back, fur on end and a bristling tail",
    [128, 144],
    { coat, mood: choice("shocked", "angry"), puff: range(0.4, 1, 1.6), seed, jolt: flag(true) },
    (pen, v) => {
      const paint = coatPaint(v.coat),
        ink = detail(v.coat),
        puff = Number(v.puff)
      if (v.jolt)
        pen.fill(
          "Jolt marks",
          [
            [-46, -50, -30],
            [-36, -60, -10],
            [40, -58, 14],
            [50, -46, 34],
          ]
            .map(([x, y, a]) =>
              moved(
                taper(
                  [
                    [0, 0],
                    [0, -6],
                    [0, -12],
                  ],
                  2.2,
                  0.2,
                  0.1,
                ),
                place(x!, y!, 1, a!),
              ),
            )
            .join(""),
        )
      const bush: Spot[] = [
        [30, 8],
        [40, -8],
        [44, -30],
        [42, -52],
        [36, -62],
      ]
      pen.body("Tail", bristle(bush, 12, 4 * puff, pen.random), paint, 1.4)
      const far = v.coat === "black" ? "ink" : "shade"
      limb(
        pen,
        "Far hind leg",
        [
          [24, 24],
          [28, 44],
          [30, 60],
        ],
        8,
        far,
      )
      limb(
        pen,
        "Far foreleg",
        [
          [-18, 24],
          [-24, 44],
          [-28, 60],
        ],
        7,
        far,
      )
      limb(
        pen,
        "Hind leg",
        [
          [18, 14],
          [22, 40],
          [22, 61],
        ],
        9,
        paint,
      )
      limb(
        pen,
        "Foreleg",
        [
          [-24, 12],
          [-30, 40],
          [-34, 61],
        ],
        8,
        paint,
      )
      const arch: Spot[] = [
        [-34, 14],
        [-30, -10],
        [-12, -30],
        [10, -32],
        [30, -18],
        [38, 6],
      ]
      pen.body(
        "Body",
        fur(arch, 10, 4.4 * puff, pen.random) + "C38 22 30 32 18 33C4 35 -16 35 -26 31C-34 26 -35 20 -34 14Z",
        paint,
        1.6,
      )
      if (v.coat !== "black")
        pen.fill(
          "Belly shade",
          "M-28 29C-12 34 6 34 18 31C28 29 34 22 37 12C32 24 20 28 4 29C-12 30 -22 29 -30 24Z",
          v.coat === "tabby" ? "shade" : "tone",
        )
      if (v.coat === "tabby")
        pen.fill(
          "Stripes",
          [-18, -4, 10, 22]
            .map((x) =>
              taper(
                [
                  [x, -22],
                  [x + 1, -14],
                  [x, -6],
                ],
                3.2,
                0.5,
                0.1,
              ),
            )
            .join(""),
        )
      if (v.coat === "calico") pen.fill("Patch", "M-6 -24C8 -27 22 -20 28 -8Q14 -2 4 -10Q-4 -16 -6 -24Z", "shade")
      pen.line("Thigh", "M12 2C24 4 28 14 24 24", 1.1, ink)
      catHead(pen, place(-36, -18, 0.9, -8), -0.2, String(v.mood), v.coat)
    },
  ),
  "cat-chibi": creature(
    "A round chibi cat with a big head and stubby paws, any mood",
    [94, 100],
    { coat, mood, blush: flag(true), tail: choice("swish", "curl") },
    (pen, v) => {
      const paint = coatPaint(v.coat),
        ink = detail(v.coat)
      shadow(pen, 36, 47)
      tail(
        pen,
        v.tail === "curl"
          ? [
              [16, 38],
              [32, 34],
              [38, 22],
              [32, 14],
              [26, 18],
            ]
          : [
              [16, 38],
              [30, 30],
              [36, 14],
              [44, 4],
            ],
        7,
        paint,
        v.coat === "tabby",
      )
      pen.body("Body", "M-20 16C-26 26 -26 40 -20 46L20 46C26 40 26 26 20 16Z", paint, 1.6)
      if (v.coat !== "black")
        pen.fill("Shade", "M12 16C20 22 23 34 20 46L14 46C18 36 16 24 8 18Z", v.coat === "tabby" ? "shade" : "tone")
      pen.body("Paw", "M-16 46Q-16 39 -9 39Q-2 39 -2 46Z", paint, 1.4)
      pen.body("Paw", "M2 46Q2 39 9 39Q16 39 16 46Z", paint, 1.4)
      pen.line("Toes", "M-11 43L-11 46M-7 43L-7 46M7 43L7 46M11 43L11 46", 0.6, ink)
      catHead(pen, place(0, -2, 1.55), 0, String(v.mood), v.coat)
      if (v.blush)
        pen.line(
          "Blush",
          moved(
            [-14, 14].map((x) => `M${x - 5} 4L${x - 3} 1M${x - 2} 4L${x} 1M${x + 1} 4L${x + 3} 1`).join(""),
            place(0, -2, 1.55),
          ),
          0.7,
        )
    },
  ),

  "cat-sit": creature(
    "A sitting cat facing the reader, tail wrapped or raised, any mood",
    [92, 130],
    { coat, mood, look, tail: choice("wrap", "up"), shadow: flag(true) },
    (pen, v) => {
      const paint = coatPaint(v.coat),
        ink = detail(v.coat)
      if (v.shadow) shadow(pen, 42, 62)
      const up: Spot[] = [
        [26, 48],
        [38, 34],
        [42, 12],
        [36, -4],
        [30, -8],
      ]
      if (v.tail === "up") tail(pen, up, 7, paint, v.coat === "tabby")
      const chest: Spot[] = [
        [-13, -21],
        [-19, -14],
        [-23.4, -5],
        [-25, 4],
        [-24.6, 12],
      ]
      pen.body(
        "Body",
        "M" +
          fur(chest, 5, 2.6, pen.random).slice(1) +
          "C-25 24 -21 32 -20 42L-21 58Q-21 61 -17 61L24 61C36 61 38.4 50 35.6 40C33 28 26 20 20 12C16 4 14 -8 12 -20Z",
        paint,
        1.5,
      )
      if (v.coat !== "black")
        pen.fill(
          "Shade",
          "M-11 -18Q0 -10 11.6 -19L12.4 -12Q0 -3 -12.4 -11.6ZM12 -20C14 -8 16 4 20 12C26 20 33 28 35.6 40C37.6 50 36 58 30 61L24 61C30 52 30 40 24 30C18 20 12.6 6 10.4 -16Z",
          v.coat === "tabby" ? "shade" : "tone",
        )
      if (v.coat === "calico") pen.fill("Patch", "M14 -6C20 6 30 18 34 32Q26 38 18 28Q12 14 14 -6Z", "shade")
      if (v.coat === "tabby")
        pen.fill(
          "Stripes",
          taper(
            [
              [35, 30],
              [28, 24],
              [21, 22],
            ],
            2.8,
          ) +
            taper(
              [
                [36.4, 42],
                [29, 37],
                [22, 36],
              ],
              2.8,
            ) +
            taper(
              [
                [-25, 18],
                [-21, 19],
                [-17, 21],
              ],
              2.4,
            ) +
            taper(
              [
                [-23, 28],
                [-19, 29],
                [-15.6, 31],
              ],
              2.2,
            ),
        )
      if (v.coat === "black")
        pen.fill(
          "Rim light",
          taper(
            [
              [-18, -10],
              [-23, 4],
              [-22, 24],
              [-20.6, 40],
            ],
            1.5,
            0.1,
            0.1,
          ),
          "paper",
        )
      pen.fill(
        "Chest fluff",
        taper(
          [
            [-8, -12],
            [-7, -7],
            [-8.6, -2],
          ],
          1,
        ) +
          taper(
            [
              [-2, -10],
              [-1, -4],
              [-2.6, 1],
            ],
            1.1,
          ) +
          taper(
            [
              [4.4, -11],
              [5, -6],
              [3.6, -2],
            ],
            0.9,
          ),
        ink,
      )
      pen.line("Haunch", "M15 18C24 22 29 34 27 49Q26 56 21 59", 1.1, ink)
      pen.line("Legs", "M-6 30L-6.4 57M6 26C7 36 7 48 7.2 56", 0.9, ink)
      pen.fill(
        "Contour weight",
        taper(
          [
            [12, -18],
            [15, 0],
            [22, 14],
            [32, 27],
            [36.6, 44],
            [34, 57],
            [24, 61.6],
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
      if (v.tail === "wrap")
        tail(
          pen,
          [
            [32, 51],
            [40, 55],
            [31, 59],
            [10, 59.4],
            [-12, 59],
            [-26, 56],
            [-33, 49],
          ],
          6.4,
          paint,
          v.coat === "tabby",
        )
      pen.body("Paw", "M-21 61Q-21 55 -13.6 55Q-6 55 -5 61Z", paint, 1.4)
      pen.body("Paw", "M-4.6 61Q-4.6 55 1.4 55Q7.6 55 8 61Z", paint, 1.4)
      pen.line("Toes", "M-15.4 58L-15.4 61M-10.4 58L-10.4 61M0 58L0 61M4 58L4 61", 0.6, ink)
      catHead(pen, place(-1, -34, 1), Number(v.look), String(v.mood), v.coat)
    },
  ),
  "cat-face": creature(
    "A close-up cat face with whiskers, fur tufts and a clear expression",
    [134, 108],
    { coat, mood, look, seed },
    (pen, v) => {
      const move = place(0, 6, 1.95)
      const ruff: Spot[] = Array.from({ length: 13 }, (_, i) => {
        const t = Math.PI * (1 - i / 12)
        return [24 * Math.cos(t), 6 + 14 * Math.sin(t)] as const
      })
      pen.body("Neck ruff", moved(fur(ruff, 9, 3.6, pen.random) + "L0 0Z", move), coatPaint(v.coat), 1.4)
      catHead(pen, move, Number(v.look), String(v.mood), v.coat)
      pen.line(
        "Brow whiskers",
        moved("M-10 -10Q-14 -16 -19 -18M-8 -11Q-10 -17 -13 -20M10 -10Q14 -16 19 -18M8 -11Q10 -17 13 -20", move),
        0.6,
      )
    },
  ),
}

function side(
  pen: Pen,
  v: Values,
  lean: number,
  lift: number,
  legs: readonly (readonly Spot[])[],
  swing: readonly Spot[],
) {
  const paint = coatPaint(v.coat),
    ink = detail(v.coat),
    tabby = v.coat === "tabby"
  const move = place(0, lift, 1, lean)
  const go = through(move)
  const far = v.coat === "black" ? "ink" : "shade"
  limb(pen, "Far hind leg", go(legs[0]!), 9, far)
  limb(pen, "Far foreleg", go(legs[1]!), 7.6, far)
  tail(pen, go(swing), 6.4, paint, tabby)
  limb(pen, "Hind leg", go(legs[2]!), 10, paint)
  limb(pen, "Foreleg", go(legs[3]!), 8.4, paint)
  const back: Spot[] = [
    [38, -12],
    [20, -17],
    [0, -18],
    [-20, -16],
    [-34, -12],
  ]
  pen.body(
    "Body",
    moved(
      "M" +
        fur(back, 4, 1, pen.random).slice(1) +
        "C-46 -8 -50 6 -44 16C-38 22 -26 20 -14 17C-2 17 18 22 32 13Q36 10 37 6" +
        fur(
          [
            [37, 6],
            [43, -2],
            [40, -12],
          ],
          2,
          2.4,
          pen.random,
        ).replace(/^M[^QC]*/, "") +
        "Z",
      move,
    ),
    paint,
    1.5,
  )
  if (v.coat !== "black")
    pen.fill(
      "Belly shade",
      moved("M-44 14C-36 22 -24 19 -14 15C0 13 20 16 32 10L30 6C18 12 0 9 -14 11C-26 15 -36 16 -44 10Z", move),
      tabby ? "shade" : "tone",
    )
  if (v.coat === "calico")
    pen.fill("Patch", moved("M-30 -15C-18 -18 -4 -18 4 -17Q0 -6 -12 -4Q-26 -4 -30 -15Z", move), "shade")
  if (tabby)
    pen.fill(
      "Stripes",
      moved(
        [-30, -18, -6, 6, 18]
          .map((x) =>
            taper(
              [
                [x, -17],
                [x - 2, -10],
                [x - 1, -3],
              ],
              3.2,
              0.5,
              0.1,
            ),
          )
          .join(""),
        move,
      ),
    )
  if (v.coat === "black")
    pen.fill(
      "Rim light",
      moved(
        taper(
          [
            [-30, -13],
            [-6, -16.6],
            [22, -15],
          ],
          1.4,
          0.1,
          0.1,
        ),
        move,
      ),
      "paper",
    )
  pen.fill(
    "Contour weight",
    moved(
      taper(
        [
          [-44, 14],
          [-30, 19],
          [-14, 16],
          [10, 15],
          [32, 11],
        ],
        2.8,
        0.2,
        0.2,
      ),
      move,
    ),
  )
  pen.line("Thigh", moved("M-26 -2C-36 -2 -42 6 -40 14M22 -13C28 -5 30 3 27 11", move), 1.1, ink)
}
