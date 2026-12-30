import { test, expect } from 'bun:test';
import { PGlite } from '@electric-sql/pglite';
import { initPanelDb, type PanelUserWithGroup } from './server/db';
import { management } from './server/management';
import { useBotRunner } from './server/proxy';
test('panel controls enforce permissions, restore a catch once, balance transfers and produce a readable backup', async () => {
  const pg = new PGlite();
  try {
    await pg.exec('CREATE TABLE record(identifier text primary key,name text,type text,id text,value text)');
    await initPanelDb(pg);
    const source = '111111111111111111',
      dest = '222222222222222222',
      catchId = 'ABC1234';
    const seed = async (type: string, name: string, id: string, value: unknown) =>
      pg.query('INSERT INTO record VALUES($1,$2,$3,$4,$5)', [
        type + '_' + name + '_' + id,
        name,
        type,
        id,
        JSON.stringify(value),
      ]);
    await seed('custom', 'collectiblesData', '', { collectibles: { A: { regime: 'base', weight: 2, class: 'rare' } } });
    await seed('custom', 'specials', '', { festival: { card: 'art' } });
    await seed('user', 'balance', source, 90);
    await seed('user', 'userCollectibles', source, {
      collectibleIDs: [catchId],
      unique: ['A'],
      total: 1,
      total_value: 2,
      rare: 1,
    });
    await seed('old', 'collectible', catchId, { id: 'A', author: source });
    const me: PanelUserWithGroup = {
      id: 1,
      role: 'owner',
      permissions: [],
      username: 'owner',
      displayName: 'Owner',
      groupId: null,
      groupName: null,
      groupColor: null,
      createdAt: 0,
    };
    const call = (section: string, body?: object, user = me) =>
      management(
        new Request(
          'http://localhost/',
          body ? { method: 'POST', body: JSON.stringify({ reason: 'test', ...body }) } : {},
        ),
        section,
        user,
      );
    useBotRunner(async (code) => {
      if (code.startsWith('$mutex[')) return 'token';
      if (code.startsWith('$blacklistAdd[')) return 'added';
      if (code === '$auctionClose[1;admin]') return '{"id":"1"}';
      if (code.startsWith('$guildEdit[')) return '{"status":200}';
      if (code === '$auctionSettle') return '2';
      throw Error(code);
    });
    expect((await call('operations', { action: 'backup' }, { ...me, role: 'member', permissions: ['*'] })).status).toBe(
      403,
    );
    expect((await call('moderation', { action: 'block', kind: 'user', id: dest })).ok).toBe(true);
    expect((await call('moderation', { action: 'pause', id: source })).ok).toBe(true);
    expect(
      (
        await call(
          'moderation',
          { action: 'pause', id: source },
          { ...me, role: 'member', permissions: ['moderate_bot'] },
        )
      ).status,
    ).toBe(403);
    expect((await call('economy', { action: 'cancel', id: '1' })).ok).toBe(true);
    expect((await call('economy', { action: 'settle' })).ok).toBe(true);
    const action = (action: string, input = '') => call('recovery', { action, id: catchId, owner: source, input });
    expect((await action('assign', 'missing')).status).toBe(400);
    expect((await action('assign', 'festival')).ok).toBe(true);
    expect((await action('attack', '42')).ok).toBe(true);
    expect(await (await call('recovery')).json()).toMatchObject({
      'Recent catches': [{ atk: '42', special: 'festival' }],
    });
    expect((await action('lock')).ok).toBe(true);
    expect((await action('assign')).status).toBe(400);
    expect(await (await call('recovery')).json()).toMatchObject({ 'Locked catches': [{ id: catchId }] });
    await action('unlock');
    await pg.exec("DELETE FROM record WHERE name IN ('collectible','userCollectibles')");
    expect((await action('restore')).ok).toBe(true);
    expect((await action('restore')).status).toBe(400);
    expect((await pg.query("SELECT value::jsonb->>'card' AS card FROM record WHERE name='collectible'")).rows).toEqual([
      { card: 'art.png' },
    ]);
    const transfer = (input: string) => call('economy', { action: 'transfer', id: source, owner: dest, input });
    expect((await transfer('100')).status).toBe(400);
    expect((await transfer('30')).ok).toBe(true);
    expect((await pg.query("SELECT value FROM record WHERE name='balance' ORDER BY id")).rows).toEqual([
      { value: '60' },
      { value: '30' },
    ]);
    expect(await (await call('economy')).json()).toMatchObject({
      Transactions: [{ target: dest }, { target: source }, { target: source }],
    });
    await seed('custom', 'auctionHouse', '', { auctions: { ABC: { seller: source, nation: catchId, bid: 0 } } });
    await pg.query("UPDATE record SET value='{}' WHERE name='auctionHouse'");
    expect((await pg.query("SELECT action FROM panel_history WHERE target='ABC' ORDER BY seq")).rows).toEqual([
      { action: 'Listed' },
      { action: 'Closed' },
    ]);
    const archive = await call('operations', { action: 'backup' });
    const restored = new PGlite({ loadDataDir: await archive.blob() });
    try {
      expect((await restored.query('SELECT id FROM panel_catch')).rows).toEqual([{ id: catchId }]);
    } finally {
      await restored.close();
    }
  } finally {
    await pg.close();
  }
}, 60000);
