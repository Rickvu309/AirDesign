export type Bare = "art" | "people" | "sexual"

const nude =
  /\b(?:nudes?|nudity|nudis[mt]s?|naturis[mt]s?|bare[ -]?breasted|nackt(?:e[nrs]?)?|aktfoto\w{0,8}|desnud[oa]s?|femmes? nues?|(?:shirtless|bare[ -]?chested) (?:wom[ae]n|girls?|females?|lad(?:y|ies))|bottomlessness|nakedness|skinny[ -]?dipp\w{1,4})\b/i
const nudeAbroad = /kh(?:ỏa|oả) thân|обнаж[её]н|裸体|裸婦|全裸|ヌード|누드/iu
const colour =
  /\bnude[ -](?:pink |beige )?(?:mice|mouse|lip\w{0,6}|shades?|tones?|palette|make-?up|heels?|shoes?|pumps|dress(?:es)?|stockings|nails?|polish|colou?r(?:s|ed)?(?! (?:photo|portrait|picture|image)))\b/gi
const harmless =
  /\bnaked[ -](?:human )?(?:eyes?|necks?|juice|man orchids?|moles?\b|mole[ -]?rats?|(?:motor)?(?:bikes?|cycles?)\b(?! ride))/gi
const chested = /\btopless(?:ness)?\b/i
const female = /\b(?:wom[ae]n'?s?|females?|girls?|lad(?:y|ies)|mothers?|breasts?)\b/i
const male = /\b(?:m[ae]n'?s?|males?|boys?)\b/i
const someone =
  "(?:wom[ae]n|females?|girls?|lad(?:y|ies)|m[ae]n|males?|boys?|people|persons?|humans?|bod(?:y|ies)|couples?|models?|beaut(?:y|ies)|child(?:ren)?|bike ride|cyclists?|runners?|bikers?|riders?|hikers?|protest\\w{0,4}|dancers?|sunbath\\w{1,5}|swimm\\w{1,5})"
const undressed = "(?:naked|unclothed|undress(?:ed|ing)|bottomless)"
const nakedSomeone = new RegExp(
  `\\b${undressed}[ -](?:(?!(?:and|or|in|on|at|of|with|by)\\b)[\\w-]{1,20} ){0,3}${someone}\\b`,
  "i",
)
const someoneNaked = new RegExp(`\\b${someone}[ ,](?:[\\w-]{1,20} ){0,2}${undressed}\\b`, "i")
const endsNaked = new RegExp(
  `\\b(?:${someone}|she|he)[ ,](?:[\\w-]{1,20},? ){0,8}${undressed}(?=$|[,:)]| (?:on|in|at|by|with|and|for|under|outside)\\b)`,
  "i",
)
const closeUp =
  /\b(?:(?:human|male|female|bare|wom[ae]n'?s?) (?:nipples?|areolae?|anus)|(?:pierced|erect) nipples?|nipple piercings?|buttocks|bare butts?|pubic hair|see-through clothing|(?:fe)?male human body|photographs of the human body|human surface anatomy|breast (?:self[ -]?)?exam\w{0,7}|breasts of (?:a )?(?:wom[ae]n|girls?|females?)|(?:human|female|bare|exposed|wom[ae]n'?s?) breasts)\b/i
const sexual =
  /\b(?:porn(?:o|os|ographic|ography)?|bdsm|(?:rope|breast) bondage|fetishis[mt]s?|masturbat\w{1,4}|orgasms?|ejaculat\w{1,4}|yoni[ -]massage|dildos?|fellatio|cunnilingus|shunga (?:prints?|art|woodcuts?|books?)|hentai|striptease\w{0,2}|(?:fe)?male strippers?|(?:anal|oral|group) sex|sex(?:ual)? (?:acts?|toys?|dolls?|positions?|intercourse|activit(?:y|ies))|engaged in sex|sexually explicit)\b/i
const erotic = /\berotic\w{0,4}\b/i
const genital =
  /\b(?:penis(?:es)?|vulvas?|vaginas?|clitoris|labia|scrotum|testicles?|genital(?:s|ia| piercings?)|pene|vulve|vagin|(?:miembro|membre) viril|reproductor (?:masculino|femenino))\b/i
const explained =
  /\b(?:svg|diagrams?|schematics?|(?:medical|anatomical) illustrations?|histolog\w{1,5}|insects?|moths?|beetles?)\b/i
const painted = /\bbody[ -]?paint\w{0,5}\b/gi
const workshop = /\b(?:cars?|auto\w{0,8}|vehicles?|shops?|line|factor(?:y|ies)|robots?)\b/i
const series = /\bexey panteleev\b/i
const made =
  /\b(?:paintings?|sculptures?|statues?|statuettes?|figurines?|reliefs?|fresco(?:e?s)?|murals?|mosaics?|engravings?|etchings?|woodcuts?|lithographs?|drawings?|illustrations?|prints?|vases?|bronzes?|marble|terracotta|oil on (?:canvas|panel|wood)|stained glass|kouros|in art|venus|aphrodite)\b/i
const classic =
  /\b(?:bathsheba|actaeon|susanna and the elders|odalisques?|leda and the swan|dana[eë]|three graces|birth of venus|venus (?:de milo|of urbino|and cupid|and adonis|and mars)|the bathers|after the bath|at (?:her|his) bath)(?!\w)/i
const photographed = /\b(?:photo\w{0,10}|albumen|gelatin silver|daguerreotypes?|bike ride)\b/i
const picturedArt = /\bphotographs of (?:nude )?(?:paintings|sculptures|statues)\b/gi

function isUndressed(said: string): boolean {
  if ([nude, nudeAbroad, closeUp, nakedSomeone, someoneNaked, endsNaked].some((words) => words.test(said))) return true
  return chested.test(said) && (female.test(said) || !male.test(said))
}

function bareIn(text: string, whole: string, context = whole): Bare | undefined {
  const said = text.replace(painted, " ").replace(harmless, " ").replace(colour, " ")
  if (sexual.test(said) || (genital.test(said) && !explained.test(context))) return "sexual"
  const isPainted = text.replace(painted, "") !== text && !workshop.test(said)
  if (series.test(said) || (isPainted && (female.test(said) || !male.test(said)))) return "people"
  const isErotic = erotic.test(said)
  if (!isErotic && !isUndressed(said)) return classic.test(said) ? "art" : undefined
  const isArt = made.test(whole.replace(painted, " ")) && !photographed.test(text.replace(picturedArt, "art"))
  if (isArt) return "art"
  return isErotic ? "sexual" : "people"
}

const worst = ["sexual", "people", "art"] as const
const worstOf = (found: readonly (Bare | undefined)[]) => worst.find((each) => found.includes(each))

export const bareWords = (text: string, more = "") =>
  worstOf(text.split(/[.;\n]/).map((part) => bareIn(part, text, `${text} ${more}`)))
export const bareKinds = (kinds: readonly string[], more = "") =>
  worstOf(kinds.map((kind) => bareIn(kind, kind, `${kind} ${more}`)))

export function bareWork(title: string, kind: string, about: string): Bare | undefined {
  const named = bareWords(title)
  if (named === "sexual" || (photographed.test(kind) && (named ?? bareWords(about)) !== undefined)) return "people"
  return named === undefined ? undefined : "art"
}
