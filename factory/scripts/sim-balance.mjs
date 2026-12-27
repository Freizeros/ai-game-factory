import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const ARTIFACTS_DIR = path.resolve(__dirname, '../qa-artifacts');

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function findBalanceFile() {
  const candidates = [
    path.join(REPO_ROOT, 'game/src/balance.json'),
    path.join(REPO_ROOT, 'docs/balance.json')
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function writeReport(report) {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(ARTIFACTS_DIR, 'sim-report.json'),
    JSON.stringify(report, null, 2) + '\n',
    'utf8'
  );
}

function getUpgradeCost(u, level) {
  return Math.ceil(Number(u.baseCost) * Math.pow(Number(u.costMultiplier), level));
}

function applyUpgradeEffect(mods, u) {
  const type = String(u.effectType || u.id || '').toLowerCase();
  const val = Number(u.effectValue) || 0;

  if (/power|click|damage|tap|strength/.test(type)) {
    mods.power += val;
  } else if (/spawn|rate|speed|freq/.test(type)) {
    mods.spawnRate += val > 5 ? val * 0.05 : val;
  } else if (/time|duration|sec/.test(type)) {
    mods.extraTime += Math.min(val, 15);
  } else if (/crit/.test(type)) {
    mods.critChance = Math.min(0.8, mods.critChance + (val > 1 ? val / 100 : val));
  } else if (/auto|pulse|drone|passive/.test(type)) {
    mods.autoPerSec += val;
  } else if (/radius|range|area|size/.test(type)) {
    mods.efficiencyMult += Math.min(0.35, val > 5 ? 0.1 : val * 0.1);
  } else {
    // reward_mult, combo_mult ar kiti daugikliai
    mods.rewardMult += val > 5 ? val / 100 : val * 0.25;
  }
}

function simulateSession(balance, seed, accuracy) {
  const rand = createRng(seed);
  const upgrades = balance.upgrades || [];
  const levels = new Map(upgrades.map((u) => [u.id, 0]));

  const baseDuration = Number(balance.roundDurationSec);
  const baseReward = Number(balance.baseReward);
  const baseSpawnRate = Number(balance.baseSpawnRatePerSec) || 1.5;
  const targetWin = Number(balance.targetWinCurrency) || 0;

  let currency = 0;
  let totalEarned = 0;
  let boughtAfterR1 = false;
  let boughtAfterR2 = false;
  let winRound = null;
  let hadInvalidNumber = false;

  for (let round = 1; round <= 25; round += 1) {
    const mods = {
      power: baseReward,
      spawnRate: baseSpawnRate,
      extraTime: 0,
      critChance: 0.05,
      autoPerSec: 0,
      efficiencyMult: 1,
      rewardMult: 1
    };

    for (const u of upgrades) {
      const lvl = levels.get(u.id) || 0;
      for (let k = 0; k < lvl; k += 1) {
        applyUpgradeEffect(mods, u);
      }
    }

    const duration = Math.min(90, baseDuration + mods.extraTime);
    const variance = 0.88 + rand() * 0.24;
    const activeHits = duration * mods.spawnRate * accuracy * mods.efficiencyMult * variance;
    const critMult = 1 + mods.critChance * 1.5;
    const activeGain = activeHits * mods.power * critMult * mods.rewardMult;
    const autoGain = duration * mods.autoPerSec * mods.rewardMult;
    const roundGain = activeGain + autoGain;

    if (!Number.isFinite(roundGain) || roundGain < 0) {
      hadInvalidNumber = true;
      break;
    }

    currency += roundGain;
    totalEarned += roundGain;

    if (targetWin > 0 && winRound === null && totalEarned >= targetWin) {
      winRound = round;
    }

    // Žaidėjas perka pigiausius įperkamus atnaujinimus tarp raundų
    let boughtThisRound = 0;
    for (let guard = 0; guard < 15; guard += 1) {
      let best = null;
      let bestCost = Infinity;

      for (const u of upgrades) {
        const lvl = levels.get(u.id) || 0;
        if (lvl >= Number(u.maxLevel || 1)) continue;
        const cost = getUpgradeCost(u, lvl);
        if (!Number.isFinite(cost) || cost <= 0) {
          hadInvalidNumber = true;
          continue;
        }
        if (cost <= currency && cost < bestCost) {
          best = u;
          bestCost = cost;
        }
      }

      if (!best) break;
      currency -= bestCost;
      levels.set(best.id, (levels.get(best.id) || 0) + 1);
      boughtThisRound += 1;
    }

    if (round === 1 && boughtThisRound > 0) boughtAfterR1 = true;
    if (round <= 2 && boughtThisRound > 0) boughtAfterR2 = true;
  }

  return { boughtAfterR1, boughtAfterR2, winRound, totalEarned, hadInvalidNumber };
}

function main() {
  console.log('=== 5 etapas: 200 sesijų ekonomikos simuliacija ===');

  const balancePath = findBalanceFile();
  if (!balancePath) {
    const report = {
      ok: true,
      skipped: true,
      summary: 'Nerastas balance.json — simuliacija praleista (pradinis karkasas).',
      blockers: [],
      warnings: []
    };
    writeReport(report);
    console.log(report.summary);
    return;
  }

  const blockers = [];
  const warnings = [];
  let balance;

  try {
    balance = JSON.parse(fs.readFileSync(balancePath, 'utf8'));
  } catch (err) {
    const report = {
      ok: false,
      skipped: false,
      summary: `Nekorektiškas JSON faile ${path.basename(balancePath)}`,
      blockers: [`balance.json parse klaida: ${err.message}`],
      warnings: []
    };
    writeReport(report);
    console.error(report.blockers[0]);
    return;
  }

  const dur = Number(balance.roundDurationSec);
  if (!Number.isFinite(dur) || dur < 25 || dur > 65) {
    blockers.push(`roundDurationSec (${balance.roundDurationSec}) turi būti tarp 30 ir 60 sek.`);
  } else if (dur < 30 || dur > 60) {
    warnings.push(`roundDurationSec (${dur}s) nežymiai už 30–60s intervalo.`);
  }

  if (!Number.isFinite(Number(balance.baseReward)) || Number(balance.baseReward) <= 0) {
    blockers.push(`baseReward (${balance.baseReward}) turi būti teigiamas skaičius.`);
  }

  const upgrades = Array.isArray(balance.upgrades) ? balance.upgrades : [];
  if (upgrades.length < 3) {
    blockers.push(`Per mažai atnaujinimų (rasta ${upgrades.length}, reikia bent 3).`);
  }

  for (const u of upgrades) {
    if (!u.id || !u.name) blockers.push('Yra atnaujinimas be id arba name.');
    if (!Number.isFinite(Number(u.baseCost)) || Number(u.baseCost) <= 0) {
      blockers.push(`Atnaujinimas "${u.id}" turi nekorektišką baseCost: ${u.baseCost}`);
    }
    if (!Number.isFinite(Number(u.costMultiplier)) || Number(u.costMultiplier) <= 1.0) {
      blockers.push(`Atnaujinimas "${u.id}" turi per mažą costMultiplier: ${u.costMultiplier}`);
    }
    if (!Number.isFinite(Number(u.maxLevel)) || Number(u.maxLevel) < 1) {
      blockers.push(`Atnaujinimas "${u.id}" turi nekorektišką maxLevel: ${u.maxLevel}`);
    }
  }

  const SESSIONS = 200;
  const profiles = [0.65, 0.82, 0.95];
  let r1BuyCount = 0;
  let r2BuyCount = 0;
  let winCount = 0;
  let instantWinCount = 0;
  let invalidCount = 0;
  const winRounds = [];

  if (blockers.length === 0) {
    for (let i = 0; i < SESSIONS; i += 1) {
      const acc = profiles[i % profiles.length];
      const res = simulateSession(balance, 1337 + i * 7919, acc);
      if (res.hadInvalidNumber) invalidCount += 1;
      if (res.boughtAfterR1) r1BuyCount += 1;
      if (res.boughtAfterR2) r2BuyCount += 1;
      if (res.winRound !== null) {
        winCount += 1;
        winRounds.push(res.winRound);
        if (res.winRound <= 1) instantWinCount += 1;
      }
    }

    if (invalidCount > 0) {
      blockers.push(`Simuliacijoje aptiktos NaN / Infinity reikšmės (${invalidCount}/${SESSIONS} sesijų).`);
    }
    if (r2BuyCount === 0) {
      blockers.push('Ankstyvos eigos aklavietė: nė viena iš 200 sesijų negalėjo nusipirkti atnaujinimo net po 2 raundų.');
    } else if (r1BuyCount < SESSIONS * 0.5) {
      warnings.push(`Tik ${Math.round((r1BuyCount / SESSIONS) * 100)}% sesijų gali įpirkti atnaujinimą iškart po 1 raundo.`);
    }
    if (instantWinCount > SESSIONS * 0.5) {
      blockers.push('Ekonomika per lengva: >50% sesijų pasiekia pergalę jau 1 raunde.');
    }
    if (Number(balance.targetWinCurrency) > 0 && winCount === 0) {
      warnings.push('Per 25 raundus nė viena simuliuota sesija nepasiekė targetWinCurrency (gali būti per ilgas progresas).');
    }
  }

  const avgWinRound = winRounds.length
    ? Number((winRounds.reduce((a, b) => a + b, 0) / winRounds.length).toFixed(1))
    : null;

  const report = {
    ok: blockers.length === 0,
    skipped: false,
    sessions: SESSIONS,
    roundDurationSec: dur,
    upgradesCount: upgrades.length,
    r1AffordPct: Math.round((r1BuyCount / SESSIONS) * 100),
    r2AffordPct: Math.round((r2BuyCount / SESSIONS) * 100),
    winRatePct: Math.round((winCount / SESSIONS) * 100),
    avgWinRound,
    blockers,
    warnings,
    summary:
      blockers.length === 0
        ? `200 sesijų OK | Po R1 perka: ${Math.round((r1BuyCount / SESSIONS) * 100)}% | Pergalė: ${avgWinRound ? `~${avgWinRound} raund.` : 'be ribos'}`
        : `Ekonomikos klaidos (${blockers.length}): ${blockers[0]}`
  };

  writeReport(report);
  console.log('[Simuliacija]', report.summary);
  if (warnings.length) console.warn('[Simuliacija Įspėjimai]', warnings.join(' | '));
  if (blockers.length) console.error('[Simuliacija Blockeriai]', blockers.join(' | '));
}

main();
