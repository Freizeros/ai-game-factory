export async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    console.warn('[Telegram] Praleista: trūksta TELEGRAM_BOT_TOKEN arba TELEGRAM_CHAT_ID.');
    return { ok: false, reason: 'missing_secrets' };
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: String(text).slice(0, 4000),
      disable_web_page_preview: true
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(`[Telegram] Klaida HTTP ${res.status}: ${body.slice(0, 200)}`);
    return { ok: false, status: res.status, authError: res.status === 401 || res.status === 403 };
  }

  return { ok: true };
}
