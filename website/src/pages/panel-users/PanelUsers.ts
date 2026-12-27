import { iconSvg } from '@/components/icon-svg';
import { PanelPagination } from '@/components/ui/PanelPagination';
import { StaffToolbar } from './StaffToolbar';
import { PanelConfirm } from '@/components/feedback/PanelConfirm';
import { PanelUnsavedChanges } from '@/components/feedback/PanelUnsavedChanges';
import {
  createPanelGroup,
  createPanelUser,
  deletePanelGroup,
  deletePanelUser,
  fetchPanelGroups,
  fetchPanelUsers,
  transferPanelOwnership,
  updatePanelGroup,
  updatePanelUser,
  type PanelGroup,
  type PanelUser,
} from '@/lib/auth';

const availablePermissions: Array<{ key: string; label: string; description: string }> = [
  {
    key: '*',
    label: 'Full Access (*)',
    description: 'Unrestricted control over all panel features and administrative settings',
  },
  { key: 'view_dashboard', label: 'View Dashboard', description: 'Access to statistics, metrics, and overview charts' },
  {
    key: 'manage_nations',
    label: 'Manage Nations',
    description: 'Create, edit, and manage nation collectibles and catalog',
  },
  {
    key: 'manage_users',
    label: 'Manage Bot Users',
    description: 'View player inventories, balances, and gift settings',
  },
  {
    key: 'manage_servers',
    label: 'Manage Servers',
    description: 'Manage guild spawn configs and active server settings',
  },
  { key: 'moderate_bot', label: 'Moderation', description: 'Blacklist users and servers, including leaving servers' },
  { key: 'manage_economy', label: 'Economy', description: 'Transfer balances, settle and cancel auctions' },
  { key: 'manage_cards', label: 'Manage Cards', description: 'Upload and configure regime and special card art' },
  {
    key: 'manage_bot_settings',
    label: 'Manage Bot Settings',
    description: 'Configure system parameters and rarity thresholds',
  },
  {
    key: 'manage_panel_users',
    label: 'Manage Panel Users',
    description: 'Create, edit, and delete staff accounts and passwords',
  },
  {
    key: 'manage_groups',
    label: 'Manage Groups & Roles',
    description: 'Create and divide staff groups and permission roles',
  },
];

const presetColors = [
  { name: 'Purple', value: '#a855f7' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Cyan', value: '#06b6d4' },
  { name: 'Indigo', value: '#6366f1' },
];

const muted = 'text-[var(--admin-muted)]';
const buttonStyle =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors disabled:opacity-50';
const inputStyle =
  'h-10 w-full rounded-md border-0 bg-[var(--admin-elevated)] px-3 text-sm text-[var(--admin-fg)] placeholder:text-[var(--admin-muted)] outline-none';
const fieldStyle =
  'h-9 w-full rounded-md border-0 bg-[var(--admin-elevated)] px-3 text-xs text-[var(--admin-fg)] placeholder:text-[var(--admin-muted)] outline-none disabled:opacity-60';
const card = 'bg-[var(--admin-card)] rounded-xl';
const amber = 'text-amber-400 hover:bg-amber-500/10';
const rose = 'text-rose-400 hover:bg-rose-500/10';

function node<K extends keyof HTMLElementTagNameMap>(tag: K, classes = '', text?: string) {
  const element = document.createElement(tag);
  if (classes) element.className = classes;
  if (text !== undefined) element.textContent = text;
  return element;
}

type Icon = Parameters<typeof iconSvg>[0];

function button(text: string, run: () => void, classes: string, icon?: Icon, height = 'h-9') {
  const element = node('button', buttonStyle + ' ' + height + ' ' + classes);
  element.type = 'button';
  if (icon) element.innerHTML = iconSvg(icon, 'h-3.5 w-3.5');
  if (text) element.append(node('span', '', text));
  element.addEventListener('click', run);
  return element;
}

function iconButton(title: string, run: () => void, classes: string, icon: Icon) {
  const element = button('', run, classes, icon);
  element.title = title;
  element.setAttribute('aria-label', title);
  return element;
}

export class PanelUsersPage extends HTMLElement {
  currentUser: PanelUser | null = null;
  private users: PanelUser[] = [];
  private groups: PanelGroup[] = [];
  private tab: 'users' | 'groups' = 'users';
  private queries = { users: '', groups: '' };
  private page = 1;
  private size = 10;
  private loading = true;
  private loadError = '';
  private generation = 0;
  private readonly toolbar = new StaffToolbar();
  private readonly content = node('div');
  private readonly confirm = new PanelConfirm();
  private readonly unsaved = new PanelUnsavedChanges();

  connectedCallback() {
    this.style.display = 'block';
    this.className = 'w-full space-y-6';
    this.replaceChildren(this.toolbar, this.content, this.confirm, this.unsaved);
    if (!this.canUsers) this.tab = 'groups';
    this.list();
    void this.load();
  }

  disconnectedCallback() {
    ++this.generation;
  }

  private get canUsers() {
    const permissions = this.currentUser?.permissions ?? [];
    return (
      this.currentUser?.role === 'owner' || permissions.includes('*') || permissions.includes('manage_panel_users')
    );
  }

  private async load() {
    const generation = ++this.generation;
    const [users, groups] = await Promise.allSettled([
      this.canUsers ? fetchPanelUsers() : { users: [] },
      fetchPanelGroups(),
    ]);
    if (generation !== this.generation) return;
    if (users.status === 'fulfilled' && users.value) this.users = users.value.users;
    if (groups.status === 'fulfilled' && groups.value) this.groups = groups.value.groups;
    this.loading = false;
    this.loadError = [users, groups].some((result) => result.status === 'rejected' || !result.value)
      ? 'Some staff data could not be loaded.'
      : '';
    this.list();
  }

  private list() {
    this.unsaved.update({ show: false, onSave: () => {}, onReset: () => {} });
    this.toolbar.hidden = false;
    this.toolbar.state = {
      tab: this.tab,
      query: this.queries[this.tab],
      users: this.users.length,
      groups: this.groups.length,
      showUsers: this.canUsers,
      onTab: (tab) => {
        this.tab = tab;
        this.list();
      },
      onSearch: (query) => {
        this.queries[this.tab] = query;
        this.page = 1;
        this.renderList();
      },
      onAdd: () => this.edit(this.tab),
    };
    this.renderList();
  }

  private renderList() {
    this.content.replaceChildren();
    if (this.loading) {
      this.content.append(node('p', 'text-sm ' + muted, 'Loading staff accounts…'));
      return;
    }
    if (this.loadError) this.content.append(node('p', 'text-sm ' + muted, this.loadError));
    const query = this.queries[this.tab].toLowerCase().trim();
    if (this.tab === 'groups') {
      const grid = node('div', 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4');
      for (const group of this.groups.filter((entry) =>
        [entry.name, entry.description, ...entry.permissions].some((value) => value.toLowerCase().includes(query)),
      )) {
        const item = node('article', card + ' overflow-hidden flex flex-col justify-between');
        const body = node('div', 'p-5 space-y-3');
        const header = node('div', 'flex items-start justify-between gap-2');
        const name = node('div', 'flex items-center gap-2.5 min-w-0');
        const dot = node('span', 'h-3 w-3 rounded-full shrink-0');
        dot.style.backgroundColor = group.color || '#3b82f6';
        const heading = node('h3', 'text-base font-semibold truncate', group.name);
        heading.title = group.name;
        name.append(dot, heading);
        header.append(
          name,
          node(
            'span',
            'text-xs font-medium px-2.5 py-0.5 rounded-full bg-[var(--admin-elevated)] shrink-0 ' + muted,
            `${group.memberCount} ${group.memberCount === 1 ? 'member' : 'members'}`,
          ),
        );
        const permissions = node('div', 'flex flex-wrap gap-1.5 pt-1');
        if (group.permissions.includes('*'))
          permissions.append(
            node(
              'span',
              'text-[11px] font-semibold px-2 py-0.5 rounded bg-purple-500/20 text-purple-400',
              'Full Access (*)',
            ),
          );
        else {
          const chip = 'text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--admin-elevated)] ';
          for (const label of group.permissions.slice(0, 4)) permissions.append(node('span', chip, label));
          if (group.permissions.length > 4)
            permissions.append(node('span', chip + muted, '+' + (group.permissions.length - 4)));
        }
        body.append(
          header,
          node('p', 'text-xs line-clamp-2 ' + muted, group.description || 'No description provided for this division.'),
          permissions,
        );
        const footer = node(
          'div',
          'flex items-center justify-between border-t border-[var(--admin-border)] px-5 py-2.5',
        );
        const open = button(
          'Edit Group',
          () => this.edit('groups', group),
          'text-[var(--admin-accent)] hover:bg-[var(--admin-elevated)]',
          undefined,
          'h-8',
        );
        open.insertAdjacentHTML('beforeend', iconSvg('ArrowRight', 'h-3.5 w-3.5'));
        footer.append(
          open,
          button('Delete', () => this.removeEntry('groups', group), rose, 'Trash2', 'h-8'),
        );
        item.append(body, footer);
        grid.append(item);
      }
      this.content.append(
        grid.childElementCount
          ? grid
          : node('p', 'py-12 text-center text-sm ' + muted, 'No groups or divisions match your search.'),
      );
      return;
    }
    const results = this.users.filter((user) =>
      [user.username, user.displayName].some((value) => value.toLowerCase().includes(query)),
    );
    this.page = Math.min(this.page, Math.max(1, Math.ceil(results.length / this.size)));
    const panel = node('div', card + ' overflow-hidden');
    const scroll = node('div', 'overflow-x-auto w-full');
    const table = node('table', 'w-full min-w-[650px]');
    const headers = table.createTHead().insertRow();
    headers.className = 'border-b border-[var(--admin-border)]';
    for (const label of ['User', 'Role', 'Group / Division', 'Permissions', 'Actions']) {
      const place =
        label === 'User'
          ? 'pl-5 sm:pl-6 pr-4 text-left'
          : label === 'Actions'
            ? 'pr-5 sm:pr-6 text-right'
            : 'px-4 text-left';
      const header = node('th', 'pt-4 pb-3 text-xs font-semibold ' + place + ' ' + muted, label);
      header.scope = 'col';
      headers.append(header);
    }
    const body = table.createTBody();
    const start = (this.page - 1) * this.size;
    for (const user of results.slice(start, start + this.size)) {
      const row = body.insertRow();
      row.className =
        'border-b border-[var(--admin-border)] last:border-0 hover:bg-[var(--admin-elevated)] transition-colors cursor-pointer';
      row.addEventListener('click', () => this.edit('users', user));
      const name = row.insertCell();
      name.className = 'py-3.5 pl-5 sm:pl-6 pr-4';
      const title = node('div', 'flex items-center gap-1.5 text-sm font-semibold', user.displayName || user.username);
      if (user.role === 'owner')
        title.insertAdjacentHTML('beforeend', iconSvg('StarPlus', 'h-3.5 w-3.5 text-amber-400'));
      name.append(title, node('span', 'text-xs ' + muted, '@' + user.username));
      const role = row.insertCell();
      role.className =
        'py-3.5 px-4 text-xs font-semibold capitalize ' +
        (user.role === 'owner' ? 'text-amber-400' : user.role === 'admin' ? 'text-purple-400' : muted);
      role.textContent = user.role;
      const division = row.insertCell();
      division.className = 'py-3.5 px-4 text-xs ' + muted;
      if (user.groupName) {
        const color = user.groupColor || '#a855f7';
        const badge = node('span', 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium');
        badge.style.color = color;
        badge.style.backgroundColor = color + '20';
        const dot = node('span', 'h-2 w-2 rounded-full');
        dot.style.backgroundColor = color;
        badge.append(dot, user.groupName);
        division.append(badge);
      } else division.textContent = 'Unassigned';
      const permission = row.insertCell();
      permission.className = 'py-3.5 px-4 text-xs';
      permission.append(
        node(
          'span',
          'text-[10px] px-2 py-0.5 rounded ' +
            (user.permissions.includes('*')
              ? 'font-bold bg-purple-500/20 text-purple-400'
              : 'font-medium bg-[var(--admin-elevated)]'),
          user.permissions.includes('*')
            ? 'Full Access (*)'
            : `${user.permissions.length} ${user.permissions.length === 1 ? 'permission' : 'permissions'}`,
        ),
      );
      const actions = row.insertCell();
      actions.className = 'py-3.5 pr-5 sm:pr-6 text-right';
      const controls = node('div', 'flex items-center justify-end gap-1');
      controls.addEventListener('click', (event) => event.stopPropagation());
      controls.append(button('Edit', () => this.edit('users', user), 'hover:bg-[var(--admin-elevated)]'));
      if (this.canTransfer(user))
        controls.append(iconButton('Transfer Ownership', () => this.transfer(user), amber, 'StarPlus'));
      if (this.canDelete(user))
        controls.append(iconButton('Delete account', () => this.removeEntry('users', user), rose, 'Trash2'));
      actions.append(controls);
    }
    scroll.append(table);
    panel.append(scroll);
    if (!results.length) panel.append(node('p', 'py-8 text-center text-sm ' + muted, 'No staff accounts found.'));
    const pagination = new PanelPagination();
    pagination.state = {
      totalItems: results.length,
      pageSize: this.size,
      setPageSize: (size) => {
        this.size = size;
      },
      currentPage: this.page,
      setCurrentPage: (page) => {
        this.page = page;
        this.renderList();
      },
    };
    panel.append(pagination);
    this.content.append(panel);
  }

  private canTransfer(user: PanelUser) {
    return this.currentUser?.role === 'owner' && user.role !== 'owner';
  }

  private canDelete(user: PanelUser) {
    return user.id !== this.currentUser?.id && user.role !== 'owner';
  }

  private edit(kind: 'users' | 'groups', entry?: PanelUser | PanelGroup) {
    const user = kind === 'users' ? (entry as PanelUser | undefined) : undefined;
    const group = kind === 'groups' ? (entry as PanelGroup | undefined) : undefined;
    const isUser = kind === 'users';
    const originalPermissions = [...(entry?.permissions ?? ['view_dashboard'])];
    let permissions = [...originalPermissions];
    let saving = false;
    this.toolbar.hidden = true;
    const wrapper = node('div', 'w-full space-y-6');
    const header = node('div', 'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between');
    const heading = node('div');
    heading.append(
      node(
        'h1',
        'text-xl font-bold sm:text-2xl',
        isUser
          ? user
            ? 'Edit Account: ' + (user.displayName || user.username)
            : 'Create Staff Account'
          : group
            ? 'Edit Group: ' + group.name
            : 'Create Division Group',
      ),
      node(
        'p',
        'text-xs ' + muted,
        isUser
          ? user
            ? '@' + user.username
            : 'Configure credentials and permissions'
          : 'Configure division permissions and color',
      ),
    );
    const actions = node('div', 'flex flex-wrap items-center gap-2');
    if (user && this.canTransfer(user))
      actions.append(button('Transfer Ownership', () => this.transfer(user), amber, 'StarPlus'));
    if (entry && (!user || this.canDelete(user)))
      actions.append(button(isUser ? 'Delete' : 'Delete Group', () => this.removeEntry(kind, entry), rose, 'Trash2'));
    const back = button(
      isUser ? 'Back to Users' : 'Back to Groups',
      () => this.list(),
      muted + ' hover:text-[var(--admin-fg)] hover:bg-[var(--admin-card)]',
      'ArrowLeft',
    );
    actions.append(back);
    header.append(heading, actions);
    const form = node('form');
    const section = (title: string, counter?: HTMLElement) => {
      const box = node('section', card + ' p-5 space-y-4');
      const top = node('div', 'flex items-center justify-between');
      top.append(node('h3', 'text-sm font-semibold', title));
      if (counter) top.append(counter);
      box.append(top);
      return box;
    };
    const addField = (parent: HTMLElement, label: string, control: HTMLElement) => {
      const field = node('label', 'block');
      field.append(node('span', 'block text-xs font-medium mb-1 ' + muted, label), control);
      parent.append(field);
    };
    const input = (parent: HTMLElement, label: string, placeholder: string, value = '', type = 'text') => {
      const element = node('input', inputStyle);
      element.type = type;
      element.value = value;
      element.placeholder = placeholder;
      element.maxLength = type === 'password' ? 256 : 64;
      addField(parent, label, element);
      return element;
    };
    const details = section(isUser ? 'Account Credentials' : 'Group Information');
    const fields = node('div', 'grid grid-cols-1 gap-4 sm:grid-cols-2');
    details.append(fields);
    const name = isUser
      ? input(fields, 'Username', 'e.g. alex', user?.username)
      : input(fields, 'Group Name', 'e.g. Lead Administrators', group?.name);
    name.required = true;
    if (isUser) name.minLength = 3;
    const description = isUser
      ? input(fields, 'Display Name', 'e.g. Alex (Lead Moderator)', user?.displayName)
      : input(fields, 'Description', 'e.g. Division responsible for bot settings and moderation', group?.description);
    if (!isUser) description.maxLength = 500;
    const password = isUser
      ? input(
          details,
          user ? 'New Password (leave empty to keep unchanged)' : 'Password',
          'Min. 15 characters',
          '',
          'password',
        )
      : undefined;
    if (password) {
      password.required = !user;
      password.minLength = 15;
      password.autocomplete = 'new-password';
    }
    const role = node('select', fieldStyle);
    const division = node('select', fieldStyle);
    const initialRole = user?.role ?? 'member';
    const initialGroup = String(user ? (user.groupId ?? '') : (this.groups[0]?.id ?? ''));
    const initialColor = group?.color || '#a855f7';
    let color = initialColor;
    const placement = section('Role & Division');
    if (isUser) {
      role.add(new Option('Member', 'member'));
      role.add(new Option('Admin', 'admin'));
      if (this.currentUser?.role === 'owner' || initialRole === 'owner') role.add(new Option('Panel Owner', 'owner'));
      role.value = initialRole;
      role.disabled = initialRole === 'owner';
      division.add(new Option('None (Individual permissions)', ''));
      for (const group of this.groups) division.add(new Option(group.name, String(group.id)));
      division.value = initialGroup;
      const choices = node('div', 'grid grid-cols-1 gap-4 sm:grid-cols-2');
      addField(choices, 'Group / Division', division);
      addField(choices, 'Role Category', role);
      placement.append(choices);
    }
    const swatches = new Map<string, HTMLButtonElement>();
    if (!isUser) {
      const colors = node('div', 'flex flex-wrap items-center gap-2.5');
      const presets = presetColors.some(({ value }) => value === initialColor)
        ? presetColors
        : [...presetColors, { name: 'Current color', value: initialColor }];
      for (const preset of presets) {
        const swatch = node('button');
        swatch.type = 'button';
        swatch.title = preset.name;
        swatch.setAttribute('aria-label', preset.name);
        swatch.style.backgroundColor = preset.value;
        swatch.innerHTML = iconSvg('Check', 'h-4 w-4 text-white');
        swatch.addEventListener('click', () => {
          color = preset.value;
          sync();
        });
        swatches.set(preset.value, swatch);
        colors.append(swatch);
      }
      const picker = node('div');
      picker.append(node('p', 'text-xs font-medium mb-2 ' + muted, 'Badge Color'), colors);
      details.append(picker);
    }
    const counter = node('span', 'text-xs ' + muted);
    const access = section(isUser ? 'Granular System Permissions' : 'Default Division Permissions', counter);
    const permissionsList = node('div', 'grid grid-cols-1 md:grid-cols-2 gap-2.5');
    access.append(permissionsList);
    const tiles = new Map<string, { checkbox: HTMLInputElement; tile: HTMLElement; box: HTMLElement }>();
    for (const permission of availablePermissions) {
      const tile = node('label');
      const checkbox = node('input', 'sr-only');
      checkbox.type = 'checkbox';
      checkbox.addEventListener('change', () => {
        if (permission.key === '*') permissions = checkbox.checked ? ['*'] : ['view_dashboard'];
        else {
          // Full access shows every box ticked, so unticking one keeps the others.
          if (permissions.includes('*')) permissions = availablePermissions.map(({ key }) => key);
          permissions = permissions.filter((value) => value !== '*' && value !== permission.key);
          if (checkbox.checked) permissions.push(permission.key);
        }
        sync();
      });
      const box = node('span');
      box.innerHTML = iconSvg('Check', 'h-3 w-3');
      tiles.set(permission.key, { checkbox, tile, box });
      const text = node('span');
      text.append(
        node('span', 'block text-xs font-semibold', permission.label),
        node('span', 'block text-[11px] ' + muted, permission.description),
      );
      tile.append(checkbox, box, text);
      permissionsList.append(tile);
    }
    const error = node('p', 'text-xs text-rose-400');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const setError = (text: string) => {
      error.textContent = text;
      error.hidden = !text;
    };
    const snapshot = () =>
      JSON.stringify([
        name.value,
        description.value,
        password?.value,
        role.value,
        division.value,
        color,
        [...permissions].sort(),
      ]);
    const initial = snapshot();
    const sync = () => {
      const everything = permissions.includes('*');
      counter.textContent = everything ? 'All Permissions Granted' : permissions.length + ' Selected';
      for (const [key, { checkbox, tile, box }] of tiles) {
        const checked = everything || permissions.includes(key);
        checkbox.checked = checked;
        tile.className =
          'relative flex cursor-pointer select-none items-start gap-3 rounded-xl p-3 transition-colors ' +
          (checked
            ? 'bg-[var(--admin-elevated)]'
            : 'bg-[var(--admin-elevated)]/40 hover:bg-[var(--admin-elevated)]/70');
        box.className =
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded transition-colors ' +
          (checked ? 'bg-[var(--admin-accent)] text-[var(--admin-accent-fg)]' : 'bg-[var(--admin-elevated)]');
        box.querySelector('svg')!.style.display = checked ? '' : 'none';
      }
      for (const [value, swatch] of swatches) {
        const selected = value === color;
        swatch.setAttribute('aria-pressed', String(selected));
        swatch.className =
          'flex h-8 w-8 items-center justify-center rounded-full transition-transform ' +
          (selected ? 'scale-110 ring-2 ring-white/50' : 'hover:scale-105');
        swatch.querySelector('svg')!.style.display = selected ? '' : 'none';
      }
      this.unsaved.update({
        show: saving || snapshot() !== initial,
        isSaving: saving,
        onReset: reset,
        onSave: () => form.requestSubmit(),
      });
    };
    const reset = () => {
      name.value = user?.username ?? group?.name ?? '';
      description.value = user?.displayName ?? group?.description ?? '';
      if (password) password.value = '';
      if (isUser) {
        role.value = initialRole;
        division.value = initialGroup;
      }
      color = initialColor;
      permissions = [...originalPermissions];
      setError('');
      sync();
    };
    // A checkbox fires `input` before `change`. Re-syncing on that `input` would reset it to the old state before
    // its own change handler reads it, so permission boxes could never be toggled.
    form.addEventListener('input', (event) => {
      if (!(event.target instanceof HTMLInputElement && event.target.type === 'checkbox')) sync();
    });
    form.addEventListener('change', sync);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saving) return;
      saving = true;
      setError('');
      const generation = this.generation;
      fieldset.disabled = true;
      back.disabled = true;
      sync();
      try {
        if (isUser) {
          const data = {
            username: name.value,
            displayName: description.value,
            password: password!.value,
            role: role.value as PanelUser['role'],
            groupId: division.value ? Number(division.value) : null,
            permissions,
          };
          const result = user
            ? await updatePanelUser(user.id, { ...data, password: data.password || undefined })
            : await createPanelUser(data);
          if (!result.ok) throw new Error(result.error ?? 'Could not save staff account.');
          if (generation !== this.generation) return;
          if (result.users) this.users = result.users;
        } else {
          const data = { name: name.value, description: description.value, color, permissions };
          const result = group ? await updatePanelGroup(group.id, data) : await createPanelGroup(data);
          if (!result.ok) throw new Error(result.error ?? 'Could not save group.');
          if (generation !== this.generation) return;
          if (result.groups) this.groups = result.groups;
        }
        this.list();
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Could not save changes.');
      } finally {
        saving = false;
        fieldset.disabled = false;
        back.disabled = false;
        if (form.isConnected) sync();
      }
    });
    const fieldset = node('fieldset', 'min-w-0 space-y-6 border-0 p-0');
    fieldset.append(details, ...(isUser ? [placement] : []), access, error);
    form.append(fieldset);
    wrapper.append(header, form);
    this.content.replaceChildren(wrapper);
    sync();
  }

  private transfer(user: PanelUser) {
    if (!this.canTransfer(user)) return;
    this.confirmAction(
      'Transfer Panel Ownership',
      `Are you sure you want to make ${user.displayName || user.username} the new Owner of this admin panel? Your account will be assigned the Admin role.`,
      'Confirm Ownership Transfer',
      false,
      async () => {
        const result = await transferPanelOwnership(user.id);
        if (!result.ok) throw new Error(result.error ?? 'Could not transfer ownership.');
        location.reload();
      },
    );
  }

  private removeEntry(kind: 'users' | 'groups', entry: PanelUser | PanelGroup) {
    const user = kind === 'users' ? (entry as PanelUser) : undefined;
    if (user && !this.canDelete(user)) return;
    this.confirmAction(
      user ? 'Delete Staff Account?' : 'Delete Division Group?',
      user
        ? `Are you sure you want to permanently remove staff account @${user.username}? This account will lose all access.`
        : `Are you sure you want to delete division group "${(entry as PanelGroup).name}"? Members assigned to this group will lose default group permissions.`,
      user ? 'Delete Account' : 'Delete Group',
      true,
      async () => {
        if (user) {
          const result = await deletePanelUser(user.id);
          if (!result.ok) throw new Error(result.error ?? 'Could not delete staff account.');
          if (result.users) this.users = result.users;
        } else {
          const result = await deletePanelGroup(entry.id);
          if (!result.ok) throw new Error(result.error ?? 'Could not delete group.');
          if (result.groups) this.groups = result.groups;
        }
        if (this.isConnected) await this.load();
      },
    );
  }

  private confirmAction(
    title: string,
    description: string,
    confirmText: string,
    isDanger: boolean,
    run: () => Promise<void>,
  ) {
    const state = {
      open: true,
      title,
      description,
      confirmText,
      isDanger,
      onClose: () => this.confirm.update({ ...state, open: false }),
      onConfirm: async () => {
        this.confirm.update({ ...state, isLoading: true });
        try {
          await run();
          if (this.isConnected) state.onClose();
        } catch (failure) {
          if (this.isConnected)
            this.confirm.update({
              ...state,
              description: failure instanceof Error ? failure.message : 'Request failed.',
            });
        }
      },
    };
    this.confirm.update(state);
  }
}

customElements.define('pnd-panel-users', PanelUsersPage);
