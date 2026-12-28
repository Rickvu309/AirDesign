export const songAccept = ".mp3,.m4a,.wav"
export const isSong = ({ type, name }: Pick<File, "type" | "name">): boolean =>
  type.startsWith("audio/") || /\.(?:mp3|m4a|wav)$/iu.test(name)
