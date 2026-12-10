-- Player records are private. Only the functions below may mutate them.
create table public.npsc_characters (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) between 1 and 160),
  head jsonb not null,
  revision bigint not null default 0 check (revision >= 0),
  log_count integer not null default 0 check (log_count between 0 and 1000000),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  mutation_id uuid,
  lease_id uuid,
  lease_until timestamptz,
  primary key (owner_id,id)
);
create table public.npsc_log_pages (
  owner_id uuid not null,
  character_id text not null,
  page integer not null check (page >= 0),
  entries jsonb not null check (jsonb_typeof(entries)='array' and jsonb_array_length(entries) between 1 and 48),
  primary key (owner_id,character_id,page),
  foreign key (owner_id,character_id) references public.npsc_characters(owner_id,id) on delete cascade
);
alter table public.npsc_characters enable row level security;
alter table public.npsc_log_pages enable row level security;
create policy own_characters on public.npsc_characters for select to authenticated using (owner_id=(select auth.uid()));
create policy own_log_pages on public.npsc_log_pages for select to authenticated using (owner_id=(select auth.uid()));
revoke all on public.npsc_characters,public.npsc_log_pages from anon,authenticated;
grant select on public.npsc_characters,public.npsc_log_pages to authenticated;

create function public.npsc_save_character(
  p_id text, p_expected bigint, p_head jsonb, p_log_count integer,
  p_from_page integer, p_pages jsonb, p_mutation uuid,
  p_lease uuid default null, p_ui_only boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  old public.npsc_characters;
  next_head jsonb;
  changed_at timestamptz := clock_timestamp();
  piece jsonb;
  idx integer;
  size integer;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  if p_id is null or length(p_id) not between 1 and 160 or p_expected is null or p_expected<0 or p_expected>=9007199254740990
    or p_mutation is null or p_ui_only is null or p_head is null or jsonb_typeof(p_head)<>'object' then
    raise exception 'invalid_record' using errcode='22023';
  end if;
  if not p_ui_only and (p_head->>'id' is distinct from p_id or p_head->>'version' is distinct from '1'
    or jsonb_typeof(p_head->'player') is distinct from 'object' or length(coalesce(p_head#>>'{player,name}','')) not between 1 and 200
    or jsonb_typeof(p_head->'ui') is distinct from 'object' or p_head ? 'log') then
    raise exception 'invalid_record' using errcode='22023';
  end if;
  if p_ui_only and jsonb_typeof(p_head->'ui') is distinct from 'object' then raise exception 'invalid_record' using errcode='22023'; end if;
  if octet_length(p_head::text)>8388608 then raise exception 'record_too_large' using errcode='22023'; end if;
  if p_expected=0 and not p_ui_only then
    insert into public.npsc_characters(owner_id,id,head) values(actor,p_id,'{}') on conflict do nothing;
  end if;
  select * into old from public.npsc_characters where owner_id=actor and id=p_id for update;
  if not found or old.deleted_at is not null then raise exception 'save_conflict' using errcode='40001'; end if;
  if old.mutation_id=p_mutation and old.revision=p_expected+1 then
    return jsonb_build_object('revision',old.revision,'updatedAt',old.updated_at,'logCount',old.log_count);
  end if;
  if old.revision<>p_expected then raise exception 'save_conflict' using errcode='40001'; end if;
  if old.lease_until>changed_at and old.lease_id is distinct from p_lease then raise exception 'reply_busy' using errcode='55P03'; end if;
  if p_lease is not null and (old.lease_id is distinct from p_lease or old.lease_until<=changed_at) then
    raise exception 'reply_lease_expired' using errcode='55P03';
  end if;
  if p_ui_only then
    if old.head->'pendingReply' is not null and old.head->'pendingReply'<>'null'::jsonb
      and (old.head#>'{ui,rpFocus}' is distinct from p_head#>'{ui,rpFocus}' or old.head#>'{ui,replyMode}' is distinct from p_head#>'{ui,replyMode}') then
      raise exception 'reply_busy' using errcode='55P03';
    end if;
    next_head=jsonb_set(old.head,'{ui}',p_head->'ui');
    p_log_count=old.log_count;
  else
    if p_log_count is null or p_log_count not between 0 and 1000000 or p_from_page is null or p_from_page<0
      or p_from_page>old.log_count/48 or p_from_page>p_log_count/48
      or p_pages is null or jsonb_typeof(p_pages)<>'array'
      or jsonb_array_length(p_pages)<>(p_log_count+47)/48-p_from_page or octet_length(p_pages::text)>67108864 then
      raise exception 'invalid_log_pages' using errcode='22023';
    end if;
    idx=p_from_page;
    for piece in select value from jsonb_array_elements(p_pages) loop
      size=least(48,p_log_count-idx*48);
      if jsonb_typeof(piece)<>'array' or jsonb_array_length(piece)<>size then raise exception 'invalid_log_pages' using errcode='22023'; end if;
      insert into public.npsc_log_pages values(actor,p_id,idx,piece)
        on conflict(owner_id,character_id,page) do update set entries=excluded.entries;
      idx=idx+1;
    end loop;
    delete from public.npsc_log_pages where owner_id=actor and character_id=p_id and page>=idx;
    next_head=p_head;
  end if;
  next_head=next_head || jsonb_build_object('revision',p_expected+1,'updatedAt',changed_at);
  update public.npsc_characters set head=next_head,revision=p_expected+1,updated_at=changed_at,log_count=p_log_count,mutation_id=p_mutation
    where owner_id=actor and id=p_id;
  return jsonb_build_object('revision',p_expected+1,'updatedAt',changed_at,'logCount',p_log_count);
end;
$$;

-- A single statement observes the head and all pages from the same snapshot.
create function public.npsc_load_character(p_id text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select c.head || jsonb_build_object('log',coalesce((
    select jsonb_agg(e.value order by p.page,e.ordinality)
    from public.npsc_log_pages p cross join lateral jsonb_array_elements(p.entries) with ordinality e(value,ordinality)
    where p.owner_id=c.owner_id and p.character_id=c.id
  ),'[]'::jsonb)) from public.npsc_characters c
  where c.owner_id=auth.uid() and c.id=p_id and c.deleted_at is null;
$$;

create function public.npsc_list_characters() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',head#>>'{player,name}',
    'place',head->>'place','turn',(head->>'turn')::integer,'revision',revision,'updatedAt',updated_at)
    order by updated_at desc),'[]'::jsonb)
  from public.npsc_characters where owner_id=auth.uid() and deleted_at is null;
$$;

create function public.npsc_delete_character(p_id text,p_expected bigint,p_mutation uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); old public.npsc_characters;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  select * into old from public.npsc_characters where owner_id=actor and id=p_id for update;
  if not found then raise exception 'save_conflict' using errcode='40001'; end if;
  if old.deleted_at is not null and old.mutation_id=p_mutation then return; end if;
  if p_expected is null or old.revision<>p_expected or old.deleted_at is not null or p_mutation is null then raise exception 'save_conflict' using errcode='40001'; end if;
  if old.lease_until>clock_timestamp() then raise exception 'reply_busy' using errcode='55P03'; end if;
  delete from public.npsc_log_pages where owner_id=actor and character_id=p_id;
  update public.npsc_characters set head='{}',revision=revision+1,deleted_at=clock_timestamp(),updated_at=clock_timestamp(),mutation_id=p_mutation,
    log_count=0,lease_id=null,lease_until=null where owner_id=actor and id=p_id;
end;
$$;

create function public.npsc_claim_reply(p_id text,p_expected bigint,p_reply_id text,p_lease uuid,p_completed boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); old public.npsc_characters;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  select * into old from public.npsc_characters where owner_id=actor and id=p_id for update;
  if not found or old.deleted_at is not null or p_expected is null or old.revision<>p_expected or p_lease is null then raise exception 'save_conflict' using errcode='40001'; end if;
  if old.lease_until>clock_timestamp() and old.lease_id is distinct from p_lease then raise exception 'reply_busy' using errcode='55P03'; end if;
  if p_completed then
    if old.head->'pendingReply' is not null and old.head->'pendingReply'<>'null'::jsonb then raise exception 'save_conflict' using errcode='40001'; end if;
  elsif p_reply_id is null or old.head#>>'{pendingReply,id}' is distinct from p_reply_id then raise exception 'save_conflict' using errcode='40001';
  end if;
  update public.npsc_characters set lease_id=p_lease,lease_until=clock_timestamp()+interval '4 minutes' where owner_id=actor and id=p_id;
end;
$$;
create function public.npsc_release_reply(p_id text,p_lease uuid) returns void
language sql security definer set search_path='' as $$
  update public.npsc_characters set lease_id=null,lease_until=null
  where owner_id=auth.uid() and id=p_id and lease_id=p_lease;
$$;

revoke all on function public.npsc_save_character(text,bigint,jsonb,integer,integer,jsonb,uuid,uuid,boolean) from public,anon;
revoke all on function public.npsc_load_character(text) from public,anon;
revoke all on function public.npsc_list_characters() from public,anon;
revoke all on function public.npsc_delete_character(text,bigint,uuid) from public,anon;
revoke all on function public.npsc_claim_reply(text,bigint,text,uuid,boolean) from public,anon;
revoke all on function public.npsc_release_reply(text,uuid) from public,anon;
grant execute on function public.npsc_save_character(text,bigint,jsonb,integer,integer,jsonb,uuid,uuid,boolean) to authenticated;
grant execute on function public.npsc_load_character(text) to authenticated;
grant execute on function public.npsc_list_characters() to authenticated;
grant execute on function public.npsc_delete_character(text,bigint,uuid) to authenticated;
grant execute on function public.npsc_claim_reply(text,bigint,text,uuid,boolean) to authenticated;
grant execute on function public.npsc_release_reply(text,uuid) to authenticated;
