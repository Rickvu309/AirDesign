import { expect, it } from "vitest"

import { startOfRequest } from "@/decks/request-words/start-of-request"

it.each([
  ["a poster for our launch", "poster"],
  ["POSTER: summer sale!", "poster"],
  ["Three posters for the office", "poster"],
  ["Thiết kế áp phích cho lễ hội", "poster"],
  ["An A4 poster for the lobby", "a4"],
  ["A one-pager on what customers told us", "a4"],
  ["Sum up the quarter on one page", "a4"],
  ["a flyer for the open day in Union Square", "a4"],
  ["Tờ rơi khai trương quán cà phê", "a4"],
  ["Tờ rơi khai trương quán cà phê".normalize("NFD"), "a4"],
  ["an Instagram post for our new menu", "portrait"],
  ["Make a page about our new office", "portrait"],
  ["An infographic of the water cycle", "portrait"],
  ["A social card for the webinar", "portrait"],
  ["a square Instagram post for the sale", "square"],
  ["Square post: we are hiring", "square"],
  ["an Instagram story for the sale", "story"],
  ["An Instagram story about our new poster", "story"],
  ["A poster of our Instagram story", "poster"],
  ["Our gym opens a second branch. Make a flyer with a free trial.", "a4"],
  ["Elegant dinner menu for a steakhouse", "a4"],
  ["wedding invitation for Anna and Tom", "portrait"],
  ["thiệp mời đám cưới Minh và Lan", "portrait"],
  ["post Facebook khuyến mãi 20/10", "portrait"],
  ["post Instagram vuông giới thiệu son môi", "square"],
  ["thuc don nha hang chay", "a4"],
] as const)("makes a page from %s, sized %s", (text, format) => {
  expect(startOfRequest(text, false)).toEqual({ product: "page", format })
})

it.each([
  "a deck for the board",
  "a deck about our poster campaign",
  "Our poster campaign, and what it earned",
  "Turn our one-pager into slides",
  "An infographic-heavy presentation",
  "Pitch our flyer printing app",
  "Bài thuyết trình về áp phích",
  "Bài thuyết trình về áp phích".normalize("NFD"),
  "The story of our quarter",
  "Our story, squared away",
  "Square payments in Vietnam",
  "How posterior odds work",
  "The launch post-mortem",
  "A landing page review",
  "Why we beat the plan",
  "Why our posters fail to convert",
  "Marketing plan. Channels: posters in metro stations, flyers at universities",
  "We printed 5,000 flyers and got 40 signups. Show the team what went wrong.",
  "Menu engineering for independent restaurants",
  "báo cáo hiệu quả tờ rơi và poster tháng 9",
  "lam bai thuyet trinh ve poster phim Viet Nam",
  "",
])("keeps %j a deck", (text) => {
  expect(startOfRequest(text, false)).toEqual({ product: "deck" })
})

it.each([
  "A video about our new app",
  "Make a launch video for Stockpot",
  "a 15 second demo video of our dashboard",
  "Our app is live. Make a video for it.",
  "Làm video giới thiệu ứng dụng",
  "Make a short video",
  "Launch video",
  "A launch reel for Instagram",
  "a TikTok for our new menu",
  "Let's make a quick TikTok about our bakery",
  "Turn our poster into a short video",
  "A 30 second pitch video for investors",
  "làm video",
  "Tôi muốn làm một video ngắn cho quán cà phê",
  "Quay video ra mắt sản phẩm".normalize("NFD"),
  "lam video gioi thieu app",
  "Hey Aira, make a video about cats",
  "Generate a video about space",
  "A fun, upbeat video for our summer camp",
  "Our cafe opens Friday, make a TikTok for it",
  "Turn this deck into a video",
  "Biến bài thuyết trình thành video",
])("makes a video from %j once videos are open, and never before", (text) => {
  expect(startOfRequest(text, true)).toEqual({ product: "motion" })
  expect(startOfRequest(text, false)).toEqual({ product: "deck" })
})

it.each([
  ["Slides about our launch video", "deck"],
  ["Why video calls tire people", "deck"],
  ["A video marketing plan", "deck"],
  ["Our TikTok strategy", "deck"],
  ["TikTok launch plan", "deck"],
  ["TikTok ads performance review", "deck"],
  ["TikTok in Vietnam", "deck"],
  ["How to turn blog posts into video", "deck"],
  ["Turning customers into fans on TikTok", "deck"],
  ["Cut video costs in half", "deck"],
  ["Q3 results: video, search and email", "deck"],
  ["Kế hoạch làm video cho quý 3", "deck"],
  ["A TikTok-style poster", "page"],
  ["TikTok vs Instagram for small shops", "deck"],
  ["Video is eating marketing", "deck"],
  ["A video editor for podcasters", "deck"],
  ["Pitch our video app to investors", "deck"],
  ["a pitch deck for our video app", "deck"],
  ["Kế hoạch video marketing quý 3", "deck"],
  ["How reels changed our sales", "deck"],
  ["An Instagram story for our TikTok launch", "page"],
  ["How a video changed our launch", "deck"],
  ["A poster for our launch video", "page"],
])("keeps %j what it was once videos are open", (text, product) => {
  expect(startOfRequest(text, true).product).toBe(product)
})
