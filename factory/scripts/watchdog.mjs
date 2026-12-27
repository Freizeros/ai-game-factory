import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { ghRequest } from '../lib/github.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DIAGNOSIS_PATH = path.resolve(__dirname, '../watchdog-diagnosis.json');
const LAST_GOOD_TAG = 'last-good-live';
const MAX_DOCTOR_PER_24H = 3;

function runGit(args) {
  return execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim();
}

function setOutput(key, value) {
  const out = process.env.GITHUB_OUTPUT;
  if (out) {
    fs.appendFileSync(out, `${key}=${value}\n`, 'utf8');
  }
}

function getLiveUrl() {
  if (process.env.LIVE_GAME_URL?.trim()) {
    return process.env.LIVE_GAME_URL.trim();
  }
  const repo = process.env.GITHUB_REPOSITORY || 'Freizeros/ai-game-factory';
  const [owner, name] = repo.split('/');
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

async function checkLiveGame(url) {
  let browser;
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(String(err.message || err).slice(0, 300)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 300));
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith(url)) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 });
    const status = resp ? resp.status() : 0;
    if (status < 200 || status >= 400) {
      return {
        ok: false,
        kind: status === 404 || status >= 500 ? 'INFRA' : 'CODE',
        reason: `Gyvas puslapis grąžino HTTP ${status}`,
        details: [`URL: ${url}`, `HTTP ${status}`]
      };
    }

    await page.waitForTimeout(1000);
    await page.mouse.click(640, 360).catch(() => {});
    await page.waitForTimeout(500);

    const probe = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const textLen = (document.body?.innerText || '').trim().length;
      if (!canvas) {
        return { hasCanvas: false, colorBuckets: textLen > 10 ? 2 : 0, textLen };
      }
      const rect = canvas.getBoundingClientRect();
      let colorBuckets = 0;
      try {
        const tmp = document.createElement('canvas');
        tmp.width = 48;
        tmp.height = 48;
        const ctx = tmp.getContext('2d');
        if (ctx) {
          ctx.drawImage(canvas, 0, 0, 48, 48);
          const data = ctx.getImageData(0, 0, 48, 48).data;
          const set = new Set();
          for (let i = 0; i < data.length; i += 4) {
            set.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
          }
          colorBuckets = set.size;
        }
      } catch {
        colorBuckets = 2;
      }
      return {
        hasCanvas: true,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        colorBuckets,
        textLen
      };
    });

    const errors = [...pageErrors, ...consoleErrors, ...failedRequests];
    if (errors.length > 0) {
      return {
        ok: false,
        kind: 'CODE',
        reason: `Gyvo žaidimo konsolės/JS klaidos (${errors.length})`,
        details: errors.slice(0, 6)
      };
    }

    if (!probe.hasCanvas && probe.textLen < 5) {
      return {
        ok: false,
        kind: 'CODE',
        reason: 'Gyvame puslapyje nerastas nei <canvas>, nei matomas turinys.',
        details: [JSON.stringify(probe)]
      };
    }

    if (probe.hasCanvas && (probe.colorBuckets <= 1 || probe.width < 150 || probe.height < 150)) {
      return {
        ok: false,
        kind: 'CODE',
        reason: `Tuščias arba per mažas Canvas (${probe.width}x${probe.height}, spalvų: ${probe.colorBuckets})`,
        details: [JSON.stringify(probe)]
      };
    }

    return { ok: true, kind: 'OK', reason: 'Gyvas žaidimas veikia sklandžiai', details: [] };
  } catch (err) {
    return {
      ok: false,
      kind: 'INFRA',
      reason: `Nepavyko pasiekti gyvos nuorodos: ${String(err.message || err).slice(0, 200)}`,
      details: [String(err.message || err)]
    };
  } finally {
    if (browser) await browser.close();
  }
}

function updateLastGoodTag() {
  try {
    const headSha = runGit(['rev-parse', 'HEAD']);
    let tagSha = '';
    try {
      tagSha = runGit(['rev-parse', `refs/tags/${LAST_GOOD_TAG}`]);
    } catch {
      tagSha = '';
    }
    if (headSha !== tagSha) {
      runGit(['config', 'user.name', 'ai-game-factory[bot]']);
      runGit(['config', 'user.email', 'ai-game-factory[bot]@users.noreply.github.com']);
      runGit(['tag', '-f', LAST_GOOD_TAG, headSha]);
      runGit(['push', '-f', 'origin', `refs/tags/${LAST_GOOD_TAG}`]);
      console.log(`[Sargas] Atnaujinta saugi atstatymo žymė ${LAST_GOOD_TAG} -> ${headSha.slice(0, 7)}`);
    }
  } catch (err) {
    console.warn(`[Sargas] Nepavyko atnaujinti ${LAST_GOOD_TAG}: ${err.message}`);
  }
}

async function performAutoRollback(reason) {
  const headMsg = runGit(['log', '-1', '--pretty=%s']);
  if (headMsg.startsWith('chore(watchdog): auto-rollback')) {
    return { rolledBack: false, note: 'Paskutinis įrašas jau buvo automatinis rollback — kartojimas sustabdytas.' };
  }

  let tagSha = '';
  try {
    tagSha = runGit(['rev-parse', `refs/tags/${LAST_GOOD_TAG}`]);
  } catch {
    return { rolledBack: false, note: `Dar nėra išsaugotos ${LAST_GOOD_TAG} atstatymo žymės.` };
  }

  const headSha = runGit(['rev-parse', 'HEAD']);
  if (tagSha === headSha) {
    return { rolledBack: false, note: 'Dabartinė versija sutampa su last-good-live (tikėtina laikina GitHub Pages problema).' };
  }

  runGit(['config', 'user.name', 'ai-game-factory[bot]']);
  runGit(['config', 'user.email', 'ai-game-factory[bot]@users.noreply.github.com']);

  // Atstatome TIK game/ aplanką į paskutinę patikrintą veikiančią būseną
  runGit(['checkout', LAST_GOOD_TAG, '--', 'game']);
  const status = runGit(['status', '--porcelain', 'game']);
  if (!status) {
    return { rolledBack: false, note: 'game/ failai nesiskiria nuo paskutinės veikiančios versijos.' };
  }

  runGit(['add', '-A', 'game']);
  runGit(['commit', '-m', `chore(watchdog): auto-rollback game/ to ${tagSha.slice(0, 7)} (${reason.slice(0, 50)})`]);
  runGit(['push', 'origin', 'HEAD:main']);

  // Paleidžiame GitHub Pages atnaujinimą
  let deployTriggered = false;
  try {
    await ghRequest('/actions/workflows/deploy-pages.yml/dispatches', {
      method: 'POST',
      body: { ref: 'main' }
    });
    deployTriggered = true;
  } catch (err) {
    console.warn(`[Sargas] Nepavyko automatiškai paleisti deploy-pages.yml: ${err.message}`);
  }

  return {
    rolledBack: true,
    restoredTo: tagSha.slice(0, 7),
    deployTriggered,
    note: `Atstatyta į ${tagSha.slice(0, 7)} (Pages atnaujinimas: ${deployTriggered ? 'paleistas' : 'paleiskite rankiniu būdu'}).`
  };
}

async function inspectFailedWorkflow(runId, workflowName) {
  const jobsData = await ghRequest(`/actions/runs/${runId}/jobs`);
  const failedJobs = (jobsData?.jobs || []).filter((j) => j.conclusion === 'failure');
  let combinedLogs = '';

  for (const job of failedJobs.slice(0, 2)) {
    try {
      const logText = await ghRequest(`/actions/jobs/${job.id}/logs`);
      if (typeof logText === 'string') {
        combinedLogs += `\n--- JOB: ${job.name} ---\n${logText.slice(-12000)}`;
      }
    } catch (err) {
      combinedLogs += `\n--- JOB: ${job.name} (žurnalas nepasiekiamas: ${err.message}) ---\n`;
    }
  }

  const tail = combinedLogs.slice(-6000);
  const hasCodeError = /error TS\d+|vite build|RollupError|PageError|ConsoleError|SyntaxError|ReferenceError|TypeError|Cannot find module/i.test(tail);
  const hasAuthError = /HTTP 401|HTTP 403|401:|403:|auth klaida|invalid api key|Trūksta aplinkos kintamojo|Unauthorized|Bad credentials/i.test(tail);
  const hasTransientError = /HTTP 429|HTTP 503|429:|503:|rate limit|exceeded your current quota|timeout|ETIMEDOUT|ECONNRESET|Visi DI tiekėjai nepavyko/i.test(tail);

  if (hasAuthError && !hasCodeError) {
    return {
      category: 'AUTH',
      workflowName,
      summary: `Klaida darbe "${workflowName}": neteisingas arba trūkstamas API raktas / teisės (401/403). Kodu to taisyti negalima.`,
      excerpt: tail.slice(-1200)
    };
  }

  if (hasCodeError) {
    return {
      category: 'CODE',
      workflowName,
      summary: `Aptikta kodo / surinkimo klaida darbe "${workflowName}".`,
      excerpt: tail.slice(-2500)
    };
  }

  if (hasTransientError) {
    return {
      category: 'TRANSIENT',
      workflowName,
      summary: `Laikinas API limitas arba tinklo trikdis darbe "${workflowName}" (429/503/timeout).`,
      excerpt: tail.slice(-800)
    };
  }

  return {
    category: 'UNKNOWN',
    workflowName,
    summary: `Darbas "${workflowName}" baigėsi klaida (neklasifikuota kaip game/src kodo klaida).`,
    excerpt: tail.slice(-1200)
  };
}

async function countRecentDoctorAttempts() {
  const prs = await ghRequest('/pulls?state=all&sort=created&direction=desc&per_page=30');
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  if (!Array.isArray(prs)) return 0;

  return prs.filter((pr) => {
    const hasLabel = (pr.labels || []).some((l) => l.name === 'watchdog-doctor');
    const isDoctorBranch = String(pr.head?.ref || '').startsWith('watchdog/fix-');
    const createdMs = Date.parse(pr.created_at || '');
    return (hasLabel || isDoctorBranch) && Number.isFinite(createdMs) && createdMs >= cutoff;
  }).length;
}

async function sendWeeklySummary(liveRes, liveUrl) {
  const openTasks = (await ghRequest('/issues?state=open&labels=ai-task&per_page=50')).filter((i) => !i.pull_request);
  const closedTasks = (await ghRequest('/issues?state=closed&labels=ai-task&per_page=50')).filter((i) => !i.pull_request);
  const recentPrs = await ghRequest('/pulls?state=closed&sort=updated&direction=desc&per_page=30');

  const weekCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const mergedThisWeek = Array.isArray(recentPrs)
    ? recentPrs.filter((p) => p.merged_at && Date.parse(p.merged_at) >= weekCutoff).length
    : 0;
  const doctorCount = await countRecentDoctorAttempts();

  const text = [
    '🛡️ Sargo savaitinė santrauka — AI Game Factory',
    '',
    `🌐 Gyvas žaidimas: ${liveRes.ok ? '✅ Veikia' : `❌ ${liveRes.reason}`}`,
    `🔗 ${liveUrl}`,
    `📋 Užduotys (ai-task): atvirų ${openTasks.length} | užbaigtų ${closedTasks.length}`,
    `🔀 Sujungta PR per 7 d.: ${mergedThisWeek}`,
    `🩺 DI Gydytojo bandymai (24 val.): ${doctorCount}/${MAX_DOCTOR_PER_24H}`
  ].join('\n');

  await sendTelegram(text);
  console.log('[Sargas] Išsiųsta savaitinė Telegram santrauka.');
}

async function main() {
  const eventName = process.env.EVENT_NAME || 'workflow_dispatch';
  const mode = process.env.WATCHDOG_MODE || 'health_check';
  const failedRunId = Number(process.env.FAILED_RUN_ID || 0);
  const failedWorkflowName = process.env.FAILED_WORKFLOW_NAME || '';
  const liveUrl = getLiveUrl();

  console.log(`=== 6 etapas: Deterministinis Sargas (event=${eventName}, mode=${mode}) ===`);
  setOutput('wake_doctor', 'false');

  // 1. Jei Sargas pažadintas dėl nepavykusio workflow
  let workflowDiag = null;
  if (eventName === 'workflow_run' && failedRunId > 0) {
    console.log(`[Sargas] Analizuojamas nepavykęs darbas #${failedRunId} (${failedWorkflowName})...`);
    workflowDiag = await inspectFailedWorkflow(failedRunId, failedWorkflowName);
    console.log(`[Sargas] Klaidos klasifikacija: ${workflowDiag.category} — ${workflowDiag.summary}`);

    if (workflowDiag.category === 'AUTH') {
      await sendTelegram(
        `🔑 Sargas: reikia jūsų įsikišimo!\n${workflowDiag.summary}\nPatikrinkite GitHub Settings → Secrets and variables → Actions.`
      );
      return;
    }

    if (workflowDiag.category === 'TRANSIENT') {
      console.log('[Sargas] Laikina API/tinklo klaida — DI Gydytojas nežadinamas, Telegram nesiunčiama.');
      return;
    }

    if (workflowDiag.category === 'UNKNOWN') {
      await sendTelegram(
        `⚠️ Sargas: nepavyko darbas "${failedWorkflowName}".\nPriežastis neklasifikuota kaip automatiškai taisoma kodo klaida — peržiūrėkite GitHub Actions.`
      );
      return;
    }
  }

  // 2. Patikriname gyvą GitHub Pages žaidimo nuorodą per Playwright
  console.log(`[Sargas] Tikrinama gyva nuoroda: ${liveUrl}`);
  const liveRes = await checkLiveGame(liveUrl);
  console.log(`[Sargas] Gyvos nuorodos būsena: ${liveRes.ok ? 'OK' : liveRes.kind} — ${liveRes.reason}`);

  let rollbackInfo = null;
  if (liveRes.ok) {
    updateLastGoodTag();
  } else if (liveRes.kind === 'CODE') {
    console.log('[Sargas] Gyvas žaidimas sugedęs — vykdomas automatinis rollback...');
    rollbackInfo = await performAutoRollback(liveRes.reason);
    console.log(`[Sargas] Rollback rezultatas: ${rollbackInfo.note}`);
  } else {
    // Laikina tinklo / GitHub Pages pasiekiamumo problema
    await sendTelegram(
      `⚠️ Sargas: nepasiekiamas gyvas žaidimas (${liveUrl}).\nPriežastis: ${liveRes.reason}\nKodo keisti nereikia — patikrinkite GitHub Pages būseną.`
    );
    return;
  }

  // 3. Ar reikia žadinti DI Gydytoją?
  const needsCodeFix = (workflowDiag && workflowDiag.category === 'CODE') || (!liveRes.ok && liveRes.kind === 'CODE');

  if (needsCodeFix) {
    const recentAttempts = await countRecentDoctorAttempts();
    console.log(`[Sargas] Circuit breaker patikra: ${recentAttempts}/${MAX_DOCTOR_PER_24H} per 24 val.`);

    if (recentAttempts >= MAX_DOCTOR_PER_24H) {
      await sendTelegram(
        [
          `🛑 Sargo saugiklis (Circuit Breaker): pasiektas ${MAX_DOCTOR_PER_24H} DI Gydytojo bandymų limitas per 24 val.`,
          rollbackInfo ? `↩️ Auto-rollback: ${rollbackInfo.note}` : '',
          `❌ Paskutinė problema: ${workflowDiag?.summary || liveRes.reason}`,
          '👉 Reikia jūsų peržiūros GitHub Actions / Pull Requests skiltyje.'
        ]
          .filter(Boolean)
          .join('\n')
      );
      return;
    }

    const diagnosis = {
      wakeDoctor: true,
      createdAt: new Date().toISOString(),
      source: workflowDiag ? `workflow:${workflowDiag.workflowName}` : 'live-pages-check',
      summary: workflowDiag?.summary || liveRes.reason,
      rollbackInfo,
      details: workflowDiag ? [workflowDiag.excerpt] : liveRes.details
    };

    fs.writeFileSync(DIAGNOSIS_PATH, JSON.stringify(diagnosis, null, 2) + '\n', 'utf8');
    setOutput('wake_doctor', 'true');

    if (rollbackInfo?.rolledBack) {
      await sendTelegram(
        `↩️ Sargas aptiko gyvo žaidimo klaidą ir atliko auto-rollback (${rollbackInfo.note}).\n🩺 Pažadintas DI Gydytojas (${recentAttempts + 1}/${MAX_DOCTOR_PER_24H}) paruošti pataisymo PR.`
      );
    }
    console.log('[Sargas] Pažadinamas DI Gydytojas (wake_doctor=true).');
    return;
  }

  // 4. Savaitinė santrauka (sekmadienį 18:00 UTC arba paleidus rankiniu būdu weekly_summary režimu)
  const now = new Date();
  const isSundaySummarySlot = eventName === 'schedule' && now.getUTCDay() === 0 && now.getUTCHours() === 18;
  if (mode === 'weekly_summary' || isSundaySummarySlot) {
    await sendWeeklySummary(liveRes, liveUrl);
  } else {
    console.log('[Sargas] Viskas veikia tvarkingai — Telegram pranešimas nesiunčiamas.');
  }
}

main().catch(async (err) => {
  console.error(err);
  await sendTelegram(`❌ Techninė Sargo klaida:\n${String(err.message || err).slice(0, 350)}`);
  process.exit(1);
});
