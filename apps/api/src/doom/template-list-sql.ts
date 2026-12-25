import type { AgentTemplateScope, TemplateScope } from "@airdesign/catalog"

export const columns = `t.id, t.deck, t.owner, t.author_name, t.author_handle, t.name, t.description, t.tags, t.visibility,
  t.slide_count, t.slide_outline, t.theme_summary, t.product, t.use_count, t.published_rev, t.published_at,
  (select rev from deck.doom where id = t.deck) as rev`

const at = "coalesce(t.published_at, 'infinity'::timestamptz)"
const order = `${at} desc, t.id desc`
const scopes: Readonly<Record<TemplateScope, string>> = {
  mine: "t.owner = viewer.email",
  shared: `t.owner <> viewer.email and t.published_fold is not null
    and exists (select 1 from deck.template_share s where s.template_id = t.id and s.email = viewer.email)`,
  community: "t.visibility = 'community' and t.published_fold is not null",
}
export const previewFold = "jsonb_set(t.preview_fold, '{revs}', '{}'::jsonb)"
const listedColumns = `${columns}, ${previewFold} as preview_fold`

export const cursorOf = (scope: TemplateScope) => `
with viewer as (select $1::text as email)
select ${at} as at, t.id from deck.template t, viewer where t.id = $2 and ${scopes[scope]}`

export const listSql = (scope: TemplateScope) => `
with cursor as (${cursorOf(scope)})
select ${listedColumns} from deck.template t, (select $1::text as email) viewer
where ${scopes[scope]}
  and ($2::text is null or (${at}, t.id) < (select at, id from cursor))
  and ($4::text is null or t.product = $4)
  and t.product = any($5::text[])
order by ${order}
limit $3`

export const productsSql = (scope: TemplateScope) => `
select distinct t.product from deck.template t, (select $1::text as email) viewer
where ${scopes[scope]} and t.product = any($2::text[])`

const findScopes: Readonly<Record<AgentTemplateScope, string>> = {
  ...scopes,
  all: `(${scopes.mine}) or (${scopes.shared}) or (${scopes.community})`,
}
export const findSql = (scope: AgentTemplateScope) => `
with viewer as (select $1::text as email)
select ${columns} from deck.template t, viewer
where (${findScopes[scope]})
  and ($2::text is null or t.name ilike $2 or t.description ilike $2
    or exists (select 1 from unnest(t.tags) as tag where tag ilike $2))
  and ($4::text is null or t.product = $4)
order by ${order}
limit $3`

export const likePattern = (words: string) => `%${words.replace(/[\\%_]/g, (special) => `\\${special}`)}%`

export const creatorSql = `
select ${listedColumns} from deck.template t
where t.owner = $1 and ${scopes.community} and t.product = any($2::text[])
order by ${order}
limit 200`
