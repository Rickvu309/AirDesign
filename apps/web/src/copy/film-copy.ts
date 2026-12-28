import { airaStarters } from "./aira-copy.ts"
const timing = "Working out the time"
const timeLeft = (seconds: number | null) => {
  if (seconds === null) return timing
  if (seconds < 60) return "Less than a minute left"
  const minutes = Math.round(seconds / 60)
  return minutes === 1 ? "About 1 minute left" : `About ${String(minutes)} minutes left`
}

const timeTaken = (seconds: number | "soon" | "unknown" | null) => {
  if (seconds === null) return ""
  if (seconds === "unknown") return "Not known yet"
  if (seconds === "soon") return timing
  if (seconds < 60) return "Less than a minute"
  const minutes = Math.round(seconds / 60)
  if (minutes < 90) return minutes === 1 ? "About 1 minute" : `About ${String(minutes)} minutes`
  return `About ${String(Math.round(minutes / 60))} hours`
}

const beats = (count: number) => (count === 1 ? "1 beat" : `${String(count)} beats`)

export const filmCopy = {
  play: "Play",
  pause: "Pause",
  sound: { name: "Sound", mute: "Mute", unmute: "Unmute", volume: "Volume", music: "Music" },
  timeline: "Timeline",
  actions: "Shot actions",
  stage: "Video",
  empty: "This video has no shots yet.",
  watch: {
    seek: "Place in the video",
    at: (now: string, end: string) => `${now} of ${end}`,
    again: "Play again",
  },
  loadingTypeface: (names: readonly string[]) => `Loading ${names.join(", ")}…`,
  lostTypeface: (names: readonly string[]) =>
    names.length === 1
      ? `${names.join()} couldn't load, so its words are in another typeface.`
      : `${names.slice(0, -1).join(", ")} and ${names.slice(-1).join()} couldn't load, so their words are in another typeface.`,
  touch: {
    picture: "Video picture",
    parents: "What it stands in",
    ask: "Ask Aira about this",
    asked: (name: string, others: number) => (others === 0 ? name : `${name} and ${String(others)} more`),
    travels: "This is on its way here from somewhere else. Move to a moment where it stands still, then drag it.",
  },
  start: {
    opening: {
      title: "What are you launching?",
      about:
        "Add screenshots of your app, a screen recording, or paste its link. Aira makes a short video from the real thing.",
      hint: "Say what your app does, and what is new",
      attach: "Add screenshots or a recording",
      ideas: airaStarters.motion.empty,
    },
    none: "No shots yet",
    ask: "Tell Aira what the video should show.",
    working: "Aira is making your video",
    lands: "Each shot appears here as soon as it's made.",
    drop: "Drop to give them to Aira",
    later: "Aira is working. Your files go into your next message.",
    photos: "Pictures in this video",
    remove: (name: string) => `Remove ${name}`,
    connect: "Connect your own agent on Home, then ask it for a video.",
  },
  starters: {
    film: {
      opening: (words: string) => `Make “${words}” hit harder`,
      pressed: (button: string) => `Go closer when “${button}” is pressed`,
      shorter: (seconds: number) => `Cut it to ${String(seconds)} seconds`,
    },
    anyFilm: {
      opening: "Make the opening bolder",
      moment: "Give it one great moment",
      time: "Let the ending stand longer",
    },
    shot: {
      opening: (words: string) => `Make “${words}” larger`,
      pressed: (button: string) => `Go closer on “${button}”`,
      shorter: (seconds: number) => `Cut this part to ${String(seconds)} seconds`,
    },
    thing: ["Make this land harder", "Bring it in a little later", "Give it a better way out"],
    anyShot: { opening: "Make this part bolder", moment: "Move the camera closer", time: "Give this part more time" },
  },
  browser: "This browser can't play this video. Open it in the latest Chrome, Edge or Safari.",
  closed: "The video couldn't open.",
  drawing: "Part of this video couldn't be drawn.",
  silent: "The video's sound couldn't load.",
  retry: "Try again",
  unnamed: (number: number) => `Shot ${String(number)}`,
  shot: (number: number, name: string, length: number) => `Shot ${String(number)}, ${name}, ${beats(length)}`,
  length: (name: string) => `Length of ${name}`,
  beats,
  ideas: {
    float: "Float",
    spin: "Spin",
    drop: "Drop and land",
    out: "Out of the photo",
    back: "Back into the photo",
    cut: "Cut open",
    close: "Close up again",
    hop: "Hop",
    flip: "Flip",
    wave: "Wave",
    double: "Double",
    burst: "Burst",
    gather: "Fly together",
    chase: "Chase",
    still: "Hold still",
    behind: "Words behind",
    floor: "Words on the floor",
    orbit: "Ring in orbit",
    rain: "Rain",
    flyby: "Flock flies by",
    sunrise: "Sun behind",
    below: "Crowd below",
    nothing: "Nothing",
    single: "Just one",
    wall: "Wall, doubling",
    crowd: "Crowd",
    sun: "Sun",
    ring: "Ring",
    globe: "Globe",
    tunnel: "Tunnel",
    flock: "Flock",
    avalanche: "Avalanche",
    spell: "Spell its name",
    push: "Push in",
    pull: "Pull back",
    circle: "Circle around",
    low: "From below",
    above: "From above",
    whip: "Whip",
    tilt: "Tilted",
    hold: "Hold",
  },
  groups: { animate: "Animate", around: "Build around", clone: "Clone", camera: "Camera" },
  takes: "Takes",
  newTakes: "New takes",
  sideBySide: "Takes of this shot",
  take: (number: number, name: string | null) =>
    name === null ? `Take ${String(number)}` : `Take ${String(number)}: ${name}`,
  photos: {
    title: "Photos",
    yours: "Yours",
    screen: "Screen",
    recording: "Recording",
    add: "Add photo",
    use: (name: string) => `Use ${name} in this shot`,
    everywhere: "Use in every shot",
    cutOut: "Cut out",
    drop: "Drop to use it in this shot",
    sending: "Adding",
    cutting: "Cutting out",
    adding: (name: string) => `Adding ${name}`,
    stop: (name: string) => `Stop adding ${name}`,
    placed: (name: string, shot: number) => `${name} is in shot ${String(shot)}`,
    added: (name: string) => `${name} is in this video`,
    everyShot: (name: string) => `${name} is in every shot`,
    whole: "The background couldn't be cut away, so the photo moves whole.",
    notCut: "Cutting out isn't available right now, so the photo moves whole. Try Cut out again later.",
    full: "This video can't hold more photos.",
    unused: "That photo couldn't be used here.",
    refused: {
      type: "That file isn't a photo. Add a JPG, PNG or WebP.",
      size: "That photo is too large.",
      unread: "This browser couldn't open that photo. Try a JPG or PNG.",
      unsent: "The photo couldn't be uploaded. Check your connection and your storage, then try again.",
    },
    recordingRefused: {
      type: "That file isn't a recording. Add an MP4 or MOV.",
      codec: "This recording can't play in every browser. Export it as an MP4 with H.264, then add it again.",
      size: "That recording is over 200 MB. Add a shorter part.",
      length: "That recording is longer than a minute. Add the part that matters.",
      unsent: "The recording couldn't be uploaded. Check your connection and your storage, then try again.",
    },
  },
  screens: {
    swapping: "Putting in the new screenshot",
    swapped: (parts: number) =>
      `The new screenshot is in. ${parts === 1 ? "One part" : `${String(parts)} parts`} changed, and every move stays.`,
    replaced: "The new screenshot is in, and every move stays.",
    same: "This screenshot shows the same as the one in the video.",
    out: (names: string) => `This may be what you had hidden, so I left it out: ${names}.`,
    check: (names: string) => `I left this as it was, please check it: ${names}.`,
    added: (names: string) => `New on it: ${names}. Hide what nobody should read.`,
    lost: (names: string) => `These are not on it any more, so look at their moves: ${names}.`,
    kept: (names: string) => `What you changed yourself stays: ${names}.`,
    look: "Show it",
    read: "Got it",
    more: (names: string, count: number) => `${names} and ${String(count)} more`,
    other: "This looks like another screen, so it's with your message to Aira.",
    unsplit: "This part of the video can't take a new screenshot, so it's with your message to Aira.",
    failed: "The new screenshot couldn't be put in. The video is as it was. Try again.",
  },
  export: {
    action: "Export",
    title: "Export this video",
    size: "Size",
    sizes: { 720: "720p", 1080: "1080p", 2160: "4K" },
    quality: "Quality",
    qualities: { quick: "Quick", best: "Best" },
    time: "Time",
    takes: timeTaken,
    about: (seconds: number, quality: "quick" | "best") =>
      `An MP4 of ${seconds.toFixed(1)} seconds with sound. ${quality === "quick" ? "Good for a first look. Fast motion is less smooth." : "Your computer draws it."}`,
    make: "Make the video",
    making: "Making the video",
    working: "Keep this tab open. You can go on editing, and the MP4 shows the video as it was when you started.",
    percent: (share: number) => `${String(share)}%`,
    done: (percent: string) => `Making the video, ${percent} done`,
    left: timeLeft,
    stop: "Stop",
    made: "The video is in your downloads.",
    again: "Save it again",
    cover: "Save a cover",
    covering: "Drawing the cover",
    noCover: "The cover couldn't be drawn. Check your connection, then try again.",
    failed: "The video couldn't be made. Check your connection or choose a smaller size, then try again.",
    phone: {
      title: "Save the video",
      save: "Save the video",
      about: (seconds: number, takes: string | null) =>
        `An MP4 of ${seconds.toFixed(1)} seconds with sound.${takes === null ? "" : ` ${takes} to make.`}`,
      working: "Keep it open until the video is made.",
      stop: (percent: string) => `Stop at ${percent}`,
      made: (sends: boolean) =>
        `The video is in your downloads.${sends ? " Send it to add it to your photos or another app." : ""}`,
      older: "This video has changed since the one in your downloads.",
      send: "Send it",
      unsent: "The video couldn't be sent. Save it, then send it from your downloads.",
      cannot: "This browser can't make the video. Copy the link and send that instead.",
      failed: "The video couldn't be made. Check your connection, then try again, or send the link.",
    },
  },
  tools: "What the shot does",
  choice: (group: string, name: string) => `${group}: ${name}`,
} as const
