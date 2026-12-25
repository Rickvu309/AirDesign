export const showtimeCopy = {
  title: "Your first slide",
  skip: "Skip",
  sound: "Sound",
  soundOn: "Sound on",
  soundOff: "Sound off",
  hurry: "Hold anywhere to hurry",
  soon: "You’re on in one minute.",
  welcome: "And now, please welcome",
  yourName: "your name",
  enter: "Walk on stage",
  topic: "What’s your talk about?",
  help: "Help me, Aira",
  noSlides: "You have no slides. Everyone has noticed.",
  cough: "Ahem.",
  theyWait: "They’ll wait.",
  worthIt: "Worth the wait",
  dreaming: "You were dreaming.",
  real: "But this slide is real, and Aira is making the rest.",
}

export const showtimeTopics = [
  "Why we should raise prices",
  "Our seed round pitch",
  "The quarter in five numbers",
] as const

const twoDigits = (seconds: number) => String(seconds).padStart(2, "0")
export const showtimeClock = (left: number) => `0:${twoDigits(left)}`
export const showtimeSpare = (left: number) => (left === 1 ? "1 second to spare" : `${String(left)} seconds to spare`)
