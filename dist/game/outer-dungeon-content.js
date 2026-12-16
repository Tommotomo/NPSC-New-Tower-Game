export const dungeonMaterial=(id,name,description,price=4) => ({id,name,description,price,category:'재료',subcategory:'광물·금속'});
export const dungeonKeepsake=(id,name,description) => ({id,name,description,price:0,category:'기념품',subcategory:'선물·기념품',bound:true});

export const dungeonRoom=(index,name,short,kind,terrain,arrive,look,extra={}) => ({
  index,name,short,kind,terrain,water:kind==='end'?'sill':'air',arrive,look,...extra,
});
export const dungeonLinks=()=>Array.from({length:6},(_,from)=>({from,to:from+1,...(from===5?{needsBoss:true}:{})}));
export const dungeonCommon={moveMinutes:10,lookMinutes:10,gatherMinutes:15,perks:[]};
export const dungeonFoe=(id,name,room,habit,clue,answer,extra={})=>({id,name,room,habit,clue,answer,...extra});
