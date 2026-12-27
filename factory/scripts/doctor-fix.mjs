import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { callAI } from '../lib/ai-router.mjs';
import {
  ghRequest,
  ensureLabel,
  createPullRequest,
  setIssueLabels
} from '../lib/github.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const GAME_DIR = path.join(REPO_ROOT, 'game');
const GAME_SRC_DIR = path.join(GAME_DIR, 'src');
const DIAGNOSIS_PATH = path.resolve(__dirname, '../watchdog-diagnosis.json');
const MAX_ITERATIONS = 3;
const MAX_DOCTOR_PER_24H = 3;

function runCmd(cmd, args, cwd = REPO_ROOT) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function rollbackWorkspace() {
  runCmd('git', ['reset', '--hard', 'HEAD']);
  runCmd('git', ['clean', '-fd', 'game/src']);
}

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

// Griežtas saugiklis: DI Gydytojas negali liesti Sargo (.github/), factory/ ar docs/
function assertStrictlyGameSrc(relPath) {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (
    !/^game\/src\/[a-zA-Z0-9._/-]+$/.test(clean) ||
    clean.includes('..') ||
    clean.includes('.github') ||
    clean.includes('watchdog') ||
    clean.includes('factory')
  ) {
    throw new Error(`SAUGIKLIS: DI Gydytojui griežtai draudžiama keisti "${relPath}". Leidžiama tik game/src/.`);
  }
  return clean;
}

function applyDoctorChanges(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('DI Gydytojas nepateikė jokių failų pataisymų.');
  }
  for (const f of files) {
    const clean = assertStrictlyGameSrc(f.path);
    if (typeof f.content !== 'string' || !f.content.trim()) {
      throw new Error(`Tuščias failo turinys: ${clean}`);
    }
    const full = path.join(REPO_ROOT, clean);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, f.content, 'utf8');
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

async function countRecentDoctorPrs() {
  const prs = await ghRequest('/pulls?state=all&sort=created&direction=desc&per_page=30');
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  if (!Array.isArray(prs)) return 0;

  return prs.filter((pr) => {
    const hasLabel = (pr.labels || []).some((l) => l.name === 'watchdog-doctor');
    const isBranch = String(pr.head?.ref || '').startsWith('watchdog/fix-');
    const createdMs = Date.parse(pr.created_at || '');
    return (hasLabel || isBranch) && Number.isFinite(createdMs) && createdMs >= cutoff;
  }).length;
}

async function main() {
  console.log('=== 6 etapas: DI „Gydytojas“ ===');

  if (!fs.existsSync(DIAGNOSIS_PATH)) {
    console.log('Nerasta watchdog-diagnosis.json — DI Gydytojas nevykdomas.');
    return;
  }

  const diagnosis = JSON.parse(fs.readFileSync(DIAGNOSIS_PATH, 'utf8'));
  if (!diagnosis?.wakeDoctor) {
    console.log('Diagnozė nereikalauja DI Gydytojo.');
    return;
  }

  // Antrinis circuit breaker patikrinimas
  const recentCount = await countRecentDoctorPrs();
  if (recentCount >= MAX_DOCTOR_PER_24H) {
    console.log(`Circuit breaker sustabdė DI Gydytoją (${recentCount}/${MAX_DOCTOR_PER_24H}).`);
    return;
  }

  const baseSrcFiles = collectGameSrcFiles();
  const filesBlock = Object.entries(baseSrcFiles)
    .map(([p, content]) => `--- FILE: ${p} ---\n${content}`)
    .join('\n\n');

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const branchName = `watchdog/fix-${stamp}`;

  runCmd('git', ['config', 'user.name', 'ai-game-factory[bot]']);
  runCmd('git', ['config', 'user.email', 'ai-game-factory[bot]@users.noreply.github.com']);
  runCmd('git', ['checkout', '-b', branchName]);

  let feedback = '';
  let fixed = false;
  let rootCause = '';
  let fixSummary = '';
  let doctorModel = '';

  const system = `You are an Emergency TypeScript Game Bug-Fixer ("AI Doctor").
STRICT SECURITY & SCOPE RULES:
1. You may ONLY modify files inside "game/src/". NEVER touch .github/, factory/, docs/, or package.json.
2. Fix the exact root cause described in the Watchdog diagnosis with minimal, clean, safe changes.
3. Strict TypeScript ("tsc --noEmit && vite build") MUST pass with zero errors.
4. Return ONLY valid JSON.`;

  for (let iter = 1; iter <= MAX_ITERATIONS; iter += 1) {
    console.log(`\n--- DI Gydytojo iteracija ${iter}/${MAX_ITERATIONS} ---`);
    rollbackWorkspace();

    const prompt = `WATCHDOG DIAGNOSIS:
Source: ${diagnosis.source}
Summary: ${diagnosis.summary}
Details:
${(diagnosis.details || []).join('\n').slice(0, 5000)}

CURRENT game/src/ FILES:
${filesBlock}
${feedback ? `\nPREVIOUS FIX ATTEMPT FAILED — RESOLVE THIS:\n${feedback}` : ''}

Return ONLY valid JSON:
{
  "rootCause": "Short explanation of the bug",
  "fixSummary": "Short explanation of the fix",
  "files": [
    {
      "path": "game/src/main.ts",
      "content": "full updated file content"
    }
  ]
}`;

    const res = await callAI({
      role: 'doctor',
      system,
      prompt,
      expectJson: true,
      maxTokens: 8192,
      temperature: 0.15,
      timeoutMs: 45000
    });

    doctorModel = `${res.provider}/${res.model}`;
    const plan = res.json;
    rootCause = plan?.rootCause || diagnosis.summary;
    fixSummary = plan?.fixSummary || 'Ištaisyta klaida game/src/';

    try {
      applyDoctorChanges(plan?.files);
    } catch (err) {
      console.warn(`[Gydytojo saugiklis] ${err.message}`);
      feedback = err.message;
      continue;
    }

    const build = runGameBuild();
    if (!build.ok) {
      console.warn(`[Gydytojas Build] Klaida:\n${build.output.slice(0, 700)}`);
      feedback = `BUILD FAILED:\n${build.output}`;
      continue;
    }

    runCmd('git', ['add', '-A', 'game/src']);
    const stagedFiles = runCmd('git', ['diff', '--cached', '--name-only'])
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    if (stagedFiles.length === 0) {
      feedback = 'NO CHANGES: Your fix did not change any file in game/src/.';
      continue;
    }

    // Galutinis patikrinimas, kad į commit nepakliūtų niekas už game/src/ ribų
    for (const sf of stagedFiles) {
      assertStrictlyGameSrc(sf);
    }

    fixed = true;
    break;
  }

  if (!fixed) {
    rollbackWorkspace();
    await sendTelegram(
      `🛑 DI Gydytojui nepavyko ištaisyti klaidos per ${MAX_ITERATIONS} bandymus.\nŠaltinis: ${diagnosis.source}\nPriežastis: ${diagnosis.summary}\n👉 Reikia jūsų peržiūros.`
    );
    process.exit(1);
  }

  runCmd('git', ['commit', '-m', `fix(watchdog): ${fixSummary.slice(0, 60)}`]);
  runCmd('git', ['push', '-u', 'origin', branchName]);

  await ensureLabel('watchdog-doctor', 'b60205', 'DI Gydytojo automatinis pataisymas');

  const prBody = [
    '## 🩺 DI „Gydytojo“ automatinis pataisymas',
    '',
    `- **Klaidos šaltinis:** \`${diagnosis.source}\``,
    `- **Modelis:** \`${doctorModel}\``,
    `- **Nustatyta priežastis:** ${rootCause}`,
    `- **Pataisymas:** ${fixSummary}`,
    `- **Privalomas testas (\`tsc --noEmit && vite build\`):** ✅ Praėjo`,
    `- **Saugiklis:** Keisti tik \`game/src/\` failai (Sargas ir fabriko kodas neliečiami).`,
    '',
    '👉 Peržiūrėkite automatinę QA ataskaitą ir, jei viskas tinka, spauskite **Merge pull request**.'
  ].join('\n');

  const pr = await createPullRequest({
    title: `[Doctor Fix] ${fixSummary.slice(0, 65)}`,
    body: prBody,
    head: branchName,
    base: 'main'
  });

  await setIssueLabels(pr.number, ['watchdog-doctor']);

  // Paleidžiame 5 etapo Playwright + Vision QA patikrą šiam PR
  try {
    await ghRequest('/actions/workflows/03-qa-visual.yml/dispatches', {
      method: 'POST',
      body: { ref: 'main', inputs: { pr_number: String(pr.number) } }
    });
  } catch (err) {
    console.warn(`[Gydytojas] Nepavyko automatiškai paleisti QA workflow: ${err.message}`);
  }

  await sendTelegram(
    [
      `🩺 DI Gydytojas paruošė pataisymo PR (#${pr.number})`,
      `Priežastis: ${rootCause.slice(0, 140)}`,
      `Build ✅ | Paleista QA + Vision patikra`,
      '',
      `👉 Peržiūrėkite čia:`,
      pr.html_url
    ].join('\n')
  );

  console.log(`=== DI Gydytojas baigė sėkmingai: PR #${pr.number} ===`);
}

main().catch(async (err) => {
  console.error(err);
  await sendTelegram(`❌ Techninė DI Gydytojo klaida:\n${String(err.message || err).slice(0, 350)}`);
  process.exit(1);
});
