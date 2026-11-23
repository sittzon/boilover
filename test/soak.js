// Plays every round headless with the field it has in a show: node test/soak.js [seeds] [round]; DIFFICULTY=0..2 (2)
import { Round } from '../shared/game/round.js';
import { BotBrain, ThinkBudget } from '../shared/bots/brain.js';
import { THROUGH, ROUND_INFO } from '../shared/levels/index.js';
import { TICK_RATE, MODE } from '../shared/config.js';

const seeds = Number(process.argv[2] || 3), only = process.argv[3];

for (let seed = 1; seed <= seeds; seed++) {
  for (let index = 0; index < ROUND_INFO.length; index++) {
    if (only !== undefined && Number(only) !== index) continue;
    const { slot } = ROUND_INFO[index], n = slot ? THROUGH[slot - 1] : 64;
    const players = Array.from({ length: n }, (_, id) => ({ id, brain: new BotBrain(id, seed * 7919 + index) }));
    const times = [], outs = [];
    const round = new Round({
      index: slot, level: index, rules: { difficulty: Number(process.env.DIFFICULTY ?? 2) }, seed: seed * 1000 + index, players, budget: new ThinkBudget(),
      emit: (type) => { if (type === 2) outs.push(Math.round(round.tick / TICK_RATE)); if (type === 1 && round && round.tick >= 0) times.push(Math.round(round.tick / TICK_RATE)); },
    });
    const falls = new Map(), was = new Map();
    const t0 = performance.now();
    let steps = 0, worst = 0;
    while (!round.over && steps < 20000) {
      const t = performance.now();
      round.update(() => null);
      worst = Math.max(worst, performance.now() - t);
      steps++;
      for (const e of round.entries) {
        const now = e.body.mode === MODE.RESPAWN;
        if (now && !was.get(e.id)) { const k = Math.round(e.body.z / 10) * 10; falls.set(k, (falls.get(k) || 0) + 1); }
        was.set(e.id, now);
      }
    }
    const avg = (performance.now() - t0) / steps, where = [...falls].sort((a, b) => b[1] - a[1]).slice(0, 6);
    console.log(`s${seed} ${ROUND_INFO[index].id.padEnd(19)} n=${n} through=${round.qualified.length}/${round.target} ` +
      `end=${(round.tick / TICK_RATE).toFixed(0)}s first=${times[0] ?? '-'}s last-natural=${times.filter((x) => x < round.tick / TICK_RATE - 1).pop() ?? '-'}s ` +
      `n@end=${times.filter((x) => x >= Math.floor(round.tick / TICK_RATE)).length} ms/tick=${avg.toFixed(2)} max=${worst.toFixed(1)} ${ROUND_INFO[index].kind === 'survival' ? `outs=${outs.join(',')} ` : ''}falls=${where.map((w) => w.join(':')).join(' ')}`);
  }
}
