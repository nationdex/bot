import { expect, test } from 'bun:test';
import { cardCatalog } from './server/cards';
import { cachedAnswer, invalidateData } from './server/data';
import { proxyBot, useBotRunner } from './server/proxy';

function background(id: string, nationsCount = 0) {
  return { id, name: id, file: id + '.png', nationsCount };
}

test('the Bun catalog returns a special per global key and separates legacy uploads', async () => {
  const union = background('union');
  useBotRunner(async (code) => {
    if (code === '$cardList') return JSON.stringify([union, background('Holiday')]);
    if (code === '$getGlobalVar[specials]') {
      return JSON.stringify({
        holiday: { name: 'Winter', card: 'Holiday.png', catch_phrase: 'Snow!' },
        bonus: { card: 'union' },
      });
    }
    throw new Error(code);
  });
  const path = '/api/bot/cards/catalog';
  const response = await proxyBot(new Request('http://localhost' + path), path, '', 'test');
  expect(await response.json()).toMatchObject({
    regimes: [union],
    specials: [
      { id: 'holiday', name: 'Winter', card: 'Holiday', description: 'Snow!', enabled: false, catch_phrase: 'Snow!' },
      { id: 'bonus', name: 'bonus', card: 'union', description: '' },
    ],
  });
});

test('explicit reuse and nation assignments keep backgrounds available as regimes', () => {
  const cards = [background('same'), background('assigned', 1), background('new')];
  const result = cardCatalog(cards, {
    same: { card: 'same', uploaded_background: false },
    assigned: { card: 'assigned' },
    event: { card: 'new', uploaded_background: true },
  });
  expect(result.regimes).toEqual(cards.slice(0, 2));
  expect(cardCatalog(cards, {})).toEqual({ regimes: cards, specials: [] });
  expect(() => cardCatalog(cards, [{ name: 'specials' }])).toThrow();
});

test('an earlier read cannot repopulate the cache after a write', async () => {
  const request = new Request('http://localhost');
  const read = (compute: () => Promise<string>) => cachedAnswer(request, 'race', 10000, compute, false);
  const old = Promise.withResolvers<string>();
  const first = read(() => old.promise);
  invalidateData();
  const second = read(async () => 'fresh');
  old.resolve('stale');
  await first;
  expect(await (await second).json()).toBe('fresh');
  expect(await (await read(async () => 'miss')).json()).toBe('fresh');
});
