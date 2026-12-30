export const bot = {
  name: 'Nationdex',
  collectible: {
    singular: 'nation',
    plural: 'nations',
  },
  prefixes: ['n.'],
  rarityClasses: ['common', 'uncommon', 'rare', 'mythic', 'legendary'] as const,
} as const;

export type RarityClass = (typeof bot.rarityClasses)[number];

const rarityLabels: Record<RarityClass, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  mythic: 'Mythic',
  legendary: 'Legendary',
};

export const rarityBadgeClass: Record<RarityClass, string> = {
  common: 'bg-gray-500/20 text-gray-400',
  uncommon: 'bg-green-500/20 text-green-400',
  rare: 'bg-blue-500/20 text-blue-400',
  mythic: 'bg-purple-500/20 text-purple-400',
  legendary: 'bg-yellow-500/20 text-yellow-400',
};

export function collectibleLabel(count: number): string {
  return count === 1 ? bot.collectible.singular : bot.collectible.plural;
}

export function formatRarity(rarity: RarityClass): string {
  return rarityLabels[rarity];
}

export const cardCategories = [
  { id: 'regimes', label: 'Regimes' },
  { id: 'specials', label: 'Specials' },
] as const;

export type CardCategoryId = (typeof cardCategories)[number]['id'];
