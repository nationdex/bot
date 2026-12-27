import { admin } from '@/lib/admin-classes';
import type { Currency, CurrencySettings } from '../../../server/currencies';

const endpoint = '/api/panel/currencies';
const buttonClass =
  'inline-flex h-8 items-center justify-center rounded-lg bg-[var(--admin-elevated)] px-3 text-xs font-medium text-[var(--admin-fg)] hover:opacity-80 disabled:opacity-50';
const fieldClass =
  'h-9 w-full rounded-lg border-0 bg-[var(--admin-elevated)] px-3 text-xs text-[var(--admin-fg)] placeholder:text-[var(--admin-muted)] outline-none';

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

class CurrencySettingsForm extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `<form class="space-y-4">
      <fieldset class="space-y-4" disabled>
        <div data-rows class="space-y-3"></div>
        <button type="button" data-add class="${buttonClass}">Add currency</button>
        <label class="flex items-center gap-2 text-xs ${admin.fg}">
          <input type="checkbox" class="h-4 w-4" name="symbolBeforeAmount"> Put currency symbol before amount
        </label>
        <button type="submit" class="inline-flex h-8 items-center justify-center rounded-lg bg-[var(--admin-accent)] px-3 text-xs font-medium text-[var(--admin-accent-fg)] hover:opacity-90 disabled:opacity-50">Save currencies</button>
      </fieldset>
      <p role="status" class="text-xs ${admin.muted}">Loading currencies…</p>
    </form>`;
    const form = this.querySelector('form')!;
    const fields = form.querySelector('fieldset')!;
    const rows = form.querySelector('[data-rows]')!;
    const status = form.querySelector('[role="status"]')!;
    const before = form.elements.namedItem('symbolBeforeAmount') as HTMLInputElement;
    const add = (currency: Currency) => {
      const row = document.createElement('div');
      row.className = 'space-y-3 rounded-xl bg-[var(--admin-elevated)]/40 p-3';
      row.dataset.id = currency.id;
      const inputs = document.createElement('div');
      inputs.className = 'grid grid-cols-1 gap-3 sm:grid-cols-3';
      for (const [key, title] of [
        ['name', 'Currency name'],
        ['plural', 'Plural (optional)'],
        ['symbol', 'Symbol or Discord emoji ID'],
      ] as const) {
        const label = document.createElement('label');
        label.className = 'flex flex-col gap-1.5 text-xs font-medium ' + admin.fg;
        label.textContent = title;
        const input = document.createElement('input');
        input.className = fieldClass;
        input.dataset.field = key;
        input.value = currency[key];
        input.maxLength = key === 'symbol' ? 32 : 64;
        input.required = key !== 'plural';
        label.append(input);
        inputs.append(label);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = buttonClass;
      remove.textContent = 'Delete currency';
      remove.onclick = () => row.remove();
      const id = document.createElement('small');
      id.className = 'min-w-0 text-[11px] ' + admin.muted;
      id.textContent = 'Currency ID: ' + currency.id;
      const footer = document.createElement('div');
      footer.className = 'flex flex-wrap items-center justify-between gap-2';
      footer.append(id, remove);
      row.append(inputs, footer);
      rows.append(row);
    };
    form.querySelector('[data-add]')!.addEventListener('click', () => {
      if (rows.children.length >= 50) {
        status.textContent = 'You can configure up to 50 currencies.';
        return;
      }
      add({ id: newId(), name: '', plural: '', symbol: '' });
      rows.lastElementChild?.querySelector('input')?.focus();
    });
    try {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error();
      const data = (await response.json()) as CurrencySettings;
      data.currencies.forEach(add);
      before.checked = data.symbolBeforeAmount;
      fields.disabled = false;
      status.textContent = '';
    } catch {
      status.textContent = 'Could not load currencies.';
    }
    form.onsubmit = async (event) => {
      event.preventDefault();
      const currencies = Array.from(rows.querySelectorAll<HTMLElement>('[data-id]'), (row) => {
        const read = (field: string) => row.querySelector<HTMLInputElement>(`[data-field="${field}"]`)!.value.trim();
        return { id: row.dataset.id!, name: read('name'), plural: read('plural'), symbol: read('symbol') };
      });
      fields.disabled = true;
      status.textContent = 'Saving currencies…';
      try {
        const response = await fetch(endpoint, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currencies, symbolBeforeAmount: before.checked }),
        });
        const data = await response.json();
        status.textContent = response.ok ? 'Currencies saved.' : (data.error ?? 'Could not save currencies.');
      } catch {
        status.textContent = 'Could not save currencies.';
      } finally {
        fields.disabled = false;
      }
    };
  }
}

customElements.define('pnd-currency-settings', CurrencySettingsForm);
