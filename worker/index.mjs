const json = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function submitContact(request, env) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'origin' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'content-type' }, 415);
  if (Number(request.headers.get('Content-Length')) > 12000) return json({ error: 'size' }, 413);
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'json' }, 400);
  const decoder = new TextDecoder();
  let length = 0;
  let input = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 12000) {
      await reader.cancel();
      return json({ error: 'size' }, 413);
    }
    input += decoder.decode(value, { stream: true });
  }
  let fields;
  try { fields = JSON.parse(input + decoder.decode()); } catch { return json({ error: 'json' }, 400); }
  if (!fields || typeof fields !== 'object') return json({ error: 'validation' }, 400);
  if (fields.website) return json({ error: 'validation' }, 400);

  const limits = { name: 100, company: 160, contact: 160, direction: 100, message: 1800 };
  const values = {};
  for (const [key, limit] of Object.entries(limits)) {
    const raw = fields[key] ?? '';
    if (typeof raw !== 'string' || raw.length > limit) return json({ error: 'validation' }, 400);
    values[key] = raw.trim();
  }
  if (!values.name || !values.contact || !values.message || fields.consent !== 'on') {
    return json({ error: 'validation' }, 400);
  }
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId } = env;
  if (!/^\d+:[\w-]+$/.test(token || '') || !/^-?\d+$/.test(chatId || '')) {
    return json({ error: 'unconfigured' }, 503);
  }

  const text = [
    'Новая заявка с сайта ИЦ ГИПРОМЕЗ',
    'Имя: ' + values.name,
    'Компания: ' + (values.company || 'не указана'),
    'Контакт: ' + values.contact,
    'Направление: ' + (values.direction || 'не выбрано'),
    '',
    values.message
  ].join('\n');
  try {
    const response = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(8000)
    });
    if (response.ok && (await response.json()).ok) return json({ ok: true }, 200);
  } catch {
    return json({ error: 'delivery' }, 502);
  }
  return json({ error: 'delivery' }, 502);
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/contact') return submitContact(request, env);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const asset = ASSETS[pathname === '/' ? '/index.html' : pathname];
    if (!asset) return new Response('Not found', { status: 404 });
    const [type, data] = asset;
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(data), c => c.charCodeAt(0)), {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }
};
