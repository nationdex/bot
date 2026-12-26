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
const field = 'block w-full rounded-lg bg-[var(--admin-elevated)] p-2 text-sm';
const button = 'rounded-lg px-3 py-2 text-xs bg-[var(--admin-elevated)] disabled:opacity-50';
type Overview = Record<string, Record<string, unknown>[]>;
export class ManagementPage extends HTMLElement {
  section = '';
  private offset = 0;
  private generation = 0;
  connectedCallback() {
    this.className = 'block space-y-4 p-4 text-sm';
    this.innerHTML = `<form class="space-y-3 bg-[var(--admin-card)] rounded-xl p-4">
 <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
 <label>Action<select name="action" class="${field}"></select></label>
 <label data-kind>Target<select name="kind" class="${field}"><option value="user">User</option><option value="guild">Server</option></select></label>
 <div data-fields class="contents"></div>
 <label>Reason<input name="reason" required maxlength="200" class="${field}"></label></div>
 <p data-note class="text-xs text-[var(--admin-muted)]"></p>
 <button type="submit" class="rounded-lg px-4 py-2 bg-[var(--admin-accent)] text-[var(--admin-accent-fg)] disabled:opacity-50"></button>
 <output role="status"></output></form>
 <div class="flex gap-2 items-center"><button data-refresh class="${button}">Refresh</button><button data-back class="${button}">Previous</button><span data-page></span><button data-next class="${button}">Next</button></div>
 <div class="space-y-4" data-results></div>`;
    const form = this.querySelector('form')!;
    const selector = form.querySelector('select')!;
    const submit = form.querySelector('button')!;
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
      const container = form.querySelector('[data-fields]')!;
      const previous = new FormData(form);
      container.replaceChildren();
      fields.forEach((text, index) => {
        const label = document.createElement('label');
        label.textContent = text;
        const input = document.createElement('input');
        input.name = ['id', 'owner', 'input'][index];
        input.className = field;
        if (this.section === 'recovery' && index < 2) input.value = String(previous.get(input.name) ?? '');
        input.required = !(action === 'assign' && index === 2);
        if (input.name === 'input' && action === 'assign') input.setAttribute('list', 'events');
        label.append(input);
        container.append(label);
      });
      submit.textContent = title;
      form.querySelector('[data-note]')!.textContent =
        action === 'backup'
          ? 'Includes private records and panel sessions. Store securely.'
          : action === 'block'
            ? 'Blacklisting a server also makes the bot leave it.'
            : this.section === 'recovery'
              ? 'Locked catches cannot be sold, gifted, listed, edited or removed. Only catches deleted after recovery was enabled can be restored.'
              : '';
    };
    selector.onchange = update;
    update();
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      const data = Object.fromEntries(new FormData(form));
      if (
        !confirm(
          [submit.textContent, data.kind, data.id, data.owner, data.input, data.reason].filter(Boolean).join(' · '),
        )
      )
        return;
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
  private async load() {
    const gen = ++this.generation;
    const host = this.querySelector<HTMLElement>('[data-results]')!;
    host.textContent = 'Loading…';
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
        block.className = 'overflow-x-auto rounded-xl bg-[var(--admin-card)] p-4';
        const title = document.createElement('h2');
        title.textContent = heading;
        title.className = 'font-semibold mb-3';
        block.append(title);
        host.append(block);
        if (!rows.length) {
          block.append('No entries.');
          continue;
        }
        if (heading === 'Specials') {
          const list = document.createElement('datalist');
          list.id = 'events';
          for (const item of rows) list.append(new Option(String(item.id), String(item.id)));
          block.append(list);
        }
        const table = document.createElement('table');
        table.className = 'w-full text-xs text-left';
        const cols = Object.keys(rows[0]);
        const head = table.createTHead().insertRow();
        for (const key of cols) {
          const cell = document.createElement('th');
          cell.textContent = key;
          cell.className = 'capitalize px-2 pb-2';
          head.append(cell);
        }
        const body = table.createTBody();
        for (const item of rows) {
          const row = body.insertRow();
          for (const key of cols) {
            const cell = row.insertCell();
            cell.className = 'p-2 border-t border-[var(--admin-border)]';
            const v = item[key];
            cell.textContent =
              ['ends', 'created', 'removed', 'recorded'].includes(key) && v
                ? new Date(v as string).toLocaleString()
                : String(v ?? '—');
            if (
              key === 'id' &&
              ['Recent catches', 'Locked catches', 'Removed catches', 'Auctions', 'Blacklist'].includes(heading)
            ) {
              const pick = document.createElement('button');
              pick.className = 'underline text-[var(--admin-accent)]';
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
        block.append(table);
      }
    } catch {
      if (gen === this.generation) host.textContent = 'Could not load records. Refresh to retry.';
    }
  }
}
customElements.define('pnd-management', ManagementPage);
