import { expect, it } from "vitest"
import { shapeAsked } from "./film-shape-words"

const says = (shape: string | undefined, all: readonly string[]) =>
  expect(all.map((words) => [words, shapeAsked(words)])).toEqual(all.map((words) => [words, shape]))

it("reads the shape from the place a video is for", () => {
  says("tall", [
    "need something for instagram",
    "Cactusy tells you when to water. Need something for Instagram",
    "Make a launch video for my app Cactusy for TikTok",
    "make a reel for my bakery app",
    "An Instagram story about the new calendar",
    "15 seconds, for Reels",
    "I want to post it on Instagram",
    "For IG: our new widget",
    "làm video cho instagram",
    "đăng lên tiktok",
    "a YouTube Shorts video",
    "Make a video for my app that reminds you to water plants, for Instagram",
    "Help me make a video for Instagram",
    "Can you help me make a TikTok video?",
    "Let’s make a video for TikTok",
    "Make a video for my coffee shop for Instagram",
    "I need a video that I can post on Instagram",
    "a video from this screenshot for Instagram",
    "Make an Instagram ad for our website",
    "Make a TikTok",
    "make me a tiktok about our new calendar",
    "Instagram",
    "Reel for our summer sale",
    "I need a short for YouTube",
    "turn this landscape video into a tiktok",
    "Make a video from my landscape video for TikTok",
    "a video for our Instagram page",
  ])
  says("wide", [
    "a video for our website",
    "Launch video for X",
    "a video for the landing page",
    "a Product Hunt launch",
  ])
})

it("takes the shape itself before the place", () => {
  says("square", [
    "a square video for Instagram",
    "for instagram, 1:1",
    "make it square",
    "in 1:1 please",
    "video vuông cho instagram",
  ])
  says("tall", [
    "a vertical video for our website",
    "9:16 please",
    "Make it upright",
    "làm video dọc",
    "a 15s vertical teaser",
    "in portrait mode",
    "video 9:16",
    "no square video, tall",
    "convert this square video to vertical",
  ])
  says("wide", ["16:9 for tiktok"])
})

it("leaves the shape to Aira when a place is only what the app is about, or two shapes are meant", () => {
  says(undefined, [
    "Make the launch film",
    "An app that schedules posts for Instagram",
    "Orders from Instagram land in one inbox",
    "It lets you post to Instagram",
    "a video for Instagram and one for our website",
    "upright and square: 9:16 and 1:1",
    "make it square and upright",
    "Tell the story of a farmer",
    "Our calendar app for shift workers",
    "Fix the square root in the second shot",
    "captions for instagram in one tap",
    "Book 1:1 meetings in a tap",
    "The app for vertical farms",
    "Portrait photos, sorted by face",
    "For landscape gardeners",
    "It fits square tiles into any room",
    "Launch film for Buffer. Post to Instagram and TikTok from one place",
    "Run ads on Instagram without an agency",
    "Show how it manages your posts on Instagram",
    "The inbox for Instagram sellers",
    "Our tool for TikTok creators",
    "AI writes your Instagram ads",
    "An app to crop a video to 9:16 or anything",
    "Accept payments with Stripe and Square.",
    "Works with Stripe, Square, and Clover",
    "Book coaching, 1:1 and in groups",
    "don't make it vertical",
    "make a video for instagram but not vertical",
    "A launch film for my Instagram growth tool",
    "make a video for my Instagram scheduler",
    "Make a video for my TikTok downloader app",
    "Launch video for our vertical video editor",
    "We post on TikTok for restaurants. Make a video about it",
    "Make a video for my app. We share your photos to Instagram automatically",
    "a launch video for our 1:1 video coaching app",
  ])
})

it("lets a place change nothing once the person picked a shape, but their words about the shape do", () => {
  expect(shapeAsked("need something for instagram", true)).toBeUndefined()
  expect(shapeAsked("make it square", true)).toBe("square")
})
