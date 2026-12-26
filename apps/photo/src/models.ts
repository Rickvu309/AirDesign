import path from "node:path"
import { InferenceSession, Tensor } from "onnxruntime-node"

import { cutOutSide, type Matte } from "./cut-out.ts"
import { eraseSide, type Fill } from "./erase.ts"
import type { ChildSetup, MatteModel } from "./photo-wire.ts"

export type Run = (feeds: Record<string, Tensor>) => Promise<Float32Array>
type Reader = "geocalib" | "depth" | "features" | "kind" | "sun"
export type Runs = (
  model: Reader,
  feeds: Record<string, Tensor>,
  outputs?: readonly string[],
) => Promise<readonly Float32Array[]>

async function openSession(model: string, { models, threads }: ChildSetup) {
  return InferenceSession.create(path.join(models, `${model}.onnx`), {
    intraOpNumThreads: threads,
    interOpNumThreads: 1,
    executionProviders: ["cpu"],
    enableCpuMemArena: false,
    enableMemPattern: true,
    logSeverityLevel: 3,
  })
}

const numbersIn = (model: string, answer: Tensor | undefined): Float32Array => {
  if (answer?.type !== "float32" && answer?.type !== "float16") throw new Error(`${model} gave no numbers`)
  return Float32Array.from(answer.data as ArrayLike<number>)
}

export async function openModel(setup: ChildSetup): Promise<Run> {
  const { model } = setup
  const session = await openSession(model, setup)
  return async (feeds) => numbersIn(model, (await session.run(feeds))[session.outputNames[0] ?? ""])
}

export function readersOf(setup: ChildSetup): Runs {
  const opened = new Map<Reader, Promise<InferenceSession>>()
  return async (model, feeds, outputs) => {
    const opening = opened.get(model) ?? openSession(model, setup)
    opened.set(model, opening)
    const session = await opening
    const answer = await session.run(feeds)
    return (outputs ?? session.outputNames).map((name) => numbersIn(model, answer[name]))
  }
}

type Scale = { readonly mean: readonly number[]; readonly spread: readonly number[] }

const scales: Record<MatteModel, Scale & { readonly input: string }> = {
  birefnet: { input: "image", mean: [0.485, 0.456, 0.406], spread: [0.229, 0.224, 0.225] },
  ben2: { input: "input.1", mean: [0, 0, 0], spread: [1, 1, 1] },
  lucida: { input: "image", mean: [0.485, 0.456, 0.406], spread: [0.229, 0.224, 0.225] },
}

export function matteWith(model: MatteModel, run: () => Promise<Run>): Matte {
  const { input, mean, spread } = scales[model]
  return async (image) => {
    const each = image.length / 3
    const samples = new Float32Array(image.length)
    for (let channel = 0; channel < 3; channel += 1)
      for (let at = 0; at < each; at += 1)
        samples[channel * each + at] = (image[at * 3 + channel]! / 255 - mean[channel]!) / spread[channel]!
    return (await run())({ [input]: new Tensor("float32", samples, [1, 3, cutOutSide, cutOutSide]) })
  }
}

export const fillWith =
  (run: () => Promise<Run>): Fill =>
  async (image, hole) =>
    (await run())({
      image: new Tensor("float32", image, [1, 3, eraseSide, eraseSide]),
      mask: new Tensor("float32", hole, [1, 1, eraseSide, eraseSide]),
    })
