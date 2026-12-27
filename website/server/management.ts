import { db, type PanelUserWithGroup } from './db';
import { audit } from './history';
import { tools } from '../adminSections';
import { hasPermission } from './auth';
import { runBot } from './proxy';
import { invalidateData } from './data';
import { json, readBoundedText } from './util';

class Invalid extends Error {}
const reject = (message: string): never => {
  throw new Invalid(message);
};
const rows = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows;
const globalValue = async (name: string) =>
  JSON.parse(
    String((await rows("SELECT value FROM record WHERE name=$1 AND type='custom' LIMIT 1", [name]))[0]?.value ?? '{}'),
  );
async function locked<T>(keys: string[], fn: () => Promise<T>): Promise<T> {
  const tokens = new Map<string, string>();
  try {
    for (const key of keys) {
      const token = await runBot('$mutex[acquire;' + key + ']');
      if (!/^[a-z0-9]+$/.test(token)) reject('Busy. Try again.');
      tokens.set(key, token);
    }
    return await fn();
  } finally {
    for (const [key, token] of [...tokens].reverse()) await runBot('$mutex[release;' + key + ';' + token + ']');
  }
}

async function catchAction(action: string, id: string, owner: string, input: string) {
  if (!/^[A-Z0-9]{7}$/.test(id) || !/^\d{15,20}$/.test(owner)) reject('Enter a catch ID and current owner Discord ID.');
  const restoring = action === 'restore';
  return locked(['catalog', 'inv:' + owner], async () => {
    const specials = await globalValue('specials');
    const nations = (await globalValue('collectiblesData')).collectibles;
    return db.transaction(async (tx) => {
      const key = 'old_collectible_' + id;
      const inventory = 'user_userCollectibles_' + owner;
      const read = async (key: string) =>
        (await tx.query('SELECT value FROM record WHERE identifier=$1', [key])).rows[0]?.value;
      const active = await read(key);
      const snapshot = restoring
        ? (await tx.query('SELECT snapshot FROM panel_removed WHERE id=$1', [id])).rows[0]?.snapshot
        : active;
      if (!snapshot || (restoring && active)) reject('Catch missing or already restored.');
      const item = JSON.parse(String(snapshot));
      if (item.author !== owner) reject('Owner mismatch.');
      const inv = JSON.parse(
        String((await read(inventory)) ?? '{"collectibleIDs":[],"unique":[],"total":0,"total_value":0}'),
      );
      if (inv.collectibleIDs.includes(id) === restoring)
        reject('Inventory mismatch. Check for an auction or a prior restore.');
      const nation = nations && Object.hasOwn(nations, item.id) ? nations[item.id] : undefined;
      if (!nation) reject('Restore the nation definition first.');
      if (restoring) {
        inv.collectibleIDs.push(id);
        if (!inv.unique.includes(item.id)) inv.unique.push(item.id);
        inv.total = inv.collectibleIDs.length;
        inv.total_value = Number(inv.total_value) + Number(nation.weight);
        inv[nation.class] = Number(inv[nation.class] ?? 0) + 1;
        if (!Number.isFinite(inv.total_value)) reject('Invalid inventory value.');
        await tx.query("INSERT INTO record(identifier,name,id,type,value) VALUES($1,'collectible',$2,'old',$3)", [
          key,
          id,
          snapshot,
        ]);
        await tx.query(
          "INSERT INTO record(identifier,name,id,type,value) VALUES($1,'userCollectibles',$2,'user',$3) ON CONFLICT(identifier) DO UPDATE SET value=excluded.value",
          [inventory, owner, JSON.stringify(inv)],
        );
        await tx.query('DELETE FROM panel_removed WHERE id=$1', [id]);
      } else {
        if (action === 'lock' || action === 'unlock') item.locked = action === 'lock';
        else if (action === 'attack' || action === 'health') {
          if (item.locked || !/^\d{1,9}$/.test(input)) reject('Unlock the catch and enter a non-negative whole stat.');
          item[action] = String(Number(input));
          item[action + '_type'] = Number(input) >= Number(nation[action]) ? 'buffed' : 'nerfed';
        } else if (action === 'assign') {
          if (item.locked) reject('Unlock this catch first.');
          if (input && !Object.hasOwn(specials, input)) reject('Unknown special.');
          if (!input && !nation.regime) reject('This nation has no card background.');
          item.special = input;
          item.card = String(input ? specials[input].card : nation.regime).replace(/\.png$/i, '') + '.png';
        } else reject('Invalid catch action.');
        await tx.query('UPDATE record SET value=$1 WHERE identifier=$2', [JSON.stringify(item), key]);
      }
      return 'Updated ' + id;
    });
  });
}

async function overview(section: string, offset: number) {
  if (section === 'recovery')
    return {
      'Recent catches': await rows(
        'SELECT id,author,nation,special,atk,hp,locked FROM panel_catch ORDER BY ts DESC NULLS LAST,id LIMIT 50 OFFSET $1',
        [offset],
      ),
      'Removed catches': await rows(
        "SELECT id, snapshot::jsonb->>'author' AS owner,removed FROM panel_removed WHERE pg_input_is_valid(snapshot,'jsonb') ORDER BY removed DESC,id LIMIT 50 OFFSET $1",
        [offset],
      ),
      'Locked catches': await rows(
        'SELECT id,author FROM panel_catch WHERE locked IS TRUE ORDER BY id LIMIT 50 OFFSET $1',
        [offset],
      ),
      Specials: Object.keys(await globalValue('specials')).map((id) => ({ id })),
    };
  if (section === 'moderation')
    return {
      Blacklist: await rows(
        "SELECT type,id,value::jsonb->>'reason' AS reason,value::jsonb->>'moderator' AS moderator FROM record WHERE name='blacklist' AND pg_input_is_valid(value,'jsonb') AND value!='{}' ORDER BY id LIMIT 50 OFFSET $1",
        [offset],
      ),
      'Staff actions': await rows(
        "SELECT recorded,actor,action,target,detail FROM panel_history WHERE category='staff' AND action IN ('block','unblock','pause','resume','note') ORDER BY seq DESC LIMIT 50 OFFSET $1",
        [offset],
      ),
    };
  if (section === 'economy')
    return {
      Auctions: Object.values((await globalValue('auctionHouse')).auctions ?? {}),
      Transactions: await rows(
        "SELECT recorded,action,target,detail FROM panel_history WHERE category='economy' ORDER BY seq DESC LIMIT 50 OFFSET $1",
        [offset],
      ),
    };
  return {
    'Database health': await rows(
      "SELECT current_setting('server_version') AS postgres,pg_size_pretty(pg_database_size(current_database())) AS size,(SELECT count(*) FROM record) AS records,(SELECT count(*) FROM panel_catch) AS indexed,(SELECT count(*) FROM record WHERE type='old' AND name='collectible') AS catches",
    ),
    'Administrative audit': await rows(
      "SELECT recorded,actor,action,target,detail FROM panel_history WHERE category='staff' ORDER BY seq DESC LIMIT 50 OFFSET $1",
      [offset],
    ),
  };
}
let dumping = false;
export async function management(req: Request, section: string, me: PanelUserWithGroup) {
  const entry = tools.find(([id]) => id === section);
  if (!entry || (section === 'operations' ? me.role !== 'owner' : !hasPermission(me, entry[2])))
    return json({ error: 'Forbidden' }, 403);
  const offset = Number(new URL(req.url).searchParams.get('offset'));
  if (req.method === 'GET' && Number.isSafeInteger(offset) && offset >= 0) return json(await overview(section, offset));
  if (req.method !== 'POST') return json({ error: 'Invalid request' }, 400);
  const raw = await readBoundedText(req, 4096);
  if (raw instanceof Response) return raw;
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const { action, id = '', owner = '', input = '', reason = '', kind = '' } = body ?? {};
  if (
    ![action, id, owner, input, reason, kind].every((v) => typeof v === 'string' && v.length <= 200) ||
    !reason.trim()
  )
    return json({ error: 'Provide a reason (up to 200 characters).' }, 400);
  let result = '';
  try {
    if (section === 'recovery') result = await catchAction(action, id, owner, input);
    else if (
      section === 'moderation' &&
      action === 'note' &&
      ['user', 'guild'].includes(kind) &&
      /^\d{15,20}$/.test(id)
    )
      result = 'Staff note recorded';
    else if (section === 'moderation' && ['pause', 'resume'].includes(action) && /^\d{15,20}$/.test(id)) {
      if (!hasPermission(me, 'manage_servers')) return json({ error: 'Server management permission required.' }, 403);
      const status = action === 'pause' ? 'disabled' : 'enabled';
      const change = JSON.parse(await runBot('$guildEdit[' + id + ';{"status":"' + status + '"}]'));
      if (change.status !== 200) reject(change.error || 'Server update failed.');
      result = 'Server spawns ' + status;
    } else if (
      section === 'moderation' &&
      ['block', 'unblock'].includes(action) &&
      ['guild', 'user'].includes(kind) &&
      /^\d{15,20}$/.test(id)
    ) {
      // Blacklisting a server also makes the bot leave it.
      if (kind === 'guild' && !hasPermission(me, 'manage_servers'))
        return json({ error: 'Server management permission required.' }, 403);
      result = await runBot(
        '$blacklist' +
          (action === 'block' ? 'Add' : 'Remove') +
          '[' +
          kind +
          ';' +
          id +
          ';panel:' +
          me.id +
          ';$decodeURIComponent[' +
          encodeURIComponent(reason) +
          ']]',
      );
      if (!['added', 'removed'].includes(result)) reject('Blacklist unchanged (' + result + ').');
    } else if (section === 'economy' && action === 'settle') result = 'Settled ' + (await runBot('$auctionSettle'));
    else if (section === 'economy' && action === 'transfer') {
      if (
        !/^\d{15,20}$/.test(id) ||
        !/^\d{15,20}$/.test(owner) ||
        id === owner ||
        !/^\d+$/.test(input) ||
        !Number.isSafeInteger(+input) ||
        +input < 1
      )
        reject('Use two different player IDs and a positive whole amount.');
      await locked(
        [id, owner].sort().map((key) => 'user:' + key),
        () =>
          db.transaction(async (tx) => {
            for (const player of [id, owner]) {
              const key = 'user_balance_' + player;
              const balance = Number(
                (await tx.query('SELECT value FROM record WHERE identifier=$1', [key])).rows[0]?.value ?? 0,
              );
              const next = balance + (player === id ? -Number(input) : Number(input));
              if (!Number.isSafeInteger(next) || next < 0 || next > 999999999999)
                reject('Insufficient balance or invalid amount.');
              await tx.query(
                "INSERT INTO record(identifier,name,id,type,value) VALUES($1,'balance',$2,'user',$3) ON CONFLICT(identifier) DO UPDATE SET value=excluded.value",
                [key, player, String(next)],
              );
            }
          }),
      );
      result = 'Transfer complete';
    } else if (section === 'economy' && action === 'cancel' && /^\d{1,16}$/.test(id)) {
      await locked(['auction'], async () => {
        const summary = JSON.parse(await runBot('$auctionClose[' + id + ';admin]'));
        if (!summary.id) reject('Auction no longer active.');
      });
      result = 'Auction cancelled';
    } else if (section === 'operations' && action === 'backup') {
      if (!db.dumpDataDir || dumping) return json({ error: 'Backup unavailable or already running.' }, 409);
      dumping = true;
      try {
        await audit(me.id, action, 'database', reason);
        const blob = await db.dumpDataDir('gzip', true);
        return new Response(blob, {
          headers: {
            'Content-Type': 'application/gzip',
            'Content-Disposition': 'attachment; filename="nationdex-' + Date.now() + '.tar.gz"',
            'Cache-Control': 'no-store',
          },
        });
      } finally {
        dumping = false;
      }
    } else reject('Unknown operation or invalid ID.');
    invalidateData();
    await audit(me.id, action, [kind, id, owner, input].filter(Boolean).join(' '), reason);
    return json({ ok: true, result });
  } catch (error) {
    if (error instanceof Invalid) return json({ error: error.message }, 400);
    throw error;
  }
}
