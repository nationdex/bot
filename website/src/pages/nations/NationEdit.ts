import { PanelUnsavedChanges } from '@/components/feedback/PanelUnsavedChanges';
import {
  createNation,
  deleteNation,
  fetchNationDetail,
  updateNation,
  updateNationCard,
  uploadNationArt,
  type NationDetailData,
} from '@/lib/api';
import { iconSvg } from '@/components/icon-svg';
import { bot, formatRarity, rarityBadgeClass, type RarityClass } from '@/lib/bot';

type ArtKind = 'spawn' | 'window';
const defaults = {
  name: '',
  short_name: '',
  class: 'common',
  emoji_id: '',
  credits: '',
  attack: '100',
  health: '150',
  weight: '10',
  global_caught: '0',
  price: '100',
  sell_price: '50',
  capacity_name: '',
  capacity_description: '',
  catch_names: '',
  translations: '',
  regime: '',
  economy: '',
  wild_card: '',
  collection_card: '',
};
type Field = keyof typeof defaults;
type FieldInfo = {
  key: Field;
  label: string;
  tab: 'identity' | 'ability' | 'visuals';
  side: 0 | 1;
  type?: 'number' | 'select' | 'textarea';
  placeholder?: string;
  max?: number;
  required?: boolean;
  half?: boolean;
  icon?: string;
};
// `half` fields sit two to a row, in order.
const fields: FieldInfo[] = [
  {
    key: 'name',
    label: 'Nation Name',
    tab: 'identity',
    side: 0,
    placeholder: 'e.g. United States, Japan, Germany...',
    max: 80,
    required: true,
  },
  {
    key: 'short_name',
    label: 'Short Name',
    tab: 'identity',
    side: 0,
    placeholder: 'e.g. USA, JPN...',
    max: 48,
    half: true,
  },
  { key: 'class', label: 'Rarity Class', tab: 'identity', side: 0, type: 'select', half: true },
  {
    key: 'emoji_id',
    label: 'Application Emoji ID',
    tab: 'identity',
    side: 0,
    placeholder: 'e.g. 110293847564738291',
    max: 64,
    required: true,
  },
  {
    key: 'credits',
    label: 'Credits / Artist',
    tab: 'identity',
    side: 0,
    placeholder: 'e.g. Community, Artist Name...',
    max: 120,
  },
  {
    key: 'attack',
    label: 'Attack',
    tab: 'identity',
    side: 1,
    type: 'number',
    required: true,
    half: true,
    icon: iconSvg('Swords', 'h-3.5 w-3.5 text-amber-400'),
  },
  {
    key: 'health',
    label: 'Health',
    tab: 'identity',
    side: 1,
    type: 'number',
    required: true,
    half: true,
    icon: iconSvg('Heart', 'h-3.5 w-3.5 text-rose-400'),
  },
  {
    key: 'weight',
    label: 'Spawn Weight / Rarity',
    tab: 'identity',
    side: 1,
    type: 'number',
    placeholder: 'e.g. 10 or 0.8',
    required: true,
    half: true,
  },
  { key: 'global_caught', label: 'Global Caught', tab: 'identity', side: 1, type: 'number', half: true },
  { key: 'price', label: 'Store Price (Foils)', tab: 'identity', side: 1, type: 'number', half: true },
  { key: 'sell_price', label: 'Sell Value (Foils)', tab: 'identity', side: 1, type: 'number', half: true },
  {
    key: 'capacity_name',
    label: 'Capacity / Ability Name',
    tab: 'ability',
    side: 0,
    placeholder: 'e.g. Iron Bastion, Blitzkrieg...',
    max: 64,
  },
  {
    key: 'capacity_description',
    label: 'Capacity Description',
    tab: 'ability',
    side: 0,
    type: 'textarea',
    placeholder: "Explain what the nation's capacity does in combat...",
    max: 600,
  },
  {
    key: 'catch_names',
    label: 'Catching Names (Comma Separated)',
    tab: 'ability',
    side: 1,
    placeholder: 'e.g. united states, usa, america',
  },
  {
    key: 'translations',
    label: 'Translations (Comma Separated)',
    tab: 'ability',
    side: 1,
    placeholder: 'e.g. etats-unis, estados unidos',
  },
  {
    key: 'regime',
    label: 'Regime (Background Name)',
    tab: 'visuals',
    side: 0,
    placeholder: 'e.g. democracy, monarchy (in assets/cards)',
  },
  {
    key: 'economy',
    label: 'Economy Icon Filename',
    tab: 'visuals',
    side: 0,
    placeholder: 'e.g. capitalism.png (in assets/icons)',
  },
  { key: 'wild_card', label: 'Spawn Artwork Filename', tab: 'visuals', side: 1, placeholder: 'e.g. Japan.png' },
  {
    key: 'collection_card',
    label: 'Collection Artwork Filename',
    tab: 'visuals',
    side: 1,
    placeholder: 'e.g. JapanFlag.png',
  },
];
const names = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
const fieldClass =
  'w-full rounded-lg bg-[var(--admin-elevated)] px-3 text-xs text-[var(--admin-fg)] placeholder:text-[var(--admin-muted)] focus:outline-none border-0';
const buttonClass =
  'inline-flex h-9 w-fit items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:opacity-80 disabled:opacity-50';
const tabNames = { identity: 'Identity', ability: 'Ability', visuals: 'Assets' } as const;
const tabIcons = { identity: 'Shield', ability: 'Flame', visuals: 'ImageIcon' } as const;

export class NationEdit extends HTMLElement {
  nationId?: string;
  onBack = () => {};
  private original = { ...defaults };
  private controls = new Map<Field, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>();
  private art = new Map<ArtKind, { data: string; name: string }>();
  private artVersions = new Map<ArtKind, number>();
  private readonly unsaved = new PanelUnsavedChanges();
  private feedback = document.createElement('div');
  private saving = false;
  private generation = 0;

  connectedCallback() {
    const generation = ++this.generation;
    this.style.display = 'contents';
    this.replaceChildren(this.unsaved);
    const wrapper = document.createElement('div');
    wrapper.className = 'w-full space-y-6';
    const header = document.createElement('div');
    header.className = 'flex flex-wrap items-center gap-3';
    const back = this.button('Back to Nations', () => this.onBack(), 'text-[var(--admin-fg)]', 'ArrowLeft');
    header.append(back);
    if (this.nationId) header.append(this.button('Delete Nation', () => this.deleteDialog(), 'text-red-400', 'Trash2'));
    this.message('');
    this.feedback.setAttribute('role', 'status');
    const summary = document.createElement('div');
    summary.className = 'rounded-xl bg-[var(--admin-card)] p-5 sm:p-6';
    summary.innerHTML = `
      <div class="flex flex-col xl:flex-row xl:items-center gap-6 xl:gap-8">
        <div class="flex items-center gap-3.5 min-w-0 shrink-0">
          <img data-emoji alt="" hidden class="h-16 w-16 shrink-0 rounded-lg p-1.5 object-contain">
          <div data-globe class="flex h-12 w-12 shrink-0 items-center justify-center text-[var(--admin-muted)]">
            ${iconSvg('Globe', 'h-6 w-6')}
          </div>
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-2 flex-wrap"><h2 class="truncate text-lg sm:text-xl font-semibold tracking-tight text-[var(--admin-fg)]"></h2><span data-short class="text-xs text-[var(--admin-muted)] font-normal"></span></div>
            <div class="flex items-center gap-2"><span data-rarity></span><span data-id class="tabular-nums text-xs text-[var(--admin-muted)]"></span></div>
          </div>
        </div>
        <div data-metrics class="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1"></div>
      </div>`;
    const title = summary.querySelector('h2')!;
    const image = summary.querySelector('img')!;
    image.addEventListener('error', () => {
      image.hidden = true;
      summary.querySelector<HTMLElement>('[data-globe]')!.hidden = false;
    });
    if (this.nationId) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'p-0.5 text-[var(--admin-muted)] hover:text-[var(--admin-fg)] transition-colors';
      copy.innerHTML = iconSvg('Copy', 'h-3.5 w-3.5');
      copy.title = 'Copy Catalog ID';
      copy.setAttribute('aria-label', 'Copy Catalog ID');
      copy.addEventListener('click', () => {
        void navigator.clipboard
          .writeText(this.nationId!)
          .then(() => {
            copy.innerHTML = iconSvg('Check', 'h-3.5 w-3.5 text-emerald-400');
          })
          .catch(() => {});
      });
      summary.querySelector('[data-id]')!.after(copy);
    }
    const tabs = document.createElement('div');
    tabs.className = 'flex w-full items-center gap-1 rounded-full bg-[var(--admin-card)] p-1 sm:w-fit';
    const form = document.createElement('form');
    form.className = 'space-y-4';
    const panels = new Map<string, HTMLElement>();
    const visualTitles = [
      ['ImageIcon', 'Card Background & Icon'],
      ['Upload', 'Artwork Assets'],
    ] as const;
    for (const tab of ['identity', 'ability', 'visuals'] as const) {
      const panel = document.createElement('div');
      panel.className = 'grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch';
      for (let i = 0; i < 2; i++) {
        const card = document.createElement('div');
        card.className = 'rounded-lg p-6 pt-0 space-y-4';
        if (tab === 'visuals') {
          const [icon, text] = visualTitles[i];
          const heading = document.createElement('div');
          heading.className = 'flex min-h-9 items-center justify-between gap-2';
          heading.innerHTML = `<h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--admin-fg)]">${iconSvg(icon, 'h-4 w-4 text-[var(--admin-muted)]')}<span></span></h3>`;
          heading.querySelector('span')!.textContent = text;
          if (i === 0 && this.nationId)
            heading.append(
              this.button('Save Params', () => void this.updateCard(), 'text-[var(--admin-fg)] text-[11px]'),
            );
          card.append(heading);
        }
        panel.append(card);
      }
      panel.hidden = tab !== 'identity';
      panels.set(tab, panel);
      const control = this.button(tabNames[tab], () => {
        for (const [key, section] of panels) section.hidden = key !== tab;
        for (const item of tabs.querySelectorAll('button')) this.styleTab(item, item === control);
      });
      control.dataset.tab = tab;
      control.insertAdjacentHTML('afterbegin', iconSvg(tabIcons[tab], 'h-3.5 w-3.5 shrink-0'));
      this.styleTab(control, tab === 'identity');
      tabs.append(control);
      form.append(panel);
    }
    for (const field of fields) {
      const label = document.createElement('label');
      label.className = 'block space-y-1.5 text-xs font-medium text-[var(--admin-fg)]';
      const caption = document.createElement('span');
      caption.className = 'flex items-center gap-1.5';
      if (field.icon) caption.innerHTML = field.icon;
      caption.append(field.label);
      if ((field.required && field.type !== 'number') || field.key === 'catch_names')
        caption.insertAdjacentHTML('beforeend', '<span class="text-red-400">*</span>');
      label.append(caption);
      let control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
      if (field.type === 'select') {
        control = document.createElement('select');
        for (const rarity of bot.rarityClasses) control.add(new Option(formatRarity(rarity), rarity));
      } else if (field.type === 'textarea') {
        control = document.createElement('textarea');
        control.rows = 4;
      } else {
        control = document.createElement('input');
        control.type = field.type || 'text';
        if (field.type === 'number') {
          control.min = field.key === 'weight' ? '0.01' : '0';
          control.step = field.key === 'weight' ? 'any' : '1';
        }
      }
      control.name = field.key;
      control.value = defaults[field.key];
      control.className =
        fieldClass +
        (field.type === 'textarea' ? ' resize-none py-3' : ' h-9') +
        (field.type === 'number' ? ' tabular-nums' : '');
      control.required = !!field.required && !(field.key === 'emoji_id' && this.nationId);
      if (!(control instanceof HTMLSelectElement)) {
        control.placeholder = field.placeholder ?? '';
        if (field.max) control.maxLength = field.max;
      }
      if (field.key === 'capacity_description') {
        const count = document.createElement('span');
        count.dataset.count = '';
        count.className = 'ml-auto text-[11px] font-normal text-[var(--admin-muted)] tabular-nums';
        caption.append(count);
      }
      control.addEventListener('input', () => {
        if (field.key === 'name')
          title.textContent = control.value || (this.nationId ? 'Unnamed Nation' : 'New Nation');
        this.sync();
      });
      label.append(control);
      if (field.key === 'catch_names' || field.key === 'translations') {
        const pills = document.createElement('span');
        pills.dataset.pills = field.key;
        pills.className = 'flex flex-wrap gap-1.5 pt-1';
        label.append(pills);
      }
      const card = panels.get(field.tab)!.children[field.side];
      if (field.half) {
        let row = card.lastElementChild;
        if (!row?.matches('[data-pair]') || row.childElementCount === 2) {
          row = document.createElement('div');
          row.setAttribute('data-pair', '');
          row.className = field.side ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2';
          card.append(row);
        }
        row.append(label);
      } else card.append(label);
      this.controls.set(field.key, control);
    }
    const artwork = panels.get('visuals')!.children[1];
    for (const kind of ['spawn', 'window'] as const) {
      const box = document.createElement('div');
      box.className = 'space-y-2';
      const spawn = kind === 'spawn';
      box.innerHTML = `
        <p class="text-xs font-medium text-[var(--admin-fg)]">${spawn ? 'Spawn Artwork (Wild)' : 'Collection Artwork (Window)'}</p>
        <div class="flex items-center gap-2">
          <label class="relative flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--admin-elevated)] px-3 text-xs font-medium text-[var(--admin-fg)] hover:bg-[var(--admin-elevated)]/80 transition-colors">
            <input type="file" accept="image/png,image/jpeg,image/webp" class="sr-only">
            ${iconSvg('Upload', 'h-3.5 w-3.5 shrink-0 text-[var(--admin-muted)]')}
            <span data-art="${kind}" class="truncate"></span>
          </label>
        </div>`;
      const input = box.querySelector('input')!;
      input.addEventListener('change', () => void this.readArt(kind, input));
      if (this.nationId) {
        const upload = this.button(
          'Upload',
          () => void this.upload(kind),
          'bg-[var(--admin-accent)] text-[var(--admin-accent-fg)]',
          'Upload',
        );
        upload.dataset.upload = kind;
        box.lastElementChild!.append(upload);
      }
      artwork.append(box);
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.save();
    });
    wrapper.append(header, this.feedback, summary, tabs, form);
    this.append(wrapper);
    this.sync();
    if (this.nationId) {
      form.inert = true;
      this.message('Loading nation…', 'info');
      void fetchNationDetail(this.nationId)
        .then((data) => {
          if (generation !== this.generation) return;
          if (!data) {
            this.message('Could not load this nation.');
            return;
          }
          this.original = this.toFields(data);
          this.fill(this.original);
          title.textContent = data.name || 'Unnamed Nation';
          form.inert = false;
          this.message('');
          this.sync();
        })
        .catch(() => this.message('Could not load this nation.'));
    }
  }

  disconnectedCallback() {
    ++this.generation;
  }

  private styleTab(button: HTMLButtonElement, active: boolean) {
    button.setAttribute('aria-pressed', String(active));
    button.className =
      'flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 py-2 sm:flex-none sm:px-4 text-[11px] sm:text-xs font-medium transition-colors ' +
      (active
        ? 'bg-[var(--admin-accent)] text-[var(--admin-accent-fg)]'
        : 'text-[var(--admin-muted)] hover:text-[var(--admin-fg)]');
  }

  private button(text: string, action: () => void, extra = '', icon?: Parameters<typeof iconSvg>[0]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = buttonClass + (/(?:^| )bg-/.test(extra) ? ' ' : ' bg-[var(--admin-elevated)] ') + extra;
    if (icon) button.innerHTML = iconSvg(icon, 'h-3.5 w-3.5');
    button.append(text);
    button.addEventListener('click', action);
    return button;
  }

  private toFields(data: NationDetailData) {
    const result = { ...defaults };
    for (const key of Object.keys(result) as Field[]) {
      const value = data[key] ?? (key === 'weight' ? data.rarity : undefined);
      if (value !== undefined && value !== null) result[key] = Array.isArray(value) ? value.join(', ') : String(value);
    }
    return result;
  }

  private values() {
    const values = { ...defaults };
    for (const [key, control] of this.controls) values[key] = control.value;
    return values;
  }

  private fill(values: typeof defaults) {
    for (const [key, control] of this.controls) control.value = values[key];
  }

  private message(value: string, tone: 'info' | 'success' | 'error' = 'error') {
    this.feedback.hidden = !value;
    this.feedback.className =
      'flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-xs font-medium ' +
      {
        info: 'bg-[var(--admin-card)] text-[var(--admin-muted)]',
        success: 'bg-emerald-500/15 text-emerald-400',
        error: 'bg-red-500/15 text-red-400',
      }[tone];
    const text = document.createElement('span');
    text.textContent = value;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'p-1 hover:opacity-75';
    close.setAttribute('aria-label', 'Dismiss');
    close.innerHTML = iconSvg('X', 'h-3.5 w-3.5');
    close.addEventListener('click', () => this.message(''));
    this.feedback.replaceChildren(text, close);
  }

  private submit() {
    const form = this.querySelector('form')!;
    // A browser cannot point at an invalid field on a hidden tab, so open its tab first.
    const invalid = fields.find(({ key }) => !this.controls.get(key)!.checkValidity());
    if (invalid) this.querySelector<HTMLElement>(`[data-tab="${invalid.tab}"]`)!.click();
    form.requestSubmit();
  }

  private sync() {
    const values = this.values();
    const summary = this.querySelector('[data-metrics]')!;
    const metrics = [
      'ATK: ' + (Number(values.attack) || 0),
      'HP: ' + (Number(values.health) || 0),
      'Weight: ' + (Number(values.weight) || 10),
      'Caught: ' + Number(values.global_caught).toLocaleString(),
      'Price: ' + Number(values.price).toLocaleString() + ' Foils',
      'Sell: ' + Number(values.sell_price).toLocaleString() + ' Foils',
      'Regime: ' + (values.regime || 'Standard'),
      'Economy: ' + (values.economy || 'Default'),
    ];
    summary.replaceChildren(
      ...metrics.map((text) => {
        const metric = document.createElement('span');
        metric.className =
          'rounded-lg bg-[var(--admin-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--admin-fg)] text-center truncate';
        metric.textContent = text;
        return metric;
      }),
    );
    this.querySelector('h2')!.textContent = values.name || (this.nationId ? 'Unnamed Nation' : 'New Nation');
    this.querySelector('[data-short]')!.textContent = values.short_name ? '(' + values.short_name + ')' : '';
    this.querySelector('[data-id]')!.textContent = '#' + (this.nationId ?? 'AUTO');
    const rarity = this.querySelector<HTMLElement>('[data-rarity]')!;
    rarity.className =
      'rounded px-2.5 py-0.5 text-xs font-medium capitalize ' + (rarityBadgeClass[values.class as RarityClass] ?? '');
    rarity.textContent = values.class;
    const image = this.querySelector<HTMLImageElement>('[data-emoji]')!;
    const emoji = values.emoji_id.trim();
    const url = /^\d{17,20}$/.test(emoji) ? 'https://cdn.discordapp.com/emojis/' + emoji + '.png' : '';
    if (image.getAttribute('src') !== (url || null)) {
      if (url) image.src = url;
      else image.removeAttribute('src');
      image.hidden = !url;
      this.querySelector<HTMLElement>('[data-globe]')!.hidden = !!url;
    }
    this.querySelector('[data-count]')!.textContent = values.capacity_description.length + '/600';
    for (const key of ['catch_names', 'translations'] as const) {
      const list = names(values[key]);
      const host = this.querySelector<HTMLElement>(`[data-pills="${key}"]`)!;
      host.hidden = !list.length;
      host.replaceChildren(
        ...list.map((name) => {
          const pill = document.createElement('span');
          pill.className =
            'rounded bg-[var(--admin-elevated)] px-2 py-0.5 text-[11px] font-normal ' +
            (key === 'catch_names' ? 'text-[var(--admin-fg)]' : 'text-[var(--admin-muted)]');
          pill.textContent = name;
          return pill;
        }),
      );
    }
    for (const kind of ['spawn', 'window'] as const) {
      const chosen = this.art.get(kind);
      this.querySelector(`[data-art="${kind}"]`)!.textContent = chosen
        ? 'Selected: ' + chosen.name
        : `Choose ${kind === 'spawn' ? 'Spawn' : 'Collection'} PNG/JPG/WebP`;
      const upload = this.querySelector<HTMLElement>(`[data-upload="${kind}"]`);
      if (upload) upload.hidden = !chosen;
    }
    const dirty = JSON.stringify(values) !== JSON.stringify(this.original) || this.art.size > 0;
    this.unsaved.update({
      show: dirty || this.saving,
      isSaving: this.saving,
      message: this.nationId ? undefined : 'Ready to create this nation?',
      onReset: () => {
        this.fill(this.original);
        this.art.clear();
        this.querySelectorAll('input[type=file]').forEach((input) => {
          (input as HTMLInputElement).value = '';
        });
        this.sync();
      },
      onSave: () => this.submit(),
    });
  }

  private async readArt(kind: ArtKind, input: HTMLInputElement) {
    const version = (this.artVersions.get(kind) ?? 0) + 1;
    this.artVersions.set(kind, version);
    const file = input.files?.[0];
    this.art.delete(kind);
    if (!file) {
      this.sync();
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.message('Artwork file must be under 10 MB.');
      this.sync();
      return;
    }
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (!this.isConnected || this.artVersions.get(kind) !== version) return;
      this.art.set(kind, { data, name: file.name.replace(/\.[^.]+$/, '') });
      this.sync();
    } catch {
      this.message('Could not read artwork.');
    }
  }

  private async save() {
    if (this.saving) return;
    const values = this.values();
    if (!values.name.trim()) {
      this.message('Nation name is required (1-80 characters).');
      return;
    }
    const catchNames = names(values.catch_names);
    if (this.nationId && !catchNames.length) {
      this.message('At least one catch name is required.');
      return;
    }
    const number = (key: Field) => Math.max(0, Math.floor(Number(values[key]) || 0));
    const parsedNames = catchNames.length ? catchNames : [values.name.trim().toLowerCase()];
    const payload = {
      name: values.name.trim(),
      short_name: values.short_name.trim() || undefined,
      class: values.class,
      emoji_id: values.emoji_id.trim() || undefined,
      credits: values.credits.trim() || undefined,
      attack: number('attack'),
      health: number('health'),
      weight: Math.max(0.01, Number(values.weight) || 10),
      rarity: Math.max(0.01, Number(values.weight) || 10),
      global_caught: number('global_caught'),
      price: number('price'),
      sell_price: number('sell_price'),
      capacity_name: values.capacity_name.trim() || undefined,
      capacity_description: values.capacity_description.trim() || undefined,
      catch_names: parsedNames,
      catching_names: parsedNames,
      translations: names(values.translations),
      regime: values.regime.trim() || undefined,
      economy: values.economy.trim() || undefined,
      wild_card: values.wild_card.trim() || undefined,
      collection_card: values.collection_card.trim() || undefined,
    };
    const generation = this.generation;
    const form = this.querySelector('form')!;
    form.inert = true;
    this.saving = true;
    this.sync();
    try {
      const creating = !this.nationId;
      let id = this.nationId;
      if (id) {
        const result = await updateNation(id, { ...payload, short_name: payload.short_name ?? null });
        if (!result.ok) throw new Error(result.error || 'Could not save nation.');
      } else {
        const result = await createNation({ ...payload, emoji_id: payload.emoji_id ?? '' });
        if (!result.ok) throw new Error(result.error || 'Could not save nation.');
        id = result.value?.id;
        if (!id && this.art.size) {
          this.message('Nation created, but its ID was not returned. Return to the catalog to upload artwork.');
          this.onBack();
          return;
        }
      }
      if (!this.nationId && id && this.art.size) {
        this.nationId = id;
      }
      if (creating && this.art.size && !id)
        throw new Error('Nation created, but its ID was not returned. Open it to upload artwork.');
      if (creating && id) {
        for (const [kind, art] of this.art) {
          const uploaded = await uploadNationArt(id, kind, art.data, art.name);
          if (!uploaded.ok) throw new Error('Nation created, but artwork upload failed. Open the nation to retry.');
        }
      }
      if (generation !== this.generation) return;
      if (creating) {
        this.onBack();
        return;
      }
      this.original = values;
      this.message('Nation details successfully updated.', 'success');
    } catch (error) {
      if (generation === this.generation)
        this.message(error instanceof Error ? error.message : 'Could not save nation.');
    } finally {
      this.saving = false;
      if (generation === this.generation) {
        form.inert = false;
        this.sync();
      }
    }
  }

  private async updateCard() {
    if (!this.nationId || this.saving) return;
    this.saving = true;
    this.sync();
    try {
      const values = this.values();
      const result = await updateNationCard(this.nationId, {
        regime: values.regime.trim() || undefined,
        economy: values.economy.trim() || undefined,
      });
      this.message(
        result.ok ? 'Card background and economy icon updated.' : result.error || 'Failed to update card parameters.',
        result.ok ? 'success' : 'error',
      );
      if (result.ok) this.original = { ...this.original, regime: values.regime, economy: values.economy };
    } catch {
      this.message('Failed to update card parameters.');
    } finally {
      this.saving = false;
      if (this.isConnected) this.sync();
    }
  }

  private async upload(kind: ArtKind) {
    const art = this.art.get(kind);
    if (!this.nationId || !art || this.saving) {
      this.message('Choose artwork first.');
      return;
    }
    this.saving = true;
    this.sync();
    try {
      const result = await uploadNationArt(this.nationId, kind, art.data, art.name);
      if (!result.ok) throw new Error(result.error || 'Artwork upload failed.');
      this.controls.get(kind === 'spawn' ? 'wild_card' : 'collection_card')!.value = result.value?.file || art.name;
      this.art.delete(kind);
      this.message('Artwork uploaded successfully.', 'success');
    } catch (error) {
      this.message(error instanceof Error ? error.message : 'Artwork upload failed.');
    } finally {
      this.saving = false;
      if (this.isConnected) this.sync();
    }
  }

  private deleteDialog() {
    if (!this.nationId) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'max-w-md rounded-2xl border-0 bg-[var(--admin-card)] p-6 space-y-4 text-[var(--admin-fg)]';
    const heading = document.createElement('h3');
    heading.id = 'delete-nation-title';
    heading.textContent = 'Delete Nation?';
    heading.className = 'text-base font-semibold';
    dialog.setAttribute('aria-labelledby', heading.id);
    const description = document.createElement('p');
    description.className = 'text-xs text-[var(--admin-muted)] leading-relaxed';
    const target = document.createElement('span');
    target.className = 'font-semibold text-[var(--admin-fg)]';
    target.textContent = this.values().name || this.nationId;
    description.append(
      'Are you sure you want to delete ',
      target,
      '? This will remove the collectible from the global catalog.',
    );
    const label = document.createElement('label');
    label.className = 'flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--admin-elevated)] p-3 text-xs';
    const cascade = document.createElement('input');
    cascade.type = 'checkbox';
    cascade.className = 'h-4 w-4 shrink-0';
    cascade.checked = true;
    label.append(cascade, 'Cascade delete (removes all player catches and recounts owner inventories)');
    const actions = document.createElement('div');
    actions.className = 'flex items-center justify-end gap-2 pt-2';
    const cancel = this.button('Cancel', () => dialog.close(), 'bg-transparent');
    const remove = this.button(
      'Delete Collectible',
      async () => {
        if (this.saving || !this.nationId) return;
        this.saving = true;
        this.sync();
        cancel.disabled = remove.disabled = true;
        try {
          const result = await deleteNation(this.nationId, cascade.checked);
          if (!result.ok) throw new Error(result.error || 'Failed to delete nation.');
          dialog.close();
          this.onBack();
        } catch (error) {
          this.message(error instanceof Error ? error.message : 'Failed to delete nation.');
          dialog.close();
        } finally {
          this.saving = false;
          if (this.isConnected) this.sync();
        }
      },
      'bg-red-500 text-white hover:bg-red-600',
    );
    dialog.addEventListener('cancel', (event) => {
      if (this.saving) event.preventDefault();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    actions.append(cancel, remove);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'p-1 text-[var(--admin-muted)] hover:text-[var(--admin-fg)]';
    close.setAttribute('aria-label', 'Close');
    close.innerHTML = iconSvg('X', 'h-4 w-4');
    close.addEventListener('click', () => dialog.close());
    const top = document.createElement('div');
    top.className = 'flex items-center justify-between';
    top.append(heading, close);
    dialog.append(top, description, label, actions);
    this.append(dialog);
    dialog.showModal();
  }
}

customElements.define('pnd-nation-edit', NationEdit);
