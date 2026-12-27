import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { callAI, saveModelRegistry } from '../lib/ai-router.mjs';
import { ensureLabel, createIssue, createPullRequest } from '../lib/github.mjs';
import { sendTelegram } from '../lib/telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const MAX_ITERATIONS = 3;

function writeFileSafe(relPath, content) {
  const fullPath = path.join(REPO_ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

function runGit(args) {
  return execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim();
}

function sanitizeSlug(raw) {
  return (
    String(raw || 'micro-incremental')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'micro-incremental'
  );
}

function formatGddMarkdown(bp, review) {
  const upgradesTable = (bp.balance?.upgrades || [])
    .map(
      (u) =>
        `| \`${u.id}\` | ${u.name} | ${u.baseCost} | x${u.costMultiplier} | ${u.maxLevel} | ${u.effectType} (+${u.effectValue}) | ${u.description} |`
    )
    .join('\n');

  const milestonesList = (bp.balance?.milestones || [])
    .map((m) => `- **${m.name}** (Target: ${m.targetValue} ${bp.balance?.currencyName || 'points'}): ${m.rewardText}`)
    .join('\n');

  return `# ${bp.title}

> ${bp.tagline}

## 1. Market Fit (Web-First → Steam Micro-Incremental)
${bp.nicheReason}

## 2. Core Loop (30–60s Active Rounds)
- **Round Duration:** ${bp.balance?.roundDurationSec ?? 45} seconds
- **Core Action:** ${bp.coreLoop}
- **Controls (16:9 Desktop & 9:16 Mobile):** ${bp.controls}
- **End-of-Round Hook:** ${bp.roundEndHook}

## 3. Procedural Visuals & Audio (Zero External Assets)
- **Canvas 2D Style:** ${bp.visualStyle}
- **Color Palette:** ${bp.colorPalette}
- **Web Audio API SFX:** ${bp.audioDesign}

## 4. Economy & Upgrade Tree
- **Currency:** ${bp.balance?.currencyName || 'Energy'}
- **Base Action Reward:** ${bp.balance?.baseReward ?? 1}
- **Target Session Pacing:** ${bp.pacingNotes}

| ID | Upgrade | Base Cost | Multiplier | Max Lvl | Effect | Description |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
${upgradesTable}

## 5. Milestones & Win Goal
${milestonesList || '- Reach the final milestone to unlock Prestige / Victory.'}

## 6. Cross-Check Review Summary
- **Verdict:** ${review.verdict} (${review.score}/10)
- **Skeptic Notes:** ${(review.suggestions || []).join('; ') || 'Approved.'}
`;
}

async function generateBlueprint(theme, previousBlueprint = null, critique = null) {
  const themePrompt = theme
    ? `User requested theme/idea: "${theme}".`
    : 'Pick a fresh, catchy, profitable Active Short Incremental niche suitable for CrazyGames, itch.io, YouTube Playables, and later a $3-$5 Steam Micro-Incremental.';

  const revisionBlock =
    previousBlueprint && critique
      ? `\n\nPREVIOUS BLUEPRINT TO FIX:\n${JSON.stringify(previousBlueprint)}\n\nECONOMY SKEPTIC BLOCKERS (MUST FIX ALL):\n${JSON.stringify(critique.blockers)}\n\nSUGGESTIONS:\n${JSON.stringify(critique.suggestions)}`
      : '';

  const system = `You are a Lead Game Producer and Economy Designer specializing in viral "Active Short Incremental" HTML5 games (like Nodebuster, Digseum, Gnorp Apologue).
Constraints:
- 100% TypeScript + HTML5 Canvas 2D + Web Audio API (ZERO external images, sprites, or MP3s).
- Active 30-60 second rounds (player actively clicks/taps/aims/moves during the round, then spends earned currency in an upgrade tree between rounds).
- Must play effortlessly on both 16:9 desktop and 9:16 mobile touchscreens.
- Economy must feel juicy: player can afford 1-2 meaningful upgrades after EVERY single round, reaching victory/prestige in ~12-18 rounds (~10-15 min).
- Return ONLY strictly valid JSON matching the requested schema.`;

  const prompt = `${themePrompt}${revisionBlock}

Return a single valid JSON object with this exact structure:
{
  "slug": "short-kebab-case-name",
  "title": "Catchy Game Title (2-3 words)",
  "tagline": "Short 1-sentence hook in English",
  "nicheReason": "Why this game will retain players on web portals and Steam",
  "coreLoop": "Exact active gameplay during the 30-60s round",
  "controls": "Simple mouse/touch controls working on 16:9 and 9:16",
  "roundEndHook": "What happens when the timer ends and why the player immediately wants another round",
  "visualStyle": "Crisp minimalist procedural geometric Canvas 2D look + juicy feedback",
  "colorPalette": "4-5 hex colors with roles (bg, primary, accent, danger, text)",
  "audioDesign": "Procedural Web Audio API synth sounds for hits, combos, purchases, round end",
  "pacingNotes": "Expected income per round from Round 1 to Round 15",
  "balance": {
    "roundDurationSec": 40,
    "currencyName": "Shards",
    "baseReward": 2,
    "baseSpawnRatePerSec": 1.6,
    "targetWinCurrency": 5000,
    "upgrades": [
      {
        "id": "power",
        "name": "Upgrade Name",
        "description": "Short effect text",
        "baseCost": 10,
        "costMultiplier": 1.55,
        "maxLevel": 10,
        "effectType": "click_power",
        "effectValue": 1
      }
    ],
    "milestones": [
      {
        "id": "m1",
        "name": "Milestone Name",
        "targetValue": 100,
        "rewardText": "Unlocks bonus or visual tier"
      }
    ]
  }
}

Include 6 to 8 distinct upgrades covering varied effectTypes (e.g. click_power, radius_or_range, spawn_rate, round_time, combo_mult, auto_pulse, crit_chance, reward_mult) and 3 to 4 milestones.`;

  return callAI({
    role: 'designer',
    system,
    prompt,
    expectJson: true,
    maxTokens: 5000,
    temperature: 0.4,
    timeoutMs: 55000
  });
}

async function critiqueBlueprint(blueprint, excludeProvider) {
  const system = `You are a ruthless Game Economy Skeptic and HTML5 Technical Auditor.
Review the proposed Active Short Incremental game blueprint and balance.json.
Check strictly:
1. Round duration is strictly 30-60 seconds and gameplay is genuinely ACTIVE (not passive idle waiting).
2. Math & progression check: In Round 1, with baseReward and baseSpawnRatePerSec over roundDurationSec, can the player realistically afford at least 1-2 upgrades immediately after Round 1? Are costMultipliers reasonable (1.35 to 2.2) without soft-locks or instant inflation?
3. Scope check: 100% buildable in pure TypeScript + Canvas 2D + Web Audio API with zero external assets.
4. UI check: Works cleanly on both 16:9 desktop and 9:16 mobile portrait.
Return ONLY valid JSON.`;

  const prompt = `Audit this blueprint:\n${JSON.stringify(blueprint, null, 2)}

Return JSON:
{
  "verdict": "APPROVED" or "REVISE",
  "score": 1 to 10,
  "blockers": ["list critical math, pacing, or scope flaws; empty array if APPROVED"],
  "suggestions": ["short constructive notes"]
}
Set verdict to "APPROVED" if score >= 8 and blockers is empty.`;

  return callAI({
    role: 'skeptic',
    excludeProviders: [excludeProvider],
    system,
    prompt,
    expectJson: true,
    maxTokens: 2048,
    temperature: 0.2,
    timeoutMs: 45000
  });
}

async function decomposeTasks(blueprint) {
  const system = `You are a Senior Technical Architect breaking an approved HTML5 TypeScript game into small, atomic, sequential GitHub Issues for an AI developer.
Rules:
- All game code lives strictly inside game/src/ (NEVER modify factory/ or .github/).
- Entry point is game/src/main.ts and balance config is already at game/src/balance.json.
- Produce exactly 5 sequential tasks that build the game incrementally from playable core to polished release.
- Each task must keep "npm run build" (tsc --noEmit && vite build) passing cleanly.
- Return ONLY valid JSON.`;

  const prompt = `Approved game: ${blueprint.title} (${blueprint.tagline})
Core loop: ${blueprint.coreLoop}
Upgrades count: ${blueprint.balance?.upgrades?.length || 0}

Return JSON:
{
  "tasks": [
    {
      "step": 1,
      "title": "Short English task title",
      "goal": "Clear description of what to implement",
      "filesToTouch": ["game/src/state.ts", "game/src/main.ts"],
      "acceptanceCriteria": ["Concrete verifiable criterion 1", "Criterion 2"]
    }
  ]
}
Recommended 5-step sequence:
1. Core types, balance.json integration, localStorage save/load, and pure headless economy simulation helper.
2. Active 30-60s round gameplay loop, input handling, and responsive Canvas 2D rendering (16:9 & 9:16).
3. Upgrade tree UI screen between rounds, currency spending, and progression milestones.
4. Procedural Web Audio API sound effects, particle effects, floating damage/currency numbers, and juice.
5. Title screen, round summary, victory/prestige loop, and mobile/desktop HUD polish.`;

  return callAI({
    role: 'designer',
    system,
    prompt,
    expectJson: true,
    maxTokens: 3500,
    temperature: 0.2,
    timeoutMs: 50000
  });
}

async function main() {
  const theme = (process.env.GAME_THEME || '').trim();
  console.log(`=== 4A Planavimo konvejeris (tema: ${theme || 'automatinė niša'}) ===`);

  let blueprint = null;
  let review = null;
  let designerProvider = '';
  let skepticProvider = '';
  let iterationsUsed = 0;

  for (let iter = 1; iter <= MAX_ITERATIONS; iter += 1) {
    iterationsUsed = iter;
    console.log(`\n--- Iteracija ${iter}/${MAX_ITERATIONS} ---`);

    const designRes = await generateBlueprint(theme, blueprint, review);
    blueprint = designRes.json;
    designerProvider = `${designRes.provider}/${designRes.model}`;

    if (!blueprint?.title || !blueprint?.balance?.upgrades?.length) {
      throw new Error('Dizaineris grąžino nepilną žaidimo struktūrą');
    }

    const skepticRes = await critiqueBlueprint(blueprint, designRes.provider);
    review = skepticRes.json;
    skepticProvider = `${skepticRes.provider}/${skepticRes.model}`;

    console.log(`[Skeptikas] Verdiktas: ${review.verdict}, Balas: ${review.score}/10, Blockeriai: ${(review.blockers || []).length}`);

    if (review.verdict === 'APPROVED' && (!review.blockers || review.blockers.length === 0)) {
      break;
    }
  }

  // Normalizuojame pagrindinius skaičius saugumui
  blueprint.slug = sanitizeSlug(blueprint.slug || blueprint.title);
  const dur = Number(blueprint.balance.roundDurationSec);
  blueprint.balance.roundDurationSec = Number.isFinite(dur) ? Math.min(60, Math.max(30, dur)) : 45;

  console.log('\n--- Skaidome į mažus GitHub Issues ---');
  const tasksRes = await decomposeTasks(blueprint);
  const tasks = Array.isArray(tasksRes.json?.tasks) ? tasksRes.json.tasks.slice(0, 6) : [];
  if (tasks.length === 0) {
    throw new Error('Nepavyko suskaidyti žaidimo į GitHub Issues užduotis');
  }

  // Paruošiame Git šaką (niekada nerašome tiesiai į main)
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const branchName = `factory/plan-${blueprint.slug}-${stamp}`;

  runGit(['config', 'user.name', 'ai-game-factory[bot]']);
  runGit(['config', 'user.email', 'ai-game-factory[bot]@users.noreply.github.com']);
  runGit(['checkout', '-b', branchName]);

  const gddMd = formatGddMarkdown(blueprint, review);
  const balanceJson = JSON.stringify(blueprint.balance, null, 2) + '\n';
  const reviewJson =
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        slug: blueprint.slug,
        title: blueprint.title,
        iterationsUsed,
        designer: designerProvider,
        skeptic: skepticProvider,
        review,
        taskCount: tasks.length
      },
      null,
      2
    ) + '\n';

  writeFileSafe('docs/GDD.md', gddMd);
  writeFileSafe('docs/balance.json', balanceJson);
  writeFileSafe('game/src/balance.json', balanceJson);
  writeFileSafe('docs/plan-review.json', reviewJson);
  saveModelRegistry();

  runGit(['add', 'docs/GDD.md', 'docs/balance.json', 'game/src/balance.json', 'docs/plan-review.json', 'factory/models-registry.json']);
  runGit(['commit', '-m', `plan(${blueprint.slug}): GDD ir ekonomika (${review.score}/10)`]);
  runGit(['push', '-u', 'origin', branchName]);

  // Sukuriame etiketes
  await ensureLabel('ai-task', '1d76db', 'Užduotis DI programuotojui');
  await ensureLabel('status:ready', '0e8a16', 'Paruošta vykdymui dabar');
  await ensureLabel('status:queued', 'cfd3d7', 'Laukia eilėje po ankstesnio žingsnio');
  await ensureLabel('factory-plan', '5319e7', 'DI sugeneruotas žaidimo planas');

  const prBody = [
    `## 🎮 Naujo žaidimo planas: ${blueprint.title}`,
    `> ${blueprint.tagline}`,
    '',
    `- **Dizaineris:** \`${designerProvider}\``,
    `- **Ekonomikos skeptikas:** \`${skepticProvider}\``,
    `- **Patikros balas:** **${review.score}/10** (${review.verdict}, iteracijų: ${iterationsUsed}/${MAX_ITERATIONS})`,
    `- **Raundo trukmė:** ${blueprint.balance.roundDurationSec} sek. | **Atnaujinimų:** ${blueprint.balance.upgrades.length}`,
    '',
    '### Failai šiame PR',
    '- `docs/GDD.md` — pilnas žaidimo dizaino dokumentas',
    '- `docs/balance.json` ir `game/src/balance.json` — ekonomikos parametrai',
    '- `factory/models-registry.json` — atnaujintas greičiausių veikiančių DI modelių sąrašas',
    '',
    '👉 **Jūsų veiksmas:** Jei idėja tinka, spauskite **Merge pull request** — tada 4B etapo Programuotojas galės pradėti vykdyti sukurtus *Issues*.'
  ].join('\n');

  const pr = await createPullRequest({
    title: `[Plan] ${blueprint.title} — GDD & Balance (${review.score}/10)`,
    body: prBody,
    head: branchName,
    base: 'main'
  });

  console.log(`[GitHub] Sukurtas PR #${pr.number}: ${pr.html_url}`);

  // Sukuriame mažus, nuoseklius GitHub Issues
  const createdIssues = [];
  for (let i = 0; i < tasks.length; i += 1) {
    const t = tasks[i];
    const stepNum = t.step || i + 1;
    const isFirst = i === 0;
    const issueBody = [
      `**Žaidimas:** ${blueprint.title} (Plan PR: #${pr.number})`,
      `**Eiliškumas:** Žingsnis ${stepNum} iš ${tasks.length}`,
      '',
      '### Tikslas',
      t.goal,
      '',
      '### Failai, kuriuos galima keisti (tik `game/src/`)',
      ...(t.filesToTouch || ['game/src/main.ts']).map((f) => `- \`${f}\``),
      '',
      '### Priėmimo kriterijai',
      ...(t.acceptanceCriteria || []).map((c) => `- [ ] ${c}`),
      '',
      '### Taisyklės DI Programuotojui',
      '- Prieš rašydamas kodą, vadovaukis `docs/GDD.md` ir `game/src/balance.json`.',
      '- Nekeisk jokių failų už `game/` ribų.',
      '- `npm run build` (`tsc --noEmit && vite build`) privalo praeiti be klaidų.'
    ].join('\n');

    const issue = await createIssue({
      title: `[Step ${stepNum}/${tasks.length}] ${blueprint.title}: ${t.title}`,
      body: issueBody,
      labels: ['ai-task', isFirst ? 'status:ready' : 'status:queued']
    });
    createdIssues.push(issue);
    console.log(`[GitHub] Sukurtas Issue #${issue.number}: ${issue.title}`);
  }

  const tgText = [
    `🎮 Parengtas naujo žaidimo planas: ${blueprint.title}`,
    `"${blueprint.tagline}"`,
    '',
    `🔁 Patikra: ${designerProvider.split('/')[0]} ↔ ${skepticProvider.split('/')[0]} (${review.score}/10, ${iterationsUsed} iter.)`,
    `📋 Sukurta užduočių (Issues): ${createdIssues.length}`,
    '',
    `👉 Peržiūrėkite ir patvirtinkite (Merge) čia:`,
    pr.html_url
  ].join('\n');

  await sendTelegram(tgText);
  console.log('=== 4A Planavimo konvejeris baigtas sėkmingai ===');
}

main().catch(async (err) => {
  console.error(err);
  await sendTelegram(`❌ Nepavyko suplanuoti žaidimo (4A etapas):\n${String(err.message || err).slice(0, 400)}`);
  process.exit(1);
});
