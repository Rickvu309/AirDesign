export const sql = `
create table deck.deck_share (
  deck_id text not null references deck.doom (id) on delete cascade,
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  role text not null check (role in ('can-view', 'can-edit')),
  invited_at timestamptz not null default now(),
  primary key (deck_id, email)
);
create index deck_share_email on deck.deck_share (email);
alter table deck.doom
  add column link_access text not null default 'restricted' check (link_access in ('restricted', 'everyone')),
  add column link_role text not null default 'can-view' check (link_role in ('can-view', 'can-edit'));
create table deck.template (
  id text primary key,
  deck text not null unique references deck.doom (id) on delete cascade,
  owner text not null references session.account (email) on delete cascade,
  author_name text not null default '',
  author_handle text not null,
  name text not null default '' check (length(name) <= 100),
  description text not null default '' check (length(description) <= 500),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  visibility text not null default 'restricted' check (visibility in ('restricted', 'everyone', 'community')),
  slide_count integer not null default 0,
  slide_outline jsonb not null default '[]'::jsonb,
  theme_summary jsonb not null default '{}'::jsonb,
  use_count integer not null default 0 check (use_count >= 0),
  published_rev integer,
  published_fold jsonb,
  preview_fold jsonb,
  published_at timestamptz,
  check ((published_fold is null) = (published_at is null))
);
create index template_owner on deck.template (owner);
create index template_community on deck.template (published_at desc, id desc)
  where visibility = 'community' and published_fold is not null;
create table deck.template_share (
  template_id text not null references deck.template (id) on delete cascade,
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  invited_at timestamptz not null default now(),
  primary key (template_id, email)
);
create index template_share_email on deck.template_share (email);
grant select, insert, update, delete on deck.deck_share, deck.template, deck.template_share to deck;

create function deck.deck_role(target text, address text) returns text
language sql stable set search_path = pg_catalog as $$
  select case
    when d.owner = address then 'owner'
    when d.trashed is not null then null
    when s.role = 'can-edit' or (d.link_access = 'everyone' and d.link_role = 'can-edit') then 'can-edit'
    when s.role = 'can-view' or d.link_access = 'everyone' then 'can-view'
  end
  from deck.doom d left join deck.deck_share s on s.deck_id = d.id and s.email = address
  where d.id = target
$$;
revoke all on function deck.deck_role(text, text) from public;
grant execute on function deck.deck_role(text, text) to deck;

create function deck.can_read_template(target text, address text) returns boolean
language sql stable set search_path = pg_catalog as $$
  select coalesce((
    select t.owner = address or t.visibility in ('everyone', 'community')
      or exists (select 1 from deck.template_share s where s.template_id = t.id and s.email = address)
    from deck.template t where t.id = target
  ), false)
$$;
revoke all on function deck.can_read_template(text, text) from public;
grant execute on function deck.can_read_template(text, text) to deck;

create or replace function deck.discard_undo_rows(target text, address text, undo_rev integer, expected integer)
returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare
  removed integer;
begin
  perform 1 from deck.doom
    where id = target and deck.deck_role(id, address) in ('owner', 'can-edit') and rev = undo_rev and trashed is null
    for update;
  if not found then
    raise insufficient_privilege using message = 'Discard requires an active deck editor and revision';
  end if;

  with recursive roots(id, inserted) as (
    select w ->> 'node', w -> 'base'
    from deck.doom_edit e cross join lateral jsonb_array_elements(e.edit -> 'writes') w
    where e.deck = target and e.rev = undo_rev
      and w ->> 'blockUndo' = 'discard' and w ->> 'prop' = 'parent' and w -> 'value' = 'null'::jsonb
  ), tree(id, inserted, untouched) as (
    select n.id, r.inserted, coalesce(n.node -> 'rev' = r.inserted and n.revs -> 'type' = r.inserted, false)
    from roots r join deck.doom_node n on n.deck = target and n.id = r.id
    where n.parent is not null and jsonb_typeof(n.node -> 'origin') = 'object'
    union
    select n.id, t.inserted, coalesce(n.node -> 'rev' = t.inserted and n.revs -> 'type' = t.inserted, false)
    from tree t join deck.doom_node n on n.deck = target and n.parent = t.id
  )
  delete from deck.doom_node n
    where n.deck = target and n.id in (select id from tree)
      and not exists (select 1 from tree where not untouched);
  get diagnostics removed = row_count;
  if removed is distinct from expected or removed = 0 then
    raise check_violation using message = 'Discard requires the whole untouched inserted tree';
  end if;
end
$$;

create function session.free_handle(wanted text) returns text
language plpgsql volatile set search_path = pg_catalog as $$
declare
  slug text := trim(both '-' from left(trim(both '-' from regexp_replace(
    lower(translate(regexp_replace(normalize(coalesce(wanted, ''), nfd), '[\\u0300-\\u036f]', '', 'g'), chr(273) || chr(272), 'dd')),
    '[^a-z0-9]+', '-', 'g')), 30));
  base text;
  candidate text;
  suffix integer := 1;
begin
  base := case when slug = '' then 'creator-' || substr(md5(gen_random_uuid()::text), 1, 6) else slug end;
  candidate := base;
  while exists (select 1 from session.account where handle = candidate) loop
    suffix := suffix + 1;
    candidate := base || '-' || suffix::text;
  end loop;
  return candidate;
end
$$;
revoke all on function session.free_handle(text) from public;
grant execute on function session.free_handle(text) to session;

alter table session.account
  add column handle text check (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(handle) <= 40),
  add column bio text check (bio is null or (length(bio) <= 280 and bio !~ '[[:cntrl:]]'));
do $$
declare
  held record;
begin
  for held in select email, name from session.account order by email loop
    update session.account set handle = session.free_handle(held.name) where email = held.email;
  end loop;
end
$$;
alter table session.account
  alter column handle set default session.free_handle(null),
  alter column handle set not null,
  add constraint account_handle_key unique (handle);

create or replace function session.delete_account(address text) returns void
language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(address, 0));
  perform email from session.account where email = address for update;
  insert into deck.original_delete (key, owner, expires)
    select media.key, address, now() + interval '15 minutes' from deck.media
    where media.deck in (select id from deck.doom where owner = address)
    on conflict (key) do nothing;
  delete from deck.media
    where deck in (select id from deck.doom where owner = address);
  delete from deck.template where owner = address;
  delete from deck.template_share where email = address;
  delete from deck.deck_share where email = address
    or deck_id in (select id from deck.doom where owner = address);
  delete from session.oauth_token where grant_id in (select id from session.oauth_grant where principal = address);
  delete from session.oauth_grant where principal = address;
  delete from session.access where email = address;
  delete from session.code where email = address;
  delete from session.sent where email = address;
  delete from session.aira_turn where email = address;
  delete from session.aira_ledger where email = address;
  delete from session.account where email = address;
end
$$;
`
