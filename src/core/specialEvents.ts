export type Schedule = {
  enabled: boolean;
  rarity: number;
  start_date: number | null;
  end_date: number | null;
};

export type EventRules = {
  collection?: string;
  variant?: string;
  renderer?: string;
  nation?: string;
  hidden: boolean;
  tradeable: boolean;
};
type Event = Partial<Schedule & EventRules> & { name?: string; card?: string; emoji?: string; catch_phrase?: string };
const validKey = (key: string) => /^[a-z0-9_-]{1,40}$/i.test(key);
const points = (value: number) => Math.round(value * 10000);
const validDate = (value: unknown) =>
  value == null || (typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= 8640000000000000);

export function scheduleError(event: Event) {
  const { rarity = 0, enabled = false, start_date: start, end_date: end } = event;
  if (typeof enabled !== 'boolean') return 'Enabled must be true or false.';
  if (!Number.isFinite(rarity) || rarity < 0 || rarity > 1 || Math.abs(points(rarity) - rarity * 10000) > 1e-8)
    return 'Use a chance from 0 to 100% with up to two decimal places.';
  if (!validDate(start) || !validDate(end)) return 'Enter valid dates.';
  if (start != null && end != null && start >= end) return 'End must be after start.';
  return '';
}

export function eventStatus(event: Event, now = Date.now()) {
  if (!event || !event.enabled || scheduleError(event)) return 'Paused';
  if (!event.rarity) return 'Manual';
  if (event.end_date != null && now >= event.end_date) return 'Ended';
  if (event.start_date != null && now < event.start_date) return 'Scheduled';
  return 'Active';
}

// Clip other windows to the proposed period. Net changes at the same instant
// let one event hand its full share to the next without a transient overlap.
export function peakChance(candidate: Schedule & { nation?: string }, others: Event[]) {
  const targets = candidate.nation
    ? [candidate.nation]
    : [...new Set(['', ...others.map((item) => item?.nation || '')])];
  return Math.max(
    ...targets.map((target) =>
      peakForNation(
        candidate,
        others.filter((item) => !item?.nation || item.nation === target),
      ),
    ),
  );
}
function peakForNation(candidate: Schedule, others: Event[]) {
  const changes = new Map<number, number>();
  for (const event of others) {
    if (!event?.enabled || !event.rarity || scheduleError(event)) continue;
    const start = Math.max(candidate.start_date ?? -Infinity, event.start_date ?? -Infinity);
    const end = Math.min(candidate.end_date ?? Infinity, event.end_date ?? Infinity);
    if (start >= end) continue;
    changes.set(start, (changes.get(start) ?? 0) + points(event.rarity));
    changes.set(end, (changes.get(end) ?? 0) - points(event.rarity));
  }
  let total = candidate.enabled ? points(candidate.rarity) : 0;
  let peak = total;
  for (const time of [...changes.keys()].sort((a, b) => a - b)) {
    total += changes.get(time)!;
    peak = Math.max(peak, total);
  }
  return peak / 100;
}

export function prepareSpecial(catalog: Record<string, Event>, body: Record<string, unknown>, id?: string) {
  const previous = id && Object.hasOwn(catalog, id) ? catalog[id] : undefined;
  if (id && !previous) return { error: 'Special no longer exists.' };
  const key =
    id ??
    String(body.name ?? '')
      .trim()
      .toLowerCase();
  if (!validKey(key) || key in Object.prototype || key === 'null') return { error: 'Invalid special ID.' };
  const background = previous ? (previous.card ?? id) : (body.card ?? body.name);
  if (typeof background !== 'string' || !validKey(background.trim().replace(/\.png$/i, '')))
    return { error: 'Invalid special background name.' };
  const draft = {
    hidden: false,
    tradeable: true,
    enabled: false,
    rarity: 0,
    start_date: null,
    end_date: null,
    ...previous,
    ...body,
  };
  if (body.chance !== undefined && body.rarity === undefined) draft.rarity = body.chance as number;
  const error = scheduleError(draft);
  if (error) return { error };
  const { collection = '', variant = '', renderer = 'classic', nation = '' } = draft;
  if (
    [collection, variant, nation, renderer].some((v) => typeof v !== 'string' || v.length > 48) ||
    !['classic', 'gilt', 'polar'].includes(renderer) ||
    (nation && !validKey(nation))
  )
    return { error: 'Invalid collection, variant, nation or renderer.' };
  const { enabled, rarity, start_date, end_date } = draft;
  const schedule = { enabled, rarity, start_date, end_date };
  const others = Object.entries(catalog)
    .filter(([k]) => k !== id)
    .map(([, event]) => event);
  if (enabled && peakChance({ ...schedule, nation }, others) > 100)
    return { error: 'Overlapping specials exceed 100%.' };
  for (const [field, limit] of Object.entries({ display_name: 80, emoji: 64, catch_phrase: 200, credits: 120 })) {
    const value = body[field];
    if (value !== undefined && (typeof value !== 'string' || value.length > limit))
      return { error: 'Invalid ' + field };
  }
  const { hidden, tradeable } = draft;
  if (typeof hidden !== 'boolean' || typeof tradeable !== 'boolean')
    return { error: 'Invalid special visibility or transfer rule.' };
  return { ...schedule, hidden, tradeable, collection, variant, renderer, nation };
}

export function rollSpecial(
  catalog: Record<string, Event>,
  forced = '',
  now = Date.now(),
  random = Math.random,
  nation = '',
) {
  let ticket = Math.floor(random() * 10000);
  for (const [id, event] of Object.entries(catalog)) {
    if (!event || !validKey(id)) continue;
    const card = String(event.card || id).replace(/\.png$/i, '');
    if (!validKey(card)) continue;
    if (forced) {
      if (id !== forced) continue;
    } else {
      if ((event.nation && event.nation !== nation) || eventStatus(event, now) !== 'Active') continue;
      ticket -= points(event.rarity!);
      if (ticket >= 0) continue;
    }
    const announcement = [event.emoji, event.collection, event.name || id, event.variant, event.catch_phrase]
      .filter(Boolean)
      .join(' · ')
      .replaceAll('@', '@\u200b');
    return { id, card, announcement: event.hidden ? '' : announcement };
  }
  return { id: '', card: '', announcement: '' };
}
