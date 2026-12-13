import type { Paint } from "../shapes/index.js"
import { choice, mirror, moved, taper, type Move, type Pen } from "./ink.js"

export const mood = choice("calm", "happy", "angry", "sly", "shocked", "sleepy")

export const coatPaint = (coat: unknown): Paint => (coat === "black" ? "ink" : coat === "tabby" ? "tone" : "paper")
export const detail = (coat: unknown): Paint => (coat === "black" ? "paper" : "ink")

const skull =
  "M-20.6 1C-22.6 -6 -20 -11 -16 -14L-17.6 -27.4Q-17.8 -30.6 -15 -28.8L-6 -19.4Q0 -21 6 -19.4L14.6 -28.8Q17.8 -30.8 17.8 -27.4L16 -14C20 -11 22.8 -6 20.8 1L25 3.4L21 5L24.4 8.6L19.4 9.4C15.6 15.4 9 18 0 18C-9 18 -15.6 15.4 -19.4 9.4L-24.4 8.6L-21 5L-25 3.4Z"

const eyes: Readonly<Record<string, (pen: Pen, put: (d: string) => string, ink: Paint) => void>> = {
  calm: (pen, put) => {
    pen.fill("Eye white", put("M-13 -2Q-12 -7 -8 -7Q-4 -7 -3.5 -2Q-5 2 -8.5 2Q-12 2 -13 -2Z"), "paper")
    pen.fill(
      "Iris",
      put("M-11.6 -2.4Q-11.6 -6.6 -8.3 -6.6Q-5 -6.6 -5 -2.4Q-5 1.8 -8.3 1.8Q-11.6 1.8 -11.6 -2.4Z"),
      "shade",
    )
    pen.fill("Pupil", put("M-8.3 -6.4Q-6.8 -2.4 -8.3 1.6Q-9.8 -2.4 -8.3 -6.4Z"))
    pen.fill(
      "Glint",
      put("M-7.6 -5Q-6.2 -5 -6.2 -3.8Q-6.2 -2.8 -7.2 -2.8Q-8.3 -3.4 -7.6 -5ZM-10.2 0L-9.3 0.4L-10 1Z"),
      "paper",
    )
    pen.fill(
      "Lid",
      put(
        taper(
          [
            [-13.6, -1.4],
            [-11.6, -6.4],
            [-7.4, -7.8],
            [-3, -2.6],
          ],
          1.9,
          0.5,
          0.2,
        ),
      ),
    )
    pen.line("Lower lid", put("M-12 0.6Q-8.5 2.9 -4.6 0.2"), 0.55)
  },
  happy: (pen, put) => {
    pen.fill(
      "Closed eye",
      put(
        taper(
          [
            [-13, -0.6],
            [-10.5, -5],
            [-6, -5.2],
            [-3.4, -0.8],
          ],
          2,
          0.3,
          0.3,
        ),
      ),
    )
  },
  sleepy: (pen, put) => {
    pen.fill(
      "Closed eye",
      put(
        taper(
          [
            [-13, -3],
            [-10, 0.6],
            [-6.4, 0.6],
            [-3.4, -2.6],
          ],
          1.7,
          0.3,
          0.3,
        ),
      ),
    )
    pen.line("Lashes", put("M-11.4 -0.6L-12.6 1.4M-8.4 0.8L-8.8 2.8"), 0.5)
  },
  angry: (pen, put) => {
    pen.fill("Eye white", put("M-13.4 -5.4L-3.6 -1.2Q-5 2.2 -8.6 2.2Q-12.4 1.8 -13.4 -5.4Z"), "paper")
    pen.fill("Iris", put("M-11 -3.6Q-10.6 1.8 -8 1.8Q-5.4 1.8 -5.2 -1.6Z"), "shade")
    pen.fill("Pupil", put("M-8 -3Q-7.2 -0.6 -8 1.6Q-8.8 -0.6 -8 -3Z"))
    pen.fill(
      "Lid",
      put(
        taper(
          [
            [-14, -5.8],
            [-9, -3.8],
            [-3, -0.8],
          ],
          2.2,
          0.6,
          0.3,
        ),
      ),
    )
    pen.fill(
      "Brow tuft",
      put(
        taper(
          [
            [-15, -10.5],
            [-9.5, -8.6],
            [-4.4, -5.4],
          ],
          1.6,
          0.2,
          0.2,
        ),
      ),
    )
  },
  sly: (pen, put) => {
    pen.fill("Eye white", put("M-13 -2L-3.5 -2Q-5 2 -8.5 2Q-12 2 -13 -2Z"), "paper")
    pen.fill("Iris", put("M-10.6 -2Q-10.6 1.7 -7.6 1.7Q-4.8 1.7 -4.8 -2Z"), "shade")
    pen.fill("Pupil", put("M-7.6 -2Q-7 0 -7.6 1.6Q-8.2 0 -7.6 -2Z"))
    pen.fill(
      "Lid",
      put(
        taper(
          [
            [-13.8, -1.6],
            [-8.4, -2.8],
            [-3, -1.8],
          ],
          2.3,
          0.6,
          0.3,
        ),
      ),
    )
  },
  shocked: (pen, put) => {
    pen.body(
      "Eye white",
      put("M-13.4 -3Q-13.4 -8.6 -8.4 -8.6Q-3.4 -8.6 -3.4 -3Q-3.4 2.4 -8.4 2.4Q-13.4 2.4 -13.4 -3Z"),
      "paper",
      1.1,
    )
    pen.fill("Pupil", put("M-9.6 -3Q-9.6 -4.4 -8.4 -4.4Q-7.2 -4.4 -7.2 -3Q-7.2 -1.6 -8.4 -1.6Q-9.6 -1.6 -9.6 -3Z"))
  },
}

const mouths: Readonly<Record<string, (pen: Pen, put: (d: string) => string, ink: Paint) => void>> = {
  calm: (pen, put, ink) =>
    pen.line("Mouth", put("M0 6.3Q0 8.6 -2.6 9.2Q-4.6 9.3 -5 7.9M0 6.3Q0 8.6 2.6 9.2Q4.6 9.3 5 7.9"), 0.8, ink),
  happy: (pen, put, ink) => {
    pen.fill("Open mouth", put("M-4.4 8Q0 6.8 4.4 8Q3.4 13.4 0 13.4Q-3.4 13.4 -4.4 8Z"), ink)
    pen.fill("Tongue", put("M-2.6 11.2Q0 9.6 2.6 11.2Q1.6 13 0 13Q-1.6 13 -2.6 11.2Z"), "tone")
    pen.line("Lip", put("M0 6.3Q0 8.2 -2.8 8.6Q-4.8 8.5 -5.4 7.2M0 6.3Q0 8.2 2.8 8.6Q4.8 8.5 5.4 7.2"), 0.8, ink)
  },
  angry: (pen, put, ink) => {
    pen.fill("Hiss", put("M-6.4 7.6Q0 5.4 6.4 7.6Q4.6 15.6 0 15.6Q-4.6 15.6 -6.4 7.6Z"), ink)
    const fang = "M-5 8.1L-3.8 12L-2.8 7.7Z"
    pen.fill("Fangs", put(fang + mirror(fang)), ink === "ink" ? "paper" : "ink")
  },
  shocked: (pen, put, ink) => pen.fill("Gasp", put("M-2 9.2Q0 7.4 2 9.2Q2 12.2 0 12.2Q-2 12.2 -2 9.2Z"), ink),
}

export function catHead(pen: Pen, move: Move, look: number, mood: string, coat: unknown) {
  const paint = coatPaint(coat),
    ink = detail(coat)
  const put = (d: string) => moved(d, move)
  const face = (d: string) => moved(d, (x, y) => move(x + look * 4 * (1 - (y / 30) ** 2), y))
  pen.body("Head", put(skull), paint, 1.5)
  pen.fill(
    "Head weight",
    put(
      taper(
        [
          [16.6, -13],
          [21, -6],
          [21.4, 1],
        ],
        1.8,
        0.2,
        0.6,
      ) +
        taper(
          [
            [19.6, 9.6],
            [14, 15.6],
            [6, 18.4],
            [-4, 18.4],
          ],
          2.6,
          0.5,
          0.1,
        ),
    ),
  )
  if (coat === "calico") {
    pen.fill("Patch", put("M-18 -27L-6 -19Q-3 -14 -6 -9Q-12 -5 -20.4 -6.4Q-21 -12 -16 -14Z"), "shade")
    pen.fill("Patch", put("M15 -29Q18 -31 18 -28L16 -14Q11 -12 9 -16Q8 -18 6 -19Z"))
  }
  if (coat === "tabby") {
    pen.fill(
      "Stripes",
      face(
        taper(
          [
            [-6, -18],
            [-5, -14.5],
            [-4, -12],
          ],
          1.8,
        ) +
          taper(
            [
              [0, -19.6],
              [0, -15.6],
              [0, -12.6],
            ],
            2,
          ) +
          taper(
            [
              [6, -18],
              [5, -14.5],
              [4, -12],
            ],
            1.8,
          ),
      ) +
        put(
          taper(
            [
              [-23, 1],
              [-19, 1.6],
              [-15.6, 2.4],
            ],
            1.8,
          ) +
            mirror(
              taper(
                [
                  [-23, 1],
                  [-19, 1.6],
                  [-15.6, 2.4],
                ],
                1.8,
              ),
            ) +
            taper(
              [
                [-22, 5.4],
                [-18.6, 6],
                [-16, 6.8],
              ],
              1.5,
            ) +
            mirror(
              taper(
                [
                  [-22, 5.4],
                  [-18.6, 6],
                  [-16, 6.8],
                ],
                1.5,
              ),
            ),
        ),
    )
  }
  const inner = "M-15.6 -25.6L-14.6 -15.4L-8.6 -19.4Z"
  pen.fill("Inner ear", put(inner + mirror(inner)), coat === "black" ? "shade" : "tone")
  const tufts =
    taper(
      [
        [-10.6, -17.6],
        [-12.4, -21],
        [-13.6, -25.2],
      ],
      0.9,
    ) +
    taper(
      [
        [-13.6, -15.4],
        [-14.4, -19],
        [-15.8, -22.4],
      ],
      0.8,
    ) +
    taper(
      [
        [-8.6, -18.6],
        [-10, -20.4],
        [-11.6, -22.6],
      ],
      0.6,
    )
  pen.fill("Ear fur", put(tufts + mirror(tufts)), ink)
  if (coat === "black")
    pen.fill(
      "Rim light",
      put(
        taper(
          [
            [-16.6, -12.6],
            [-19.6, -4],
            [-19.8, 3],
          ],
          1.3,
          0.2,
          0.2,
        ),
      ),
      "paper",
    )
  const draw = eyes[mood] ?? eyes.calm!
  draw(pen, (d) => face(d), ink)
  draw(pen, (d) => face(mirror(d)), ink)
  pen.fill("Nose", face("M-2.3 3.9Q0 3 2.3 3.9L0 6.4Z"), coat === "black" ? "shade" : "ink")
  ;(mouths[mood] ?? mouths.calm!)(pen, face, ink)
  pen.fill(
    "Whisker pads",
    face("M-4.6 6.6l0.5 0l0 0.5l-0.5 0ZM-6.6 5.8l0.5 0l0 0.5l-0.5 0ZM-6.2 8l0.5 0l0 0.5l-0.5 0Z").concat(
      face(mirror("M-4.6 6.6l0.5 0l0 0.5l-0.5 0ZM-6.6 5.8l0.5 0l0 0.5l-0.5 0ZM-6.2 8l0.5 0l0 0.5l-0.5 0Z")),
    ),
    ink,
  )
  const whisker = (dy: number, reach: number) =>
    taper(
      [
        [-9, 6 + dy * 0.5],
        [-19, 5 + dy],
        [-30 * reach, 3 + dy * 2.2],
      ],
      0.9,
      0.6,
      0.1,
    )
  const whiskers = whisker(-1.6, 1) + whisker(0.6, 0.96) + whisker(2.6, 0.9)
  pen.fill("Whiskers", face(whiskers + mirror(whiskers)), "ink")
  if (coat === "black")
    pen.fill(
      "Whisker roots",
      face(
        taper(
          [
            [-9, 5],
            [-14, 4.4],
            [-19, 3.6],
          ],
          0.6,
        ) +
          mirror(
            taper(
              [
                [-9, 5],
                [-14, 4.4],
                [-19, 3.6],
              ],
              0.6,
            ),
          ),
      ),
      "paper",
    )
}
