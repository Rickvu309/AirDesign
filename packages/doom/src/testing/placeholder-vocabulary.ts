import type { PlaceholderVocabulary } from "../redact/placeholder-words.js"

const wordsOf = (list: string): readonly string[] => list.split(/\s+/).filter((word) => word !== "")

export const testVocabulary: PlaceholderVocabulary = {
  latin: wordsOf(`
a an to by of in on we go up new key map set top our one way aim fit plan goal team idea step
view next core data time focus value scale share trend brand model stage point field growth
market impact series metric detail launch region result people partner product segment outcome
insight process pricing channel summary context strategy audience platform category momentum
evidence approach solution priority baseline milestone framework direction operation objective
potential portfolio highlight benchmark structure initiative comparison efficiency investment
foundation experience commitment capability discussion projection performance opportunity development
perspective proposition measurement integration achievement methodology competition organization
presentation relationship infrastructure implementation recommendation transformation differentiation
`),
  scripts: {
    han: [..."見本資料計画報告項目説明内容成果目標方針市場顧客事業製品価値"],
    hiragana: [..."あいうえおかきくけこさしすせそたちつてとなにぬねの"],
    katakana: [..."アイウエオカキクケコサシスセソタチツテトナニヌネノ"],
    hangul: [..."가나다라마바사아자차카타파하거너더러머버서어저처"],
  },
  units: ["k", "m", "b", "x", "q", "h", "fy"],
  symbols: ["⭐", "✅", "📈", "💡", "🎯", "🚀"],
  common: wordsOf(`
grew rose fell gained reached doubled tripled dropped the and for are but not you all any can had her was one our out day get has him his how man new now old see two way who did its let put say she too use per via key top big low few own yes pay off end top set run add aim ask buy cut due fit gap mix net raw sum tax win web app api kpi roi arr mrr yoy qoq ceo cfo cto vp eu us uk
about above access account action actual added after again agenda align annual answer apply approach appendix
april areas asset assets audience august average back background balance based before being below benefits
best better beyond board brand budget build building business buyer buyers capital case cases cash change
changes channel channels choice clear client clients close closing coming company compare competition
competitors complete conclusion contact content context control core cost costs could country cover create
current customer customers cycle daily data date deal deals december decision deep deliver delivery demand
design details develop direct done down drive driven during early earnings easy economics edge efficiency
engine enterprise equity every example expand expansion expected experience faster february features final
finance financial financials findings first focus follow forecast forward founders free friday from full
fund funding future gain goals going good gross grow growth have health help here high highlights hiring
history impact improve income increase industry information insights into introduction invest investment
investors issues january july june just keep labs last launch lead leaders leadership learn less level
life lift line long look loss made main make making management march margin margins market markets marketing
material may means measure meeting members method metrics milestones mission model models monday month
monthly months more most move much need needs network next notes november number numbers october offer
office often only open operating operations opportunity options order other ours outcomes over overview
owner partner partners people performance phase pilot pipeline plan plans platform point points policy
positive price prices pricing priorities problem process product products profit program progress project
projects proposal quality quarter quarterly questions quick rate rates reach ready recap recommendation
recurring regional region regions related release report research results retention return revenue review
risks roadmap sales saturday scale scope second sector segment segments september series service services
share should showing since size slide slides solution some source speed spend spring stage start status
step steps still story strategy strong study summary sunday supply support system systems table talent
target targets team teams test than thank thanks that their them then there these they thing think third
this those thursday through time timeline today tools total traction trend trends tuesday under unit units
until update upside usage users using value values vendor version very view vision volume wednesday week
weekly weeks well what when where which while whole will winter with work world year yearly years your
arrow body box burn button caption card cell chart circle column columns divider footer frame group header
heading icon image label layer layers line logo photo picture quote rectangle runway section shape subtitle
tagline text title
`),
  untitled: "Untitled template",
}

export function seededDraw(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}
