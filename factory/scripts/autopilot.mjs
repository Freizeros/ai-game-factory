import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { callAI, clearSessionFailures } from '../lib/ai-router.mjs';
import {
  ghRequest,
  ensureLabel,
  listIssues,
  createIssue,
  setIssueLabels,
  createPullRequest,
  commentOnIssue
} from '../lib/github.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const FACTORY_DIR = path.resolve(__dirname, '..');
const GAME_DIR = path.join(REPO_ROOT, 'game');
const GAME_SRC_DIR = path.join(GAME_DIR, 'src');
const DIST_DIR = path.join(GAME_DIR, 'dist');
const ARTIFACTS_DIR = path.join(FACTORY_DIR, 'qa-artifacts');

const CHECK_ONLY = process.argv.includes('--check-only');
const EVENT_NAME = process.env.EVENT_NAME || 'workflow_dispatch';
const MARATHON_HOURS = Math.max(0, Math.min(48, Number(process.env.MARATHON_HOURS || 0)));
const MAX_CYCLES = Math.max(1, Math.min(8, Number(process.env.MAX_CYCLES || 2)));
const MAX_TOTAL_PRS = Math.max(2, Math.min(20, Number(process.env.MAX_TOTAL_PRS || 10)));
const ENABLE_POLISH_INPUT = String(process.env.ENABLE_POLISH || 'true').toLowerCase() === 'true';
const TARGET_VISION_INPUT = Math.max(7, Math.min(10, Number(process.env.TARGET_VISION_SCORE || 9)));

const MAX_ATTEMPTS_PER_CYCLE = 3;
const COOLDOWN_MS = 45000;
const RATE_LIMIT_WAIT_MS = 90000;
const MAX_RATE_LIMIT_WAITS = 2;
const MARATHON_LABEL = 'autopilot:marathon';

const POLISH_PILLARS = [
  'Gameplay Feel & Juice: tactile click/hit feedback, crisp combo momentum, satisfying visual progression as upgrades level up',
  'Mobile 9:16 & Desktop 16:9 HUD Clarity: spacious layout, sharp number formatting, zero text clipping or overlap, clear round timer and progress bar',
  'Audio & Player Controls: richer Web Audio API synth variety (upgrade/milestone/crit/round-end tones), visible Mute toggle button, and smooth Pause or Quick-Restart UX',
  'Round-End Excitement & Replayability: unmistakable upgrade affordability highlights, rewarding milestone banners, and strong Prestige / next-round motivation'
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm'
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setOutput(key, value) {
  const out = process.env.GITHUB_OUTPUT;
  if (out) {
    fs.appendFileSync(out, `${key}=${value}\n`, 'utf8');
  }
}

function getLiveUrl() {
  const repo = process.env.GITHUB_REPOSITORY || 'Freizeros/ai-game-factory';
  const [owner, name] = repo.split('/');
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

function runCmd(cmd, args, cwd = REPO_ROOT) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function syncToOriginMain() {
  runCmd('git', ['fetch', 'origin', 'main']);
  runCmd('git', ['checkout', '-B', 'main', 'origin/main']);
  runCmd('git', ['reset', '--hard', 'origin/main']);
  runCmd('git', ['clean', '-fd', 'game/src']);
}

function rollbackWorkspace() {
  runCmd('git', ['reset', '--hard', 'HEAD']);
  runCmd('git', ['clean', '-fd', 'game/src']);
}

function readTextIfExists(relPath, maxChars = 12000) {
  const full = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8').slice(0, maxChars);
}

// ==================== MARATHON STATE (Valdymo kortelė per GitHub Issue) ====================

function parseMarathonState(issue) {
  const body = String(issue?.body || '');
  const match = body.match(/<!--\s*MARATHON_STATE:\s*(\{[\s\S]*?\})\s*-->/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function formatMarathonBody(state) {
  const remainingMs = Math.max(0, Date.parse(state.expiresAt) - Date.now());
  const remainingHrs = (remainingMs / 3600000).toFixed(1);
  return [
    '## 🏃 Aktyvus Autopiloto Maratonas',
    '',
    'Norėdami sustabdyti maratoną anksčiau (net ir iš telefono) — tiesiog paspauskite **Close issue**.',
    '',
    `- **Pradėtas:** ${state.startedAt}`,
    `- **Baigsis vėliausiai:** ${state.expiresAt} (liko ~${remainingHrs} val.)`,
    `- **Sujungta PR:** ${state.mergedItems.length} / ${state.maxTotalPrs}`,
    `- **Paskutinis Vision DI balas:** ${state.latestVisionScore ? `${state.latestVisionScore}/10` : '—'}`,
    `- **Atlikta serijų:** ${state.runsCount}`,
    `- **Gyvas žaidimas:** ${getLiveUrl()}`,
    '',
    '### Atlikti pakeitimai',
    ...(state.mergedItems.length ? state.mergedItems.map((x) => `- ✅ ${x}`) : ['- *(Dar vykdoma pirmoji serija)*']),
    '',
    `<!-- MARATHON_STATE: ${JSON.stringify(state)} -->`
  ].join('\n');
}

async function findActiveMarathonIssue() {
  const issues = (await listIssues({ state: 'open', labels: [MARATHON_LABEL] }))
    .filter((i) => !i.pull_request)
    .sort((a, b) => b.number - a.number);
  return issues[0] || null;
}

async function saveMarathonState(issueNumber, state) {
  await ghRequest(`/issues/${issueNumber}`, {
    method: 'PATCH',
    body: { body: formatMarathonBody(state) }
  });
}

async function finishMarathon(issueNumber, state, reason) {
  state.finishedAt = new Date().toISOString();
  state.finishReason = reason;

  await ghRequest(`/issues/${issueNumber}`, {
    method: 'PATCH',
    body: { state: 'closed', body: formatMarathonBody(state) }
  });
  await commentOnIssue(issueNumber, `🏁 **Maratonas baigtas:** ${reason}`);

  const lines = [
    '🏁 Autopiloto Maratonas baigtas!',
    '',
    `✅ Viso sujungta PR: ${state.mergedItems.length} (per ${state.runsCount} serijas)`,
    ...state.mergedItems.slice(-8).map((item) => `• ${item}`),
    ...(state.blockedItems?.length ? ['', `🛑 Užblokuota: ${state.blockedItems.slice(-4).join(', ')}`] : []),
    '',
    `👁️ Galutinis Vision DI balas: ${state.latestVisionScore ? `${state.latestVisionScore}/10` : '—'}`,
    `⏹️ Pabaigos priežastis: ${reason}`,
    '🌐 Gyvas žaidimas:',
    getLiveUrl()
  ];

  const tgRes = await sendTelegram(lines.join('\n'));
  console.log('[Marathon] Galutinė Telegram būsena:', tgRes);
}

async function runGateCheckOnly() {
  if (EVENT_NAME === 'workflow_dispatch') {
    console.log('[Gate] Rankinis paleidimas -> should_run=true');
    setOutput('should_run', 'true');
    return;
  }

  const issue = await findActiveMarathonIssue();
  if (!issue) {
    console.log('[Gate] Nėra aktyvaus maratono -> praleidžiama (should_run=false).');
    setOutput('should_run', 'false');
    return;
  }

  const state = parseMarathonState(issue);
  if (!state) {
    console.log(`[Gate] Maratono kortelė #${issue.number} neturi būsenos -> uždaroma.`);
    await ghRequest(`/issues/${issue.number}`, { method: 'PATCH', body: { state: 'closed' } });
    setOutput('should_run', 'false');
    return;
  }

  if (Date.now() >= Date.parse(state.expiresAt)) {
    console.log('[Gate] Maratono laikas pasibaigė -> užbaigiama.');
    await finishMarathon(issue.number, state, `Pasibaigė suplanuotas ${state.marathonHours} val. maratono laikas`);
    setOutput('should_run', 'false');
    return;
  }

  if (state.mergedItems.length >= state.maxTotalPrs) {
    console.log('[Gate] Pasiektas maksimalus PR skaičius -> užbaigiama.');
    await finishMarathon(issue.number, state, `Pasiektas suplanuotas ${state.maxTotalPrs} patobulinimų limitas`);
    setOutput('should_run', 'false');
    return;
  }

  if (state.consecutiveFailRuns >= 3) {
    console.log('[Gate] 3 nesėkmingos serijos iš eilės -> užbaigiama saugikliu.');
    await finishMarathon(issue.number, state, 'Sustabdyta saugikliu po 3 nesėkmingų serijų iš eilės');
    setOutput('should_run', 'false');
    return;
  }

  console.log(`[Gate] Maratonas #${issue.number} aktyvus (${state.mergedItems.length}/${state.maxTotalPrs} PR) -> should_run=true.`);
  setOutput('should_run', 'true');
}

// ==================== GAME FILES & QA HELPERS ====================

function collectGameSrcFiles() {
  const result = {};
  if (!fs.existsSync(GAME_SRC_DIR)) return result;

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|json|css)$/i.test(entry.name)) {
        const rel = path.relative(REPO_ROOT, full).replace(/\\/g, '/');
        const content = fs.readFileSync(full, 'utf8');
        if (content.length <= 45000) {
          result[rel] = content;
        }
      }
    }
  };

  walk(GAME_SRC_DIR);
  return result;
}

function summarizeExports(srcFiles) {
  const lines = [];
  for (const [filePath, content] of Object.entries(srcFiles)) {
    const matches = [...content.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class|interface|type)\s+([A-Za-z0-9_]+)/g)];
    const names = matches.map((m) => m[1]);
    lines.push(`- ${filePath}: ${names.length ? names.join(', ') : '(no named exports)'}`);
  }
  return lines.join('\n');
}

function parseBuilderOutput(rawText) {
  const text = String(rawText || '');
  const summaryMatch = text.match(/^\s*SUMMARY:\s*(.+)$/m);
  const summary = summaryMatch ? summaryMatch[1].trim() : 'Atnaujintas žaidimo kodas';

  const files = [];
  const headerRegex = /^[\t ]*={2,}\s*FILE:\s*([^\r\n=]+?)\s*={2,}[\t ]*$/gim;
  const matches = [...text.matchAll(headerRegex)];

  for (let i = 0; i < matches.length; i += 1) {
    const filePath = matches[i][1].trim().replace(/^`+|`+$/g, '');
    const startIdx = matches[i].index + matches[i][0].length;
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : text.length;
    let chunk = text.slice(startIdx, nextStart);

    const endMarkerIdx = chunk.search(/^[\t ]*={2,}\s*END_FILE\s*={2,}[\t ]*$/im);
    if (endMarkerIdx !== -1) {
      chunk = chunk.slice(0, endMarkerIdx);
    }

    chunk = chunk.trim();
    chunk = chunk.replace(/^```[a-zA-Z0-9_-]*\r?\n/, '').replace(/\r?\n```$/, '').trim();
    if (filePath && chunk) {
      files.push({ path: filePath, action: 'write', content: chunk + '\n' });
    }
  }

  const deleteRegex = /^[\t ]*={2,}\s*DELETE_FILE:\s*([^\r\n=]+?)\s*={2,}[\t ]*$/gim;
  for (const m of text.matchAll(deleteRegex)) {
    const filePath = m[1].trim().replace(/^`+|`+$/g, '');
    if (filePath) {
      files.push({ path: filePath, action: 'delete', content: '' });
    }
  }

  if (files.length === 0) {
    const mdRegex = /(?:^|\n)[^\n]*?(game\/src\/[a-zA-Z0-9._/-]+\.(?:ts|json|css))[^\n]*\r?\n```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)```/g;
    for (const m of text.matchAll(mdRegex)) {
      const filePath = m[1].trim();
      const content = m[2].trim();
      if (filePath && content) {
        files.push({ path: filePath, action: 'write', content: content + '\n' });
      }
    }
  }

  if (files.length === 0) {
    try {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start !== -1 && end > start) {
        const parsed = JSON.parse(text.slice(start, end + 1));
        if (Array.isArray(parsed.files) && parsed.files.length > 0) {
          return { summary: parsed.summary || summary, files: parsed.files };
        }
      }
    } catch {
      // nepavyko
    }
  }

  return { summary, files };
}

function validateAllowedPath(relPath, action) {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!/^game\/src\/[a-zA-Z0-9._/-]+$/.test(clean) || clean.includes('..')) {
    throw new Error(`Draudžiamas failo kelias (leidžiama tik game/src/): "${relPath}"`);
  }
  if (action === 'delete' && (clean === 'game/src/main.ts' || clean === 'game/src/balance.json')) {
    throw new Error(`Negalima ištrinti pagrindinio failo: "${clean}"`);
  }
  return clean;
}

function applyFileChanges(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('Programuotojas negrąžino jokių failų pakeitimų (naudokite ===FILE: game/src/...=== ... ===END_FILE=== formatą)');
  }
  for (const f of files) {
    const action = f.action === 'delete' ? 'delete' : 'write';
    const rel = validateAllowedPath(f.path, action);
    const full = path.join(REPO_ROOT, rel);

    if (action === 'delete') {
      if (fs.existsSync(full)) fs.unlinkSync(full);
    } else {
      if (typeof f.content !== 'string' || !f.content.trim()) {
        throw new Error(`Tuščias failo turinys: ${rel}`);
      }
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, f.content, 'utf8');
    }
  }
}

function runGameBuild() {
  try {
    runCmd('npm', ['run', 'build'], GAME_DIR);
    return { ok: true, output: '' };
  } catch (err) {
    const out = `${err.stdout || ''}\n${err.stderr || ''}`.trim();
    return { ok: false, output: out.slice(0, 4000) };
  }
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      let fullPath = path.resolve(rootDir, rel);

      if (!fullPath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
        fullPath = path.join(fullPath, 'index.html');
      }
      if (!fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function testViewport(browser, baseUrl, cfg) {
  const context = await browser.newContext({
    viewport: { width: cfg.width, height: cfg.height },
    deviceScaleFactor: 1,
    hasTouch: Boolean(cfg.isMobile),
    isMobile: Boolean(cfg.isMobile)
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  let crashError = null;
  let activeShot = null;
  let renderCheck = { hasCanvas: false, width: 0, height: 0, colorBuckets: 0, bodyTextLen: 0 };

  try {
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 300));
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err.message || err).slice(0, 300));
    });
    page.on('crash', () => {
      crashError = 'Renderer tab crashed during execution';
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith(baseUrl)) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(800);

    const startBtn = page.locator('button:visible').first();
    if ((await startBtn.count()) > 0) {
      await startBtn.click({ timeout: 8000 }).catch(() => {});
    } else {
      await page.mouse.click(cfg.width * 0.5, cfg.height * 0.55);
    }
    await page.waitForTimeout(450);

    const tapPoints = [
      [0.5, 0.5],
      [0.35, 0.45],
      [0.65, 0.45],
      [0.5, 0.35],
      [0.42, 0.6],
      [0.58, 0.55]
    ];
    for (const [rx, ry] of tapPoints) {
      await page.mouse.click(cfg.width * rx, cfg.height * ry);
      await page.waitForTimeout(180);
    }
    await page.waitForTimeout(450);

    const shotPath = path.join(ARTIFACTS_DIR, `${cfg.name}-active.png`);
    await page.screenshot({ path: shotPath, timeout: 15000 });
    activeShot = shotPath;

    renderCheck = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const bodyText = (document.body?.innerText || '').trim();
      if (!canvas) {
        return { hasCanvas: false, width: 0, height: 0, colorBuckets: bodyText.length > 0 ? 2 : 0, bodyTextLen: bodyText.length };
      }
      const rect = canvas.getBoundingClientRect();
      let colorBuckets = 0;
      try {
        const probe = document.createElement('canvas');
        probe.width = 64;
        probe.height = 64;
        const pctx = probe.getContext('2d');
        if (pctx) {
          pctx.drawImage(canvas, 0, 0, 64, 64);
          const data = pctx.getImageData(0, 0, 64, 64).data;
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
        bodyTextLen: bodyText.length
      };
    });
  } catch (err) {
    crashError = String(err.message || err).slice(0, 300);
  } finally {
    await context.close().catch(() => {});
  }

  return { name: cfg.name, label: cfg.label, consoleErrors, pageErrors, failedRequests, crashError, renderCheck, activeShot };
}

async function callVisionWithRetry(desktopShot, mobileShot) {
  const images = [
    { mimeType: 'image/png', base64: fs.readFileSync(desktopShot).toString('base64') },
    { mimeType: 'image/png', base64: fs.readFileSync(mobileShot).toString('base64') }
  ];

  const opts = {
    role: 'vision',
    system: `You are a strict QA Visual Auditor for minimalist procedural HTML5 Canvas games.
Image 1 is Desktop 16:9 (1280x720). Image 2 is Mobile 9:16 Portrait (390x844).
Flag ONLY real defects as blockers: blank/broken screen, text overlapping unreadable, buttons/panels clipped outside left/right/bottom edges, terrible contrast.
Minimalist procedural geometric graphics are intentional and good. Return ONLY valid JSON.`,
    prompt: `Inspect Image 1 (16:9) and Image 2 (9:16). Return JSON:
{
  "verdict": "PASS" or "FAIL",
  "score": 1 to 10,
  "blockers": ["critical visual defects only; empty if PASS"],
  "minors": ["specific polish ideas to reach 9-10/10"],
  "summary": "1-sentence Lithuanian visual summary"
}`,
    images,
    expectJson: true,
    maxTokens: 1200,
    temperature: 0.1,
    timeoutMs: 45000
  };

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const vRes = await callAI(opts);
      return { status: 'RAN', provider: `${vRes.provider}/${vRes.model}`, ...vRes.json };
    } catch (err) {
      if (attempt === 1 && !err.allAuthFailed) {
        console.warn('[Autopilot Vision] Laikinas trikdis — laukiama 30 sek. ir kartojama Vision patikra...');
        await sleep(30000);
        clearSessionFailures();
        continue;
      }
      console.warn(`[Autopilot Vision] Nepasiekiamas: ${err.message}`);
      return {
        status: 'SKIPPED',
        provider: 'none',
        verdict: 'SKIPPED',
        score: null,
        blockers: [],
        minors: [],
        summary: 'Vision DI laikinai nepasiekiamas'
      };
    }
  }
}

async function runLocalQaAndVision() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const { chromium } = await import('playwright');

  let simReport = { ok: true, summary: 'Praleista', blockers: [] };
  try {
    runCmd('node', ['scripts/sim-balance.mjs'], FACTORY_DIR);
    const simPath = path.join(ARTIFACTS_DIR, 'sim-report.json');
    if (fs.existsSync(simPath)) {
      simReport = JSON.parse(fs.readFileSync(simPath, 'utf8'));
    }
  } catch (err) {
    simReport = { ok: false, summary: 'Simuliacijos skripto klaida', blockers: [String(err.message || err).slice(0, 300)] };
  }

  const { server, url } = await startStaticServer(DIST_DIR);
  let browser;
  const viewports = [];

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--mute-audio'
      ]
    });
    const configs = [
      { name: 'desktop-16x9', label: 'Desktop 16:9 (1280×720)', width: 1280, height: 720, isMobile: false },
      { name: 'mobile-9x16', label: 'Mobile 9:16 (390×844)', width: 390, height: 844, isMobile: true }
    ];
    for (const cfg of configs) {
      viewports.push(await testViewport(browser, url, cfg));
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }

  const blockers = [];
  if (!simReport.ok) {
    blockers.push(...(simReport.blockers || ['Nepavyko ekonomikos simuliacija']).map((b) => `[Ekonomika] ${b}`));
  }

  for (const vp of viewports) {
    if (vp.crashError) {
      blockers.push(
        `[${vp.name} BrowserCrash] Browser tab crashed during click/render: ${vp.crashError}. Fix infinite loops, runaway particle/floating-text arrays, or unsafe Web Audio API initialization.`
      );
      continue;
    }
    for (const e of vp.pageErrors) blockers.push(`[${vp.name} PageError] ${e}`);
    for (const e of vp.consoleErrors) blockers.push(`[${vp.name} ConsoleError] ${e}`);
    for (const e of vp.failedRequests) blockers.push(`[${vp.name} HTTP] ${e}`);
    if (!vp.renderCheck.hasCanvas && vp.renderCheck.bodyTextLen === 0) {
      blockers.push(`[${vp.name}] Nerastas nei <canvas>, nei matomas UI.`);
    } else if (vp.renderCheck.hasCanvas && (vp.renderCheck.width < 200 || vp.renderCheck.height < 200)) {
      blockers.push(`[${vp.name}] Per mažas Canvas dydis (${vp.renderCheck.width}x${vp.renderCheck.height}).`);
    } else if (vp.renderCheck.colorBuckets <= 1) {
      blockers.push(`[${vp.name}] Ekranas atrodo tuščias (tik 1 spalva).`);
    }
  }

  const desktopShot = viewports[0]?.activeShot || null;
  const mobileShot = viewports[1]?.activeShot || null;
  let vision = { status: 'SKIPPED', provider: 'none', verdict: 'SKIPPED', score: null, blockers: [], minors: [], summary: '' };

  if (blockers.length === 0 && desktopShot && mobileShot && fs.existsSync(desktopShot) && fs.existsSync(mobileShot)) {
    vision = await callVisionWithRetry(desktopShot, mobileShot);
    if (vision.status === 'RAN' && vision.verdict === 'FAIL') {
      const vb = Array.isArray(vision.blockers) ? vision.blockers.filter(Boolean) : [];
      blockers.push(...(vb.length ? vb : ['Vision DI grąžino FAIL']).map((b) => `[Vision DI] ${b}`));
    }
  }

  return {
    ok: blockers.length === 0,
    blockers,
    simReport,
    viewports,
    vision,
    desktopShot,
    mobileShot
  };
}

async function listOpenTaskIssues() {
  return (await listIssues({ state: 'open', labels: ['ai-task'] }))
    .filter((i) => !i.pull_request)
    .sort((a, b) => a.number - b.number);
}

function pickNextIssueFromList(issues) {
  const hasLabel = (issue, name) => (issue.labels || []).some((l) => l.name === name);
  const eligible = issues.filter((i) => !hasLabel(i, 'status:blocked') && !hasLabel(i, 'status:in-review'));
  return eligible.find((i) => hasLabel(i, 'status:ready')) || eligible[0] || null;
}

async function callBuilder({ issue, gdd, srcFiles, feedback }) {
  const filesBlock = Object.entries(srcFiles)
    .map(([p, content]) => `--- FILE: ${p} ---\n${content}`)
    .join('\n\n');

  const feedbackBlock = feedback
    ? `\n\nPREVIOUS ATTEMPT FAILED — FIX EVERY SINGLE ITEM BELOW:\n${feedback}`
    : '';

  const system = `You are a Senior TypeScript HTML5 Canvas Game Developer.
Strict rules:
1. Modify or create files ONLY inside "game/src/". Never touch factory/, docs/, .github/, or package.json.
2. Output ONLY the files you actually create or modify. NEVER repeat unchanged files.
3. Zero external dependencies or assets: pure TypeScript, HTML5 Canvas 2D, and Web Audio API.
4. TypeScript strict mode is ON (strict, noUnusedLocals, noUnusedParameters). "tsc --noEmit && vite build" MUST pass with zero errors.
5. Preserve all existing working gameplay while cleanly implementing the task.
6. Responsive 16:9 desktop AND 9:16 mobile (390x844) guarantee: NEVER let HUD text, score labels, panels, cards, or buttons overlap gameplay elements or clip outside edges. Keep top HUD strictly in the top safe margin (y <= 56) away from central game circles/targets, clamp panel widths to Math.min(width - 24, maxPanelWidth), and always pass maxWidth to ctx.fillText(text, x, y, maxWidth).
7. Browser stability & Web Audio safety: ALWAYS wrap Web Audio API creation/playback in try/catch, reuse a single AudioContext, clamp dt to [0, 0.1], sanitize all array lengths, cap active particles <= 120 and floating texts <= 40.
8. OUTPUT FORMAT (plain text, NOT JSON, NO markdown code fences inside file blocks):
SUMMARY: Short 1-2 sentence summary of changes
===FILE: game/src/example.ts===
// full updated file content here
===END_FILE===`;

  const prompt = `ISSUE #${issue.number}: ${issue.title}
${issue.body || ''}

GDD EXCERPT (docs/GDD.md):
${gdd.slice(0, 4500)}

CURRENT FILES IN game/src/:
${filesBlock}${feedbackBlock}

Respond strictly using SUMMARY: and ===FILE: path=== ... ===END_FILE=== blocks for ONLY the files you create or modify.`;

  return callAI({
    role: 'builder',
    system,
    prompt,
    expectJson: false,
    maxTokens: 16384,
    temperature: 0.2,
    timeoutMs: 90000
  });
}

async function callReviewer({ issue, diff, exportsSummary, excludeProvider }) {
  const isTruncated = diff.length > 11000;
  const compactDiff = isTruncated
    ? `${diff.slice(0, 11000)}\n\n... [DIFF VIEW TRUNCATED AT 11000 CHARS — ACTUAL FILES ARE COMPLETE AND PASSED tsc --noEmit && vite build] ...`
    : diff;

  const system = `You are a Strict Senior Code Reviewer inspecting a compact git diff for an HTML5 TypeScript game.
CRITICAL VERIFIED FACTS (DO NOT CONTRADICT):
1. "tsc --noEmit && vite build" (with strict: true) ALREADY PASSED with ZERO errors on the actual complete files.
2. NEVER report syntax errors, unclosed braces/functions, truncated files, missing imports, or undefined variables/properties — if the diff cuts off or hides surrounding declarations, that is ONLY because this diff preview is compact/truncated.
3. Focus ONLY on real runtime/logic defects visible in the diff: NaN/Infinity math, division by zero, broken click/touch hitboxes, missing core Issue requirements, or UI/HUD overlapping or overflowing 390px mobile screens.
Keep response concise. Return ONLY valid JSON.`;

  const prompt = `ISSUE #${issue.number}: ${issue.title}
${String(issue.body || '').slice(0, 1500)}

EXISTING EXPORTS (verified by tsc):
${exportsSummary}

GIT DIFF:
\`\`\`diff
${compactDiff}
\`\`\`

Return compact JSON:
{
  "verdict": "APPROVED" or "CHANGES_REQUESTED",
  "blockers": ["real runtime/gameplay/layout bugs only; NEVER syntax/truncation/undefined-var claims; empty array if APPROVED"],
  "minors": ["max 2 short polish notes"],
  "summary": "1-sentence verdict"
}
Set verdict to "APPROVED" when blockers is empty.`;

  return callAI({
    role: 'reviewer',
    excludeProviders: [excludeProvider],
    system,
    prompt,
    expectJson: true,
    maxTokens: 800,
    temperature: 0.1,
    timeoutMs: 35000
  });
}

async function proposePolishTask({ gdd, srcFiles, qa, completedTitles, pillarIndex }) {
  if (!qa.desktopShot || !qa.mobileShot) {
    return { shouldPolish: false };
  }
  const images = [
    { mimeType: 'image/png', base64: fs.readFileSync(qa.desktopShot).toString('base64') },
    { mimeType: 'image/png', base64: fs.readFileSync(qa.mobileShot).toString('base64') }
  ];

  const focusPillar = POLISH_PILLARS[pillarIndex % POLISH_PILLARS.length];
  const fileNames = Object.keys(srcFiles).join(', ');
  const res = await callAI({
    role: 'vision',
    images,
    system: `You are a Lead Game Producer inspecting a playable HTML5 Active Short Incremental game (16:9 desktop & 9:16 mobile screenshots) to design ONE focused, tangible upgrade that makes the game feel publish-ready for itch.io and CrazyGames.
Stay strictly within 1-2 files in game/src/. Do NOT break balance.json or invent bloated menus.
Only set "shouldPolish": false if ALL four pillars (gameplay feel, HUD/mobile polish, audio/mute/controls, replayability) are already clearly complete and visual quality is >= 9/10.
Return ONLY valid JSON.`,
    prompt: `Current Vision score: ${qa.vision.score ?? 'unknown'}/10
Current Vision notes: ${(qa.vision.minors || []).join('; ') || qa.vision.summary}
PRIORITY FOCUS PILLAR FOR THIS CYCLE: ${focusPillar}
Existing files: ${fileNames}
Already completed polish tasks (DO NOT REPEAT): ${completedTitles.join('; ') || 'none'}
GDD excerpt:
${gdd.slice(0, 3500)}

Return JSON:
{
  "shouldPolish": true or false,
  "title": "Short concrete improvement title",
  "goal": "Exact, tangible visual/UX/audio/gameplay improvement focused on the priority pillar",
  "filesToTouch": ["game/src/main.ts"],
  "acceptanceCriteria": ["Verifiable check 1", "Verifiable check 2"]
}`,
    expectJson: true,
    maxTokens: 1400,
    temperature: 0.25,
    timeoutMs: 45000
  });

  return res.json;
}

async function mergePullRequestSafe(prNumber, title, branchName) {
  await sleep(3000);
  try {
    await ghRequest(`/pulls/${prNumber}/merge`, {
      method: 'PUT',
      body: { merge_method: 'squash', commit_title: title }
    });
  } catch (err) {
    if (err.status === 405 || err.status === 409) {
      await sleep(4000);
      await ghRequest(`/pulls/${prNumber}/merge`, {
        method: 'PUT',
        body: { merge_method: 'squash', commit_title: title }
      });
    } else {
      throw err;
    }
  }
  await ghRequest(`/git/refs/heads/${branchName}`, { method: 'DELETE' }).catch(() => {});
}

async function executeCycle({ issue, gdd, isPolish, baselineVisionScore }) {
  syncToOriginMain();
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const branchName = `autopilot/issue-${issue.number}-${stamp}`;
  runCmd('git', ['checkout', '-b', branchName]);

  const baseSrcFiles = collectGameSrcFiles();
  let feedback = '';
  let passedAll = false;
  let lastSummary = '';
  let lastReview = null;
  let lastQa = null;
  let builderInfo = '';
  let reviewerInfo = '';
  let attemptsUsed = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_CYCLE; attempt += 1) {
    attemptsUsed = attempt;
    console.log(`\n[Autopilot] Užduotis #${issue.number} — bandymas ${attempt}/${MAX_ATTEMPTS_PER_CYCLE}`);
    rollbackWorkspace();

    const builderRes = await callBuilder({ issue, gdd, srcFiles: baseSrcFiles, feedback });
    builderInfo = `${builderRes.provider}/${builderRes.model}`;
    const plan = parseBuilderOutput(builderRes.text);
    lastSummary = plan.summary || 'Atnaujintas žaidimo kodas';

    try {
      applyFileChanges(plan.files);
    } catch (err) {
      console.warn(`[Autopilot Failai] ${err.message}`);
      feedback = `FILE FORMAT / GUARDRAIL ERROR: ${err.message}`;
      continue;
    }

    const build = runGameBuild();
    if (!build.ok) {
      console.warn(`[Autopilot Build] Klaida: ${build.output.slice(0, 400)}`);
      feedback = `TYPESCRIPT / VITE BUILD FAILED:\n${build.output}`;
      continue;
    }

    runCmd('git', ['add', '-A', 'game/src']);
    const diff = runCmd('git', ['diff', '--cached', '-U1', '--', 'game/src']);
    if (!diff.trim()) {
      feedback = 'NO DIFF PRODUCED: Modify at least one file in game/src/.';
      continue;
    }

    const exportsSummary = summarizeExports(collectGameSrcFiles());
    const reviewRes = await callReviewer({
      issue,
      diff,
      exportsSummary,
      excludeProvider: builderRes.provider
    });
    reviewerInfo = `${reviewRes.provider}/${reviewRes.model}`;
    lastReview = reviewRes.json;

    const revBlockers = Array.isArray(lastReview?.blockers) ? lastReview.blockers.filter(Boolean) : [];
    if (lastReview?.verdict !== 'APPROVED' || revBlockers.length > 0) {
      console.warn(`[Autopilot Reviewer] Atmesta (${revBlockers.length} bloker.): ${revBlockers[0] || ''}`);
      feedback = `CODE REVIEWER BLOCKERS:\n- ${revBlockers.join('\n- ')}`;
      continue;
    }

    console.log('[Autopilot QA] Vykdoma 200 sesijų simuliacija + Playwright (16:9/9:16) + Vision DI...');
    lastQa = await runLocalQaAndVision();

    if (!lastQa.ok) {
      console.warn(`[Autopilot QA] Nepraėjo: ${lastQa.blockers.join(' | ')}`);
      feedback = `PLAYWRIGHT / VISION / SIM QA FAILED (FIX ALL VISUAL & RUNTIME DEFECTS):\n- ${lastQa.blockers.join('\n- ')}`;
      continue;
    }

    if (lastQa.vision.status !== 'RAN') {
      console.warn('[Autopilot QA] Vision DI buvo nepasiekiamas net po pakartojimo — automatinis Merge praleidžiamas.');
      feedback = 'Vision DI momentarily unavailable for final verification.';
      continue;
    }

    const newScore = Number(lastQa.vision.score || 0);
    if (isPolish && baselineVisionScore && newScore < baselineVisionScore) {
      console.warn(`[Autopilot Regresija] Naujas balas (${newScore}) žemesnis nei bazinis (${baselineVisionScore}).`);
      feedback = `VISUAL REGRESSION DETECTED: Vision score dropped from ${baselineVisionScore}/10 to ${newScore}/10 (${lastQa.vision.summary}). Improve layout clarity and visual quality.`;
      continue;
    }

    passedAll = true;
    break;
  }

  if (!passedAll) {
    rollbackWorkspace();
    syncToOriginMain();
    await setIssueLabels(issue.number, ['ai-task', 'status:blocked']);
    await commentOnIssue(
      issue.number,
      `🛑 **Autopilotas sustabdė užduotį po ${MAX_ATTEMPTS_PER_CYCLE} bandymų (atliktas rollback).**\n\nPaskutinė priežastis:\n\`\`\`\n${feedback.slice(0, 1800)}\n\`\`\``
    );
    return { merged: false, issue, reason: feedback.slice(0, 180) };
  }

  runCmd('git', ['commit', '-m', `${isPolish ? 'polish' : 'feat'}(issue-${issue.number}): ${issue.title.slice(0, 56)}`]);
  runCmd('git', ['push', '-u', 'origin', branchName]);

  const prBody = [
    `Closes #${issue.number}`,
    '',
    `## 🤖 Autopiloto atlikti pakeitimai`,
    lastSummary,
    '',
    `## ✅ Praėję visi 4 kokybės filtrai`,
    `- **Programuotojas ↔ Recenzentas:** \`${builderInfo}\` ↔ \`${reviewerInfo}\` (${attemptsUsed}/${MAX_ATTEMPTS_PER_CYCLE} band.)`,
    `- **Build (\`tsc --noEmit && vite build\`):** ✅ Praėjo`,
    `- **200 sesijų simuliacija:** ✅ ${lastQa.simReport.summary}`,
    `- **Playwright (16:9 & 9:16):** ✅ 0 klaidų`,
    `- **Vision DI (\`${lastQa.vision.provider}\`):** ✅ **${lastQa.vision.verdict} (${lastQa.vision.score}/10)** — ${lastQa.vision.summary}`
  ].join('\n');

  const pr = await createPullRequest({
    title: `[Autopilot #${issue.number}] ${issue.title}`,
    body: prBody,
    head: branchName,
    base: 'main'
  });

  await mergePullRequestSafe(pr.number, pr.title, branchName);
  await ghRequest(`/issues/${issue.number}`, {
    method: 'PATCH',
    body: { state: 'closed', labels: ['ai-task', ...(isPolish ? ['ai-polish'] : []), 'status:done'] }
  });

  syncToOriginMain();
  console.log(`[Autopilot] ✅ PR #${pr.number} sėkmingai sujungtas į main (Vision: ${lastQa.vision.score}/10).`);

  return {
    merged: true,
    issue,
    prNumber: pr.number,
    visionScore: Number(lastQa.vision.score || 0),
    qa: lastQa
  };
}

// ==================== MAIN ORCHESTRATION ====================

async function main() {
  if (CHECK_ONLY) {
    await runGateCheckOnly();
    return;
  }

  runCmd('git', ['config', 'user.name', 'ai-game-factory[bot]']);
  runCmd('git', ['config', 'user.email', 'ai-game-factory[bot]@users.noreply.github.com']);

  await ensureLabel('ai-task', '1d76db', 'Užduotis DI programuotojui');
  await ensureLabel('ai-polish', 'a2eeef', 'Automatinis tobulinimas');
  await ensureLabel('status:ready', '0e8a16', 'Paruošta vykdymui');
  await ensureLabel('status:done', '0075ca', 'Užbaigta ir sujungta');
  await ensureLabel('status:blocked', 'd93f0b', 'Sustabdyta po 3 bandymų');
  await ensureLabel(MARATHON_LABEL, '7057ff', 'Aktyvus intervalinis Autopiloto maratonas');

  // Nustatome ar dirbame Maratono režimu, ar vienkartiniu paleidimu
  let marathonIssue = await findActiveMarathonIssue();
  let marathonState = marathonIssue ? parseMarathonState(marathonIssue) : null;

  if (EVENT_NAME === 'workflow_dispatch' && MARATHON_HOURS > 0) {
    // Uždarome seną maratono kortelę, jei tokia buvo likusi
    if (marathonIssue) {
      await ghRequest(`/issues/${marathonIssue.number}`, { method: 'PATCH', body: { state: 'closed' } });
    }
    const now = Date.now();
    marathonState = {
      startedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + MARATHON_HOURS * 3600000).toISOString(),
      marathonHours: MARATHON_HOURS,
      maxTotalPrs: MAX_TOTAL_PRS,
      enablePolish: ENABLE_POLISH_INPUT,
      targetVisionScore: TARGET_VISION_INPUT,
      runsCount: 0,
      consecutiveFailRuns: 0,
      latestVisionScore: null,
      completedPolishTitles: [],
      mergedItems: [],
      blockedItems: []
    };
    marathonIssue = await createIssue({
      title: `[Marathon] ${MARATHON_HOURS}h Autopilot (iki ${MAX_TOTAL_PRS} PR)`,
      body: formatMarathonBody(marathonState),
      labels: [MARATHON_LABEL]
    });
    console.log(`[Marathon] Pradėtas ${MARATHON_HOURS} val. maratonas (kortelė #${marathonIssue.number}).`);
    await sendTelegram(
      `🏃 Pradėtas ${MARATHON_HOURS} val. Autopiloto Maratonas!\n• Intervalas: kas 2 val. po ${MAX_CYCLES} ciklus (maks. ${MAX_TOTAL_PRS} PR)\n• Galutinę santrauką gausite pabaigoje.\n• Sustabdyti iš telefono: uždarykite kortelę ${marathonIssue.html_url}`
    );
  } else if (EVENT_NAME === 'schedule' && (!marathonIssue || !marathonState)) {
    console.log('[Marathon] Nėra aktyvios maratono kortelės — baigiama.');
    return;
  }

  const isMarathon = Boolean(marathonIssue && marathonState);
  const enablePolish = isMarathon ? marathonState.enablePolish : ENABLE_POLISH_INPUT;
  const targetVisionScore = isMarathon ? marathonState.targetVisionScore : TARGET_VISION_INPUT;
  const completedPolishTitles = isMarathon ? marathonState.completedPolishTitles : [];

  console.log(
    `=== 04 - Autopilotas (${isMarathon ? `Maratonas #${marathonIssue.number}` : 'Vienkartinis'} | ciklai šioje serijoje: ${MAX_CYCLES} | tikslas: ${targetVisionScore}/10) ===`
  );

  const gdd = readTextIfExists('docs/GDD.md');
  if (!gdd) {
    throw new Error('Nerastas docs/GDD.md — pirmiausia sujunkite žaidimo plano PR.');
  }

  const mergedSteps = [];
  const mergedPolish = [];
  const blockedItems = [];
  let latestVisionScore = isMarathon ? marathonState.latestVisionScore : null;
  let rateLimitWaits = 0;
  let hitRateLimitThisRun = false;
  let autoBugfixCreated = false;
  let stopReason = 'Serija baigta pagal planą';
  let marathonCompleteReason = null;

  for (let cycle = 1; cycle <= MAX_CYCLES; cycle += 1) {
    if (isMarathon && marathonState.mergedItems.length >= marathonState.maxTotalPrs) {
      marathonCompleteReason = `Pasiektas suplanuotas ${marathonState.maxTotalPrs} patobulinimų limitas`;
      break;
    }

    console.log(`\n================ CIKLAS ${cycle}/${MAX_CYCLES} ================`);
    try {
      syncToOriginMain();
      const openTasks = await listOpenTaskIssues();
      let issue = pickNextIssueFromList(openTasks);
      let isPolish = false;
      let baselineScore = latestVisionScore;

      if (!issue) {
        const unfinishedCore = openTasks.filter((i) => !(i.labels || []).some((l) => l.name === 'ai-polish'));
        if (unfinishedCore.length > 0) {
          stopReason = `Liko užblokuotas pradinis etapas (${unfinishedCore.map((i) => `#${i.number}`).join(', ')})`;
          break;
        }

        if (!enablePolish) {
          stopReason = 'Visos suplanuotos užduotys užbaigtos (Auto-Polish išjungtas)';
          marathonCompleteReason = stopReason;
          break;
        }

        console.log('[Autopilot] Vertiname dabartinę žaidimo kokybę...');
        const build = runGameBuild();
        if (!build.ok) {
          if (!autoBugfixCreated) {
            autoBugfixCreated = true;
            issue = await createIssue({
              title: '[Auto-Bugfix] Fix TypeScript / Vite build failure on main',
              body: `Main branch build failed:\n\`\`\`\n${build.output.slice(0, 2000)}\n\`\`\``,
              labels: ['ai-task', 'ai-polish', 'status:ready']
            });
            isPolish = false;
          } else {
            stopReason = 'Dabartinė main versija nesusirenka net po automatinio taisymo';
            break;
          }
        } else {
          const currentQa = await runLocalQaAndVision();
          if (!currentQa.ok) {
            // Savaiminis taisymas: jei main turi klaidą (pvz. Invalid array length), sukuriame Auto-Bugfix ir taisome!
            if (!autoBugfixCreated) {
              autoBugfixCreated = true;
              console.log(`[Autopilot] Aptikta bazinė QA klaida — automatiškai kuriamas [Auto-Bugfix]: ${currentQa.blockers[0]}`);
              issue = await createIssue({
                title: `[Auto-Bugfix] Fix runtime/QA defect`,
                body: [
                  'Automated baseline QA detected errors on main:',
                  ...currentQa.blockers.map((b) => `- ${b}`),
                  '',
                  'Fix the exact root cause cleanly in `game/src/` with defensive guards (finite numbers, clamped `dt`, safe array lengths, responsive mobile 9:16 layout).'
                ].join('\n'),
                labels: ['ai-task', 'ai-polish', 'status:ready']
              });
              isPolish = false;
            } else {
              stopReason = `Bazinė QA klaida išliko: ${currentQa.blockers[0] || ''}`;
              break;
            }
          } else {
            if (currentQa.vision.status === 'RAN' && Number(currentQa.vision.score) > 0) {
              baselineScore = Number(currentQa.vision.score);
              latestVisionScore = baselineScore;
            }
            console.log(`[Autopilot] Dabartinis Vision balas: ${baselineScore ?? '-'}/10 (atlikta polish: ${completedPolishTitles.length})`);

            // Sustojame anksčiau tik jei pasiektas tikslinis balas IR pereitos visos 4 kokybės kryptys
            if (baselineScore !== null && baselineScore >= targetVisionScore && completedPolishTitles.length >= POLISH_PILLARS.length) {
              stopReason = `Žaidimas pasiekė tikslinį lygį (${baselineScore}/10) ir užbaigė visas 4 kokybės kryptis`;
              marathonCompleteReason = stopReason;
              break;
            }

            const proposal = await proposePolishTask({
              gdd,
              srcFiles: collectGameSrcFiles(),
              qa: currentQa,
              completedTitles: completedPolishTitles,
              pillarIndex: completedPolishTitles.length
            });

            if (!proposal?.shouldPolish || !proposal?.title) {
              stopReason = `Prodiuseris įvertino, kad žaidimas pilnai išbaigtas (${baselineScore ?? '-'}/10)`;
              marathonCompleteReason = stopReason;
              break;
            }

            const body = [
              '### Automatinis tobulinimo tikslas',
              proposal.goal,
              '',
              '### Failai (`game/src/`)',
              ...(proposal.filesToTouch || ['game/src/main.ts']).map((f) => `- \`${f}\``),
              '',
              '### Priėmimo kriterijai',
              ...(proposal.acceptanceCriteria || []).map((c) => `- [ ] ${c}`)
            ].join('\n');

            issue = await createIssue({
              title: `[Polish] ${proposal.title}`,
              body,
              labels: ['ai-task', 'ai-polish', 'status:ready']
            });
            isPolish = true;
            completedPolishTitles.push(proposal.title);
          }
        }
      }

      const res = await executeCycle({ issue, gdd, isPolish, baselineVisionScore: baselineScore });

      if (res.merged) {
        latestVisionScore = res.visionScore;
        const labelText = `#${issue.number} ${issue.title} (${res.visionScore}/10)`;
        if (isPolish) mergedPolish.push(labelText);
        else mergedSteps.push(labelText);
        if (isMarathon) {
          marathonState.mergedItems.push(labelText);
          marathonState.latestVisionScore = res.visionScore;
        }
      } else {
        const bText = `#${issue.number} ${issue.title}`;
        blockedItems.push(bText);
        if (isMarathon) marathonState.blockedItems.push(bText);
        if (blockedItems.length >= 2) {
          stopReason = 'Serija sustabdyta po 2 užblokuotų užduočių iš eilės';
          break;
        }
      }

      if (cycle < MAX_CYCLES) {
        console.log(`[Autopilot] Pauzė ${COOLDOWN_MS / 1000} sek. API limitų apsaugai...`);
        await sleep(COOLDOWN_MS);
      }
    } catch (err) {
      console.error(`[Autopilot] Ciklo klaida: ${err.message}`);
      if (err.allAuthFailed) {
        stopReason = 'Sustabdyta: API raktų klaida (401/403)';
        marathonCompleteReason = stopReason;
        break;
      }
      if (/Visi DI tiekėjai nepavyko|429/i.test(err.message)) {
        rateLimitWaits += 1;
        if (rateLimitWaits <= MAX_RATE_LIMIT_WAITS) {
          console.log(`[Autopilot] Laikinas limitas (${rateLimitWaits}/${MAX_RATE_LIMIT_WAITS}) — laukiama ${RATE_LIMIT_WAIT_MS / 1000} sek...`);
          await sleep(RATE_LIMIT_WAIT_MS);
          clearSessionFailures();
          cycle -= 1;
          continue;
        }
        hitRateLimitThisRun = true;
        stopReason = 'Laikinas DI API limitas — maratonas pratęs darbą po 2 val. pertraukos';
        break;
      }
      stopReason = `Techninė klaida: ${String(err.message).split('\n')[0].slice(0, 140)}`;
      break;
    }
  }

  const totalMergedThisRun = mergedSteps.length + mergedPolish.length;
  let deployTriggered = false;
  if (totalMergedThisRun > 0) {
    try {
      await ghRequest('/actions/workflows/deploy-pages.yml/dispatches', {
        method: 'POST',
        body: { ref: 'main' }
      });
      deployTriggered = true;
      console.log('[Autopilot] Paleistas GitHub Pages atnaujinimas.');
    } catch (err) {
      console.warn(`[Autopilot] Nepavyko paleisti deploy-pages.yml: ${err.message}`);
    }
  }

  // Maratono būsenos atnaujinimas (tylūs komentarai kortelėje; Telegram tik pabaigoje)
  if (isMarathon) {
    marathonState.runsCount += 1;
    if (latestVisionScore) marathonState.latestVisionScore = latestVisionScore;

    if (totalMergedThisRun > 0) {
      marathonState.consecutiveFailRuns = 0;
    } else if (!hitRateLimitThisRun && !marathonCompleteReason) {
      marathonState.consecutiveFailRuns += 1;
    }

    const timeExpired = Date.now() >= Date.parse(marathonState.expiresAt);
    const prCapReached = marathonState.mergedItems.length >= marathonState.maxTotalPrs;
    const failCapReached = marathonState.consecutiveFailRuns >= 3;

    if (marathonCompleteReason || timeExpired || prCapReached || failCapReached) {
      const finalReason =
        marathonCompleteReason ||
        (prCapReached
          ? `Pasiektas suplanuotas ${marathonState.maxTotalPrs} patobulinimų limitas`
          : timeExpired
            ? `Pasibaigė suplanuotas ${marathonState.marathonHours} val. maratono laikas`
            : 'Sustabdyta saugikliu po 3 nesėkmingų serijų iš eilės');
      await finishMarathon(marathonIssue.number, marathonState, finalReason);
    } else {
      await saveMarathonState(marathonIssue.number, marathonState);
      await commentOnIssue(
        marathonIssue.number,
        `⏱️ **Serija #${marathonState.runsCount} baigta:** sujungta PR: **${totalMergedThisRun}** (viso: ${marathonState.mergedItems.length}/${marathonState.maxTotalPrs}) | Vision: **${marathonState.latestVisionScore ?? '-'}/10** | Būsena: ${stopReason}`
      );
      console.log(`[Marathon] Serija #${marathonState.runsCount} išsaugota. Kita serija — po ~2 val.`);
    }
    return;
  }

  // Vienkartinio paleidimo (marathon_hours = 0) santrauka
  const reportLines = [
    '🌅 Autopiloto santrauka',
    '',
    `✅ Sujungta PR: ${totalMergedThisRun} (Etapai: ${mergedSteps.length} | Tobulinimai: ${mergedPolish.length})`,
    ...mergedSteps.map((s) => `• ${s}`),
    ...mergedPolish.map((p) => `✨ ${p}`),
    ...(blockedItems.length ? ['', `🛑 Užblokuota: ${blockedItems.join(', ')}`] : []),
    '',
    `👁️ Paskutinis Vision DI balas: ${latestVisionScore ? `${latestVisionScore}/10` : '—'}`,
    `⏹️ Pabaigos priežastis: ${stopReason}`,
    `🌐 Gyvas žaidimas${deployTriggered ? ' (atnaujinamas ~1 min.)' : ''}:`,
    getLiveUrl()
  ];

  const tgRes = await sendTelegram(reportLines.join('\n'));
  console.log('[Autopilot] Telegram būsena:', tgRes);
  console.log('\n' + reportLines.join('\n'));
}

main().catch(async (err) => {
  console.error(err);
  await sendTelegram(`❌ Autopilotas sustojo dėl klaidos:\n${String(err.message || err).slice(0, 350)}`);
  process.exit(1);
});
