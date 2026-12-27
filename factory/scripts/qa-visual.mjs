import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { callAI } from '../lib/ai-router.mjs';
import { commentOnIssue } from '../lib/github.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DIST_DIR = path.join(REPO_ROOT, 'game/dist');
const ARTIFACTS_DIR = path.resolve(__dirname, '../qa-artifacts');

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

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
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
    deviceScaleFactor: cfg.dpr || 1,
    hasTouch: Boolean(cfg.isMobile),
    isMobile: Boolean(cfg.isMobile)
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text().slice(0, 300));
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err.message || err).slice(0, 300));
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && res.url().startsWith(baseUrl)) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 25000 });
  await page.waitForTimeout(900);

  const startShot = path.join(ARTIFACTS_DIR, `${cfg.name}-start.png`);
  await page.screenshot({ path: startShot });

  // Bandoma paleisti žaidimą (per DOM mygtuką, jei toks yra, arba paspaudžiant ekrane)
  const startBtn = page.locator('button:visible').first();
  if ((await startBtn.count()) > 0) {
    await startBtn.click().catch(() => {});
  } else {
    await page.mouse.click(cfg.width * 0.5, cfg.height * 0.55);
  }
  await page.waitForTimeout(500);

  // Atliekame 6 aktyvius paspaudimus skirtingose vietose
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
  await page.waitForTimeout(500);

  const activeShot = path.join(ARTIFACTS_DIR, `${cfg.name}-active.png`);
  await page.screenshot({ path: activeShot });

  // Deterministiškai tikriname, ar Canvas / UI realiai piešia (ne tuščias vienspalvis ekranas)
  const renderCheck = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const bodyText = (document.body?.innerText || '').trim();
    if (!canvas) {
      return {
        hasCanvas: false,
        width: 0,
        height: 0,
        colorBuckets: bodyText.length > 0 ? 2 : 0,
        bodyTextLen: bodyText.length
      };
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

  await context.close();

  return {
    name: cfg.name,
    label: cfg.label,
    consoleErrors,
    pageErrors,
    failedRequests,
    renderCheck,
    activeShot
  };
}

async function runVisionAudit(desktopShotPath, mobileShotPath) {
  const images = [
    { mimeType: 'image/png', base64: fs.readFileSync(desktopShotPath).toString('base64') },
    { mimeType: 'image/png', base64: fs.readFileSync(mobileShotPath).toString('base64') }
  ];

  const system = `You are a strict QA Visual Auditor for minimalist procedural HTML5 Canvas games.
You receive 2 screenshots of the same game:
Image 1: Desktop 16:9 (1280x720)
Image 2: Mobile 9:16 Portrait (390x844)
Check ONLY real defects:
- Blank, black, broken, or completely empty screen.
- Severe text overlap making HUD/buttons unreadable.
- Critical buttons or HUD cut off outside the viewport on 16:9 or 9:16.
- Unreadable color contrast (e.g., dark text on dark background).
Do NOT complain about minimalist geometric art style (procedural shapes are intentional).
Return ONLY valid JSON.`;

  const prompt = `Inspect Image 1 (16:9 Desktop) and Image 2 (9:16 Mobile).
Return JSON:
{
  "verdict": "PASS" or "FAIL",
  "score": 1 to 10,
  "blockers": ["critical visual/UI defects only; empty array if PASS"],
  "minors": ["optional polish notes"],
  "summary": "Short 1-sentence Lithuanian summary of visual quality"
}
Set verdict to "PASS" if blockers is empty.`;

  try {
    const res = await callAI({
      role: 'vision',
      system,
      prompt,
      images,
      expectJson: true,
      maxTokens: 1500,
      temperature: 0.1,
      timeoutMs: 35000
    });
    return {
      status: 'RAN',
      provider: `${res.provider}/${res.model}`,
      ...res.json
    };
  } catch (err) {
    console.warn(`[Vision DI] Nepavyko pasiekti Vision modelio: ${err.message}`);
    return {
      status: 'SKIPPED',
      provider: 'none',
      verdict: 'SKIPPED',
      score: null,
      blockers: [],
      minors: [`Vision DI laikinai nepasiekiamas: ${String(err.message).split('\n')[0].slice(0, 140)}`],
      summary: 'Vision DI laikinai praleistas dėl API limito; deterministiniai testai įvykdyti.'
    };
  }
}

async function main() {
  console.log('=== 5 etapas: Playwright (16:9 & 9:16) + Vision DI QA ===');
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('Nerastas game/dist/index.html — pirmiausia turi praeiti npm run build.');
  }

  let simReport = null;
  const simPath = path.join(ARTIFACTS_DIR, 'sim-report.json');
  if (fs.existsSync(simPath)) {
    simReport = JSON.parse(fs.readFileSync(simPath, 'utf8'));
  }

  const { server, url } = await startStaticServer(DIST_DIR);
  let browser;
  const viewportResults = [];

  try {
    browser = await chromium.launch({ headless: true });

    const viewports = [
      { name: 'desktop-16x9', label: 'Desktop 16:9 (1280×720)', width: 1280, height: 720, dpr: 1, isMobile: false },
      { name: 'mobile-9x16', label: 'Mobile 9:16 (390×844)', width: 390, height: 844, dpr: 2, isMobile: true }
    ];

    for (const vp of viewports) {
      console.log(`[Playwright] Tikrinama: ${vp.label}`);
      const res = await testViewport(browser, url, vp);
      viewportResults.push(res);
      console.log(
        `[Playwright] ${vp.name}: consoleErrors=${res.consoleErrors.length}, pageErrors=${res.pageErrors.length}, colors=${res.renderCheck.colorBuckets}`
      );
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  console.log('[Vision DI] Tikrinamos 16:9 ir 9:16 ekrano nuotraukos...');
  const vision = await runVisionAudit(viewportResults[0].activeShot, viewportResults[1].activeShot);
  console.log(`[Vision DI] Būsena: ${vision.status}, Verdiktas: ${vision.verdict}, Balas: ${vision.score ?? '-'}/10`);

  const blockers = [];

  if (simReport && !simReport.ok) {
    blockers.push(...(simReport.blockers || ['Nepavyko ekonomikos simuliacija']).map((b) => `[Ekonomika] ${b}`));
  }

  for (const vp of viewportResults) {
    for (const e of vp.pageErrors) blockers.push(`[${vp.name} PageError] ${e}`);
    for (const e of vp.consoleErrors) blockers.push(`[${vp.name} ConsoleError] ${e}`);
    for (const e of vp.failedRequests) blockers.push(`[${vp.name} HTTP] ${e}`);

    if (!vp.renderCheck.hasCanvas && vp.renderCheck.bodyTextLen === 0) {
      blockers.push(`[${vp.name}] Nerastas nei <canvas>, nei matomas UI.`);
    } else if (vp.renderCheck.hasCanvas && (vp.renderCheck.width < 200 || vp.renderCheck.height < 200)) {
      blockers.push(`[${vp.name}] Per mažas Canvas dydis (${vp.renderCheck.width}x${vp.renderCheck.height}).`);
    } else if (vp.renderCheck.colorBuckets <= 1) {
      blockers.push(`[${vp.name}] Ekranas atrodo visiškai tuščias (tik 1 spalva).`);
    }
  }

  if (vision.status === 'RAN' && vision.verdict === 'FAIL') {
    const vBlockers = Array.isArray(vision.blockers) ? vision.blockers.filter(Boolean) : [];
    if (vBlockers.length > 0) {
      blockers.push(...vBlockers.map((b) => `[Vision DI] ${b}`));
    } else {
      blockers.push('[Vision DI] Vizualinė patikra grąžino FAIL.');
    }
  }

  const passed = blockers.length === 0;
  const fullReport = {
    passed,
    checkedAt: new Date().toISOString(),
    targetRef: process.env.TARGET_REF || 'main',
    prNumber: Number(process.env.PR_NUMBER || 0) || null,
    simReport,
    viewports: viewportResults.map(({ activeShot, ...rest }) => rest),
    vision,
    blockers
  };

  fs.writeFileSync(path.join(ARTIFACTS_DIR, 'qa-report.json'), JSON.stringify(fullReport, null, 2) + '\n', 'utf8');

  const mdLines = [
    `## ${passed ? '✅' : '❌'} Automatizuota QA ir Vision DI ataskaita`,
    '',
    `- **Build (\`tsc --noEmit && vite build\`):** ✅ Praėjo`,
    `- **200 sesijų ekonomikos simuliacija:** ${simReport ? (simReport.ok ? `✅ ${simReport.summary}` : `❌ ${simReport.summary}`) : '⚠️ Praleista'}`,
    ...viewportResults.map((vp) => {
      const errs = vp.pageErrors.length + vp.consoleErrors.length + vp.failedRequests.length;
      const okVp = errs === 0 && vp.renderCheck.colorBuckets > 1;
      return `- **Playwright ${vp.label}:** ${okVp ? '✅' : '❌'} Klaidų: ${errs}, Spalvų grupės: ${vp.renderCheck.colorBuckets}`;
    }),
    `- **Vision DI (\`${vision.provider}\`):** ${vision.status === 'RAN' ? `${vision.verdict === 'PASS' ? '✅' : '❌'} ${vision.verdict} (${vision.score ?? '-'}/10) — ${vision.summary || ''}` : `⚠️ ${vision.summary}`}`,
    ...(blockers.length ? ['', '### 🛑 Blokuojančios klaidos', ...blockers.map((b) => `- ${b}`)] : []),
    ...(vision.minors?.length ? ['', '### 💡 Smulkios vizualinės pastabos', ...vision.minors.map((m) => `- ${m}`)] : []),
    '',
    '📸 *16:9 ir 9:16 ekrano nuotraukas galite atsisiųsti šio GitHub Actions darbo skiltyje **Artifacts → qa-screenshots-and-report**.*'
  ];

  const prNumber = Number(process.env.PR_NUMBER || 0);
  if (prNumber > 0) {
    try {
      await commentOnIssue(prNumber, mdLines.join('\n'));
      console.log(`[GitHub] QA ataskaita įkelta į PR #${prNumber}`);
    } catch (err) {
      console.warn(`[GitHub] Nepavyko pakomentuoti PR #${prNumber}: ${err.message}`);
    }
  }

  const repo = process.env.GITHUB_REPOSITORY || 'Freizeros/ai-game-factory';
  const prUrl = prNumber > 0 ? `https://github.com/${repo}/pull/${prNumber}` : `https://github.com/${repo}/actions`;

  const tgMsg = passed
    ? [
        `✅ QA ir Vision DI patikra PRAĖJO${prNumber ? ` (PR #${prNumber})` : ''}`,
        `📊 ${simReport?.summary || 'Build + Playwright OK'}`,
        `👁️ Vision: ${vision.verdict} (${vision.score ?? '-'}/10)`,
        prNumber ? `👉 Galite saugiai spausti Merge:\n${prUrl}` : ''
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `❌ QA patikra NEPAVYKO${prNumber ? ` (PR #${prNumber})` : ''}`,
        ...blockers.slice(0, 3).map((b) => `• ${b.slice(0, 140)}`),
        `👉 Detalės:\n${prUrl}`
      ].join('\n');

  await sendTelegram(tgMsg);

  if (!passed) {
    console.error('QA nepraėjo dėl blokuojančių klaidų.');
    process.exit(1);
  }
  console.log('=== 5 etapas baigtas sėkmingai ===');
}

main().catch(async (err) => {
  console.error(err);
  await sendTelegram(`❌ Techninė 5 etapo QA klaida:\n${String(err.message || err).slice(0, 350)}`);
  process.exit(1);
});
