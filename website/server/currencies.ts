import { getMeta, setMeta } from './db';
import { json, readBoundedText } from './util';

export type Currency = { id: string; name: string; plural: string; symbol: string };
export type CurrencySettings = { currencies: Currency[]; symbolBeforeAmount: boolean };
const key = 'currencies';

export async function getCurrencySettings(): Promise<CurrencySettings> {
  const raw = await getMeta(key);
  return raw ? JSON.parse(raw) : { currencies: [], symbolBeforeAmount: true };
}

function normalize(value: unknown): CurrencySettings | null {
  if (!value || typeof value !== 'object') return null;
  const { currencies, symbolBeforeAmount } = value as Partial<CurrencySettings>;
  if (!Array.isArray(currencies) || currencies.length > 50 || typeof symbolBeforeAmount !== 'boolean') return null;
  const result: Currency[] = [];
  const ids = new Set<string>();
  for (const row of currencies) {
    if (!row || typeof row !== 'object') return null;
    const { id, name, plural, symbol } = row;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || ids.has(id)) return null;
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 64 ||
      typeof plural !== 'string' ||
      plural.length > 64 ||
      typeof symbol !== 'string' ||
      !symbol.trim() ||
      symbol.length > 32 ||
      !/^[\p{L}\p{N}\p{M}\p{S}\p{P}\u200d]+$/u.test(symbol.trim()) ||
      (/^\d+$/.test(symbol.trim()) && !/^\d{17,20}$/.test(symbol.trim()))
    )
      return null;
    ids.add(id);
    result.push({ id, name: name.trim(), plural: plural.trim(), symbol: symbol.trim() });
  }
  return { currencies: result, symbolBeforeAmount };
}

export async function handleCurrencies(req: Request): Promise<Response> {
  if (req.method === 'GET') return json(await getCurrencySettings(), 200, { 'Cache-Control': 'no-store' });
  if (req.method !== 'PUT') return json({ error: 'Method not allowed.' }, 405);
  const text = await readBoundedText(req, 32_768);
  if (text instanceof Response) return text;
  let settings: CurrencySettings | null;
  try {
    settings = normalize(JSON.parse(text));
  } catch {
    return json({ error: 'Invalid currency settings.' }, 400);
  }
  if (!settings)
    return json({ error: 'Check the currency names and symbols. Emoji IDs must contain 17–20 digits.' }, 400);
  await setMeta(key, JSON.stringify(settings));
  return json(settings, 200, { 'Cache-Control': 'no-store' });
}
