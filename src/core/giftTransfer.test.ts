import { beforeEach, expect, test } from 'bun:test';
import { Compiler, ForgeClient, ForgeFunction, Interpreter } from '@tryforge/forgescript';
import transferUserCollectible from '../functions/collectibles/transferUserCollectible';

const giver = '100000000000000001';
const receiver = '100000000000000002';
const store = new Map<string, string>();
let busy = false;
Object.assign(globalThis, {
  giftGet: (key: string) => store.get(key) ?? '',
  giftSet: (key: string, value: string) => void store.set(key, value),
  giftLock: () => (busy ? '' : 'held'),
});

const client = new ForgeClient({ intents: [] });
const args = (...names: string[]) => names.map((name) => ({ name, type: 'String' as const, required: false }));
const key = "ctx.getEnvironmentKey('name') + ':' + ctx.getEnvironmentKey('id')";
client.functions.add(transferUserCollectible);
// Storage stand-ins with the same call shape as the database functions.
for (const [name, params, code] of [
  ['getUserVar', args('name', 'id'), `$return[$js[giftGet(${key})]]`],
  ['getVar', args('name', 'id'), `$return[$js[giftGet(${key})]]`],
  ['setUserVar', args('name', 'value', 'id'), `$!js[giftSet(${key}, ctx.getEnvironmentKey('value'))]`],
  ['setVar', args('name', 'id', 'value'), `$!js[giftSet(${key}, ctx.getEnvironmentKey('value'))]`],
  ['mutex', args('action', 'key', 'value'), '$return[$js[giftLock()]]'],
  ['collectible', args('id', 'field'), '$jsonLoad[c;$getVar[collectible;$env[id]]]$return[$env[c;$env[field]]]'],
  ['collectibleInfo', args('id', 'field'), '$return[$if[$env[field]==class;rare;60]]'],
  ['getSpecial', args('id', 'field'), '$return[]'],
] as const)
  client.functions.add(new ForgeFunction({ name, params: [...params], code }));

const inventory = (...ids: string[]) =>
  JSON.stringify({
    collectibleIDs: ids,
    unique: ids.length ? ['5'] : [],
    total: ids.length,
    total_value: 60 * ids.length,
    rare: ids.length,
  });
const read = (id: string) => JSON.parse(store.get('userCollectibles:' + id)!);
const gift = (author = giver) =>
  Interpreter.run({
    client,
    command: null,
    obj: { user: { id: author }, author: { id: author } },
    data: Compiler.compile(`$transferUserCollectible[${receiver};C1]`),
    doNotSend: true,
    redirectErrorsToConsole: true,
  } as never);

beforeEach(() => {
  busy = false;
  store.clear();
  store.set('collectible:C1', JSON.stringify({ id: '5', author: giver, attack: '1' }));
  store.set('userCollectibles:' + giver, inventory('C1'));
  store.set('userCollectibles:' + receiver, inventory());
});

test('a gift moves the catch between inventories', async () => {
  expect(await gift()).toBe('true');
  expect(read(giver)).toMatchObject({ collectibleIDs: [], unique: [], total: 0, rare: 0, total_value: 0 });
  expect(read(receiver)).toMatchObject({ collectibleIDs: ['C1'], total: 1, rare: 1, total_value: 60 });
  expect(JSON.parse(store.get('collectible:C1')!).author).toBe(receiver);
});

test('a gift is refused when the catch is missing, locked, not owned or an inventory is busy', async () => {
  const refused = async (author?: string) => {
    const before = new Map(store);
    expect(await gift(author)).toBe('false');
    expect(store).toEqual(before);
  };
  await refused('100000000000000003');
  busy = true;
  await refused();
  busy = false;
  store.set('collectible:C1', JSON.stringify({ id: '5', author: giver, locked: true }));
  await refused();
  store.set('collectible:C1', JSON.stringify({ id: '5', author: giver }));
  store.set('userCollectibles:' + giver, inventory('C2'));
  await refused();
});
