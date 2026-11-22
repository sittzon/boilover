// How each kind of round decides who goes through. The round tells its rule what happened; the rule calls
// round.qualify / round.eliminate and says when it is over.
import { MODE, STATUS, TICK_RATE } from '../config.js';
import { KIND } from '../levels/builder.js';
import { HOB, litHobs, spellAt } from '../levels/hot-plates.js';

const timeUp = (round) => round.tick >= round.level.limit * TICK_RATE;
const enough = (round) => round.qualified.length >= round.target || round.playing === 0;

// top up the qualified to the target with the best of those still playing, and knock the rest out
function settle(round, score) {
  const left = round.entries.filter((e) => e.status === STATUS.PLAYING).sort((a, b) => score(b) - score(a) || b.lot - a.lot);
  const through = left.splice(0, Math.max(0, round.target - round.qualified.length));
  for (const e of through) round.qualify(e);
  // worst first: the podium takes the last two out as second and third
  for (const e of left.reverse()) round.eliminate(e);
}

const race = {
  update(round) {
    for (const e of round.entries) {
      if (e.status !== STATUS.PLAYING) continue;
      const b = e.body;
      if (b.z < round.level.finishZ && b.mode !== MODE.RESPAWN && b.y > round.level.killY(b.z) + 6) {
        if (round.qualified.length < round.target) round.qualify(e);
      }
    }
    return enough(round) || timeUp(round);
  },
  finish: (round) => settle(round, (e) => -e.body.z),
};

const score = {
  update(round) {
    const { level } = round, full = HOB.target * HOB.every, ready = [];
    const lit = litHobs(level, spellAt(round.tick)).map((i) => level.burners[i]);
    for (const e of round.entries) {
      const b = e.body;
      if (e.status !== STATUS.PLAYING) continue;
      if (b.mode !== MODE.RESPAWN && b.mode !== MODE.STUN) {
        for (const h of lit) {
          const dx = b.x - h.x, dz = b.z - h.z;
          if (dx * dx + dz * dz > h.r * h.r || b.y < h.y - 0.3 || b.y > h.y + 2.2) continue;
          e.heat++;                              // every tick, so ties are rare
          e.score = Math.floor(e.heat / HOB.every);
          break;
        }
      }
      if (e.heat >= full) ready.push(e);
    }
    ready.sort((a, b) => b.heat - a.heat);
    const places = round.target - round.qualified.length, next = ready[places];
    for (const e of ready.slice(0, places)) {
      if (next && e.heat === next.heat) break;   // level for the last place: play on until one leads
      round.qualify(e);
    }
    return enough(round) || timeUp(round);
  },
  finish: (round) => settle(round, (e) => e.heat),
};

const survival = {
  update(round) {
    const fallen = round.entries.filter((e) => e.status === STATUS.PLAYING && e.body.mode === MODE.RESPAWN);
    // the last out can still go through, so falling together must not rank by the list
    for (const e of fallen.sort((a, b) => a.lot - b.lot)) {
      if (round.open) round.qualify(e);
      else round.eliminate(e);
    }
    const n = round.entries.length;
    // with nobody to send home it lasts until one is left
    const settled = round.open ? n > 1 && round.playing <= 1 : n > round.target && round.playing <= round.target;
    return round.playing === 0 || settled || timeUp(round);
  },
  finish(round) {
    const standing = round.entries.filter((e) => e.status === STATUS.PLAYING).sort((a, b) => b.body.y - a.body.y || b.lot - a.lot);
    // a final has one winner even on time; a survival round passes everyone still standing
    const keep = round.final ? round.target : standing.length;
    standing.forEach((e, i) => (i < keep ? round.qualify(e) : round.eliminate(e)));
    // several went down in the same moment: the last to fall go through
    while (round.qualified.length < round.target && round.out.length) round.qualify(round.out[round.out.length - 1]);
  },
};

export const RULES = { [KIND.RACE]: race, [KIND.SCORE]: score, [KIND.SURVIVAL]: survival };
