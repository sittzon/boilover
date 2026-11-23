// The host's rules for a show: how hard, and whether anyone can fall off. Hard is the game as first tuned; the
// easier ones slow every moving part, soften the knocks, give more time and slow the bots down to a child's pace.
export const DIFFICULTY = { EASY: 0, MEDIUM: 1, HARD: 2 };
export const DIFFICULTY_NAMES = ['easy', 'medium', 'hard'];

export const TUNING = [
  { pace: 0.55, hit: 0.72, time: 1.5, bot: { pace: 0.72, skill: 0.5, bold: 0.2, react: 4 } },
  { pace: 0.78, hit: 0.86, time: 1.25, bot: { pace: 0.86, skill: 0.78, bold: 0.6, react: 2 } },
  { pace: 1, hit: 1, time: 1, bot: { pace: 1, skill: 1, bold: 1, react: 0 } },
];

export const DEFAULT_RULES = Object.freeze({ difficulty: DIFFICULTY.EASY, noFall: false });

// one byte on the wire
export const packRules = ({ difficulty = 0, noFall = false } = {}) => (Math.min(2, difficulty & 3)) | (noFall ? 4 : 0);
export const unpackRules = (byte) => ({ difficulty: Math.min(2, byte & 3), noFall: !!(byte & 4) });
export const cleanRules = (rules) => unpackRules(packRules(rules));
