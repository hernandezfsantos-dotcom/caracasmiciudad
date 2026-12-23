const storageKey = 'caracas-hoy-home-favorites';

export function readHomeFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeHomeFavorite(id, saved) {
  const favorites = readHomeFavorites();
  if (saved) favorites.add(id);
  else favorites.delete(id);
  localStorage.setItem(storageKey,JSON.stringify([...favorites]));
}


export const listingFavoriteId=value=>/^anuncio:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)?value.slice(8):null;

export async function syncGuestListingFavorites(db,userId){
  const ids=[...readHomeFavorites()].map(listingFavoriteId).filter(Boolean).slice(0,100);
  if(!ids.length)return;
  const {data,error}=await db.from('anuncios').select('id').eq('estado','publicado').in('id',ids);
  if(error)throw error;
  if(!data?.length)return;
  const result=await db.from('favoritos').upsert(data.map(({id})=>({usuario_id:userId,anuncio_id:id})),{onConflict:'usuario_id,anuncio_id',ignoreDuplicates:true});
  if(result.error)throw result.error;
  const {data:{session}}=await db.auth.getSession();
  if(session?.user.id===userId)for(const {id} of data)writeHomeFavorite('anuncio:'+id,false);
}
