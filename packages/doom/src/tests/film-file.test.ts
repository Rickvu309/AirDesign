import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { type FilmTrack, joined, movieFile, mp3File, oggFile, wavFile } from "../testing/film-files.js"
import { filmFaults, filmFileLimits, readFilmFile } from "../index.js"

const read = (bytes: Uint8Array, size = bytes.length) =>
  readFilmFile(size, async (at, length) => bytes.subarray(at, at + length))

const picture = { role: "vide", codec: "avc1", seconds: 4 } as const satisfies FilmTrack
const voice = { role: "soun", codec: "mp4a", seconds: 5 } as const satisfies FilmTrack

describe("what a film's sound or video file is, read from its bytes", () => {
  it.each([
    ["a WAV", wavFile({ seconds: 2 }), { kind: "sound", type: "audio/wav", seconds: 2 }],
    ["an MP3", mp3File(100), { kind: "sound", type: "audio/mpeg", seconds: 2.612 }],
    ["an Ogg", oggFile(3), { kind: "sound", type: "audio/ogg", seconds: 3 }],
    ["an M4A", movieFile([voice]), { kind: "sound", type: "audio/mp4", seconds: 5 }],
    [
      "an M4A with a cover picture",
      movieFile([{ ...picture, codec: "jpeg" }, voice]),
      { kind: "sound", type: "audio/mp4", seconds: 5 },
    ],
    [
      "an MP4 with sound",
      movieFile([picture, voice]),
      { kind: "video", type: "video/mp4", seconds: 4, width: 640, height: 360, sound: true },
    ],
    [
      "a phone's video held upright",
      movieFile([{ ...picture, turned: true }], { brand: "qt  " }),
      { kind: "video", type: "video/quicktime", seconds: 4, width: 360, height: 640, sound: false },
    ],
  ])("reads %s", async (_name, bytes, file) => {
    expect(await read(bytes)).toEqual(file)
  })

  it.each([
    ["words", Uint8Array.from("not a sound, only some words", (letter) => letter.charCodeAt(0)), "type"],
    ["an empty file", new Uint8Array(), "type"],
    ["a WAV with no sound in it", wavFile({ seconds: 0 }), "type"],
    ["a WAV only old Windows plays", wavFile({ code: 2 }), "codec"],
    ["noise named as an MP3", joined(mp3File(4), new Uint8Array(5_000).fill(7)), "type"],
    ["an MP4 cut short", movieFile([picture]).subarray(0, 60), "type"],
    ["an MP4 made of empty boxes", movieFile([picture], { empty: 200 }), "type"],
    ["an MP4 recorded in pieces", movieFile([picture], { pieces: true }), "type"],
    ["a video some browsers cannot show", movieFile([{ ...picture, codec: "hvc1" }]), "codec"],
    ["a sound some browsers cannot play", movieFile([{ ...voice, codec: "alac" }]), "codec"],
    ["a video past 4K", movieFile([{ ...picture, width: 4096, height: 2304 }]), "pixels"],
    ["a video past a minute", movieFile([{ ...picture, seconds: 61 }]), "length"],
    ["a sound past ten minutes", movieFile([{ ...voice, seconds: 601 }]), "length"],
  ])("refuses %s", async (_name, bytes, fault) => {
    expect(await read(bytes)).toBe(fault)
  })

  it("keeps a video of a minute, and one that runs a few frames over", async () => {
    expect(await read(movieFile([{ ...picture, seconds: 60 }]))).toMatchObject({ seconds: 60 })
    expect(await read(movieFile([{ ...picture, seconds: 60.2 }]))).toMatchObject({ seconds: 60.2 })
  })

  it("holds sound to its own size, inside a WAV or an M4A, and video to a larger one", async () => {
    const wav = wavFile({ seconds: 2 })
    expect(await read(wav, filmFileLimits.sound + 1)).toBe("size")
    const media = filmFileLimits.sound
    expect(await read(movieFile([voice], { media }))).toBe("size")
    expect(await read(movieFile([picture], { media }))).toMatchObject({ kind: "video" })
    expect(await read(movieFile([picture]), filmFileLimits.video + 1)).toBe("size")
  })

  it("answers for any damaged file, never throws, and reads no part past the end", async () => {
    const files = {
      wav: wavFile({ seconds: 1 }),
      mp3: mp3File(5),
      ogg: oggFile(1),
      video: movieFile([picture, voice]),
      m4a: movieFile([voice]),
    }
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...(Object.keys(files) as (keyof typeof files)[])),
        fc.array(fc.tuple(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), fc.nat(255)), {
          maxLength: 6,
        }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        async (name, changes, kept) => {
          const file = files[name]
          const bytes = file.slice(0, Math.ceil(file.length * Math.max(kept, 0.05)))
          for (const [at, value] of changes) bytes[Math.floor(at * bytes.length)] = value
          const found = await readFilmFile(bytes.length, async (at, length) => {
            expect(at + length).toBeLessThanOrEqual(bytes.length)
            return bytes.subarray(at, at + length)
          })
          if (typeof found === "string") expect(filmFaults).toContain(found)
          else expect(found.seconds).toBeGreaterThan(0)
        },
      ),
      { numRuns: 1_500 },
    )
  })
})
