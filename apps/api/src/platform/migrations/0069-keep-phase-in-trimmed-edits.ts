export const sql = `
create or replace function deck.history_stubs(target text, floor integer, upto integer)
returns table (rev integer, kind text, edit jsonb, replaced jsonb, freed bigint, counted bigint)
language sql stable set search_path = pg_catalog as $$
  with written as (
    select e.rev, w.at, w.write,
      row_number() over (partition by w.write ->> 'node', w.write ->> 'prop' order by e.rev desc, w.at desc) as newest
    from deck.doom_edit e
    cross join lateral jsonb_array_elements(e.edit -> 'writes') with ordinality as w(write, at)
    where e.deck = target and e.rev > floor and e.rev <= upto and w.write ->> 'prop' in ('box', 'parent')
  ), kept as (
    select k.rev, jsonb_agg(k.write order by k.at) as writes from written k where k.newest = 1 group by k.rev
  ), stubs as (
    select e.rev, e.edit as was, e.replaced as was_replaced,
      jsonb_build_object('trimmed', true, 'author', e.edit -> 'author')
        || case when e.edit ? 'runUndo' then jsonb_build_object('runUndo', e.edit -> 'runUndo') else '{}'::jsonb end
        || case when e.edit ? 'phase' then jsonb_build_object('phase', e.edit -> 'phase') else '{}'::jsonb end
        || case when k.writes is null then '{}'::jsonb else jsonb_build_object('kept', k.writes) end as edit,
      case when e.replaced is null then null else '[]'::jsonb end as replaced
    from deck.doom_edit e left join kept k on k.rev = e.rev
    where e.deck = target and e.rev > floor and e.rev <= upto
  )
  select s.rev,
    case when s.was ? 'runUndo' then 'run undo' when s.was #>> '{author,kind}' = 'agent' then 'agent edit' else 'person edit' end,
    s.edit, s.replaced,
    (pg_column_size(s.was) + coalesce(pg_column_size(s.was_replaced), 0)
      - pg_column_size(s.edit) - coalesce(pg_column_size(s.replaced), 0))::bigint,
    (octet_length(s.was::text) + coalesce(octet_length(s.was_replaced::text), 0)
      - octet_length(s.edit::text) - coalesce(octet_length(s.replaced::text), 0))::bigint
  from stubs s
$$;
`
