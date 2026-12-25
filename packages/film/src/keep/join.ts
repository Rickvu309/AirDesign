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
import type { Piece } from "./pieces.js"
import { type Head, kept } from "./store.js"

const rate = 48_000
const soundBits = 256e3
const mostLate = 0.2

const familyOf = ({ codec }: Head): VideoCodec =>
  codec.startsWith("avc") ? "avc" : codec.startsWith("av01") ? "av1" : "vp9"

const bufferOf = (channels: number, length: number) =>
  new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, length), sampleRate: rate })

async function soundFile(codec: AudioCodec, sound: AudioBuffer): Promise<ArrayBuffer> {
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

async function lateness(codec: AudioCodec): Promise<number> {
  const at = rate / 2
  const click = bufferOf(2, rate)
  for (const channel of [0, 1]) click.getChannelData(channel).fill(0.9, at, at + 480)
  const heard = await new OfflineAudioContext(2, rate, rate).decodeAudioData(await soundFile(codec, click))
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

type Voice = { readonly codec: AudioCodec; readonly late: number }
let choosing: Promise<Voice> | null = null

async function chosen(): Promise<Voice> {
  const native = await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: rate, bitrate: soundBits })
  return native ? { codec: "aac", late: await lateness("aac") } : { codec: "opus", late: 0 }
}

async function voiceOf(): Promise<Voice> {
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
  sound: AudioBuffer | null,
  signal?: AbortSignal,
): Promise<Blob> {
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target })
  let video: EncodedVideoPacketSource | null = null
  const voice = sound === null ? null : await voiceOf()
  const track = voice === null ? null : new AudioBufferSource({ codec: voice.codec, bitrate: soundBits })
  let sequence = 0
  for (const piece of pieces) {
    signal?.throwIfAborted()
    const held = await kept(piece.key)
    if (held === null) throw new Error("a drawn piece is gone")
    const { head, body } = held
    if (video === null) {
      video = new EncodedVideoPacketSource(familyOf(head))
      output.addVideoTrack(video, { frameRate: fps })
      if (track !== null) output.addAudioTrack(track)
      await output.start()
    }
    let at = 0
    for (const [index, size] of head.sizes.entries()) {
      const data = body.subarray(at, (at += size))
      const time = head.times[index]!
      if (time >= piece.frames) continue
      const type = head.keys[index] === 1 ? "key" : "delta"
      const packet = new EncodedPacket(data, type, (piece.at + time) / fps, 1 / fps, sequence)
      await video.add(packet, sequence++ === 0 ? { decoderConfig: settingsOf(head) } : undefined)
    }
  }
  if (sound !== null && track !== null) await track.add(shifted(sound, voice?.late ?? 0))
  await output.finalize()
  if (target.buffer === null) throw new Error("no film file")
  return new Blob([target.buffer], { type: "video/mp4" })
}

const settingsOf = ({ codec, width, height, description, colorSpace }: Head): VideoDecoderConfig => ({
  codec,
  codedWidth: width,
  codedHeight: height,
  ...(description !== undefined && { description: new Uint8Array(description) }),
  ...(colorSpace !== undefined && { colorSpace }),
})
