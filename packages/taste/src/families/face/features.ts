import { faceArt, expressionNames, eyeStyles } from "../manga/index.js"
import type { Values, Stroke } from "../shapes/index.js"
import { choice, part, pen, range, resize, toggle, wash } from "./pen.js"

const { art, eye, openEye, eyebrow, mouthOf, landmarkAt, ear, extras, silhouette, warp } = faceArt
const expression = choice(expressionNames)
const style = choice(eyeStyles)
const weight = range(0.6, 1.5, 1)
const gaze = range(-1, 1, 0)
const yaw = range(0, 90, 0)
const eyesOf = (v: Values) =>
  eye(
    v.style as keyof typeof art.styles,
    v.expression as keyof typeof art.acting,
    [Number(v.gaze ?? 0), Number(v.gazeY ?? 0)],
    1,
    false,
    true,
  )
const onPaper = (strokes: readonly Stroke[]) =>
  strokes.flatMap((s) => (s.fill === "shade" || s.fill === "tone" ? [wash(s.name + " base", s.d, "paper"), s] : [s]))
const irisOf = (v: Values) => openEye([], [0, 0], [43 * Number(v.aspect), 47], v.reverse ? -1 : 1)
const nose = art.nose
const faceViews = choice(["three-quarter", "front", "profile"])

const brows = {
  arched: "M-.58 .1Q-.34 -.17 -.04 -.09Q.33 -.02 .47 .04Q.36 .075 -.11 -.025Q-.36 -.07 -.58 .1Z",
  straight: "M-.58 .02Q-.34 -.06 .31 -.02L.47 .04Q.35 .08 .1 .04Q-.2 0 -.58 .02Z",
  thick: "M-.58 .05Q-.31 -.15 -.07 -.09L.38 -.04L.48 .05Q.37 .12 .13 .07L-.29 .01Z",
  thin: "M-.58 .1Q-.28 -.13 .03 -.05L.48 .04Q.39 .07 -.05 -.027Q-.28 -.08 -.58 .1Z",
  angled: "M-.58 .12L-.27 -.12L.36 -.018L.47 .04Q.37 .08 -.27 -.036Z",
}
const lights = {
  round: "M-29 -16C-29 -36 -2 -35 -2 -19C-2 -1 -29 1 -29 -16Z",
  star: "M-12 -39Q-9 -17 9 -16Q-10 -12 -13 8Q-16 -13 -34 -13Q-16 -17 -12 -39ZM16 6Q18 14 25 14Q18 16 16 23Q15 16 8 16Q15 14 16 6Z",
  "window-pane":
    "M-26 -24Q-18 -32 -10 -33L-8 -18L-29 -12ZM-7 -33L4 -34L8 -23L-4 -19ZM-29 -9L-7 -15L-5 -5L-28 2ZM-3 -16L9 -20L12 -11L-2 -6Z",
}
export const features = {
  eye: part(
    "An inked eye with a cropped iris, lower lashes and two reflections",
    [100, 90],
    { style, expression, gaze, gazeY: gaze, yaw, brow: toggle(false) },
    (v) =>
      resize(
        onPaper(eyesOf(v).filter((s) => v.brow || s.name !== "Brow")),
        82,
        -0.06,
        v.brow ? -0.22 : 0,
        landmarkAt(Number(v.yaw))(art.landmarks.nearSpan),
      ),
  ),
  brow: part(
    "A tapered brow with fine hairs at the bridge and a choice of arch",
    [100, 44],
    { style: choice(Object.keys(brows)), expression, weight, arch: range(-1, 1, 0) },
    (v) => {
      const beat = v.expression as keyof typeof art.acting
      const hair = "M.22 .03Q.35 .04 .47 .09Q.32 .063 .22 .03ZM.31 0L.49 .028L.38 -.007ZM.31 .018L.52 .06L.4 .013Z"
      return [brows[v.style as keyof typeof brows], hair].map((outline, i) =>
        wash(
          i ? "Brow hairs" : "Brow",
          warp(eyebrow(beat, outline).d, (x, y) => [
            (x + 0.035) * 91,
            (y + art.acting[beat].brow) * 91 * Number(v.weight) - Number(v.arch) * (1 - 4 * x * x) * 10,
          ]),
        ),
      )
    },
  ),
  iris: part(
    "An iris with a dark pupil, a pool of shade and a reflected crescent",
    [90, 100],
    { aspect: range(0.6, 1.1, 0.93), reverse: toggle(false), light: toggle() },
    (v) => onPaper(irisOf(v).filter((s) => v.light || s.name !== "Catchlight")),
  ),
  catchlight: part(
    "An eye reflection on a dark iris. Turn off iris for the white glint alone",
    [94, 100],
    { style: choice(["window-pane", "round", "star", "double"]), reverse: toggle(false), iris: toggle() },
    (v) => {
      const source = irisOf({ ...v, aspect: 1 })
      const glint =
        v.style === "double"
          ? warp(
              source
                .find((s) => s.name === "Catchlight")!
                .d.split("M")
                .slice(0, 3)
                .join("M"),
              (x, y) => [x * 0.87, y * 0.87],
            )
          : warp(lights[v.style as keyof typeof lights], (x, y) => [v.reverse ? -x : x, y])
      return [...(v.iris ? [source[0]!] : []), wash("Reflections", glint, "paper")]
    },
  ),
  lashes: part(
    "Upper eyelid with a heavy outer wing and a tapered lash fan",
    [100, 55],
    { style, expression, weight },
    (v) =>
      resize(
        eyesOf(v).filter((s) => s.name === "Upper lid" || s.name === "Lash tips"),
        82,
        -0.07,
        -0.11,
        1,
        Number(v.weight),
      ),
  ),
  mouth: part(
    "A mouth in expression, with teeth, tongue or a lip shadow",
    [100, 62],
    { expression: choice(["grin", ...expressionNames.filter((n) => n !== "grin")]), yaw, opening: range(0.45, 1.3, 1) },
    (v) => {
      const source = mouthOf(v.expression as keyof typeof art.acting)
      return resize(onPaper(source), 82, 0, 0.05, landmarkAt(Number(v.yaw))(art.landmarks.mouthSpan), Number(v.opening))
    },
  ),
  nose: part(
    "A nose drawn from the front, three-quarter view or profile",
    [84, 100],
    { view: faceViews, shadow: toggle(), weight },
    (v) => {
      const profile = v.view === "profile"
      const front = v.view === "front"
      const shade = front ? nose.shadow : nose.side
      const accent = front
        ? wash("Nostril", nose.tip)
        : profile
          ? wash("Nostril", nose.nostril)
          : pen("Bridge", nose.bridge, 0.0035)
      const strokes = [...(v.shadow ? [wash("Nose plane", shade, "tone")] : []), accent]
      if (profile)
        strokes.push(
          wash(
            "Nose edge",
            "M-.044 .108Q-.036 .124 .044 .184Q.05 .194 .035 .2L-.011 .215Q-.008 .205 .034 .192Q-.039 .131 -.044 .108Z",
          ),
        )
      return resize(
        strokes.map((s) =>
          s.width
            ? { ...s, width: s.width * Number(v.weight) }
            : s.fill === "ink"
              ? { ...s, stroke: "ink", width: 0.002 * Number(v.weight) }
              : s,
        ),
        profile ? 850 : 1100,
        0,
        profile ? 0.162 : 0.18,
      )
    },
  ),
  ear: part(
    "A curling ear rim, with a recessed concha and two inner folds",
    [65, 100],
    { breadth: range(0.65, 1.4, 1), shadow: toggle(), point: range(0, 1, 0) },
    (v) =>
      resize(
        ear
          .filter((s) => s.name !== "Concha" || v.shadow)
          .map((s) => ({
            ...s,
            d: warp(s.d, (x, y) => [
              x + Math.min(0, y) * Number(v.point) * 0.35,
              y + Math.min(0, y) * Number(v.point) * 0.4,
            ]),
          })),
        475,
        -0.008,
        0,
        Number(v.breadth),
      ),
  ),
  tear: part(
    "A clear teardrop with a white glint and an optional streak",
    [68, 100],
    { length: range(0.6, 1.22, 1), streak: toggle(false), shadow: toggle() },
    (v) => {
      const drop = "M1 -47C3 -23 29 -3 29 18C29 54 -25 59 -29 21C-31 1 -6 -19 1 -47Z"
      const shade = "M5 -23C12 -7 25 5 25 20C23 44 -9 53 -22 26Q-4 39 7 20Q15 10 5 -23Z"
      const gleam = "M13 22C20 17 24 20 19 26Q10 37 1 35Q8 32 13 22ZM12 14Q14 9 17 13Q18 18 12 14Z"
      const wet = [
        pen("Tear", drop, 2.6, "paper"),
        ...(v.shadow ? [wash("Water", shade, "shade"), wash("Wet light", gleam, "paper")] : []),
        wash("Glassy rim", "M-26 21Q-29 8 -11 -13Q-21 3 -26 21ZM-27 26Q-18 49 6 45Q-17 51 -27 26Z"),
      ]
      if (!v.streak) return resize(wet, 1, 0, 0, 1, Number(v.length))
      const streak = pen("Streak", "M-14 -48Q5 -32 0 -6Q9 -24 -6 -49", 1.6, "paper")
      const bead = extras.cry.find((s) => s.name === "Tear bead")!
      return resize(
        [streak, ...resize([bead], 48, -0.29, 1.1), ...resize(wet, 0.62, 0, -29)],
        1,
        0,
        0,
        1,
        Number(v.length),
      )
    },
  ),
  "cheek-blush": part(
    "A soft patch of cheek tone with slanted blush hatching",
    [100, 35],
    { tone: toggle(), depth: range(0.65, 1.6, 1), weight },
    (v) =>
      resize(
        extras.embarrassed
          .filter((s) => v.tone || s.name !== "Flush")
          .map((s) => (s.width ? { ...s, width: s.width * Number(v.weight) } : s)),
        99,
        -0.12,
        0.54,
        1,
        Number(v.depth),
      ),
  ),
  "jaw-line": part(
    "Cheek, chin and jaw contour turning from front to profile",
    [100, 63],
    { yaw, weight, depth: range(0.65, 1.25, 1) },
    (v) => {
      const d = silhouette(Number(v.yaw))
      const cheek = d.slice(0, d.indexOf("Q")).split(" ").slice(-2).join(" ")
      return resize(
        [pen("Jaw", "M" + cheek + d.slice(d.indexOf("Q"), d.lastIndexOf("C")), art.pens.jaw * Number(v.weight))],
        121,
        0,
        0.24,
        1,
        Number(v.depth),
      )
    },
  ),
}
