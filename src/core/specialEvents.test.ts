import { expect, test } from 'bun:test';
import { variables } from '../config/variables';
import { eventStatus, peakChance, prepareSpecial, rollSpecial } from './specialEvents';

const window = { enabled: true, rarity: 0.25, start_date: 100, end_date: 200 };
const catalog = {
  first: { ...window, card: 'shared.png', catch_phrase: 'Hello @everyone' },
  second: { ...window, rarity: 0.5 },
};
test('empty installations and legacy specials have no automatic awards', () => {
  expect(prepareSpecial({}, { name: 'custom', card: '../bad' })).toHaveProperty('error');
  expect(variables.specials).toEqual({});
  expect(rollSpecial({}, '', 150, () => 0).id).toBe('');
  expect(rollSpecial({ legacy: { rarity: 1 } }, '', 150, () => 0).id).toBe('');
  expect(rollSpecial(catalog, 'missing', 150, () => 0).id).toBe('');
  expect(rollSpecial(catalog, 'second', 300).id).toBe('second');
});
test('one draw divides active catches into disjoint shares and leaves ordinary catches', () => {
  const draw = (ticket: number, time = 100) => rollSpecial(catalog, '', time, () => ticket);
  expect(draw(0, 99).id).toBe('');
  expect(draw(0)).toMatchObject({ id: 'first', card: 'shared' });
  expect(draw(0).announcement).not.toContain('@everyone');
  expect(draw(0.25).id).toBe('second');
  expect(draw(0.75).id).toBe('');
  expect(draw(0, 200).id).toBe('');
  expect(eventStatus(window, 99)).toBe('Scheduled');
  expect(eventStatus(window, 200)).toBe('Ended');
});
test('future overlaps count only simultaneous shares and edits replace their own share', () => {
  const draft = { ...window, start_date: null, end_date: null, rarity: 0.5 };
  expect(peakChance(draft, [window, { ...window, start_date: 200, end_date: null }])).toBe(75);
  expect(prepareSpecial(catalog, draft, 'first')).toMatchObject({ ...draft, hidden: false, tradeable: true });
  expect(prepareSpecial(catalog, { ...draft, name: 'third' })).toHaveProperty('error');
  expect(prepareSpecial(catalog, { ...draft, name: 'third', enabled: false })).not.toHaveProperty('error');
  for (const input of [
    { hidden: 'true' },
    { tradeable: 0 },
    { rarity: 1.1 },
    { rarity: -1 },
    { rarity: 0.00001 },
    { enabled: 'true' },
    { start_date: '100' },
    { end_date: 100 },
  ]) {
    expect(prepareSpecial({}, { ...window, name: 'custom', ...input })).toHaveProperty('error');
  }
});

test('hidden specials keep their artwork and rules across schedule edits', () => {
  const event = { ...window, hidden: true, tradeable: false, card: 'base', emoji: 'X' };
  const catalog = { custom: event };
  expect(rollSpecial(catalog, '', 150, () => 0)).toEqual({ id: 'custom', card: 'base', announcement: '' });
  expect(prepareSpecial(catalog, { enabled: false }, 'custom')).toMatchObject({ hidden: true, tradeable: false });
});
test('nation-restricted variants only compete on eligible catches', () => {
  const a = { ...window, rarity: 1, nation: 'A', variant: 'Dawn', collection: 'Seasons' };
  const b = { ...a, nation: 'B' };
  expect(peakChance(a, [b])).toBe(100);
  expect(rollSpecial({ a, b }, '', 150, () => 0, 'C').id).toBe('');
  expect(rollSpecial({ a, b }, '', 150, () => 0, 'B')).toMatchObject({ id: 'b', announcement: 'Seasons · b · Dawn' });
  expect(prepareSpecial({}, { ...a, name: 'event', renderer: 'unknown' })).toHaveProperty('error');
});
