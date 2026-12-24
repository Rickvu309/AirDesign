import path from "node:path"
import { InferenceSession, Tensor } from "onnxruntime-node"

import { cutOutSide, type Matte } from "./cut-out.ts"
import { eraseSide, type Fill } from "./erase.ts"
import type { ChildSetup, MatteModel } from "./photo-wire.ts"

export type Run = (feeds: Record<string, Tensor>) => Promise<Float32Array>

export async function openModel({ model, models, threads }: ChildSetup): Promise<Run> {
  const session = await InferenceSession.create(path.join(models, `${model}.onnx`), {
    intraOpNumThreads: threads,
    interOpNumThreads: 1,
    executionProviders: ["cpu"],
    enableCpuMemArena: false,
    enableMemPattern: true,
    logSeverityLevel: 3,
  })
  const [output] = session.outputNames
  return async (feeds) => {
    const answer = output === undefined ? undefined : (await session.run(feeds))[output]
    if (answer?.type !== "float32" && answer?.type !== "float16") throw new Error(`${model} gave no picture`)
    return Float32Array.from(answer.data as ArrayLike<number>)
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
