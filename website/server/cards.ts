import type { RegimeCardItem, SpecialCardItem } from '../src/lib/api';

export function cardCatalog(backgrounds: RegimeCardItem[], stored: unknown) {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('Invalid specials catalog');
  const specials: SpecialCardItem[] = [];
  const dedicated = new Set<string>();
  const shared = new Set<string>();
  for (const [id, entry] of Object.entries(stored)) {
    if (!id || !entry || typeof entry !== 'object') continue;
    const card = String(entry.card || id).replace(/\.png$/i, '');
    specials.push({
      id,
      name: String(entry.name || id),
      card,
      hidden: entry.hidden === true,
      tradeable: entry.tradeable !== false,
      collection: String(entry.collection ?? ''),
      variant: String(entry.variant ?? ''),
      renderer: String(entry.renderer ?? 'classic'),
      nation: String(entry.nation ?? ''),
      enabled: entry.enabled === true,
      rarity: typeof entry.rarity === 'number' ? entry.rarity : 0,
      start_date: entry.start_date ?? null,
      end_date: entry.end_date ?? null,
      emoji: String(entry.emoji ?? ''),
      credits: String(entry.credits ?? ''),
      catch_phrase: String(entry.catch_phrase ?? ''),
      description: String(entry.description || entry.catch_phrase || ''),
    });
    // Older uploads used the special's key as the filename, preserving its original case.
    if (entry.uploaded_background ?? card.toLowerCase() === id.toLowerCase()) dedicated.add(card);
    else shared.add(card);
  }
  const regimes = backgrounds.filter(
    ({ id, nationsCount }) => nationsCount > 0 || shared.has(id) || !dedicated.has(id),
  );
  return { regimes, specials };
}
