import { callAI } from '../lib/ai-router.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

async function testProvider(name) {
  try {
    const res = await callAI({
      role: 'builder',
      forceProvider: name,
      expectJson: true,
      maxTokens: 120,
      temperature: 0,
      system: 'Return strictly valid JSON.',
      prompt: 'Respond with JSON: {"status":"ok","provider_reply":"ready"}'
    });
    return { name, ok: true, model: res.model, reply: res.json?.status || 'ok' };
  } catch (err) {
    const isAuth = Boolean(err.authErrors?.length);
    return { name, ok: false, isAuth, error: err.message.split('\n')[0] };
  }
}

async function main() {
  console.log('=== DI Žaidimų Fabriko sveikatos patikra ===');

  const providers = ['gemini', 'groq', 'openrouter'];
  const results = [];

  for (const p of providers) {
    results.push(await testProvider(p));
  }

  // Patikriname, ar Kūrėjas ir Recenzentas automatiškai parenka skirtingus tiekėjus
  let crossCheckLine = 'Kryžminė rotacija: NEPAVYKO';
  try {
    const builder = await callAI({
      role: 'builder',
      expectJson: true,
      maxTokens: 80,
      prompt: 'Return JSON {"role":"builder"}'
    });
    const reviewer = await callAI({
      role: 'reviewer',
      excludeProviders: [builder.provider],
      expectJson: true,
      maxTokens: 80,
      prompt: 'Return JSON {"role":"reviewer"}'
    });
    crossCheckLine = `Kryžminė pora: ${builder.provider} (${builder.model}) ↔ ${reviewer.provider} (${reviewer.model})`;
  } catch (err) {
    crossCheckLine = `Kryžminė rotacija: įspėjimas (${err.message.split('\n')[0]})`;
  }

  const lines = results.map((r) => {
    if (r.ok) return `✅ ${r.name}: veikia (${r.model})`;
    if (r.isAuth) return `🔑 ${r.name}: raktas neteisingas arba trūksta (401/403)`;
    return `⚠️ ${r.name}: laikinai nepasiekiamas (${r.error.slice(0, 80)})`;
  });

  const report = [
    '🏭 AI Game Factory — 3 etapo patikra',
    '',
    ...lines,
    '',
    `🔁 ${crossCheckLine}`
  ].join('\n');

  console.log('\n' + report + '\n');

  const tg = await sendTelegram(report);
  console.log('Telegram būsena:', tg);

  const workingCount = results.filter((r) => r.ok).length;
  if (workingCount < 2) {
    console.error('Reikia bent 2 veikiančių DI tiekėjų kryžminei patikrai.');
    process.exit(1);
  }
  if (!tg.ok) {
    console.error('Telegram pranešimo nepavyko išsiųsti — patikrinkite TELEGRAM_BOT_TOKEN ir TELEGRAM_CHAT_ID.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
