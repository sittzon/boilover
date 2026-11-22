// How each kind of round decides who goes through. The round tells its rule what happened; the rule calls
// round.qualify / round.eliminate and says when it is over.
import { MODE, STATUS, TICK_RATE } from '../config.js';
import { KIND } from '../levels/builder.js';
import { HOB, litHobs, spellAt } from '../levels/hot-plates.js';

const timeUp = (round) => round.tick >= round.level.limit * TICK_RATE;
const enough = (round) => round.qualified.length >= round.target || round.playing === 0;

// top up the qualified to the target with the best of those still playing, and knock the rest out
function settle(round, score) {
  const left = round.entries.filter((e) => e.status === STATUS.PLAYING).sort((a, b) => score(b) - score(a) || a.id - b.id);
  for (const e of left) {
    if (round.qualified.length < round.target) round.qualify(e);
    else round.eliminate(e);
  }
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
    const { level } = round;
    if (round.tick % HOB.every === 0) {
      const lit = litHobs(level, spellAt(round.tick)).map((i) => level.burners[i]);
      for (const e of round.entries) {
        const b = e.body;
        if (e.status !== STATUS.PLAYING || b.mode === MODE.RESPAWN || b.mode === MODE.STUN) continue;
        for (const h of lit) {
          const dx = b.x - h.x, dz = b.z - h.z;
          if (dx * dx + dz * dz > h.r * h.r || b.y < h.y - 0.3 || b.y > h.y + 2.2) continue;
          e.score++;
          if (e.score >= HOB.target && round.qualified.length < round.target) round.qualify(e);
          break;
        }
      }
    }
    return enough(round) || timeUp(round);
  },
  finish: (round) => settle(round, (e) => e.score),
};

const survival = {
  update(round) {
    for (const e of round.entries) {
      if (e.status === STATUS.PLAYING && e.body.mode === MODE.RESPAWN) round.eliminate(e);
    }
    const contested = round.target < round.entries.length;
    return round.playing === 0 || (contested && round.playing <= round.target) || timeUp(round);
  },
  finish(round) {
    const standing = round.entries.filter((e) => e.status === STATUS.PLAYING).sort((a, b) => b.body.y - a.body.y || a.id - b.id);
    // the final has one winner even on time; a survival round passes everyone still standing
    const keep = round.level.kind === KIND.FINAL ? round.target : standing.length;
    standing.forEach((e, i) => (i < keep ? round.qualify(e) : round.eliminate(e)));
    // several went down in the same moment: the last to fall go through
    while (round.qualified.length < round.target && round.out.length) round.qualify(round.out[round.out.length - 1]);
  },
};

export const RULES = { [KIND.RACE]: race, [KIND.SCORE]: score, [KIND.SURVIVAL]: survival, [KIND.FINAL]: survival };
