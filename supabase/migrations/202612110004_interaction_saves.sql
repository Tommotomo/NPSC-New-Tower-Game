-- Exact rewind entries live separately so a purchase never rewrites years of history.
-- Old save/load/delta RPCs remain compatible; every write is still one transaction.
begin;
lock table public.npsc_characters in access exclusive mode;
-- Abort the entire migration unless every existing head reconstructs exactly.
create temporary table npsc_heads_before_migration on commit drop as
  select owner_id,id,md5(head::text) as checksum from public.npsc_characters;
alter table public.npsc_characters add column checkpoint_count integer check (checkpoint_count>=0);
create table public.npsc_checkpoint_entries (
  owner_id uuid not null,
  character_id text not null,
  position integer not null check(position>=0),
  entry jsonb not null,
  bytes integer not null check(bytes>=0),
  primary key(owner_id,character_id,position),
  foreign key(owner_id,character_id) references public.npsc_characters(owner_id,id) on delete cascade
);
alter table public.npsc_checkpoint_entries enable row level security;
create policy own_checkpoint_entries on public.npsc_checkpoint_entries for select to authenticated using(owner_id=(select auth.uid()));
revoke all on public.npsc_checkpoint_entries from public,anon,authenticated;
grant select on public.npsc_checkpoint_entries to authenticated;
insert into public.npsc_checkpoint_entries(owner_id,character_id,position,entry,bytes)
  select owner_id,id,(e.ordinality-1)::integer,e.value,octet_length(e.value::text)
  from public.npsc_characters c cross join lateral jsonb_array_elements(c.head->'turnCheckpoints') with ordinality e(value,ordinality)
  where jsonb_typeof(c.head->'turnCheckpoints')='array';
update public.npsc_characters set checkpoint_count=jsonb_array_length(head->'turnCheckpoints'),head=head-'turnCheckpoints'
  where jsonb_typeof(head->'turnCheckpoints')='array';

create or replace function public.npsc_commit_character(
  p_id text, p_expected bigint, p_head jsonb, p_log_count integer,
  p_from_page integer, p_pages jsonb, p_mutation uuid,
  p_lease uuid, p_ui_only boolean,
  p_checkpoint_from integer, p_checkpoints jsonb, p_remove_checkpoints boolean
) returns jsonb language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
declare
  actor uuid := auth.uid();
  old public.npsc_characters;
  next_head jsonb;
  changed_at timestamptz := clock_timestamp();
  piece jsonb;
  idx integer;
  size integer;
  checkpoint_total integer;
  checkpoint_bytes bigint;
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
  if octet_length(p_head::text)>67108864 then raise exception 'record_too_large' using errcode='22023'; end if;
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
  checkpoint_total=old.checkpoint_count;
  if p_remove_checkpoints then
    delete from public.npsc_checkpoint_entries where owner_id=actor and character_id=p_id;
    checkpoint_total=null;
  elsif p_checkpoint_from is not null then
    if p_checkpoint_from<0 or p_checkpoint_from>coalesce(old.checkpoint_count,0)
      or p_checkpoints is null or jsonb_typeof(p_checkpoints)<>'array'
      or p_checkpoint_from+jsonb_array_length(p_checkpoints)>1000000 then
      raise exception 'invalid_checkpoint_suffix' using errcode='22023';
    end if;
    idx=p_checkpoint_from;
    for piece in select value from jsonb_array_elements(p_checkpoints) loop
      insert into public.npsc_checkpoint_entries(owner_id,character_id,position,entry,bytes)
        values(actor,p_id,idx,piece,octet_length(piece::text))
        on conflict(owner_id,character_id,position) do update set entry=excluded.entry,bytes=excluded.bytes;
      idx=idx+1;
    end loop;
    delete from public.npsc_checkpoint_entries where owner_id=actor and character_id=p_id and position>=idx;
    checkpoint_total=idx;
  end if;
  select coalesce(sum(bytes),0) into checkpoint_bytes from public.npsc_checkpoint_entries where owner_id=actor and character_id=p_id;
  if octet_length(next_head::text)+checkpoint_bytes+coalesce(checkpoint_total,0)*2>67108864 then
    raise exception 'record_too_large' using errcode='22023';
  end if;
  next_head=next_head || jsonb_build_object('revision',p_expected+1,'updatedAt',changed_at);
  update public.npsc_characters set head=next_head,checkpoint_count=checkpoint_total,revision=p_expected+1,updated_at=changed_at,log_count=p_log_count,mutation_id=p_mutation
    where owner_id=actor and id=p_id;
  return jsonb_build_object('revision',p_expected+1,'updatedAt',changed_at,'logCount',p_log_count);
end;
$$;


revoke all on function public.npsc_commit_character(text,bigint,jsonb,integer,integer,jsonb,uuid,uuid,boolean,integer,jsonb,boolean) from public,anon,authenticated;

create or replace function public.npsc_save_character(
  p_id text,p_expected bigint,p_head jsonb,p_log_count integer,p_from_page integer,p_pages jsonb,p_mutation uuid,
  p_lease uuid default null,p_ui_only boolean default false
) returns jsonb language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
begin
  if not p_ui_only and p_head ? 'turnCheckpoints' and jsonb_typeof(p_head->'turnCheckpoints')<>'array' then
    raise exception 'invalid_checkpoints' using errcode='22023';
  end if;
  return public.npsc_commit_character(p_id,p_expected,p_head-'turnCheckpoints',p_log_count,p_from_page,p_pages,p_mutation,p_lease,p_ui_only,
    case when not p_ui_only and p_head ? 'turnCheckpoints' then 0 else null end,
    case when not p_ui_only then p_head->'turnCheckpoints' else null end,
    not p_ui_only and not p_head ? 'turnCheckpoints');
end;
$$;

create or replace function public.npsc_patch_character(
  p_id text,p_expected bigint,p_set jsonb,p_remove text[],p_checkpoint_from integer,p_checkpoints jsonb,
  p_log_count integer,p_from_page integer,p_pages jsonb,p_mutation uuid,p_lease uuid default null
) returns jsonb language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
declare actor uuid:=auth.uid(); old public.npsc_characters;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  if p_expected is null or p_expected<1 or p_mutation is null or p_set is null or jsonb_typeof(p_set)<>'object'
    or p_remove is null or array_position(p_remove,null) is not null
    or p_set ?| array['log','turnCheckpoints','revision','updatedAt'] or p_remove && array['log','revision','updatedAt']
    or p_checkpoints is null or jsonb_typeof(p_checkpoints)<>'array'
    or (p_checkpoint_from is null and jsonb_array_length(p_checkpoints)<>0)
    or (p_checkpoint_from is not null and 'turnCheckpoints'=any(p_remove)) then
    raise exception 'invalid_patch' using errcode='22023';
  end if;
  select * into old from public.npsc_characters where owner_id=actor and id=p_id for update;
  if not found or old.deleted_at is not null then raise exception 'save_conflict' using errcode='40001'; end if;
  return public.npsc_commit_character(p_id,p_expected,(old.head-p_remove)||p_set,p_log_count,p_from_page,p_pages,p_mutation,p_lease,false,
    p_checkpoint_from,p_checkpoints,'turnCheckpoints'=any(p_remove));
end;
$$;

-- Leaf edits replace only the changed values; arrays remain exact replacements.
create function public.npsc_patch_character_v2(
  p_id text,p_expected bigint,p_set jsonb,p_remove text[],p_checkpoint_from integer,p_checkpoints jsonb,
  p_log_count integer,p_from_page integer,p_pages jsonb,p_mutation uuid,p_paths jsonb,
  p_lease uuid default null,p_claim uuid default null,p_reply_id text default null
) returns jsonb language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
declare actor uuid:=auth.uid(); old public.npsc_characters; edit jsonb; path text[]; next_head jsonb; result jsonb;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  if p_paths is null or jsonb_typeof(p_paths)<>'array' or jsonb_array_length(p_paths)>10000
    or (p_claim is null) is distinct from (p_reply_id is null) then
    raise exception 'invalid_patch_paths' using errcode='22023';
  end if;
  select * into old from public.npsc_characters where owner_id=actor and id=p_id for update;
  if not found or old.deleted_at is not null then raise exception 'save_conflict' using errcode='40001'; end if;
  -- Retry after a lost response returns the existing receipt, including its lease.
  if old.mutation_id=p_mutation and old.revision=p_expected+1 then
    if p_claim is not null then perform public.npsc_claim_reply(p_id,old.revision,p_reply_id,p_claim,false); end if;
    return jsonb_build_object('revision',old.revision,'updatedAt',old.updated_at,'logCount',old.log_count);
  end if;
  next_head=old.head;
  for edit in select value from jsonb_array_elements(p_paths) loop
    if jsonb_typeof(edit)<>'object' or jsonb_typeof(edit->'path') is distinct from 'array'
      or jsonb_array_length(edit->'path') not between 2 and 5
      or exists(select 1 from jsonb_array_elements(edit->'path') part where jsonb_typeof(part)<>'string')
      or (not edit ? 'value' and edit->'remove' is distinct from 'true'::jsonb) then
      raise exception 'invalid_patch_path' using errcode='22023';
    end if;
    select array_agg(value order by ordinality) into path from jsonb_array_elements_text(edit->'path') with ordinality;
    if path[1]=any(array['log','turnCheckpoints','revision','updatedAt','id','version'])
      or p_set ? path[1] or path[1]=any(p_remove)
      or jsonb_typeof(next_head #> path[1:array_length(path,1)-1]) is distinct from 'object' then
      raise exception 'invalid_patch_parent' using errcode='22023';
    end if;
    if edit->'remove'='true'::jsonb then next_head=next_head #- path;
    else next_head=jsonb_set(next_head,path,edit->'value',true); end if;
  end loop;
  -- Pass only changed roots through the existing validated, atomic delta path.
  for edit in select value from jsonb_array_elements(p_paths) loop
    p_set=jsonb_set(p_set,array[edit#>>'{path,0}'],next_head->(edit#>>'{path,0}'),true);
  end loop;
  result=public.npsc_patch_character(p_id,p_expected,p_set,p_remove,p_checkpoint_from,p_checkpoints,p_log_count,p_from_page,p_pages,p_mutation,p_lease);
  if p_claim is not null then perform public.npsc_claim_reply(p_id,p_expected+1,p_reply_id,p_claim,false); end if;
  return result;
end;
$$;
revoke all on function public.npsc_patch_character_v2(text,bigint,jsonb,text[],integer,jsonb,integer,integer,jsonb,uuid,jsonb,uuid,uuid,text) from public,anon;
grant execute on function public.npsc_patch_character_v2(text,bigint,jsonb,text[],integer,jsonb,integer,integer,jsonb,uuid,jsonb,uuid,uuid,text) to authenticated;

create or replace function public.npsc_load_character(p_id text) returns jsonb
language sql stable security invoker set search_path='' set statement_timeout='60s' as $$
  select c.head || case when c.checkpoint_count is null then '{}'::jsonb else jsonb_build_object('turnCheckpoints',coalesce((
    select jsonb_agg(entry order by position) from public.npsc_checkpoint_entries p where p.owner_id=c.owner_id and p.character_id=c.id
  ),'[]'::jsonb)) end || jsonb_build_object('log',coalesce((
    select jsonb_agg(e.value order by p.page,e.ordinality) from public.npsc_log_pages p
    cross join lateral jsonb_array_elements(p.entries) with ordinality e(value,ordinality)
    where p.owner_id=c.owner_id and p.character_id=c.id
  ),'[]'::jsonb)) from public.npsc_characters c where c.owner_id=auth.uid() and c.id=p_id and c.deleted_at is null;
$$;
-- Match existing character deletion semantics, including the separate history.
create function public.npsc_clear_deleted_checkpoints() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.deleted_at is not null then
    delete from public.npsc_checkpoint_entries where owner_id=new.owner_id and character_id=new.id;
    new.checkpoint_count=null;
  end if;
  return new;
end;
$$;
revoke all on function public.npsc_clear_deleted_checkpoints() from public,anon,authenticated;
create trigger npsc_deleted_checkpoints before update of deleted_at on public.npsc_characters
  for each row execute function public.npsc_clear_deleted_checkpoints();
do $$
begin
  if exists (
    select 1 from public.npsc_characters c join npsc_heads_before_migration b using(owner_id,id)
    where b.checksum<>md5((c.head || case when c.checkpoint_count is null then '{}'::jsonb else jsonb_build_object('turnCheckpoints',coalesce((
      select jsonb_agg(entry order by position) from public.npsc_checkpoint_entries p where p.owner_id=c.owner_id and p.character_id=c.id
    ),'[]'::jsonb)) end)::text)
  ) then raise exception 'migration_preservation_check_failed'; end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
