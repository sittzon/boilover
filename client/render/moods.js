// The light of each round. Colours are linear.
export const MOODS = {
  title: {
    sun: [-0.55, 0.5, 0.55], sunColor: [1.75, 1.28, 0.82], zenith: [0.10, 0.36, 0.52], horizon: [0.98, 0.64, 0.40],
    bounce: [0.30, 0.22, 0.22], sea: [0.82, 0.56, 0.46], fog: 0.0032,
  },
  dawn: {
    sun: [-0.5, 0.62, 0.4], sunColor: [1.68, 1.3, 0.92], zenith: [0.12, 0.40, 0.62], horizon: [0.92, 0.72, 0.56],
    bounce: [0.30, 0.25, 0.27], sea: [0.82, 0.66, 0.62], fog: 0.0036,
  },
  noon: {
    sun: [0.4, 0.82, 0.35], sunColor: [1.36, 1.24, 1.02], zenith: [0.07, 0.34, 0.66], horizon: [0.62, 0.80, 0.84],
    bounce: [0.24, 0.27, 0.30], sea: [0.62, 0.73, 0.79], fog: 0.0024,
  },
  dusk: {
    sun: [0.65, 0.42, -0.5], sunColor: [1.9, 1.02, 0.55], zenith: [0.10, 0.20, 0.40], horizon: [0.95, 0.48, 0.30],
    bounce: [0.22, 0.20, 0.30], sea: [0.55, 0.36, 0.40], fog: 0.0034,
  },
  amber: {
    sun: [-0.6, 0.55, -0.35], sunColor: [1.8, 1.28, 0.7], zenith: [0.16, 0.36, 0.44], horizon: [1.0, 0.68, 0.32],
    bounce: [0.32, 0.22, 0.16], sea: [0.72, 0.45, 0.25], fog: 0.0028,
  },
  storm: {
    sun: [-0.35, 0.6, -0.6], sunColor: [1.15, 1.02, 0.85], zenith: [0.04, 0.09, 0.16], horizon: [0.34, 0.40, 0.50],
    bounce: [0.14, 0.17, 0.24], sea: [0.16, 0.21, 0.30], fog: 0.005,
  },
};

for (const mood of Object.values(MOODS)) {
  const l = Math.hypot(...mood.sun);
  mood.sun = mood.sun.map((v) => v / l);
}
