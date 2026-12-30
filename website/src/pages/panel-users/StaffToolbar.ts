import { iconSvg } from '@/components/icon-svg';

type StaffTab = 'users' | 'groups';

export interface StaffToolbarState {
  tab: StaffTab;
  query: string;
  users: number;
  groups: number;
  showUsers: boolean;
  onTab: (tab: StaffTab) => void;
  onSearch: (query: string) => void;
  onAdd: () => void;
}

const template = document.createElement('template');
template.innerHTML = `
<div class="space-y-6">
  <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h1 class="text-xl font-bold text-[var(--admin-fg)] sm:text-2xl">Staff &amp; Access Management</h1>
      <p class="text-xs text-[var(--admin-muted)] sm:text-sm">Manage admin panel users, assigned divisions, and granular system permissions.</p>
    </div>
    <div class="flex items-center gap-2">
      <button data-add type="button" class="items-center justify-center whitespace-nowrap rounded-md disabled:pointer-events-none disabled:opacity-50 h-10 px-4 py-2 bg-[var(--admin-accent)] text-[var(--admin-accent-fg)] hover:opacity-90 transition-opacity flex gap-2 text-xs font-medium"><span></span></button>
    </div>
  </div>
  <div class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
    <div class="relative w-full sm:w-72">
      <svg class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg>
      <input type="text" class="flex w-full border-0 outline-none ring-0 focus:border-0 focus:outline-none focus:ring-0 px-3 py-2 disabled:cursor-not-allowed disabled:opacity-50 h-9 pl-9 rounded-lg bg-[var(--admin-card)] text-xs text-[var(--admin-fg)] placeholder:text-[var(--admin-muted)] shadow-none focus-visible:ring-1 focus-visible:ring-[var(--admin-accent)]">
    </div>
    <div class="flex items-center gap-2 p-1 rounded-full bg-[var(--admin-card)] w-fit self-start sm:self-auto">
      ${tab('users', 'Users')}
      ${tab('groups', 'FolderGit2')}
    </div>
  </div>
</div>
`;

function tab(id: StaffTab, icon: 'Users' | 'FolderGit2') {
  return `<button data-tab="${id}" type="button" class="relative px-4 py-2 text-xs font-medium rounded-full transition-colors flex items-center gap-2">
    <span data-active class="absolute inset-0 rounded-full bg-[var(--admin-accent)] z-0"></span>
    <span class="relative z-10 flex items-center gap-2">${iconSvg(icon, 'h-4 w-4')}<span data-label></span></span>
  </button>`;
}

export class StaffToolbar extends HTMLElement {
  private current?: StaffToolbarState;

  set state(state: StaffToolbarState) {
    this.current = state;
    if (this.isConnected) this.update();
  }

  connectedCallback() {
    this.style.display = 'block';
    if (!this.hasChildNodes()) {
      this.append(template.content.cloneNode(true));
      this.querySelector('[data-add]')!.addEventListener('click', () => this.current?.onAdd());
      const input = this.querySelector('input')!;
      input.addEventListener('input', () => this.current?.onSearch(input.value));
      for (const button of this.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
        button.addEventListener('click', () => this.current?.onTab(button.dataset.tab as StaffTab));
      }
    }
    this.update();
  }

  private update() {
    const state = this.current;
    if (!state) return;
    const users = state.tab === 'users';
    const add = this.querySelector<HTMLButtonElement>('[data-add]')!;
    const label = add.querySelector('span')!;
    const action = users ? 'Add User' : 'Create Group';
    if (label.textContent !== action) {
      add.querySelector('svg')?.remove();
      label.insertAdjacentHTML('beforebegin', iconSvg(users ? 'UserPlus' : 'Plus', 'h-4 w-4'));
      label.textContent = action;
    }
    const input = this.querySelector('input')!;
    input.placeholder = users ? 'Search staff accounts...' : 'Search groups & divisions...';
    input.setAttribute('aria-label', users ? 'Search staff accounts' : 'Search groups and divisions');
    if (input.value !== state.query) input.value = state.query;
    for (const button of this.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      const userTab = button.dataset.tab === 'users';
      const active = userTab === users;
      button.hidden = userTab && !state.showUsers;
      button.setAttribute('aria-pressed', String(active));
      button.querySelector<HTMLElement>('[data-active]')!.hidden = !active;
      button.classList.toggle('text-[var(--admin-accent-fg)]', active);
      button.classList.toggle('text-[var(--admin-muted)]', !active);
      button.classList.toggle('hover:text-[var(--admin-fg)]', !active);
      button.querySelector('[data-label]')!.textContent = userTab
        ? `Users (${state.users})`
        : `Groups & Divisions (${state.groups})`;
    }
  }
}

customElements.define('pnd-staff-toolbar', StaffToolbar);
