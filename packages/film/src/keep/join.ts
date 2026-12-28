import {
  AudioBufferSink,
  AudioBufferSource,
  type AudioCodec,
  BufferSource,
  BufferTarget,
  canEncodeAudio,
  EncodedPacket,
  EncodedVideoPacketSource,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  type VideoCodec,
} from "mediabunny"
import { later } from "../later.js"
import { partsOf } from "./alike.js"
import type { Piece, Quality } from "./pieces.js"
import { refuseBlack } from "./proof.js"
import { type Head, settingsOf } from "./store.js"

const rate = 48_000
const soundBits = 256e3
const mostLate = 0.2
const packetLong = 1024
const codec: AudioCodec = "aac"

const familyOf = ({ codec }: Head): VideoCodec =>
  codec.startsWith("avc") ? "avc" : codec.startsWith("av01") ? "av1" : "vp9"

const bufferOf = (channels: number, length: number) =>
  new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, length), sampleRate: rate })

async function pour(track: AudioBufferSource, sound: AudioBuffer, signal?: AbortSignal) {
  for (let at = 0; at < sound.length; at += packetLong) {
    signal?.throwIfAborted()
    const part = bufferOf(sound.numberOfChannels, Math.min(packetLong, sound.length - at))
    for (let channel = 0; channel < sound.numberOfChannels; channel++)
      part.copyToChannel(sound.getChannelData(channel).subarray(at, at + part.length), channel)
    await track.add(part)
  }
}

async function soundFile(sound: AudioBuffer): Promise<ArrayBuffer> {
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat(), target })
  const track = new AudioBufferSource({ codec, bitrate: soundBits })
  output.addAudioTrack(track)
  await output.start()
  await pour(track, sound)
  await output.finalize()
  if (target.buffer === null) throw new Error("no sound file")
  return target.buffer
}

async function lateness(): Promise<number> {
  const at = rate / 2
  const click = bufferOf(2, rate)
  for (const channel of [0, 1]) click.getChannelData(channel).fill(0.9, at, at + 480)
  const file = await soundFile(click)
  const input = new Input({ formats: [MP4], source: new BufferSource(file) })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (track === null) return 0
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
      const first = buffer.getChannelData(0).findIndex((value) => Math.abs(value) > 0.4)
      if (first >= 0) return timestamp + (first - at) / rate
    }
  } catch {
    return 0
  } finally {
    input.dispose()
  }
  return 0
}

function shifted(sound: AudioBuffer, late: number): AudioBuffer {
  const skip = Math.round(late * rate)
  if (skip <= 0 || late > mostLate) return sound
  const early = bufferOf(sound.numberOfChannels, sound.length - skip)
  for (let channel = 0; channel < sound.numberOfChannels; channel++)
    early.copyToChannel(sound.getChannelData(channel).subarray(skip), channel)
  return early
}

const atOnce = 100
let choosing: Promise<number> | null = null

async function chosen(): Promise<number> {
  if (!(await canEncodeAudio(codec, { numberOfChannels: 2, sampleRate: rate, bitrate: soundBits }))) {
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder")
    registerAacEncoder()
  }
  return lateness()
}

async function voiceLateness(): Promise<number> {
  choosing ??= chosen()
  try {
    return await choosing
  } catch (error) {
    choosing = null
    throw error
  }
}

export const fetchVoice = (): void => {
  voiceLateness().catch(() => undefined)
}

type Wait = { readonly signal?: AbortSignal; readonly onWait?: () => void }

async function voiceReady({ signal, onWait }: Wait): Promise<number> {
  signal?.throwIfAborted()
  const stopped = later<never>()
  const stop = () => {
    stopped.reject(signal?.reason)
  }
  const slow = setTimeout(() => onWait?.(), atOnce)
  signal?.addEventListener("abort", stop, { once: true })
  try {
    return await Promise.race([voiceLateness(), stopped.promise])
  } finally {
    clearTimeout(slow)
    signal?.removeEventListener("abort", stop)
  }
}

export async function join(
  pieces: readonly Piece[],
  fps: number,
  quality: Quality,
  sound: AudioBuffer | null,
  wait: Wait = {},
): Promise<Blob> {
  const { signal } = wait
  await refuseBlack(pieces, signal)
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target })
  let video: EncodedVideoPacketSource | null = null
  const late = sound === null ? 0 : await voiceReady(wait)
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
  if (sound !== null && track !== null) await pour(track, shifted(sound, late), signal)
  await output.finalize()
  if (target.buffer === null) throw new Error("no film file")
  return new Blob([target.buffer], { type: "video/mp4" })
}
