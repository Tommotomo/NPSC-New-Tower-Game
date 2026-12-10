-- Preserve full records and all rewind history; send only changed head fields
-- and the changed checkpoint suffix. Existing clients keep their full-save RPC.
begin;
create or replace function public.npsc_patch_character(
  p_id text, p_expected bigint, p_set jsonb, p_remove text[],
  p_checkpoint_from integer, p_checkpoints jsonb,
  p_log_count integer, p_from_page integer, p_pages jsonb, p_mutation uuid,
  p_lease uuid default null
) returns jsonb language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
declare
  actor uuid:=auth.uid();
  old public.npsc_characters;
  next_head jsonb;
  previous_checkpoints jsonb;
  retained jsonb;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  if p_id is null or p_expected is null or p_expected<1 or p_mutation is null
    or p_set is null or jsonb_typeof(p_set)<>'object' or p_remove is null
    or array_position(p_remove,null) is not null
    or p_set ?| array['log','turnCheckpoints','revision','updatedAt']
    or p_remove && array['log','revision','updatedAt']
    or p_checkpoints is null or jsonb_typeof(p_checkpoints)<>'array'
    or (p_checkpoint_from is null and jsonb_array_length(p_checkpoints)<>0)
    or (p_checkpoint_from is not null and 'turnCheckpoints'=any(p_remove)) then
    raise exception 'invalid_patch' using errcode='22023';
  end if;
  select * into old from public.npsc_characters where owner_id=actor and id=p_id for update;
  if not found or old.deleted_at is not null then raise exception 'save_conflict' using errcode='40001'; end if;
  if old.mutation_id=p_mutation and old.revision=p_expected+1 then
    return jsonb_build_object('revision',old.revision,'updatedAt',old.updated_at,'logCount',old.log_count);
  end if;
  if old.revision<>p_expected then raise exception 'save_conflict' using errcode='40001'; end if;
  next_head=(old.head - p_remove) || p_set;
  if p_checkpoint_from is not null then
    previous_checkpoints=coalesce(old.head->'turnCheckpoints','[]'::jsonb);
    if jsonb_typeof(previous_checkpoints)<>'array' or p_checkpoint_from<0
      or p_checkpoint_from>jsonb_array_length(previous_checkpoints) then
      raise exception 'invalid_checkpoint_suffix' using errcode='22023';
    end if;
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into retained
      from jsonb_array_elements(previous_checkpoints) with ordinality as checkpoint(value,ord)
      where ord<=p_checkpoint_from;
    next_head=jsonb_set(next_head,'{turnCheckpoints}',retained || p_checkpoints);
  end if;
  -- Delegate validation, lease enforcement, atomic journal writes and receipt
  -- handling to the same function used by existing clients.
  return public.npsc_save_character(p_id,p_expected,next_head,p_log_count,p_from_page,p_pages,p_mutation,p_lease,false);
end;
$$;
revoke all on function public.npsc_patch_character(text,bigint,jsonb,text[],integer,jsonb,integer,integer,jsonb,uuid,uuid) from public,anon;
grant execute on function public.npsc_patch_character(text,bigint,jsonb,text[],integer,jsonb,integer,integer,jsonb,uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
