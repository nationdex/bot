import { test, expect } from 'bun:test';
import { EventEmitter } from 'node:events';
import { DataBase } from '@nationdex/db/database';
import { getPgliteAssets } from '../src/core/runtime/native';
import { initPanelDb, getMeta, setMeta } from './server/db';

test('the embedded PostgreSQL 19 engine shares bot records with the panel', async () => {
  const db = new DataBase(new EventEmitter(), { memory: true, assets: getPgliteAssets() });
  await db.init();
  try {
    const pg = await DataBase.whenReady();
    const version = await pg.query<{ server_version: string }>('SHOW server_version');
    expect(version.rows[0].server_version).toMatch(/^19\./);
    await initPanelDb(pg);
    await setMeta('example', 'test');
    expect(await getMeta('example')).toBe('test');
    const item = { type: 'old' as const, name: 'collectible', id: 'TEST123' };
    await DataBase.set({ ...item, value: JSON.stringify({ id: '31', author: '9007199254740993' }) });
    expect((await pg.query('SELECT nation,author FROM panel_catch')).rows).toEqual([
      { nation: '31', author: '9007199254740993' },
    ]);
    await DataBase.delete(item);
    expect((await pg.query('SELECT id FROM panel_catch')).rows).toEqual([]);
  } finally {
    await DataBase.close();
  }
}, 30000);
