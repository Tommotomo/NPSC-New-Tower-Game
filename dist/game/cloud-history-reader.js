// Older servers already expose the owner's rows for SELECT under RLS. Avoid
// rebuilding the entire history in the legacy npsc_load_character aggregate.
export function createHistoryReader({client,owner,guard,historyError,conflict,refreshAuth}) {
  if (typeof client.from!=='function') return null;
  const character=(id,fields)=>client.from('npsc_characters').select(fields)
    .eq('owner_id',owner).eq('id',id).is('deleted_at',null).maybeSingle();
  const isAuth=(error,status)=>status===401 || error?.status===401 || error?.code==='28000' || error?.code==='PGRST301' || error?.code==='PGRST303';
  async function query(build,{detectInline=false,operation='기록 조회',retriedAuth=false}={}) {
    guard();
    let result;
    try {result=await build();} catch (error) {throw historyError(error,error?.status,{operation});}
    guard();
    if (result.error) {
      if (!retriedAuth && typeof refreshAuth==='function' && isAuth(result.error,result.status) && await refreshAuth()) {
        return query(build,{detectInline,operation,retriedAuth:true});
      }
      // Before migration 004, checkpoints were embedded in head.
      if (detectInline && ['42703','PGRST204'].includes(result.error.code)) return null;
      throw historyError(result.error,result.status,{operation});
    }
    if (result.data===null) throw conflict();
    return result.data;
  }
  return {
    revision:id=>query(()=>character(id,'revision'),{operation:'동기화 확인'}),
    async header(id) {
      const row=await query(()=>character(id,'revision,log_count,head,checkpoint_count'),{detectInline:true,operation:'기록 불러오기'});
      if (row) return row;
      // Do not remember a missing column across loads: the server can be
      // upgraded while this tab is still open.
      return {...await query(()=>character(id,'revision,log_count,head'),{operation:'기록 불러오기'}),inline:true};
    },
    parts(id,kind,indices) {
      const pages=kind==='pages';
      return query(()=>client.from(pages ? 'npsc_log_pages' : 'npsc_checkpoint_entries')
        .select(pages ? 'index:page,entries' : 'index:position,entry')
        .eq('owner_id',owner).eq('character_id',id).in(pages ? 'page' : 'position',indices),{operation:'기록 조각 수신'});
    },
  };
}
