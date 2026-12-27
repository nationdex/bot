import {
  createGroup,
  createPanelUser,
  deleteGroup,
  deletePanelUser,
  getGroups,
  getPanelUserById,
  getPanelUserByUsername,
  getPanelUsers,
  setOwner,
  updateGroup,
  updatePanelUser,
  type PanelUserWithGroup,
} from './db';
import { authUser, hasPermission } from './auth';
import { hashPassword, passwordRule, validNewPassword } from './password';
import { json, readAuthJson, strings } from './util';

type Role = 'owner' | 'admin' | 'member';
const validColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const usernameRule = 'Username must contain 3 to 64 characters.';
const validUsername = (value: string): boolean => value.length >= 3 && value.length <= 64;
const fail = (error: string, status = 400): Response => json({ ok: false, error }, status);

function canDelegate(me: PanelUserWithGroup, permissions: string[]): boolean {
  return me.role === 'owner' || permissions.every((permission) => permission !== '*' && hasPermission(me, permission));
}

async function canManageAccess(
  me: PanelUserWithGroup,
  permissions: string[],
  groupId: number | null,
): Promise<boolean> {
  if (!canDelegate(me, permissions)) return false;
  if (groupId === null) return true;
  const group = (await getGroups()).find((entry) => entry.id === groupId);
  return !!group && canDelegate(me, group.permissions);
}

async function handleUsers(req: Request, path: string, me: PanelUserWithGroup): Promise<Response | null> {
  if (!hasPermission(me, 'manage_panel_users'))
    return json({ error: 'Forbidden: Insufficient permissions to manage panel users.' }, 403);

  if (path === '/api/panel/users') {
    if (req.method === 'GET') return json({ users: await getPanelUsers() });
    if (req.method !== 'POST') return null;

    const body = await readAuthJson(req);
    if (body instanceof Response) return body;
    const username = String(body.username || '').trim();
    const password = body.password;
    const role = (body.role as Role) || 'member';
    if (!validUsername(username)) return fail(usernameRule);
    if (!validNewPassword(password)) return fail(passwordRule);
    if (await getPanelUserByUsername(username)) return fail('Username is already taken.');
    if (role === 'owner' && me.role !== 'owner') return fail('Only the panel Owner can assign Owner status.', 403);

    if (!['owner', 'admin', 'member'].includes(role)) return fail('Invalid role.');
    const groupId = body.groupId != null ? Number(body.groupId) : null;
    const permissions = strings(body.permissions) ?? ['view_dashboard'];
    if (!(await canManageAccess(me, permissions, groupId))) return fail('Cannot delegate this access.', 403);

    const id = await createPanelUser({
      username,
      passwordHash: await hashPassword(password),
      displayName: String(body.displayName || username).trim(),
      role: role === 'owner' ? 'admin' : role,
      groupId,
      permissions,
    });
    if (role === 'owner') await setOwner(id);
    return json({ ok: true, user: await getPanelUserById(id), users: await getPanelUsers() });
  }

  const [idPart, action] = path.replace('/api/panel/users/', '').split('/');
  const id = Number(idPart);
  if (!(id > 0)) return json({ error: 'Invalid user ID' }, 400);
  const target = await getPanelUserById(id);
  if (!target) return json({ error: 'User not found' }, 404);

  if (req.method === 'POST' && action === 'owner') {
    if (me.role !== 'owner') return fail('Only the panel Owner can transfer ownership.', 403);
    await setOwner(id);
    return json({ ok: true, users: await getPanelUsers() });
  }

  if (
    me.role !== 'owner' &&
    (target.role === 'owner' || !(await canManageAccess(me, target.permissions, target.groupId)))
  )
    return fail('Cannot manage an account with greater access.', 403);

  if (req.method === 'PUT') {
    const body = await readAuthJson(req);
    if (body instanceof Response) return body;
    const username = body.username !== undefined ? String(body.username).trim() : undefined;
    const password = body.password === '' ? undefined : body.password;
    const role = body.role as Role | undefined;
    if (target.role === 'owner' && me.role !== 'owner')
      return fail('Only the panel Owner can modify the Owner account.', 403);
    if (username !== undefined && username !== target.username) {
      if (!validUsername(username)) return fail(usernameRule);
      const dup = await getPanelUserByUsername(username);
      if (dup && dup.id !== id) return fail('Username is already taken.');
    }
    if (password !== undefined && !validNewPassword(password)) return fail(passwordRule);
    if (target.role === 'owner' && role !== undefined && role !== 'owner') return fail('Transfer ownership first.');
    if (role !== undefined && !['owner', 'admin', 'member'].includes(role)) return fail('Invalid role.');
    const groupId = body.groupId === undefined ? target.groupId : body.groupId === null ? null : Number(body.groupId);
    const permissions = strings(body.permissions);
    if (!(await canManageAccess(me, permissions ?? target.permissions, groupId)))
      return fail('Cannot delegate this access.', 403);

    await updatePanelUser(id, {
      username,
      passwordHash: password === undefined ? undefined : await hashPassword(password),
      displayName: body.displayName !== undefined ? String(body.displayName).trim() : undefined,
      role: role === 'owner' ? undefined : role,
      groupId: body.groupId === undefined ? undefined : groupId,
      permissions,
    });
    if (role === 'owner' && me.role === 'owner') await setOwner(id);
    return json({ ok: true, user: await getPanelUserById(id), users: await getPanelUsers() });
  }

  if (req.method === 'DELETE') {
    if (target.id === me.id) return fail('Cannot delete your own active account.');
    if (target.role === 'owner') return fail('Cannot delete the panel Owner account. Transfer ownership first.');
    await deletePanelUser(id);
    return json({ ok: true, users: await getPanelUsers() });
  }
  return null;
}

async function handleGroups(req: Request, path: string, me: PanelUserWithGroup): Promise<Response | null> {
  if (!hasPermission(me, 'manage_groups') && !hasPermission(me, 'manage_panel_users')) {
    return json({ error: 'Forbidden: Insufficient permissions to manage groups.' }, 403);
  }
  const groups = async () => json({ ok: true, groups: await getGroups() });

  if (path === '/api/panel/groups') {
    if (req.method === 'GET') return json({ groups: await getGroups() });
    if (req.method !== 'POST') return null;
    const body = await readAuthJson(req);
    if (body instanceof Response) return body;
    const name = String(body.name || '').trim();
    if (!name || name.length > 64) return fail('Group name must contain 1 to 64 characters.');
    if ((await getGroups()).some((entry) => entry.name === name)) return fail('Group name is already taken.');
    const color = body.color || '#8b5cf6';
    if (!validColor(color)) return fail('Group color must be a hex color like #8b5cf6.');
    const permissions = strings(body.permissions) ?? ['view_dashboard'];
    if (!canDelegate(me, permissions)) return fail('Cannot delegate this access.', 403);
    await createGroup({
      name,
      description: String(body.description || '').trim(),
      color,
      permissions,
    });
    return groups();
  }

  const id = Number(path.replace('/api/panel/groups/', ''));
  if (!(id > 0)) return json({ error: 'Invalid group ID' }, 400);
  const group = (await getGroups()).find((entry) => entry.id === id);
  if (!group) return fail('Group not found.', 404);
  if (!canDelegate(me, group.permissions)) return fail('Cannot manage a group with greater access.', 403);

  if (req.method === 'PUT') {
    const body = await readAuthJson(req);
    if (body instanceof Response) return body;
    const text = (v: unknown) => (v !== undefined ? String(v).trim() : undefined);
    const name = text(body.name);
    if (name !== undefined) {
      if (!name || name.length > 64) return fail('Group name must contain 1 to 64 characters.');
      if ((await getGroups()).some((entry) => entry.id !== id && entry.name === name))
        return fail('Group name is already taken.');
    }
    if (body.color !== undefined && !validColor(body.color))
      return fail('Group color must be a hex color like #8b5cf6.');
    const permissions = strings(body.permissions);
    if (permissions && !canDelegate(me, permissions)) return fail('Cannot delegate this access.', 403);
    await updateGroup(id, {
      name,
      description: text(body.description),
      color: text(body.color),
      permissions,
    });
    return groups();
  }
  if (req.method === 'DELETE') {
    await deleteGroup(id);
    return groups();
  }
  return null;
}

async function dispatchPanel(req: Request, path: string, me: PanelUserWithGroup): Promise<Response> {
  const res = path.startsWith('/api/panel/users')
    ? await handleUsers(req, path, me)
    : path.startsWith('/api/panel/groups')
      ? await handleGroups(req, path, me)
      : null;
  return res ?? json({ error: 'Not found' }, 404);
}

let pendingAccessChange = Promise.resolve();

export async function handlePanel(req: Request, path: string, me: PanelUserWithGroup): Promise<Response> {
  if (!/^\/api\/panel\/(users|groups)(?:\/|$)/.test(path)) return json({ error: 'Not found' }, 404);
  if (!['POST', 'PUT', 'DELETE'].includes(req.method)) return dispatchPanel(req, path, me);

  // Recheck privileges after earlier changes to users and groups have finished.
  const change = pendingAccessChange.then(async () => {
    const actor = await authUser(req);
    return actor ? dispatchPanel(req, path, actor) : json({ error: 'Unauthorized' }, 401);
  });
  pendingAccessChange = change.then(
    () => undefined,
    () => undefined,
  );
  return change;
}
