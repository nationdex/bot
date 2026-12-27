import { test, expect } from 'bun:test';
import { PGlite } from '@electric-sql/pglite';
import { initPanelDb } from './server/db';
import { handleData } from './server/data';

test('legacy catches get indexed and event filters follow edits', async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
CREATE TABLE record(identifier text primary key,name text,type text,id text,value text);
CREATE TABLE panel_catch(identifier text primary key,id text,nation text,author text,atk text,hp text,ts bigint);
INSERT INTO record VALUES ('a','collectible','old','a','{"special":"winter"}'),('b','collectible','old','b','{"locked":"true"}');
INSERT INTO panel_catch(identifier,id) VALUES ('a','a'),('b','b');
`);
    await initPanelDb(pg);
    const read = async (special: string) => {
      const result = await handleData(
        new Request('http://localhost'),
        '/api/panel/data/instances',
        new URLSearchParams({ special, limit: '10' }),
        42,
      );
      return (await result!.json()) as { total: number; results: { id: string }[] };
    };
    expect((await read('winter')).results.map((r) => r.id)).toEqual(['a']);
    expect((await pg.query('SELECT id FROM panel_catch WHERE locked')).rows).toEqual([{ id: 'b' }]);
    expect((await read(':ordinary')).results.map((r) => r.id)).toEqual(['b']);
    await pg.query(`UPDATE record SET value='{"special":"spring"}' WHERE id='b'`);
    expect(await read('*')).toMatchObject({ total: 2, specials: ['spring', 'winter'] });
    expect((await read('spring')).results[0].id).toBe('b');
    expect((await read('missing')).total).toBe(0);
  } finally {
    await pg.close();
  }
}, 30000);
