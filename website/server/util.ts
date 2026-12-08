export const json = (data: unknown, status = 200, headers?: HeadersInit): Response =>
  Response.json(data, { status, headers });

export async function readJson(req: Request): Promise<Record<string, any>> {
  try {
    return (await req.json()) as Record<string, any>;
  } catch {
    return {};
  }
}

export const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.map(String) : undefined);

export function accepted(header: string | null): Set<string> {
  const ok = new Set<string>();
  for (const part of (header ?? '').split(',')) {
    const [name, ...params] = part.trim().toLowerCase().split(';');
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    if (name && !(q && Number(q.slice(2)) === 0)) ok.add(name);
  }
  return ok;
}

export async function readBoundedText(req: Request, maxBytes: number): Promise<string | Response> {
  const tooLarge = () => json({ ok: false, error: 'Request body is too large.' }, 413);
  if (Number(req.headers.get('content-length')) > maxBytes) return tooLarge();
  const reader = req.body?.getReader();
  if (!reader) return '';

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 5000);
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (timedOut) return json({ ok: false, error: 'Request body timed out.' }, 408);
      if (done) break;
      if (size + value.byteLength > maxBytes) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    return new TextDecoder().decode(bytes.subarray(0, size));
  } catch {
    return json(
      { ok: false, error: timedOut ? 'Request body timed out.' : 'Could not read request body.' },
      timedOut ? 408 : 400,
    );
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}

export async function readAuthJson(req: Request): Promise<Record<string, unknown> | Response> {
  const content = await readBoundedText(req, 16_384);
  if (content instanceof Response) return content;
  try {
    const body: unknown = JSON.parse(content);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Return the same error for malformed and non-object JSON.
  }
  return json({ ok: false, error: 'Expected a JSON object.' }, 400);
}
