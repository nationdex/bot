import { eventStatus, peakChance, scheduleError, type Schedule } from '../../../../src/core/specialEvents';
import { revealPanelItems } from '@/lib/panel-animations';
import { CardsToolbar } from './CardsToolbar';
import { PanelConfirm } from '@/components/feedback/PanelConfirm';
import {
  createRegimeCard,
  saveSpecialCard,
  deleteCardBackground,
  fetchCardCatalog,
  getCardImageUrl,
  replaceCardBackground,
  setCache,
  type RegimeCardItem,
  type SpecialCardItem,
} from '@/lib/api';
import type { CardCategoryId } from '@/lib/bot';

type Card = RegimeCardItem | SpecialCardItem;
const action =
  'flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full bg-[var(--admin-elevated)] hover:opacity-85 text-xs font-medium text-[var(--admin-fg)] transition-opacity';
const template = document.createElement('template');
template.innerHTML = `
<div class="w-full space-y-4 sm:space-y-6"><div data-content class="space-y-4 p-5">
  <div data-failure hidden role="alert" class="text-sm text-red-400"><span></span> <button type="button" class="underline">Retry</button></div>
  <div data-grid class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4"></div>
  <div data-empty class="py-12 text-center space-y-1.5" hidden><p class="text-sm font-medium text-[var(--admin-fg)]"></p><p class="text-xs text-[var(--admin-muted)]"></p></div>
</div></div>`;

const tileTemplate = document.createElement('template');
tileTemplate.innerHTML = `
<div tabindex="0" class="relative h-80 cursor-pointer overflow-hidden bg-cover bg-center transition-all duration-500 ease-in-out border-0 select-none shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent)]">
  <div class="absolute inset-0 bg-[var(--admin-elevated)]/60">
    <div data-loading class="absolute inset-0 flex items-center justify-center bg-black/20"><svg class="h-5 w-5 animate-spin text-white/60" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg></div>
    <div data-fallback hidden class="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center bg-black/20"><svg class="h-8 w-8 text-white/40" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path></svg><span class="text-[11px] text-white/60 break-all"></span></div>
    <img class="h-full w-full object-cover transition-transform duration-500 opacity-0">
  </div>
  <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none"></div>
  <div class="absolute top-0 inset-x-0 p-4 flex items-center justify-between z-10"><p data-category class="text-xs font-light uppercase tracking-widest text-white/80"></p></div>
  <div class="absolute bottom-0 inset-x-0 p-5 text-white z-10 flex flex-col justify-end">
    <h3 class="mt-1 text-2xl font-semibold tracking-tight text-white truncate"></h3>
    <p data-description class="mt-1 text-xs text-white/70 line-clamp-2"></p>
    <div class="mt-3.5 flex items-center justify-between pt-2.5 border-t border-white/15">
      <div data-actions class="flex items-center gap-1.5">
        <button type="button" data-replace title="Replace background image" class="inline-flex items-center gap-1 rounded text-xs bg-black/40 hover:bg-white/20 backdrop-blur-md px-2.5 py-1.5 text-white/80 hover:text-white transition-colors cursor-pointer"><svg class="h-3.5 w-3.5" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg> Replace</button>
        <button type="button" data-delete title="Delete background" class="inline-flex items-center gap-1 rounded text-xs bg-black/40 hover:bg-rose-500/20 backdrop-blur-md p-1.5 text-rose-300 hover:text-rose-200 transition-colors cursor-pointer"><svg class="h-3.5 w-3.5" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><path d="M3 6h18"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg> Delete</button>
      </div>
    </div>
  </div>
</div>`;

const previewTemplate = document.createElement('template');
previewTemplate.innerHTML = `
<dialog aria-labelledby="card-preview-title" class="max-w-sm max-h-[88vh] rounded-3xl border-0 bg-[var(--admin-card)] text-[var(--admin-fg)] p-5">
  <div class="flex items-center justify-between pb-1"><div><h3 id="card-preview-title" class="text-base font-semibold"></h3><p data-id class="text-xs text-[var(--admin-muted)]"></p></div><button data-close type="button" aria-label="Close preview" class="rounded-full p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-elevated)]"><svg class="h-4 w-4" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></div>
  <div class="flex items-center justify-center py-2"><img class="aspect-[3/4] max-h-[46vh] w-auto object-contain"></div>
  <div class="space-y-3 pt-1"><div class="w-full space-y-1 rounded-2xl bg-[var(--admin-elevated)]/60 p-3 text-xs">
    <div class="flex items-center justify-between py-0.5"><span class="text-[var(--admin-muted)]">Card Type</span><span data-type class="font-medium capitalize"></span></div>
    <div data-assigned class="flex items-center justify-between py-0.5"><span class="text-[var(--admin-muted)]">Assigned Nations</span><span class="font-medium text-emerald-400"></span></div>
    <div data-description class="pt-0.5 text-[var(--admin-muted)] line-clamp-2"></div>
  </div><div class="flex w-full items-center gap-2">
    <a data-open target="_blank" rel="noreferrer" class="${action}"><svg class="h-3.5 w-3.5" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"></path><path d="M10 14 21 3"></path><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path></svg> Open</a>
    <button data-replace type="button" class="${action}"><svg class="h-3.5 w-3.5" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg> Replace</button>
    <a data-download class="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full bg-[var(--admin-accent)] hover:opacity-90 text-xs font-medium text-[var(--admin-accent-fg)] transition-opacity"><svg class="h-3.5 w-3.5" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m7 10 5 5 5-5"></path></svg> Download</a>
  </div></div>
</dialog>`;

const replaceTemplate = document.createElement('template');
replaceTemplate.innerHTML = `
<dialog aria-labelledby="card-replace-title" class="max-w-md max-h-[90vh] overflow-y-auto rounded-xl border-0 bg-[var(--admin-card)] text-[var(--admin-fg)] p-6 space-y-4">
  <div class="pb-1"><h3 id="card-replace-title" class="flex items-center gap-2 text-base font-semibold"><svg class="h-4 w-4" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg>Replace Card Background</h3><p data-target class="text-xs text-[var(--admin-muted)]"></p></div>
  <form class="space-y-4">
    <div class="space-y-1.5">
      <label for="replacement-card-file" class="text-xs font-medium">New PNG Image (1428 x 2000 px, max 10MB)</label>
      <input id="replacement-card-file" type="file" accept=".png,image/png" class="sr-only">
      <button data-choose type="button" class="w-full rounded-2xl mt-3 bg-[var(--admin-elevated)]/60 hover:bg-[var(--admin-elevated)] p-3 text-center cursor-pointer transition-colors">
        <span data-placeholder class="flex flex-col items-center gap-2 py-3"><svg class="h-5 w-5 text-[var(--admin-muted)]" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"></path><path d="m17 8-5-5-5 5"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path></svg><span class="text-xs text-[var(--admin-muted)]">Click to choose replacement PNG</span><span class="text-[10px] text-[var(--admin-muted)]/70">Exactly 1428 x 2000 px, up to 10MB</span></span>
        <span data-preview class="flex flex-col items-center gap-2" hidden><img alt="Preview" class="h-28 object-contain"><span class="text-xs text-[var(--admin-muted)]"></span></span>
      </button>
    </div>
    <p data-error role="alert" class="text-xs text-red-400 bg-red-500/10 rounded-xl p-2.5" hidden></p>
    <div class="flex items-center justify-end gap-2">
      <button data-cancel type="button" class="h-8 px-3 rounded-md text-xs text-[var(--admin-muted)] hover:text-[var(--admin-fg)]">Cancel</button>
      <button type="submit" class="h-8 px-3 rounded-lg text-xs bg-[var(--admin-accent)] text-[var(--admin-accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50">Replace Background</button>
    </div>
  </form>
</dialog>`;

const fieldClass =
  'h-9 w-full rounded-lg border-0 bg-[var(--admin-elevated)] px-3 text-xs text-[var(--admin-fg)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent)]';
const createTemplate = document.createElement('template');
createTemplate.innerHTML = `
<dialog aria-labelledby="card-create-title" class="max-w-md max-h-[90vh] overflow-y-auto rounded-xl border-0 bg-[var(--admin-card)] text-[var(--admin-fg)] p-6 space-y-4">
  <div class="pb-1"><h3 id="card-create-title" class="text-base font-semibold"></h3><p data-hint class="text-xs text-[var(--admin-muted)]"></p></div>
  <form class="space-y-3" novalidate>
    <div class="space-y-1.5"><label for="new-card-name" class="text-xs font-medium">Name (letters, numbers, - and _, up to 40)</label><input id="new-card-name" name="name" required maxlength="40" autocomplete="off" class="${fieldClass}"></div>
    <div data-special class="space-y-3">
      <div class="space-y-1.5"><label for="new-card-display" class="text-xs font-medium">Display name (optional)</label><input id="new-card-display" name="display_name" maxlength="80" autocomplete="off" class="${fieldClass}"></div>
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-1.5"><label for="new-card-emoji" class="text-xs font-medium">Emoji (optional)</label><input id="new-card-emoji" name="emoji" maxlength="64" autocomplete="off" class="${fieldClass}"></div>
        <div class="space-y-1.5"><label for="new-card-rarity" class="text-xs font-medium">Catch chance (%)</label><input id="new-card-rarity" name="rarity" type="number" min="0" max="100" step="0.01" value="0" class="${fieldClass}"></div>
      </div>
      <fieldset class="space-y-2 rounded-xl bg-[var(--admin-elevated)]/40 p-3 text-xs">
        <label class="flex items-center gap-2"><input type="checkbox" name="enabled"> Enable automatic catches</label>
        <p data-zone></p>
        <label class="block">Starts (blank for immediately)<input type="datetime-local" step="any" name="start_date" class="${fieldClass}"></label>
        <label class="block">Ends (blank for indefinitely)<input type="datetime-local" step="any" name="end_date" class="${fieldClass}"></label>
        <output data-forecast class="block text-[var(--admin-accent)]"></output>
        <label class="flex items-center gap-2"><input type="checkbox" name="tradeable" checked> Allow gifts and new auction listings</label>
        <label class="flex items-center gap-2"><input type="checkbox" name="hidden"> Hide event announcement and emoji</label>
        <p class="text-[var(--admin-muted)]">Hidden events still award their artwork. Rules also apply to previous catches.</p>
      </fieldset>
      <details class="space-y-2 text-xs"><summary class="cursor-pointer">Collection, variant and rendering</summary>
      <label class="block">Collection<input name="collection" maxlength="48" class="${fieldClass}"></label>
      <label class="block">Variant<input name="variant" maxlength="48" class="${fieldClass}"></label>
      <label class="block">Eligible nation ID (blank for all)<input name="nation" maxlength="40" class="${fieldClass}"></label>
      <label class="block">Card lettering<select name="renderer" class="${fieldClass}"><option value="classic">Classic · white</option><option value="gilt">Gilt · gold</option><option value="polar">Polar · ice blue</option></select></label></details>
      <div class="space-y-1.5"><label for="new-card-phrase" class="text-xs font-medium">Catch phrase (optional)</label><input id="new-card-phrase" name="catch_phrase" maxlength="200" autocomplete="off" class="${fieldClass}"></div>
      <div class="space-y-1.5"><label for="new-card-credits" class="text-xs font-medium">Credits (optional)</label><input id="new-card-credits" name="credits" maxlength="120" autocomplete="off" class="${fieldClass}"></div>
      <div class="space-y-1.5"><label for="new-card-background" class="text-xs font-medium">Background</label><select id="new-card-background" name="card" class="${fieldClass}"><option value="">Upload a new image</option></select></div>
    </div>
    <div data-upload class="space-y-1.5">
      <label for="new-card-file" class="text-xs font-medium">PNG image (1428 x 2000 px, max 10MB)</label>
      <input id="new-card-file" type="file" accept=".png,image/png" class="sr-only">
      <button data-choose type="button" class="w-full rounded-2xl bg-[var(--admin-elevated)]/60 hover:bg-[var(--admin-elevated)] p-3 text-center text-xs text-[var(--admin-muted)] cursor-pointer transition-colors"><span data-label>Choose a PNG</span></button>
    </div>
    <p data-error role="alert" class="text-xs text-red-400 bg-red-500/10 rounded-xl p-2.5" hidden></p>
    <div class="flex items-center justify-end gap-2">
      <button data-cancel type="button" class="h-8 px-3 rounded-md text-xs text-[var(--admin-muted)] hover:text-[var(--admin-fg)]">Cancel</button>
      <button type="submit" class="h-8 px-3 rounded-lg text-xs bg-[var(--admin-accent)] text-[var(--admin-accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50">Create</button>
    </div>
  </form>
</dialog>`;

function clone<T extends HTMLElement>(template: HTMLTemplateElement): T {
  return template.content.firstElementChild!.cloneNode(true) as T;
}

// Checks a chosen file is a PNG of exactly 1428 x 2000 up to 10MB and returns it as a data URL.
async function readCardPng(file: File): Promise<string> {
  if (!/\.png$/i.test(file.name) || file.size > 10 * 1024 * 1024) throw new Error('Choose a PNG up to 10MB.');
  const bitmap = await createImageBitmap(file);
  const valid = bitmap.width === 1428 && bitmap.height === 2000;
  bitmap.close();
  if (!valid) throw new Error('The PNG must be exactly 1428 x 2000 pixels.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export class CardsPage extends HTMLElement {
  searchQuery = '';
  private category: CardCategoryId = 'regimes';
  private regimes: RegimeCardItem[] = [];
  private specials: SpecialCardItem[] = [];
  private loading = true;
  private version = Date.now();
  private generation = 0;
  private fileGeneration = 0;
  private replacing = false;
  private replacement?: string;
  private hovered?: HTMLElement;
  private toolbar = new CardsToolbar();
  private confirm = new PanelConfirm();

  private status(item: SpecialCardItem) {
    return [
      item.collection,
      item.variant,
      eventStatus(item),
      Number((item.rarity * 100).toFixed(2)) + '%',
      item.hidden && 'Hidden',
      item.tradeable === false && 'Bound',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  private timer?: number;
  connectedCallback() {
    this.timer = window.setInterval(() => {
      for (const label of this.querySelectorAll<HTMLElement>('[data-event-id]')) {
        const item = this.specials.find((event) => event.id === label.dataset.eventId);
        if (item) label.textContent = this.status(item);
      }
    }, 15000);
    ++this.generation;
    this.style.display = 'contents';
    this.replaceChildren(template.content.cloneNode(true), this.confirm);
    this.querySelector('[data-content]')!.prepend(this.toolbar);
    this.querySelector('[data-failure] button')!.addEventListener('click', () => void this.reload());
    void this.reload();
  }

  private async reload(saved = false) {
    const generation = ++this.generation;
    const failure = this.querySelector<HTMLElement>('[data-failure]')!;
    failure.hidden = true;
    this.loading = true;
    this.renderGrid();
    const catalog = await fetchCardCatalog();
    if (generation !== this.generation) return;
    this.loading = false;
    if (catalog) {
      this.regimes = catalog.regimes;
      this.specials = catalog.specials;
      setCache('cards_regimes', this.regimes);
    } else {
      failure.hidden = false;
      failure.querySelector('span')!.textContent = saved
        ? 'Card saved. Could not refresh the list.'
        : 'Could not load cards.';
    }
    this.renderGrid();
  }

  disconnectedCallback() {
    window.clearInterval(this.timer);
    ++this.generation;
    ++this.fileGeneration;
    this.querySelectorAll('dialog').forEach((dialog) => dialog.close());
  }

  private imageUrl(card: Card) {
    const url = getCardImageUrl(card.url || ('file' in card ? card.file : (card as SpecialCardItem).card) || card.id);
    return url + (url.includes('?') ? '&' : '?') + 'v=' + this.version;
  }

  private renderGrid() {
    this.toolbar.state = {
      category: this.category,
      query: this.searchQuery,
      selectCategory: (category) => {
        this.category = category;
        this.renderGrid();
      },
      search: (query) => {
        this.searchQuery = query;
        this.renderGrid();
      },
      add: () => this.openCreate(),
    };
    this.toolbar.querySelector<HTMLButtonElement>('[data-add]')!.disabled = this.loading;
    const grid = this.querySelector('[data-grid]')!;
    const empty = this.querySelector<HTMLElement>('[data-empty]')!;
    this.hovered = undefined;
    if (this.loading) {
      grid.replaceChildren(
        ...Array.from({ length: 8 }, () => {
          const tile = document.createElement('div');
          tile.className =
            'relative h-80 overflow-hidden rounded-xl bg-[var(--admin-card)] border-0 shadow-lg p-5 flex flex-col justify-between animate-pulse';
          tile.innerHTML =
            '<div class="h-3 w-28 rounded bg-[var(--admin-elevated)]"></div><div class="space-y-3"><div class="h-6 w-40 rounded-md bg-[var(--admin-elevated)]"></div><div class="h-3.5 w-24 rounded bg-[var(--admin-elevated)]/60"></div></div>';
          return tile;
        }),
      );
      empty.hidden = true;
      return;
    }
    const query = this.searchQuery.toLowerCase();
    const cards = this.category === 'regimes' ? this.regimes : this.specials;
    const filtered = cards.filter((card) =>
      [
        card.name,
        card.id,
        (card as SpecialCardItem).variant,
        (card as SpecialCardItem).collection,
        (card as SpecialCardItem).description,
      ].some((value) => value?.toLowerCase().includes(query)),
    );
    grid.replaceChildren(...filtered.map((card) => this.tile(card, this.category)));
    revealPanelItems(grid.children, 'Y');
    empty.hidden = !!filtered.length || !this.querySelector<HTMLElement>('[data-failure]')!.hidden;
    empty.children[0].textContent = query
      ? `No cards found matching "${this.searchQuery}"`
      : this.category === 'specials'
        ? 'No special cards available'
        : 'No regime cards available';
    empty.children[1].textContent = query
      ? 'Try checking the spelling or search for another card.'
      : 'Cards will appear here once added to the bot.';
  }

  private tile(card: Card, category: CardCategoryId) {
    const tile = clone<HTMLElement>(tileTemplate);
    tile.setAttribute('aria-label', 'Preview ' + card.name);
    const image = tile.querySelector('img')!;
    image.alt = card.name;
    const spinner = tile.querySelector<HTMLElement>('[data-loading]')!;
    image.addEventListener('load', () => {
      spinner.hidden = true;
      image.classList.replace('opacity-0', 'opacity-100');
    });
    image.addEventListener('error', () => {
      spinner.hidden = true;
      image.hidden = true;
      const fallback = tile.querySelector<HTMLElement>('[data-fallback]')!;
      fallback.hidden = false;
      fallback.querySelector('span')!.textContent =
        ('file' in card ? card.file : (card as SpecialCardItem).card) || card.id + '.png';
    });
    image.src = this.imageUrl(card);
    const title = tile.querySelector('h3')!;
    title.title = title.textContent = card.name;
    const count = (card as RegimeCardItem).nationsCount ?? 0;
    tile.querySelector('[data-category]')!.textContent =
      category === 'regimes' ? `${count} ${count === 1 ? 'nation' : 'nations'} use this` : 'Special Card';
    const description = tile.querySelector<HTMLElement>('[data-description]')!;
    description.textContent = category === 'specials' ? ((card as SpecialCardItem).description ?? '') : '';
    description.hidden = !description.textContent;
    if (category === 'specials') {
      const item = card as SpecialCardItem;
      const edit = tile.querySelector<HTMLButtonElement>('[data-replace]')!;
      edit.title = edit.textContent = 'Edit event';
      tile.querySelector<HTMLElement>('[data-delete]')!.hidden = true;
      const status = tile.querySelector<HTMLElement>('[data-category]')!;
      status.dataset.eventId = item.id;
      status.textContent = this.status(item);
    }
    tile.querySelector('[data-replace]')!.addEventListener('click', (event) => {
      event.stopPropagation();
      if (category === 'specials') this.openCreate(card as SpecialCardItem);
      else this.openReplace(card as RegimeCardItem);
    });
    tile.querySelector('[data-delete]')!.addEventListener('click', (event) => {
      event.stopPropagation();
      this.openDelete(card as RegimeCardItem);
    });
    tile.addEventListener('click', () => this.openPreview(card, category));
    tile.addEventListener('keydown', (event) => {
      if (event.target === tile && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        this.openPreview(card, category);
      }
    });
    tile.addEventListener('mouseenter', () => this.highlight(tile));
    tile.addEventListener('mouseleave', () => {
      if (this.hovered === tile) this.highlight();
    });
    tile.addEventListener('focus', () => this.highlight(tile));
    tile.addEventListener('blur', () => {
      if (this.hovered === tile) this.highlight();
    });
    return tile;
  }

  private highlight(active?: HTMLElement) {
    this.hovered = active;
    for (const tile of this.querySelector('[data-grid]')!.children) {
      const selected = tile === active;
      const muted = !!active && !selected;
      tile.classList.toggle('scale-105', selected);
      tile.classList.toggle('z-10', selected);
      for (const className of ['scale-[0.97]', 'opacity-60', 'blur-[2px]']) tile.classList.toggle(className, muted);
    }
  }

  private show(dialog: HTMLDialogElement, busy = () => false) {
    dialog.addEventListener('cancel', (event) => {
      if (busy()) event.preventDefault();
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog && !busy()) dialog.close();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    this.append(dialog);
    dialog.showModal();
  }

  private openPreview(card: Card, category: CardCategoryId) {
    const dialog = clone<HTMLDialogElement>(previewTemplate);
    dialog.querySelector('h3')!.textContent = card.name;
    dialog.querySelector('[data-id]')!.textContent = 'ID: ' + card.id;
    dialog.querySelector('[data-type]')!.textContent = category;
    const assigned = dialog.querySelector<HTMLElement>('[data-assigned]')!;
    assigned.hidden = category !== 'regimes';
    assigned.lastElementChild!.textContent = ((card as RegimeCardItem).nationsCount ?? 0) + ' nations';
    dialog.querySelector('[data-description]')!.textContent =
      category === 'specials' ? ((card as SpecialCardItem).description ?? '') : '';
    const image = dialog.querySelector('img')!;
    image.alt = card.name;
    image.addEventListener('error', () => {
      image.hidden = true;
    });
    image.src = this.imageUrl(card);
    for (const link of dialog.querySelectorAll('a')) link.href = image.src;
    dialog.querySelector<HTMLAnchorElement>('[data-download]')!.download = card.id + '.png';
    dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close());
    const replace = dialog.querySelector<HTMLButtonElement>('[data-replace]')!;
    if (category === 'specials') {
      replace.title = replace.textContent = 'Edit event';
      const item = card as SpecialCardItem;
      dialog.querySelector('[data-type]')!.textContent = this.status(item);
      assigned.hidden = false;
      assigned.textContent =
        (item.start_date == null ? 'Open start' : new Date(item.start_date).toLocaleString()) +
        ' – ' +
        (item.end_date == null ? 'Open end' : new Date(item.end_date).toLocaleString());
    }
    replace.addEventListener('click', () => {
      dialog.close();
      if (category === 'specials') this.openCreate(card as SpecialCardItem);
      else this.openReplace(card as RegimeCardItem);
    });
    this.show(dialog);
  }

  private openReplace(card: RegimeCardItem) {
    const view = this.generation;
    const dialog = clone<HTMLDialogElement>(replaceTemplate);
    this.replacement = undefined;
    dialog.querySelector('[data-target]')!.textContent = `Overwrites ${card.name} (${card.id}.png)`;
    const input = dialog.querySelector('input')!;
    const submit = dialog.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const cancel = dialog.querySelector<HTMLButtonElement>('[data-cancel]')!;
    const choose = dialog.querySelector<HTMLButtonElement>('[data-choose]')!;
    const preview = dialog.querySelector<HTMLElement>('[data-preview]')!;
    const placeholder = dialog.querySelector<HTMLElement>('[data-placeholder]')!;
    const error = dialog.querySelector<HTMLElement>('[data-error]')!;
    const update = (message = '') => {
      error.hidden = !message;
      error.textContent = message;
      submit.disabled = this.replacing || !this.replacement;
      choose.disabled = input.disabled = cancel.disabled = this.replacing;
      preview.hidden = !this.replacement;
      placeholder.hidden = !!this.replacement;
    };
    update();
    choose.addEventListener('click', () => input.click());
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      ++this.fileGeneration;
      this.replacement = undefined;
    });
    input.addEventListener('change', async () => {
      const generation = ++this.fileGeneration;
      const file = input.files?.[0];
      this.replacement = undefined;
      update();
      if (!file) return;
      try {
        const data = await readCardPng(file);
        if (generation !== this.fileGeneration || !dialog.open) return;
        this.replacement = data;
        preview.querySelector('img')!.src = data;
        preview.querySelector('span')!.textContent = file.name;
        update();
      } catch (failure) {
        if (generation === this.fileGeneration && dialog.open)
          update(failure instanceof Error ? failure.message : 'Could not read the PNG.');
      }
    });
    dialog.querySelector('form')!.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!this.replacement || this.replacing) return;
      this.replacing = true;
      update();
      try {
        const result = await replaceCardBackground(card.id, this.replacement.split(',')[1]);
        if (!result.ok) throw new Error(result.error || 'Replacement failed');
        if (view !== this.generation) return;
        this.version = Date.now();
        dialog.close();
        this.renderGrid();
      } catch (failure) {
        if (dialog.open) error.textContent = failure instanceof Error ? failure.message : 'Replacement failed';
      } finally {
        this.replacing = false;
        if (dialog.open) update(error.textContent ?? '');
      }
    });
    this.show(dialog, () => this.replacing);
  }

  private openCreate(existing?: SpecialCardItem) {
    const view = this.generation;
    const special = this.category === 'specials';
    const dialog = clone<HTMLDialogElement>(createTemplate);
    dialog.querySelector('h3')!.textContent = existing
      ? 'Edit event'
      : special
        ? 'Add Special Card'
        : 'Add Regime Card';
    dialog.querySelector('[data-hint]')!.textContent = existing
      ? 'The ID and artwork stay attached to existing catches.'
      : special
        ? 'Reuse an existing background or upload a new one.'
        : 'Creates a new card background for nations to use.';
    dialog.querySelector<HTMLElement>('[data-special]')!.hidden = !special;
    const form = dialog.querySelector('form')!;
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
    const choose = dialog.querySelector<HTMLButtonElement>('[data-choose]')!;
    const label = dialog.querySelector<HTMLElement>('[data-label]')!;
    const upload = dialog.querySelector<HTMLElement>('[data-upload]')!;
    const select = dialog.querySelector<HTMLSelectElement>('[name=card]')!;
    const submit = dialog.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const cancel = dialog.querySelector<HTMLButtonElement>('[data-cancel]')!;
    const error = dialog.querySelector<HTMLElement>('[data-error]')!;
    for (const regime of this.regimes) select.append(new Option(`${regime.name} (${regime.id})`, regime.id));
    const control = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
    const dateValue = (key: string) => (control(key).value ? new Date(control(key).value).getTime() : null);
    const schedule = (): Schedule => ({
      enabled: control('enabled').checked,
      rarity: Number(control('rarity').value) / 100,
      start_date: dateValue('start_date'),
      end_date: dateValue('end_date'),
    });
    if (existing) {
      submit.textContent = 'Save event';
      control('name').value = existing.id;
      control('name').readOnly = true;
      control('display_name').value = existing.name;
      for (const key of ['emoji', 'credits', 'catch_phrase', 'collection', 'variant', 'nation'] as const)
        control(key).value = existing[key] ?? '';
      control('renderer').value = existing.renderer || 'classic';
      control('hidden').checked = existing.hidden;
      control('tradeable').checked = existing.tradeable !== false;
      control('enabled').checked = existing.enabled;
      control('rarity').value = String(Number((existing.rarity * 100).toFixed(2)));
      for (const key of ['start_date', 'end_date'] as const) {
        const time = existing[key];
        if (time != null)
          control(key).value = new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, -1);
      }
      select.replaceChildren(new Option(existing.card, existing.card));
      select.parentElement!.hidden = true;
    }
    if (special) {
      control('rarity').required = true;
      form.querySelector('[data-zone]')!.textContent =
        'Local time · ' + Intl.DateTimeFormat().resolvedOptions().timeZone;
      const others = this.specials.filter((item) => item.id !== existing?.id);
      const forecast = () => {
        const draft = schedule();
        const peak = peakChance({ ...draft, nation: control('nation').value.trim() }, others);
        const issue =
          scheduleError(draft) ||
          (draft.enabled && peak > 100
            ? 'Overlapping events exceed 100% by ' + Number((peak - 100).toFixed(2)) + '%.'
            : '');
        control('rarity').setCustomValidity(issue);
        form.querySelector('[data-forecast]')!.textContent =
          issue ||
          eventStatus(draft) +
            ' · At peak overlap, ' +
            Number(peak.toFixed(2)) +
            '% special and ' +
            Number((100 - peak).toFixed(2)) +
            '% ordinary.';
      };
      form.addEventListener('input', forecast);
      forecast();
    }
    let image: string | undefined;
    let creating = false;
    let reading = false;
    const sync = (message = '') => {
      error.hidden = !message;
      error.textContent = message;
      upload.hidden = special && !!select.value;
      submit.disabled = creating || (reading && !upload.hidden);
      for (const control of [choose, input, cancel, select]) control.disabled = creating;
      for (const control of form.querySelectorAll<HTMLInputElement>('input[name]')) control.disabled = creating;
    };
    sync();
    select.addEventListener('change', () => sync());
    choose.addEventListener('click', () => input.click());
    cancel.addEventListener('click', () => dialog.close());
    let fileGeneration = 0;
    dialog.addEventListener('close', () => {
      ++fileGeneration;
    });
    input.addEventListener('change', async () => {
      const generation = ++fileGeneration;
      const file = input.files?.[0];
      image = undefined;
      reading = !!file;
      label.textContent = file ? 'Reading PNG…' : 'Choose a PNG';
      sync();
      if (!file) return;
      try {
        const data = await readCardPng(file);
        if (generation !== fileGeneration || !dialog.open) return;
        reading = false;
        image = data;
        label.textContent = file.name;
        sync();
      } catch (failure) {
        if (generation !== fileGeneration || !dialog.open) return;
        reading = false;
        label.textContent = 'Choose a PNG';
        sync(failure instanceof Error ? failure.message : 'Could not read the PNG.');
      }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (creating || !form.reportValidity()) return;
      const field = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value.trim();
      const name = field('name');
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(name)) return sync('Use letters, numbers, - and _ for the name (up to 40).');
      const reuse = special && select.value;
      if (!reuse && !image) return sync('Choose a 1428 x 2000 PNG first.');
      const base64 = image?.split(',')[1];
      creating = true;
      sync();
      try {
        const result = special
          ? await saveSpecialCard(
              {
                name,
                display_name: field('display_name'),
                emoji: field('emoji'),
                hidden: control('hidden').checked,
                tradeable: control('tradeable').checked,
                collection: field('collection'),
                variant: field('variant'),
                nation: field('nation'),
                renderer: field('renderer'),
                ...schedule(),
                catch_phrase: field('catch_phrase'),
                credits: field('credits'),
                ...(existing ? {} : reuse ? { card: select.value } : { data: base64 }),
              },
              !!existing,
            )
          : await createRegimeCard(name, base64!);
        if (!result.ok) throw new Error(result.error || 'Creation failed');
        if (view !== this.generation) return;
        this.version = Date.now();
        this.searchQuery = '';
        dialog.close();
        void this.reload(true);
      } catch (failure) {
        creating = false;
        if (dialog.open) sync(failure instanceof Error ? failure.message : 'Creation failed');
      } finally {
        creating = false;
        if (dialog.open) sync(error.textContent ?? '');
      }
    });
    this.show(dialog, () => creating);
  }

  private openDelete(card: RegimeCardItem) {
    const view = this.generation;
    const state = {
      open: true,
      title: `Delete "${card.name}" background?`,
      description:
        'This will permanently delete this card background from the bot. Make sure no active nations rely on this background.',
      confirmText: 'Delete Background',
      onClose: () => this.confirm.update({ ...state, open: false }),
      onConfirm: async () => {
        this.confirm.update({ ...state, isLoading: true });
        try {
          const result = await deleteCardBackground(card.id);
          if (!result.ok) throw new Error(result.error || 'Could not delete the background.');
          const remaining = this.regimes.filter((item) => item.id !== card.id);
          setCache('cards_regimes', remaining);
          if (view !== this.generation) return;
          this.regimes = remaining;
          state.onClose();
          this.renderGrid();
        } catch (failure) {
          if (view === this.generation)
            this.confirm.update({
              ...state,
              description: failure instanceof Error ? failure.message : 'Could not delete the background.',
            });
        }
      },
    };
    this.confirm.update(state);
  }
}

customElements.define('pnd-cards-page', CardsPage);
