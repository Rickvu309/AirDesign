import { Matrix4, Quaternion, Vector3 } from "three"
import type { Eye } from "../pose/eye.js"
import { clamp, mix, radians, smooth } from "../pose/numbers.js"
import type { Beats, Thing } from "./thing.js"

const filling = 0.55
const lens = 70
const outrun = 0.385
const lying = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)

const span = (value: number, from: number, to: number) => clamp((value - from) / (to - from))

function sprung(seconds: number, hertz: number, damping: number): number {
  if (seconds <= 0) return 0
  const pull = hertz * 2 * Math.PI
  const ring = pull * Math.sqrt(1 - damping * damping)
  const fade = Math.exp(-damping * pull * seconds)
  return 1 - fade * (Math.cos(ring * seconds) + ((damping * pull) / ring) * Math.sin(ring * seconds))
}

export function splitting(thing: Thing, { splits, wave, second }: Beats, ratio: number) {
  const { width, height, deep } = thing
  const stride = [width * 1.06, height * 1.06] as const
  const degrees = 2 * Math.atan(18 / lens / (16 / 9))
  const seen = 2 * Math.tan(degrees / 2)
  const near = Math.max(height / filling, width / filling / ratio) / seen
  const place = new Matrix4()
  const at = new Vector3()
  const axis = new Vector3()
  const turn = new Quaternion()
  const size = new Vector3().setScalar(thing.size)
  const half = 2 ** (splits.length / 2)
  let [across, down] = [1, 1]
  const sideways = splits.map((_, doubling) => {
    const wider = doubling === 0 ? ratio >= 1 : (across * stride[0]) / (down * stride[1]) < ratio
    if (wider) across *= 2
    else down *= 2
    return wider
  })

  const zoom = (beat: number) =>
    splits.reduce(
      (sum, split, doubling) => sum + smooth(span(beat, split - 0.18, (splits[doubling + 1] ?? split + 0.27) + 0.27)),
      0,
    )
  const away = (beat: number) =>
    near * 2 ** (Math.max(0, zoom(beat) - 0.15) * outrun) * (1 + 0.1 * smooth(span(beat, 0, 0.55)))

  let shown = 1
  return {
    open: (beat: number) => mix(1, 1.8, smooth(zoom(beat) / 5)),
    pose(beat: number, fresh: boolean, put: (place: Matrix4, index: number, size: number) => void) {
      if (fresh) shown = (2 * thing.radius) / (away(beat) * seen)
      const born = splits.filter((split) => beat >= split).length
      const gone = splits
        .slice(0, born)
        .map((split, doubling) => sprung((beat - split) / second, 3.3 + 0.3 * doubling, 0.62))
      for (let index = 0; index < 2 ** born; index++) {
        let [x, z, under, tilt] = [0, 0, 0, 0]
        for (let doubling = 0; doubling < born; doubling++) {
          const second = ((index >> doubling) & 1) === 1
          const side = second ? 0.5 : -0.5
          const done = gone[doubling]!
          if (sideways[doubling]) x = x * (1 + done) + side * done
          else z = z * (1 + done) + side * done
          if (second) under = Math.max(under, 1 - done)
          tilt = Math.max(tilt, 4 * done * (1 - done))
        }
        const far = Math.hypot(x, z)
        const ripple = span(beat, wave - 1 + (far / half) * 0.55, wave - 0.36 + (far / half) * 0.55)
        at.set(x * stride[0], deep * (1 - 2 * under) + 4 * ripple * (1 - ripple) * thing.radius * 1.5, z * stride[1])
        axis.set(far > 0 ? z / far : 1, 0, far > 0 ? -x / far : 0)
        turn.setFromAxisAngle(axis, tilt * 0.3).multiply(lying)
        put(place.compose(at, turn, size).multiply(thing.centred), index, shown)
      }
    },
    eye(beat: number): Eye {
      const far = away(beat) + deep
      const drift = mix(-0.02, 0.02, beat / wave)
      return {
        at: new Vector3(0, far, 0),
        look: new Vector3(0, 0, 0),
        up: new Vector3(Math.sin(drift), 0, -Math.cos(drift)),
        degrees: degrees / radians,
        focus: far - deep,
        step: 1,
        lens: 24 / (11 * far),
      }
    },
    reach: (beat: number) => ({
      at: new Vector3(0, 0, 0),
      radius: Math.max(thing.radius * 4, away(beat) * seen * Math.max(1, ratio) * 0.62),
    }),
  }
}
