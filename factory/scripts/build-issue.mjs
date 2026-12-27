import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { callAI, saveModelRegistry } from '../lib/ai-router.mjs';
import {
  ensureLabel,
  getIssue,
  listIssues,
  setIssueLabels,
  createPullRequest,
  commentOnIssue
} from '../lib/github.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const GAME_DIR = path.join(REPO_ROOT, 'game');
const GAME_SRC_DIR = path.join(GAME_DIR, 'src');
const MAX_ITERATIONS = 3;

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

function readTextIfExists(relPath, maxChars = 14000) {
  const full = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8').slice(0, maxChars);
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

function summarizeExports(srcFiles) {
  const lines = [];
  for (const [filePath, content] of Object.entries(srcFiles)) {
    const matches = [...content.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class|interface|type)\s+([A-Za-z0-9_]+)/g)];
    const names = matches.map((m) => m[1]);
    lines.push(`- ${filePath}: ${names.length ? names.join(', ') : '(no named exports)'}`);
  }
  return lines.join('\n');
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
    throw new Error('Programuotojas negrąžino jokių failų pakeitimų');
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

async function pickTargetIssue() {
  const requestedNum = Number(process.env.ISSUE_NUMBER || 0);
  if (requestedNum > 0) {
    return getIssue(requestedNum);
  }

  const issues = (await listIssues({ state: 'open', labels: ['ai-task'] }))
    .filter((i) => !i.pull_request)
    .sort((a, b) => a.number - b.number);

  const hasLabel = (issue, name) => (issue.labels || []).some((l) => l.name === name);

  const ready = issues.find((i) => hasLabel(i, 'status:ready') && !hasLabel(i, 'status:in-review') && !hasLabel(i, 'status:blocked'));
  if (ready) return ready;

  const queued = issues.find((i) => hasLabel(i, 'status:queued') && !hasLabel(i, 'status:in-review') && !hasLabel(i, 'status:blocked'));
  return queued || null;
}

async function callBuilder({ issue, gdd, srcFiles, feedback }) {
  const filesBlock = Object.entries(srcFiles)
    .map(([p, content]) => `--- FILE: ${p} ---\n${content}`)
    .join('\n\n');

  const feedbackBlock = feedback
    ? `\n\nPREVIOUS ATTEMPT FAILED — FIX ALL ISSUES BELOW:\n${feedback}`
    : '';

  const system = `You are a Senior TypeScript HTML5 Canvas Game Developer.
Strict rules:
1. Modify or create files ONLY inside "game/src/". Never touch factory/, docs/, .github/, or package.json.
2. Zero external dependencies or assets: use pure TypeScript, HTML5 Canvas 2D, and Web Audio API.
3. TypeScript strict mode is ON (strict, noUnusedLocals, noUnusedParameters). Zero warnings/errors allowed in "tsc --noEmit && vite build".
4. Preserve existing working functionality while cleanly implementing the requested Issue.
5. Responsive 16:9 desktop AND 9:16 mobile (390x844) safety: NEVER draw panels, buttons, upgrade cards, or text wider than the viewport. Clamp panel/card widths to Math.min(width - 24, maxPanelWidth), use compact padding on narrow screens (width < 520), and always pass maxWidth to ctx.fillText(text, x, y, maxWidth) so zero text clips off left/right edges.
6. Return ONLY valid JSON with full content of every file you create or modify.`;

  const prompt = `ISSUE #${issue.number}: ${issue.title}
${issue.body || ''}

GDD SUMMARY (docs/GDD.md):
${gdd}

CURRENT FILES IN game/src/:
${filesBlock}${feedbackBlock}

Return ONLY valid JSON:
{
  "summary": "Short 1-2 sentence summary of changes",
  "files": [
    {
      "path": "game/src/example.ts",
      "action": "write",
      "content": "full file content here"
    }
  ]
}`;

  return callAI({
    role: 'builder',
    system,
    prompt,
    expectJson: true,
    maxTokens: 8192,
    temperature: 0.2,
    timeoutMs: 45000
  });
}

async function callReviewer({ issue, diff, exportsSummary, excludeProvider }) {
  const system = `You are a Strict Senior Code Reviewer inspecting a git diff for an HTML5 TypeScript game.
CRITICAL FACT: "tsc --noEmit && vite build" ALREADY PASSED with ZERO errors on this exact workspace after applying this diff.
Therefore:
- All imports from existing unchanged files in game/src/ (listed in EXISTING WORKSPACE EXPORTS) ARE VALID. NEVER raise a blocker claiming an imported function/type from an unchanged file is missing from the diff.
Check strictly:
1. Does the diff satisfy the Issue goal and acceptance criteria without breaking gameplay?
2. Are there real runtime bugs (null dereference, NaN economy values, division by zero, infinite loops, broken touch/click input, or UI overflowing 390px mobile width)?
3. Are changes confined cleanly to game/src/ without hacks or placeholder TODOs?
Classify issues strictly:
- "blockers": MUST be fixed before merge (real crashes, missing core requirement, broken math/economy, clipped mobile UI).
- "minors": nice-to-have polish that should NOT block merging.
Return ONLY valid JSON.`;

  const prompt = `ISSUE #${issue.number}: ${issue.title}
${issue.body || ''}

EXISTING WORKSPACE EXPORTS IN game/src/ (already verified by tsc --noEmit):
${exportsSummary}

GIT DIFF TO REVIEW:
\`\`\`diff
${diff.slice(0, 24000)}
\`\`\`

Return JSON:
{
  "verdict": "APPROVED" or "CHANGES_REQUESTED",
  "blockers": ["real critical issues only; empty array if APPROVED"],
  "minors": ["optional polish suggestions"],
  "summary": "1-sentence review verdict"
}
Set verdict to "APPROVED" when blockers is empty.`;

  return callAI({
    role: 'reviewer',
    excludeProviders: [excludeProvider],
    system,
    prompt,
    expectJson: true,
    maxTokens: 2048,
    temperature: 0.15,
    timeoutMs: 30000
  });
}

async function main() {
  console.log('=== 4B Kūrimo konvejeris (Programuotojas ↔ Recenzentas) ===');

  const gdd = readTextIfExists('docs/GDD.md');
  if (!gdd) {
    throw new Error('Nerastas docs/GDD.md. Pirmiausia patvirtinkite (Merge) 4A etapo žaidimo plano Pull Request.');
  }

  const issue = await pickTargetIssue();
  if (!issue) {
    console.log('Nėra paruoštų atvirų ai-task užduočių. Darbas baigtas.');
    return;
  }

  console.log(`Vykdoma užduotis #${issue.number}: ${issue.title}`);

  await ensureLabel('status:in-review', 'fbca04', 'Sukurtas PR, laukia peržiūros');
  await ensureLabel('status:blocked', 'd93f0b', 'Sustabdyta pasiekus iteracijų limitą');

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const branchName = `factory/issue-${issue.number}-${stamp}`;

  runCmd('git', ['config', 'user.name', 'ai-game-factory[bot]']);
  runCmd('git', ['config', 'user.email', 'ai-game-factory[bot]@users.noreply.github.com']);
  runCmd('git', ['checkout', '-b', branchName]);

  const baseSrcFiles = collectGameSrcFiles();
  let feedback = '';
  let approved = false;
  let lastSummary = '';
  let lastReview = null;
  let builderInfo = '';
  let reviewerInfo = '';
  let iterationsUsed = 0;

  for (let iter = 1; iter <= MAX_ITERATIONS; iter += 1) {
    iterationsUsed = iter;
    console.log(`\n--- Iteracija ${iter}/${MAX_ITERATIONS} ---`);
    rollbackWorkspace();

    const builderRes = await callBuilder({
      issue,
      gdd,
      srcFiles: baseSrcFiles,
      feedback
    });
    builderInfo = `${builderRes.provider}/${builderRes.model}`;
    const plan = builderRes.json;
    lastSummary = plan?.summary || 'Atnaujintas žaidimo kodas';

    try {
      applyFileChanges(plan?.files);
    } catch (applyErr) {
      console.warn(`[Guardrail] ${applyErr.message}`);
      feedback = `FILE VALIDATION ERROR: ${applyErr.message}`;
      continue;
    }

    console.log('[Build] Tikrinama su tsc --noEmit && vite build...');
    const build = runGameBuild();
    if (!build.ok) {
      console.warn(`[Build] Klaida:\n${build.output.slice(0, 800)}`);
      feedback = `TYPESCRIPT / VITE BUILD FAILED:\n${build.output}`;
      continue;
    }
    console.log('[Build] Praėjo be klaidų.');

    runCmd('git', ['add', '-A', 'game/src']);
    const diff = runCmd('git', ['diff', '--cached', '--', 'game/src']);
    if (!diff.trim()) {
      feedback = 'NO DIFF PRODUCED: Your changes did not modify any file in game/src/.';
      continue;
    }

    const updatedExports = summarizeExports(collectGameSrcFiles());

    console.log('[Reviewer] Siunčiamas tik git diff + eksportų sąrašas kryžminei patikrai...');
    const reviewRes = await callReviewer({
      issue,
      diff,
      exportsSummary: updatedExports,
      excludeProvider: builderRes.provider
    });
    reviewerInfo = `${reviewRes.provider}/${reviewRes.model}`;
    lastReview = reviewRes.json;

    const blockers = Array.isArray(lastReview?.blockers) ? lastReview.blockers.filter(Boolean) : [];
    console.log(`[Reviewer] Verdiktas: ${lastReview?.verdict}, Blockeriai: ${blockers.length}`);

    if (lastReview?.verdict === 'APPROVED' && blockers.length === 0) {
      approved = true;
      break;
    }

    feedback = `CODE REVIEWER BLOCKERS (MUST FIX ALL):\n- ${blockers.join('\n- ')}\nMINORS:\n- ${(lastReview?.minors || []).join('\n- ')}`;
  }

  if (!approved) {
    console.error(`Pasiektas ${MAX_ITERATIONS} iteracijų limitas. Atliekamas automatinis rollback.`);
    rollbackWorkspace();

    await setIssueLabels(issue.number, ['ai-task', 'status:blocked']);
    await commentOnIssue(
      issue.number,
      `🛑 **DI Programuotojas sustabdytas po ${MAX_ITERATIONS} iteracijų (atliktas automatinis rollback).**\n\nPaskutinė klaida / Recenzento pastabos:\n\`\`\`\n${feedback.slice(0, 2000)}\n\`\`\``
    );
    await sendTelegram(
      `🛑 Užduotis #${issue.number} sustabdyta po ${MAX_ITERATIONS} bandymų (atliktas rollback).\n${issue.title}\nPriežastis: ${feedback.slice(0, 250)}`
    );
    process.exit(1);
  }

  const regSaved = saveModelRegistry();
  if (regSaved) {
    runCmd('git', ['add', 'factory/models-registry.json']);
  }

  runCmd('git', ['commit', '-m', `feat(issue-${issue.number}): ${issue.title.slice(0, 60)}`]);
  runCmd('git', ['push', '-u', 'origin', branchName]);

  const minors = Array.isArray(lastReview?.minors) ? lastReview.minors.filter(Boolean) : [];
  const prBody = [
    `Closes #${issue.number}`,
    '',
    `## 🛠️ Atlikti pakeitimai`,
    lastSummary,
    '',
    `## 🔁 Kryžminė patikra`,
    `- **Programuotojas:** \`${builderInfo}\``,
    `- **Recenzentas (tik \`git diff\`):** \`${reviewerInfo}\``,
    `- **Iteracijos:** ${iterationsUsed}/${MAX_ITERATIONS}`,
    `- **Build (\`tsc --noEmit && vite build\`):** ✅ Praėjo`,
    `- **Recenzento išvada:** ${lastReview?.summary || 'APPROVED'}`,
    ...(minors.length ? ['', '### Smulkios pastabos (MINOR)', ...minors.map((m) => `- ${m}`)] : []),
    '',
    '👉 Patvirtinus (**Merge pull request**), GitHub Pages automatiškai atnaujins gyvą žaidimo versiją.'
  ].join('\n');

  const pr = await createPullRequest({
    title: `[Build #${issue.number}] ${issue.title}`,
    body: prBody,
    head: branchName,
    base: 'main'
  });

  await setIssueLabels(issue.number, ['ai-task', 'status:in-review']);
  await commentOnIssue(issue.number, `✅ Parengtas ir patikrintas Pull Request: #${pr.number} (${pr.html_url})`);

  await sendTelegram(
    [
      `🛠️ Paruoštas žaidimo atnaujinimas (Issue #${issue.number})`,
      issue.title,
      `🔁 ${builderInfo.split('/')[0]} ↔ ${reviewerInfo.split('/')[0]} (${iterationsUsed} iter.) | Build ✅`,
      '',
      `👉 Patvirtinkite (Merge):`,
      pr.html_url
    ].join('\n')
  );

  console.log(`=== 4B baigta sėkmingai: PR #${pr.number} ===`);
}

main().catch(async (err) => {
  console.error(err);
  await sendTelegram(`❌ Klaida vykdant 4B etapą (Programuotojas):\n${String(err.message || err).slice(0, 400)}`);
  process.exit(1);
});
