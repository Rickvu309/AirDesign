export const sql = `
alter table deck.doom add column trimmed integer not null default 0;
alter table deck.doom add column counted_after integer not null default 0;
update deck.doom set counted_after = rev;

create function deck.history_stubs(target text, floor integer, upto integer)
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
revoke all on function deck.history_stubs(text, integer, integer) from public;

create function deck.trim_history(target text, days integer, most integer, until timestamptz, apply boolean)
returns table (kind text, rows integer, bytes bigint)
language plpgsql security definer set search_path = pg_catalog as $$
declare
  cutoff timestamptz := least(coalesce(until, now()), now()) - make_interval(days => days);
  floor integer;
  upto integer;
  since integer;
  given bigint;
begin
  if days is null or days < 1 then
    raise exception 'a trim keeps at least one day';
  end if;
  if apply and (most is null or most < 1) then
    raise exception 'a trim takes a positive number of rows';
  end if;
  if apply and not pg_try_advisory_xact_lock(hashtextextended('trim history ' || target, 0)) then
    return;
  end if;
  select d.trimmed, d.counted_after into floor, since from deck.doom d where d.id = target;
  if floor is null then
    return;
  end if;
  select max(p.rev) into upto from (
    select o.rev, bool_and(o.landed < cutoff) over (order by o.rev) as old
    from (select e.rev, e.landed from deck.doom_edit e where e.deck = target and e.rev > floor order by e.rev limit most) o
  ) p where p.old;
  if upto is null then
    return;
  end if;
  if apply then
    select coalesce(sum(s.counted), 0) into given from deck.history_stubs(target, floor, upto) s where s.rev > since;
    return query
      with stubbed as (
        update deck.doom_edit e set edit = s.edit, replaced = s.replaced
        from deck.history_stubs(target, floor, upto) s
        where e.deck = target and e.rev = s.rev
        returning s.kind, s.freed
      )
      select t.kind, count(*)::integer, sum(t.freed)::bigint from stubbed t group by t.kind;
    update deck.doom set trimmed = upto, stored = greatest(stored - given, 0) where id = target;
  else
    return query
      select s.kind, count(*)::integer, sum(s.freed)::bigint
      from deck.history_stubs(target, floor, upto) s group by s.kind;
  end if;
end
$$;
revoke all on function deck.trim_history(text, integer, integer, timestamptz, boolean) from public;
grant execute on function deck.trim_history(text, integer, integer, timestamptz, boolean) to deck;
`
