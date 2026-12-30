import './ThemeSettings';
import './RemoteExtrasSettings';
import './CurrencySettings';
import '@/components/layout/InstallApp';
import { iconSvg, type shapes } from '@/components/icon-svg';
import { admin } from '@/lib/admin-classes';
import {
  applyAnimationPrefsToDocument,
  applyLowSpecAnimationPrefs,
  defaultAnimationPrefs,
  loadAnimationPrefs,
  motionSettingGroups,
  saveAnimationPrefs,
  type AnimationPrefs,
} from '@/lib/animation-prefs';

const template = document.createElement('template');
template.innerHTML = `
<div class="w-full space-y-4 sm:space-y-6">
  ${section('theme', 'Theme &amp; appearance', 'Palette')}
  ${section('motion', 'Motion &amp; effects', 'Sparkles')}
  <div class="flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
    <div class="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--admin-card)] w-fit">
      ${action('low', 'Low spec mode', 'Gauge')}
      ${action('reset', 'Restore defaults', 'RotateCcw')}
    </div>
  </div>
  <pnd-install-app></pnd-install-app>
  <div data-owner hidden class="space-y-4 sm:space-y-6">
  ${section('currencies', 'Currencies', 'Coins')}
  ${section('extras', 'Remote extras', 'Download')}
  </div>
</div>`;

function section(id: string, title: string, iconName: keyof typeof shapes) {
  return `<div class="rounded-lg ${admin.card} overflow-hidden">
    <button type="button" data-toggle="${id}" aria-expanded="true" aria-controls="panel-settings-${id}" class="flex items-center gap-2 w-full p-5 text-left cursor-pointer select-none group">
      ${iconSvg(iconName, 'h-4 w-4 shrink-0 ' + admin.muted)}
      <h3 class="text-sm font-medium transition-colors group-hover:text-[var(--admin-fg)] ${admin.muted}">${title}</h3>
      ${iconSvg('ChevronRight', 'h-4 w-4 shrink-0 transition-transform duration-200 rotate-90 text-[var(--admin-fg)]')}
    </button>
    <div id="panel-settings-${id}" class="overflow-hidden"><div data-form="${id}" class="p-6 px-5 pb-5 pt-0${id === 'motion' ? ' space-y-6' : ''}"></div></div>
  </div>`;
}

function action(id: string, label: string, iconName: keyof typeof shapes) {
  return `<button type="button" data-action="${id}" class="h-7 sm:h-8 px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shrink-0 ${admin.muted} ${admin.hoverRow}">${iconSvg(iconName, 'h-3.5 w-3.5 shrink-0')}<span>${label}</span></button>`;
}

export class PanelSettings extends HTMLElement {
  isOwner = false;
  private prefs = loadAnimationPrefs();
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private switches = new Map<keyof AnimationPrefs, HTMLButtonElement>();

  connectedCallback() {
    this.style.display = 'contents';
    this.replaceChildren(template.content.cloneNode(true));
    for (const button of this.querySelectorAll<HTMLButtonElement>('[data-toggle]')) {
      const panel = button.nextElementSibling as HTMLElement;
      button.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
        button.setAttribute('aria-expanded', String(!panel.hidden));
        const chevron = button.lastElementChild!;
        chevron.classList.toggle('rotate-90', !panel.hidden);
        chevron.classList.toggle(admin.fg, !panel.hidden);
        chevron.classList.toggle(admin.muted, panel.hidden);
      });
    }
    const motion = this.querySelector('[data-form="motion"]')!;
    motion.append(
      this.setting('masterEnabled', 'Enable motion', 'Master switch. Turn off to disable every effect below.'),
    );
    for (const group of motionSettingGroups) {
      const box = document.createElement('div');
      box.className = 'space-y-4';
      const title = document.createElement('p');
      title.className = 'text-xs font-medium uppercase tracking-wide ' + admin.muted;
      title.textContent = group.title;
      const controls = document.createElement('div');
      controls.className = 'space-y-4';
      for (const setting of group.settings)
        controls.append(this.setting(setting.key, setting.label, setting.description));
      box.append(title, controls);
      motion.append(box);
    }
    const warning = document.createElement('div');
    warning.dataset.reduced = '';
    warning.className = 'flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs ' + admin.elevated + ' ' + admin.muted;
    warning.innerHTML =
      iconSvg('Monitor', 'mt-0.5 h-3.5 w-3.5 shrink-0 ' + admin.muted) +
      `<p>System <strong class="${admin.fg}">Reduce motion</strong> is on. These toggles have no effect.</p>`;
    motion.append(warning);
    this.querySelector('[data-action="low"]')!.addEventListener('click', () =>
      this.save(applyLowSpecAnimationPrefs(this.prefs)),
    );
    this.querySelector('[data-action="reset"]')!.addEventListener('click', () => this.save(defaultAnimationPrefs));
    this.reduced.addEventListener('change', this.update);
    this.update();
    this.querySelector('[data-form="theme"]')!.append(document.createElement('pnd-theme-settings'));
    this.querySelector<HTMLElement>('[data-owner]')!.hidden = !this.isOwner;
    if (this.isOwner) {
      this.querySelector('[data-form="currencies"]')!.append(document.createElement('pnd-currency-settings'));
      this.querySelector('[data-form="extras"]')!.append(document.createElement('pnd-remote-extras'));
    }
  }

  disconnectedCallback() {
    this.reduced.removeEventListener('change', this.update);
    this.switches.clear();
  }

  private setting(key: keyof AnimationPrefs, text: string, description: string) {
    const row = document.createElement('div');
    row.className = 'flex items-start justify-between gap-4';
    const info = document.createElement('div');
    info.className = 'min-w-0';
    const label = document.createElement('label');
    label.className = 'block text-sm font-medium ' + admin.fg;
    label.textContent = text;
    label.htmlFor = 'motion-' + (key === 'masterEnabled' ? 'master' : key);
    const detail = document.createElement('p');
    detail.className = 'mt-1 text-xs ' + admin.muted;
    detail.textContent = description;
    const button = document.createElement('button');
    button.id = label.htmlFor;
    button.type = 'button';
    button.setAttribute('role', 'switch');
    button.append(document.createElement('span'));
    button.addEventListener('click', () => this.save({ ...this.prefs, [key]: !this.prefs[key] }));
    info.append(label, detail);
    row.append(info, button);
    this.switches.set(key, button);
    return row;
  }

  private save(prefs: AnimationPrefs) {
    this.prefs = prefs;
    saveAnimationPrefs(prefs);
    applyAnimationPrefsToDocument(prefs);
    this.update();
  }

  private readonly update = () => {
    for (const [key, button] of this.switches) {
      const checked = this.prefs[key];
      button.disabled = this.reduced.matches || (key !== 'masterEnabled' && !this.prefs.masterEnabled);
      button.setAttribute('aria-checked', String(checked));
      button.className =
        'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ' +
        (checked ? 'bg-[var(--admin-accent)]' : 'bg-[var(--admin-elevated)]') +
        (button.disabled ? ' cursor-not-allowed opacity-50' : '');
      button.firstElementChild!.className =
        'absolute top-0.5 left-0.5 h-5 w-5 rounded-full transition-transform ' +
        (checked ? 'translate-x-5 bg-[var(--admin-accent-fg)]' : 'translate-x-0 bg-[var(--admin-fg)] opacity-50');
    }
    const low = this.querySelector<HTMLButtonElement>('[data-action="low"]')!;
    low.disabled = this.reduced.matches || !this.prefs.masterEnabled;
    low.classList.toggle('opacity-50', low.disabled);
    low.classList.toggle('cursor-not-allowed', low.disabled);
    this.querySelector<HTMLElement>('[data-reduced]')!.hidden = !this.reduced.matches;
  };
}

customElements.define('pnd-panel-settings', PanelSettings);
