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
