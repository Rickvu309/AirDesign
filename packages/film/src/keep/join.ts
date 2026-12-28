import {
  AudioBufferSource,
  type AudioCodec,
  BufferTarget,
  canEncodeAudio,
  EncodedPacket,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
  type VideoCodec,
} from "mediabunny"
import { partsOf } from "./alike.js"
import type { Piece, Quality } from "./pieces.js"
import { type Head, settingsOf } from "./store.js"

const rate = 48_000
const soundBits = 256e3
const mostLate = 0.2
const codec: AudioCodec = "aac"

const familyOf = ({ codec }: Head): VideoCodec =>
  codec.startsWith("avc") ? "avc" : codec.startsWith("av01") ? "av1" : "vp9"

const bufferOf = (channels: number, length: number) =>
  new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, length), sampleRate: rate })

async function soundFile(sound: AudioBuffer): Promise<ArrayBuffer> {
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat(), target })
  const track = new AudioBufferSource({ codec, bitrate: soundBits })
  output.addAudioTrack(track)
  await output.start()
  await track.add(sound)
  await output.finalize()
  if (target.buffer === null) throw new Error("no sound file")
  return target.buffer
}

async function lateness(): Promise<number> {
  const at = rate / 2
  const click = bufferOf(2, rate)
  for (const channel of [0, 1]) click.getChannelData(channel).fill(0.9, at, at + 480)
  const file = await soundFile(click)
  const heard = await new OfflineAudioContext(2, rate, rate).decodeAudioData(file).catch(() => null)
  if (heard === null) return 0
  const data = heard.getChannelData(0)
  const first = data.findIndex((value) => Math.abs(value) > 0.4)
  return first < 0 ? 0 : (first - at) / rate
}

function shifted(sound: AudioBuffer, late: number): AudioBuffer {
  const skip = Math.round(late * rate)
  if (skip <= 0 || late > mostLate) return sound
  const early = bufferOf(sound.numberOfChannels, sound.length - skip)
  for (let channel = 0; channel < sound.numberOfChannels; channel++)
    early.copyToChannel(sound.getChannelData(channel).subarray(skip), channel)
  return early
}

let choosing: Promise<number> | null = null

async function chosen(): Promise<number> {
  if (!(await canEncodeAudio(codec, { numberOfChannels: 2, sampleRate: rate, bitrate: soundBits }))) {
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder")
    registerAacEncoder()
  }
  return lateness()
}

export async function voiceLateness(): Promise<number> {
  choosing ??= chosen()
  try {
    return await choosing
  } catch (error) {
    choosing = null
    throw error
  }
}

export async function join(
  pieces: readonly Piece[],
  fps: number,
  quality: Quality,
  sound: AudioBuffer | null,
  signal?: AbortSignal,
): Promise<Blob> {
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target })
  let video: EncodedVideoPacketSource | null = null
  const late = sound === null ? 0 : await voiceLateness()
  const track = sound === null ? null : new AudioBufferSource({ codec, bitrate: soundBits })
  let sequence = 0
  for (const part of await partsOf(pieces, quality, fps, signal)) {
    signal?.throwIfAborted()
    const { head, packets } = await part.load()
    if (video === null) {
      video = new EncodedVideoPacketSource(familyOf(head))
      output.addVideoTrack(video, { frameRate: fps })
      if (track !== null) output.addAudioTrack(track)
      await output.start()
    }
    for (const [index, data] of packets.entries()) {
      const time = head.times[index]!
      if (time >= part.frames) continue
      const type = head.keys[index] === 1 ? "key" : "delta"
      const packet = new EncodedPacket(data, type, (part.at + time) / fps, 1 / fps, sequence)
      await video.add(packet, sequence++ === 0 ? { decoderConfig: settingsOf(head) } : undefined)
    }
  }
  signal?.throwIfAborted()
  if (sound !== null && track !== null) await track.add(shifted(sound, late))
  await output.finalize()
  if (target.buffer === null) throw new Error("no film file")
  return new Blob([target.buffer], { type: "video/mp4" })
}
