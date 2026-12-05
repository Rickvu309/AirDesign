export const sql = `
alter table deck.doom add column removals integer not null default 0;

create or replace function deck.remove_deleted_layers_any_age(days integer, batch integer) returns integer
language plpgsql security definer set search_path = pg_catalog as $$
declare
  cutoff timestamptz := now() - make_interval(days => days);
  locked text[];
  removed integer;
begin
  select coalesce(array_agg(removable.id), '{}') into locked from (
    select d.id from deck.doom d
    where d.id in (
      select n.deck from deck.doom_node n
      join deck.doom_edit e on e.deck = n.deck and e.rev = (n.revs ->> 'parent')::integer
      where n.parent is null and n.node -> 'parent' = 'null'::jsonb and e.landed < cutoff
    )
    order by d.id
    for update of d skip locked
  ) removable;
  with recursive dead as materialized (
    select n.deck, n.id
    from deck.doom_node n
    join deck.doom_edit e on e.deck = n.deck and e.rev = (n.revs ->> 'parent')::integer
    where n.deck = any(locked) and n.parent is null and n.node -> 'parent' = 'null'::jsonb and e.landed < cutoff
  ), fresh as materialized (
    select d.deck, min(e.rev) as rev
    from (select distinct deck from dead) d
    join deck.doom_edit e on e.deck = d.deck and e.landed >= cutoff
    group by d.deck
  ), named as materialized (
    select distinct e.deck, s.value #>> '{}' as id
    from fresh f
    join deck.doom_edit e on e.deck = f.deck and e.rev >= f.rev
    cross join lateral jsonb_path_query(jsonb_build_array(e.edit, e.replaced), 'strict $.**') as s(value)
    where jsonb_typeof(s.value) = 'string'
  ), tree(deck, root, id, revs) as (
    select d.deck, d.id, d.id, n.revs from dead d join deck.doom_node n on n.deck = d.deck and n.id = d.id
    union all
    select t.deck, t.root, n.id, n.revs from tree t join deck.doom_node n on n.deck = t.deck and n.parent = t.id
  ), kept as (
    select distinct t.deck, t.root from tree t
    left join fresh f on f.deck = t.deck
    where exists (select 1 from named m where m.deck = t.deck and m.id = t.id)
      or exists (select 1 from jsonb_each_text(t.revs) r where r.value::integer >= f.rev)
      or exists (
        select 1 from deck.doom_node l
        where l.deck = t.deck
          and (l.node #>> '{geometry,start,node}' = t.id or l.node #>> '{geometry,end,node}' = t.id)
          and not exists (select 1 from tree o where o.deck = t.deck and o.root = t.root and o.id = l.id)
      )
  ), chosen as (
    select d.deck, d.id from dead d
    where not exists (select 1 from kept k where k.deck = d.deck and k.root = d.id)
    order by d.deck, d.id
    limit batch
  ), gone as (
    delete from deck.doom_node n
    using tree t join chosen c on c.deck = t.deck and c.id = t.root
    where n.deck = t.deck and n.id = t.id
    returning n.deck
  ), counted as (
    update deck.doom set removals = removals + 1 where id in (select deck from gone)
  )
  select count(*) into removed from gone;
  return removed;
end
$$;
revoke all on function deck.remove_deleted_layers_any_age(integer, integer) from public, deck;
`
