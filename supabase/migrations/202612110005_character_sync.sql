-- Read-only incremental downloads. Existing writers and whole-record readers
-- retain their signatures, transaction boundaries and exact JSONB values.
begin;
lock table public.npsc_characters in share row exclusive mode;
lock table public.npsc_log_pages,public.npsc_checkpoint_entries in access exclusive mode;

-- Keep preservation checks in transaction-local variables; no new tables or
-- changes to existing row-level security are needed.
do $$
declare before_logs text; before_checkpoints text; after_logs text; after_checkpoints text;
begin
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('npsc_characters','npsc_log_pages','npsc_checkpoint_entries') and not c.relrowsecurity)
    then raise exception 'existing_row_security_required'; end if;
  select md5(string_agg(jsonb_build_array(owner_id,character_id,page,md5(entries::text))::text,'' order by owner_id,character_id,page))
    into before_logs from public.npsc_log_pages;
  select md5(string_agg(jsonb_build_array(owner_id,character_id,position,md5(entry::text))::text,'' order by owner_id,character_id,position))
    into before_checkpoints from public.npsc_checkpoint_entries;
  -- Trailing generated columns preserve legacy positional INSERT statements.
  alter table public.npsc_log_pages add column content_hash text generated always as (md5(entries::text)) stored;
  alter table public.npsc_checkpoint_entries add column content_hash text generated always as (md5(entry::text)) stored;
  select md5(string_agg(jsonb_build_array(owner_id,character_id,page,content_hash)::text,'' order by owner_id,character_id,page))
    into after_logs from public.npsc_log_pages;
  select md5(string_agg(jsonb_build_array(owner_id,character_id,position,content_hash)::text,'' order by owner_id,character_id,position))
    into after_checkpoints from public.npsc_checkpoint_entries;
  if before_logs is distinct from after_logs or before_checkpoints is distinct from after_checkpoints then
    raise exception 'sync_migration_preservation_check_failed';
  end if;
end;
$$;

create function public.npsc_character_manifest(p_id text,p_revision bigint default null) returns jsonb
language plpgsql stable security invoker set search_path='' set statement_timeout='60s' as $$
declare
  actor uuid:=auth.uid();
  current_revision bigint;
  deleted timestamptz;
  record_head jsonb;
  log_count integer;
  checkpoint_count integer;
  pages jsonb;
  checkpoints jsonb;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  if p_id is null or length(p_id) not between 1 and 160
    or p_revision is not null and (p_revision<0 or p_revision>9007199254740991) then
    raise exception 'invalid_sync_request' using errcode='22023';
  end if;
  -- The common unchanged path reads only small scalar columns. It does not
  -- fetch/de-TOAST the head or aggregate/hash any historical content.
  select c.revision,c.deleted_at into current_revision,deleted
    from public.npsc_characters c where c.owner_id=actor and c.id=p_id;
  if not found or deleted is not null then raise exception 'save_conflict' using errcode='40001'; end if;
  if p_revision=current_revision then
    return jsonb_build_object('revision',current_revision,'unchanged',true);
  end if;
  select c.head,c.log_count,c.checkpoint_count into record_head,log_count,checkpoint_count
    from public.npsc_characters c where c.owner_id=actor and c.id=p_id;
  select coalesce(jsonb_agg(jsonb_build_object('index',p.page,'hash',p.content_hash) order by p.page),'[]'::jsonb)
    into pages from public.npsc_log_pages p where p.owner_id=actor and p.character_id=p_id;
  select coalesce(jsonb_agg(jsonb_build_object('index',p.position,'hash',p.content_hash) order by p.position),'[]'::jsonb)
    into checkpoints from public.npsc_checkpoint_entries p where p.owner_id=actor and p.character_id=p_id;
  return jsonb_build_object('revision',current_revision,'head',record_head-array['log','turnCheckpoints'],
    'logCount',log_count,'checkpointCount',checkpoint_count,'logPages',pages,'checkpoints',checkpoints);
end;
$$;

create function public.npsc_character_parts(p_id text,p_revision bigint,p_pages integer[],p_checkpoints integer[]) returns jsonb
language plpgsql stable security invoker set search_path='' set statement_timeout='60s' as $$
declare
  actor uuid:=auth.uid();
  current_revision bigint;
  deleted timestamptz;
  log_count integer;
  checkpoint_count integer;
  pages jsonb;
  checkpoints jsonb;
  result jsonb;
  response_bytes bigint;
begin
  if actor is null then raise exception 'login_required' using errcode='28000'; end if;
  if p_id is null or length(p_id) not between 1 and 160 or p_revision is null or p_revision<0 or p_revision>9007199254740991
    or p_pages is null or p_checkpoints is null or coalesce(array_ndims(p_pages),1)<>1 or coalesce(array_ndims(p_checkpoints),1)<>1
    or cardinality(p_pages)>48 or cardinality(p_checkpoints)>128
    or exists(select 1 from unnest(p_pages) i where i is null or i<0)
    or exists(select 1 from unnest(p_checkpoints) i where i is null or i<0)
    or (select count(distinct i) from unnest(p_pages) i)<>cardinality(p_pages)
    or (select count(distinct i) from unnest(p_checkpoints) i)<>cardinality(p_checkpoints) then
    raise exception 'invalid_sync_request' using errcode='22023';
  end if;
  -- STABLE functions use the calling statement's MVCC snapshot for every
  -- SELECT. A concurrent commit cannot mix a new head with old part rows.
  select c.revision,c.deleted_at,c.log_count,c.checkpoint_count into current_revision,deleted,log_count,checkpoint_count
    from public.npsc_characters c where c.owner_id=actor and c.id=p_id;
  if not found or deleted is not null or current_revision<>p_revision then
    raise exception 'save_conflict' using errcode='40001';
  end if;
  if exists(select 1 from unnest(p_pages) i where i>=(log_count+47)/48)
    or exists(select 1 from unnest(p_checkpoints) i where i>=coalesce(checkpoint_count,0)) then
    raise exception 'invalid_sync_indexes' using errcode='22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('index',p.page,'hash',p.content_hash,'entries',p.entries) order by p.page),'[]'::jsonb)
    into pages from public.npsc_log_pages p where p.owner_id=actor and p.character_id=p_id and p.page=any(p_pages);
  select coalesce(jsonb_agg(jsonb_build_object('index',p.position,'hash',p.content_hash,'entry',p.entry) order by p.position),'[]'::jsonb)
    into checkpoints from public.npsc_checkpoint_entries p where p.owner_id=actor and p.character_id=p_id and p.position=any(p_checkpoints);
  if jsonb_array_length(pages)<>cardinality(p_pages) or jsonb_array_length(checkpoints)<>cardinality(p_checkpoints) then
    raise exception 'missing_sync_parts' using errcode='22023';
  end if;
  result=jsonb_build_object('revision',current_revision,'pages',pages,'checkpoints',checkpoints);
  response_bytes=octet_length(result::text);
  -- Callers split oversized batches and retry. One large legacy part remains
  -- readable by itself; the existing 64 MiB save limit is not lowered here.
  if response_bytes>8388608 and cardinality(p_pages)+cardinality(p_checkpoints)>1
    or response_bytes>67109888 then
    raise exception 'sync_parts_too_large' using errcode='54000';
  end if;
  return result;
end;
$$;

revoke all on function public.npsc_character_manifest(text,bigint) from public,anon;
revoke all on function public.npsc_character_parts(text,bigint,integer[],integer[]) from public,anon;
grant execute on function public.npsc_character_manifest(text,bigint) to authenticated;
grant execute on function public.npsc_character_parts(text,bigint,integer[],integer[]) to authenticated;
notify pgrst, 'reload schema';
commit;
