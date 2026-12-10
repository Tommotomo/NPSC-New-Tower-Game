-- Long personal playthroughs include exact turn-rewind history in the head.
-- Keep the existing atomic save, ownership checks and paged journal unchanged.
-- The larger budget applies only to the save/load RPCs, not all database queries.
begin;

create or replace function public.npsc_save_character(
  p_id text, p_expected bigint, p_head jsonb, p_log_count integer,
  p_from_page integer, p_pages jsonb, p_mutation uuid,
  p_lease uuid default null, p_ui_only boolean default false
) returns jsonb language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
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
  next_head=next_head || jsonb_build_object('revision',p_expected+1,'updatedAt',changed_at);
  update public.npsc_characters set head=next_head,revision=p_expected+1,updated_at=changed_at,log_count=p_log_count,mutation_id=p_mutation
    where owner_id=actor and id=p_id;
  return jsonb_build_object('revision',p_expected+1,'updatedAt',changed_at,'logCount',p_log_count);
end;
$$;

alter function public.npsc_load_character(text) set statement_timeout='60s';

notify pgrst, 'reload schema';
commit;
