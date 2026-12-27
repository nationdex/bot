import { expect, test } from 'bun:test';
import { PGlite } from '@electric-sql/pglite';
import { createSession, deleteSession, getSessionUser, initPanelDb, type PanelUserWithGroup } from './server/db';
import { clientAddress } from './server';
import { handlePanel } from './server/users';

const recordTable = 'CREATE TABLE record(identifier text primary key,name text,type text,id text,value text)';

const addOwner = (pg: PGlite) =>
  pg.exec(
    "INSERT INTO panel_users(id,username,password_hash,display_name,role,permissions,created_at) VALUES(50,'keeper','x','Keeper','owner','[]',0)",
  );

test('sessions are stored as digests and readable tokens are dropped at startup', async () => {
  const pg = new PGlite();
  try {
    await pg.exec(recordTable);
    await initPanelDb(pg);
    await addOwner(pg);
    const later = Date.now() + 60_000;
    await createSession('plain-value', 50, later);
    const stored = await pg.query<{ token: string }>('SELECT token FROM panel_sessions');
    expect(stored.rows[0].token).toStartWith('sha256:');
    expect(stored.rows[0].token).not.toContain('plain-value');
    expect((await getSessionUser('plain-value'))?.username).toBe('keeper');
    expect(await getSessionUser(stored.rows[0].token)).toBeNull();

    await pg.query('INSERT INTO panel_sessions(token,user_id,expires_at) VALUES($1,50,$2)', ['old-readable', later]);
    await initPanelDb(pg);
    expect((await pg.query('SELECT token FROM panel_sessions')).rows).toHaveLength(1);
    await deleteSession('plain-value');
    expect(await getSessionUser('plain-value')).toBeNull();
  } finally {
    await pg.close();
  }
}, 30000);

test('staff names, group names and colors are validated on create and update', async () => {
  const pg = new PGlite();
  try {
    await pg.exec(recordTable);
    await initPanelDb(pg);
    await addOwner(pg);
    await createSession('staff-session', 50, Date.now() + 60_000);
    const me = { id: 50, role: 'owner', permissions: ['*'], username: 'keeper' } as PanelUserWithGroup;
    const send = async (path: string, method: string, body: object) =>
      (await handlePanel(
        new Request('http://localhost' + path, {
          method,
          headers: { 'content-type': 'application/json', cookie: 'admin_session=staff-session' },
          body: JSON.stringify(body),
        }),
        path,
        me,
      ))!.status;
    const groups = '/api/panel/groups';
    expect(await send(groups, 'POST', { name: 'Cartographers', color: '#3b82f6' })).toBe(200);
    expect(await send(groups, 'POST', { name: 'Cartographers', color: '#3b82f6' })).toBe(400);
    expect(await send(groups, 'POST', { name: 'Painters', color: 'red;background:url(//x)' })).toBe(400);
    expect(await send(groups, 'POST', { name: 'x'.repeat(65) })).toBe(400);
    const { id } = (await pg.query<{ id: number }>("SELECT id FROM panel_groups WHERE name='Cartographers'")).rows[0];
    expect(await send(groups + '/' + id, 'PUT', { name: 'Administrators' })).toBe(400);
    expect(await send(groups + '/' + id, 'PUT', { name: 'Cartographers', color: '#10b981' })).toBe(200);
    const users = '/api/panel/users';
    const password = 'long-enough-for-tests';
    expect(await send(users, 'POST', { username: 'ab', password })).toBe(400);
    expect(await send(users, 'POST', { username: 'a'.repeat(65), password })).toBe(400);
  } finally {
    await pg.close();
  }
}, 30000);

test('forwarded addresses count only behind a local proxy, using the last hop', () => {
  const request = new Request('http://localhost', { headers: { 'x-forwarded-for': '1.1.1.1, 9.9.9.9' } });
  expect(clientAddress(request, '127.0.0.1')).toBe('9.9.9.9');
  expect(clientAddress(request, '::ffff:127.0.0.1')).toBe('9.9.9.9');
  expect(clientAddress(request, '203.0.113.7')).toBe('203.0.113.7');
  expect(clientAddress(new Request('http://localhost'), '::1')).toBe('::1');
});
