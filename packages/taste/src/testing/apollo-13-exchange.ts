export const apollo13Exchange = {
  title: "Apollo 13 had to report its problem twice",
  source: "NASA, Apollo 13 Technical Air-to-Ground Voice Transcription, April 1970, p. 160, GET 02 07 55 20–35",
  turns: [
    { speaker: "Commander", words: "I believe we've had a problem here.", key: "report" },
    { speaker: "Capsule communicator", words: "This is Houston. Say again, please.", key: "repeat" },
    {
      speaker: "Commander",
      words: "Houston, we've had a problem.",
      key: "problem",
      note: "Then reports a main B bus undervolt",
    },
  ],
  focus: "problem",
}
