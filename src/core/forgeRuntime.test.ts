import blacklistPage from '../functions/blacklist/blacklistPage';
import fetchUsername from '../functions/general/fetchUsername';
import guildEdit from '../functions/staff/guildEdit';
import { expect, test } from 'bun:test';
import { BaseInteraction } from 'discord.js';
import { Compiler, ForgeClient, ForgeFunction, Interpreter } from '@tryforge/forgescript';
import accessData from '../functions/access/accessData';
import rankedIDs from '../functions/general/rankedIDs';
import suggestionFields from '../functions/suggestions/suggestionFields';
import cardList from '../functions/collectibles/cardList';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const client = new ForgeClient({ intents: [] });
client.functions.add(rankedIDs);
client.functions.add(suggestionFields);

async function evaluate(code: string, options: Record<string, unknown> = {}) {
  const obj = Object.assign(Object.create(BaseInteraction.prototype), {
    user: { id: '100000000000000001' },
    options: { get: (key: string) => (Object.hasOwn(options, key) ? { value: options[key] } : null) },
  });
  const output = await Interpreter.run({
    client,
    command: null,
    obj,
    data: Compiler.compile(code),
    doNotSend: true,
    redirectErrorsToConsole: true,
  } as never);
  expect(output).toBeString();
  return JSON.parse(String(output));
}

test('rank IDs numerically without reordering ties or converting numeric IDs to object keys', async () => {
  expect(await evaluate('$rankedIDs[{"a":1,"b":11,"c":1,"d":2};;desc]')).toEqual(['b', 'd', 'a', 'c']);
  expect(await evaluate('$rankedIDs[{"10":{"rarity":2.4},"1":{"rarity":12},"3":{"rarity":1}};rarity;asc]')).toEqual([
    '3',
    '10',
    '1',
  ]);
  expect(await evaluate('$rankedIDs[{};ends;asc]')).toEqual([]);
});

test('role defaults respect deleted and edited roles while preserving owner access', async () => {
  const stored = {
    roles: { admin: ['inspect.read'], owner: [] },
    removedRoles: ['support'],
    tokens: { test: 'retained' },
  };
  client.functions.add(
    new ForgeFunction({
      name: 'fixtureRoles',
      code: accessData.data.code.replace(
        '$getGlobalVar[access]',
        '$decodeURIComponent[' + encodeURIComponent(JSON.stringify(stored)) + ']',
      ),
    }),
  );
  const result = await evaluate('$fixtureRoles');
  expect(result.roles.owner).toEqual(['*']);
  expect(result.roles.admin).toEqual(['inspect.read']);
  expect(result.roles.support).toBeUndefined();
  expect(result.roles.moderator).toContain('blacklist.read');
  expect(result.tokens).toEqual(stored.tokens);
});

test('suggestion options retain string and number types', async () => {
  const options = { name: '  123  ', class: 'RARE', health: 13, rarity: 0.02, ability_name: 'a"b;c', artist: 'A' };
  expect(await evaluate('$suggestionFields', options)).toEqual({ ...options, name: '123', class: 'rare' });
});

test('card listing counts assignments and preserves string IDs', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pnd-cards-'));
  try {
    for (const file of ['one_two.png', '002.png', 'ignore.txt']) writeFileSync(join(dir, file), '');
    client.functions.add(
      new ForgeFunction({
        name: 'fixtureCards',
        code: cardList.data.code
          .replace('$jsonVar[config;paths.cards]', '$decodeURIComponent[' + encodeURIComponent(dir) + ']')
          .replace('$collectiblesData[collectibles]', '{"a":{"regime":"one_two"},"b":{"regime":"one_two"}}'),
      }),
    );
    const result = await evaluate('$fixtureCards');
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: '002', nationsCount: 0 });
    expect(result[1]).toMatchObject({ name: 'One two', nationsCount: 2 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('blacklist pagination preserves Discord IDs and panel moderators', async () => {
  const id = '100000000000000002';
  const value = JSON.stringify({ timestamp: 1700000000123, moderator: 'panel:24', reason: 'test' });
  const rows = [
    { type: 'guild', id, value },
    { type: 'user', id, value },
  ];
  client.functions.add(fetchUsername);
  client.functions.add(
    new ForgeFunction({
      ...blacklistPage.data,
      name: 'fixtureBlacklist',
      code: blacklistPage.data.code.replace(
        '$searchDB[blacklist]',
        '$decodeURIComponent[' + encodeURIComponent(JSON.stringify(rows)) + ']',
      ),
    }),
  );
  const page = await evaluate('$fixtureBlacklist[guild;3;10]');
  expect(page).toMatchObject({ page: 1, total: 1, users: 1, guilds: 1 });
  expect(page.items[0]).toMatchObject({ id, label: id });
  expect(page.body).toContain('panel:24');
});

test('server updates accept boolean status and preserve channel IDs', async () => {
  client.functions.add(
    new ForgeFunction({
      ...guildEdit.data,
      name: 'fixtureGuild',
      code: guildEdit.data.code
        .replace('$guildExists[$get[guild]]', 'true')
        .replace('$mutex[acquire;spawn:$get[guild]]', 'token')
        .replace(
          '$getGuildVar[spawnConfig;$get[guild]]',
          '{"weight":3,"status":"disabled","config_channel":"100000000000000002"}',
        )
        .replace('$setGuildVar[spawnConfig;$env[current];$get[guild]]', '')
        .replace('$!mutex[release;spawn:$get[guild];$get[lock]]', ''),
    }),
  );
  expect(await evaluate('$fixtureGuild[100000000000000001;{"enabled":true}]')).toMatchObject({
    status: 200,
    value: { status: 'enabled', weight: 3, config_channel: '100000000000000002' },
  });
  expect((await evaluate('$fixtureGuild[100000000000000001;{"weight":-1}]')).status).toBe(400);
});
