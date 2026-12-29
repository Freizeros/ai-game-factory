import { loadState, saveState, balance } from './state';
import { runHeadlessRound } from './simulation';

const root = document.getElementById('app') || document.body;

const state = loadState();
saveState(state);

console.log('Karma World Pranks loaded successfully!', {
  currencyName: balance.currencyName,
  currentState: state,
  sampleHeadlessRound: runHeadlessRound(state.ownedUpgrades, 42)
});

if (root) {
  root.innerHTML = `
    <div style="background:#1a1a2e;color:#fff;font-family:sans-serif;text-align:center;padding:40px;height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;">
      <h1 style="color:#ffcc00;margin-bottom:10px;">Karma World Pranks</h1>
      <p style="color:#aaa;margin-bottom:20px;">${balance.currencyName}: ${state.currency} | Prestige: ${state.prestigeLevel}</p>
      <div style="background:#162447;padding:20px;border-radius:12px;max-width:400px;width:100%;">
        <p style="margin:0 0 10px 0;font-size:14px;color:#e4e4e4;">Core simulation test initialized & verified.</p>
        <button id="test-btn" style="background:#e43f5a;color:#fff;border:none;padding:10px 20px;border-radius:8px;cursor:pointer;font-weight:bold;">Run Test Simulation</button>
        <div id="test-output" style="margin-top:15px;font-size:13px;color:#4ecc6d;"></div>
      </div>
    </div>
  `;

  const btn = document.getElementById('test-btn');
  const out = document.getElementById('test-output');
  if (btn && out) {
    btn.addEventListener('click', () => {
      const res = runHeadlessRound(state.ownedUpgrades, Math.random() * 10000 | 0);
      out.textContent = `Simulation Result: Earned ${res.currencyEarned} coins, Finale: ${res.finaleTriggered ? 'YES' : 'NO'} (${res.timeElapsed.toFixed(1)}s)`;
    });
  }
}
