// Older servers already expose the owner's rows for SELECT under RLS. Avoid
// rebuilding the entire history in the legacy npsc_load_character aggregate.
export function createHistoryReader({client,owner,guard,historyError,conflict}) {
  if (typeof client.from!=='function') return null;
  const character=(id,fields)=>client.from('npsc_characters').select(fields)
    .eq('owner_id',owner).eq('id',id).is('deleted_at',null).maybeSingle();
  async function query(build,{detectInline=false}={}) {
    guard();
    let result;
    try {result=await build();} catch (error) {throw historyError(error);}
    guard();
    if (result.error) {
      // Before migration 004, checkpoints were embedded in head.
      if (detectInline && ['42703','PGRST204'].includes(result.error.code)) return null;
      throw historyError(result.error,result.status);
    }
    if (result.data===null) throw conflict();
    return result.data;
  }
  return {
    revision:id=>query(()=>character(id,'revision')),
    async header(id) {
      const row=await query(()=>character(id,'revision,log_count,head,checkpoint_count'),{detectInline:true});
      if (row) return row;
      // Do not remember a missing column across loads: the server can be
      // upgraded while this tab is still open.
      return {...await query(()=>character(id,'revision,log_count,head')),inline:true};
    },
    parts(id,kind,indices) {
      const pages=kind==='pages';
      return query(()=>client.from(pages ? 'npsc_log_pages' : 'npsc_checkpoint_entries')
        .select(pages ? 'index:page,entries' : 'index:position,entry')
        .eq('owner_id',owner).eq('character_id',id).in(pages ? 'page' : 'position',indices));
    },
  };
}
