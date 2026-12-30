import { PanelConfirm } from '@/components/feedback/PanelConfirm';
import { iconSvg } from '@/components/icon-svg';

const actions: Record<string, string[][]> = {
  recovery: [
    ['assign', 'Assign or clear special', 'Catch ID', 'Owner Discord ID', 'Special ID (blank clears)'],
    ['attack', 'Set attack', 'Catch ID', 'Owner Discord ID', 'New attack'],
    ['health', 'Set health', 'Catch ID', 'Owner Discord ID', 'New health'],
    ['lock', 'Lock catch', 'Catch ID', 'Owner Discord ID'],
    ['unlock', 'Unlock catch', 'Catch ID', 'Owner Discord ID'],
    ['restore', 'Restore catch', 'Catch ID', 'Original owner Discord ID'],
  ],
  moderation: [
    ['note', 'Record staff note', 'Discord ID'],
    ['pause', 'Pause server spawns', 'Server ID'],
    ['resume', 'Resume server spawns', 'Server ID'],
    ['block', 'Blacklist', 'Discord ID'],
    ['unblock', 'Remove blacklist', 'Discord ID'],
  ],
  economy: [
    ['transfer', 'Transfer foils', 'From player ID', 'To player ID', 'Amount'],
    ['cancel', 'Cancel auction and refund bids', 'Auction ID'],
    ['settle', 'Settle expired auctions'],
  ],
  operations: [['backup', 'Download database backup']],
};
const card = 'bg-[var(--admin-card)] rounded-xl';
const field =
  'h-9 w-full rounded-lg border-0 bg-[var(--admin-elevated)] px-3 text-xs text-[var(--admin-fg)] placeholder:text-[var(--admin-muted)] outline-none';
const label = 'flex flex-col gap-1.5 text-xs font-medium text-[var(--admin-fg)]';
const button =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-elevated)] hover:text-[var(--admin-fg)] disabled:pointer-events-none disabled:opacity-40';
const headings: Record<string, string> = {
  id: 'ID',
  atk: 'Attack',
  hp: 'Health',
  ts: 'Caught',
  colID: 'Nation ID',
  nation: 'Nation',
};
const times = ['ends', 'created', 'removed', 'recorded'];
type Overview = Record<string, Record<string, unknown>[]>;
export class ManagementPage extends HTMLElement {
  section = '';
  private offset = 0;
  private generation = 0;
  private readonly confirm = new PanelConfirm();
  connectedCallback() {
    this.className = 'block w-full space-y-4 sm:space-y-6';
    this.innerHTML = `<form class="${card} space-y-4 p-5">
  <div data-inputs class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <label class="${label}">Action<select name="action" class="${field}"></select></label>
    <label data-kind class="${label}">Target<select name="kind" class="${field}"><option value="user">User</option><option value="guild">Server</option></select></label>
    <label data-reason class="${label}">Reason<input name="reason" required maxlength="200" placeholder="Shown in the audit log" class="${field}"></label>
  </div>
  <p data-note class="text-xs text-[var(--admin-muted)]"></p>
  <div class="flex flex-wrap items-center gap-3">
    <button type="submit" class="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--admin-accent)] px-4 text-xs font-medium text-[var(--admin-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"></button>
    <output role="status" class="text-xs text-[var(--admin-muted)]"></output>
  </div>
</form>
<div class="flex w-fit items-center gap-1 rounded-full bg-[var(--admin-card)] p-1">
  <button type="button" data-refresh class="${button}">${iconSvg('RefreshCw', 'h-3.5 w-3.5')}Refresh</button>
  <button type="button" data-back class="${button}">${iconSvg('ChevronLeft', 'h-3.5 w-3.5')}Previous</button>
  <span data-page class="px-2.5 text-xs font-semibold"></span>
  <button type="button" data-next class="${button}">Next${iconSvg('ChevronRight', 'h-3.5 w-3.5')}</button>
</div>
<div class="space-y-4 sm:space-y-6" data-results></div>`;
    this.append(this.confirm);
    const form = this.querySelector('form')!;
    const selector = form.querySelector('select')!;
    const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    const status = form.querySelector('output')!;
    const options = actions[this.section];
    for (const [id, title] of options) selector.add(new Option(title, id));
    const kind = form.querySelector<HTMLSelectElement>('[name=kind]')!;
    kind.disabled = this.section !== 'moderation';
    form.querySelector<HTMLElement>('[data-kind]')!.hidden = kind.disabled;
    const update = () => {
      const [action, title, ...fields] = options[selector.selectedIndex];
      kind.disabled = this.section !== 'moderation' || ['pause', 'resume'].includes(action);
      form.querySelector<HTMLElement>('[data-kind]')!.hidden = kind.disabled;
      const reasonField = form.querySelector('[data-reason]')!;
      const previous = new FormData(form);
      for (const old of form.querySelectorAll('[data-field]')) old.remove();
      fields.forEach((text, index) => {
        const wrapper = document.createElement('label');
        wrapper.dataset.field = '';
        wrapper.className = label;
        wrapper.textContent = text;
        const input = document.createElement('input');
        input.name = ['id', 'owner', 'input'][index];
        input.className = field;
        if (this.section === 'recovery' && index < 2) input.value = String(previous.get(input.name) ?? '');
        input.required = !(action === 'assign' && index === 2);
        if (input.name === 'input' && action === 'assign') input.setAttribute('list', 'events');
        wrapper.append(input);
        reasonField.before(wrapper);
      });
      submit.textContent = title;
      const note = form.querySelector<HTMLElement>('[data-note]')!;
      note.textContent =
        action === 'backup'
          ? 'Includes private records and panel password hashes. Store securely.'
          : action === 'block'
            ? 'Blacklisting a server also makes the bot leave it.'
            : this.section === 'recovery'
              ? 'Locked catches cannot be sold, gifted, listed, edited or removed. Only catches deleted after recovery was enabled can be restored.'
              : '';
      note.hidden = !note.textContent;
    };
    selector.onchange = update;
    update();
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
      const [, title, ...names] = options[selector.selectedIndex];
      const target = data.kind ? (data.kind === 'guild' ? 'Server' : 'User') : '';
      const details = names.map((name, index) => name + ': ' + ([data.id, data.owner, data.input][index] || '(blank)'));
      if (!(await this.ask(title, [target, ...details, 'Reason: ' + data.reason].filter(Boolean).join(' · ')))) return;
      if (submit.disabled || !this.isConnected) return;
      submit.disabled = true;
      selector.disabled = true;
      status.textContent = 'Working…';
      try {
        const res = await fetch('/api/panel/tools/' + this.section, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        if (res.ok && data.action === 'backup') {
          if (!res.headers.get('content-type')?.includes('gzip')) throw Error();
          const a = document.createElement('a');
          a.href = URL.createObjectURL(await res.blob());
          a.download = 'nationdex-' + Date.now() + '.tar.gz';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          status.textContent = 'Download started.';
        } else {
          const answer = await res.json();
          status.textContent = answer.error || answer.result || 'Request failed';
        }
        if (res.ok) await this.load();
      } catch {
        status.textContent = 'Could not verify the result. Refresh before retrying.';
      } finally {
        submit.disabled = false;
        selector.disabled = false;
      }
    };
    this.querySelector<HTMLButtonElement>('[data-refresh]')!.onclick = () => void this.load();
    this.querySelector<HTMLButtonElement>('[data-next]')!.onclick = () => {
      this.offset += 50;
      void this.load();
    };
    this.querySelector<HTMLButtonElement>('[data-back]')!.onclick = () => {
      this.offset = Math.max(0, this.offset - 50);
      void this.load();
    };
    void this.load();
  }
  private ask(title: string, description: string): Promise<boolean> {
    return new Promise((resolve) => {
      const state = {
        open: true,
        title: title + '?',
        description,
        confirmText: 'Confirm',
        isDanger: ['Blacklist', 'Cancel auction and refund bids'].includes(title),
      };
      const close = (answer: boolean) => {
        this.confirm.update({ ...state, open: false, onClose: () => {}, onConfirm: () => {} });
        resolve(answer);
      };
      this.confirm.update({ ...state, onClose: () => close(false), onConfirm: () => close(true) });
    });
  }

  private async load() {
    const gen = ++this.generation;
    const host = this.querySelector<HTMLElement>('[data-results]')!;
    if (!host.childElementCount)
      host.innerHTML = `<p class="${card} p-5 text-xs text-[var(--admin-muted)]">Loading…</p>`;
    try {
      const result = await fetch('/api/panel/tools/' + this.section + '?offset=' + this.offset);
      if (!result.ok) throw Error();
      const data: Overview = await result.json();
      if (gen !== this.generation) return;
      host.replaceChildren();
      this.querySelector('[data-page]')!.textContent = 'Page ' + (1 + this.offset / 50);
      this.querySelector<HTMLButtonElement>('[data-back]')!.disabled = !this.offset;
      this.querySelector<HTMLButtonElement>('[data-next]')!.disabled = !Object.entries(data).some(
        ([key, rows]) => !['Auctions', 'Specials', 'Database health'].includes(key) && rows.length === 50,
      );
      for (const [heading, rows] of Object.entries(data)) {
        const block = document.createElement('section');
        block.className = card + ' overflow-hidden';
        const title = document.createElement('h2');
        title.textContent = heading;
        title.className = 'p-5 pb-3 text-sm font-medium text-[var(--admin-muted)]';
        block.append(title);
        host.append(block);
        if (!rows.length) {
          const empty = document.createElement('p');
          empty.className = 'px-5 pb-5 text-xs text-[var(--admin-muted)]';
          empty.textContent = 'No entries.';
          block.append(empty);
          continue;
        }
        if (heading === 'Specials') {
          const list = document.createElement('datalist');
          list.id = 'events';
          for (const item of rows) list.append(new Option(String(item.id), String(item.id)));
          block.append(list);
        }
        const table = document.createElement('table');
        table.className = 'w-full min-w-[560px] text-left text-xs';
        const cols = Object.keys(rows[0]);
        const head = table.createTHead().insertRow();
        head.className = 'border-b border-[var(--admin-border)]';
        for (const key of cols) {
          const cell = document.createElement('th');
          cell.textContent = headings[key] ?? key;
          cell.className = 'whitespace-nowrap px-5 py-2.5 font-semibold capitalize text-[var(--admin-muted)]';
          head.append(cell);
        }
        const body = table.createTBody();
        for (const item of rows) {
          const row = body.insertRow();
          row.className =
            'border-b border-[var(--admin-border)] last:border-0 hover:bg-[var(--admin-elevated)] transition-colors';
          for (const key of cols) {
            const cell = row.insertCell();
            cell.className = 'px-5 py-3';
            const v = item[key];
            cell.textContent =
              times.includes(key) && v
                ? new Date(/^\d+$/.test(String(v)) ? Number(v) : (v as string)).toLocaleString()
                : typeof v === 'boolean'
                  ? v
                    ? 'Yes'
                    : 'No'
                  : String(v ?? '') || '—';
            if (
              key === 'id' &&
              ['Recent catches', 'Locked catches', 'Removed catches', 'Auctions', 'Blacklist'].includes(heading)
            ) {
              const pick = document.createElement('button');
              pick.type = 'button';
              pick.className =
                'rounded bg-[var(--admin-elevated)] px-2 py-0.5 font-medium text-[var(--admin-fg)] hover:opacity-80';
              pick.textContent = String(v);
              pick.title = 'Use this record in the form';
              pick.onclick = () => {
                const form = this.querySelector('form')!;
                const action = form.querySelector('select')!;
                if (action.disabled) return;
                action.value =
                  heading === 'Removed catches'
                    ? 'restore'
                    : heading === 'Locked catches' || item.locked
                      ? 'unlock'
                      : heading === 'Auctions'
                        ? 'cancel'
                        : heading === 'Blacklist'
                          ? 'unblock'
                          : 'assign';
                action.dispatchEvent(new Event('change'));
                form.querySelector<HTMLInputElement>('[name=id]')!.value = String(v);
                const owner = form.querySelector<HTMLInputElement>('[name=owner]');
                if (owner) owner.value = String(item.owner ?? item.author);
                if (item.type) form.querySelector<HTMLSelectElement>('[name=kind]')!.value = String(item.type);
                const special = form.querySelector<HTMLInputElement>('[name=input]');
                if (special) special.value = String(item.special ?? '');
                form.querySelector<HTMLInputElement>('[name=reason]')!.value = '';
                form.querySelector('output')!.textContent = '';
                form.scrollIntoView({ block: 'nearest' });
                action.focus();
              };
              cell.replaceChildren(pick);
            }
          }
        }
        const scroll = document.createElement('div');
        scroll.className = 'w-full overflow-x-auto';
        scroll.append(table);
        block.append(scroll);
      }
    } catch {
      if (gen === this.generation)
        host.innerHTML = `<p class="${card} p-5 text-xs text-[var(--admin-muted)]">Could not load records. Refresh to retry.</p>`;
    }
  }
}
customElements.define('pnd-management', ManagementPage);
