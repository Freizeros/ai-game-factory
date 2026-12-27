import { callAI } from '../lib/ai-router.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

async function testProvider(name) {
  try {
    const res = await callAI({
      role: 'builder',
      forceProvider: name,
      expectJson: true,
      maxTokens: 1024,
      temperature: 0,
      system: 'Return strictly valid JSON only, no extra text.',
      prompt: 'Respond with JSON: {"status":"ok","provider_reply":"ready"}'
    });
    return { name, ok: true, model: res.model, reply: res.json?.status || 'ok' };
  } catch (err) {
    const isAuth = Boolean(err.authErrors?.length);
    const shortErr = err.details?.[0] || err.message.split('\n')[0];
    return { name, ok: false, isAuth, error: shortErr };
  }
}

async function main() {
  console.log('=== DI Žaidimų Fabriko sveikatos patikra ===');

  const providers = ['gemini', 'groq', 'openrouter'];
  const results = [];

  for (const p of providers) {
    results.push(await testProvider(p));
  }

  let crossCheckLine = 'Kryžminė rotacija: NEPAVYKO';
  try {
    const builder = await callAI({
      role: 'builder',
      expectJson: true,
      maxTokens: 1024,
      system: 'Return strictly valid JSON only.',
      prompt: 'Return JSON {"role":"builder"}'
    });
    const reviewer = await callAI({
      role: 'reviewer',
      excludeProviders: [builder.provider],
      expectJson: true,
      maxTokens: 1024,
      system: 'Return strictly valid JSON only.',
      prompt: 'Return JSON {"role":"reviewer"}'
    });
    crossCheckLine = `Kryžminė pora: ${builder.provider} (${builder.model}) ↔ ${reviewer.provider} (${reviewer.model})`;
  } catch (err) {
    const shortErr = err.details?.[0] || err.message.split('\n')[0];
    crossCheckLine = `Kryžminė rotacija: įspėjimas (${shortErr.slice(0, 120)})`;
  }

  const lines = results.map((r) => {
    if (r.ok) return `✅ ${r.name}: veikia (${r.model})`;
    if (r.isAuth) return `🔑 ${r.name}: raktas neteisingas arba trūksta (401/403)`;
    return `⚠️ ${r.name}: ${r.error.slice(0, 110)}`;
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
    console.error('Telegram pranešimo nepavyko išsiųsti.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
