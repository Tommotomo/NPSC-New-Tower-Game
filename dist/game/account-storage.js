// The same browser may be shared by several players. Model keys and drafts
// remain on this device, under separate names for each signed-in account.
export function scopedAccountStorage(storage,owner) {
  const key=name=>owner ? 'npsc:account:'+owner+':'+name : name;
  return {
    getItem:name=>storage?.getItem(key(name)) ?? null,
    setItem:(name,value)=>storage?.setItem(key(name),value),
    removeItem:name=>storage?.removeItem(key(name)),
  };
}
