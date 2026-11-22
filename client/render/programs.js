// Every shader program, built per quality variant the first time it is needed (and ahead of that by warm()).
import { Program } from '../../engine/gfx/program.js';
import { HEAD } from './shaders/common.js';
import * as deck from './shaders/deck.js';
import * as model from './shaders/model.js';
import * as sky from './shaders/sky.js';
import * as fx from './shaders/fx.js';
import * as post from './shaders/post.js';

// [vertex, fragment, the variant flags it depends on]
const TABLE = {
  deck: [deck.deckVS, deck.deckFS, ['LOW', 'DIRECT', 'SHADOWS']],
  prop: [model.propVS, model.modelFS, ['LOW', 'DIRECT', 'SHADOWS']],
  kettle: [model.kettleVS, model.kettleFS, ['LOW', 'DIRECT', 'SHADOWS']],
  deckDepth: [deck.deckVS, model.depthFS, []],
  propDepth: [model.propVS, model.depthFS, []],
  kettleDepth: [model.kettleVS, model.depthFS, []],
  sky: [sky.screenVS, sky.skyFS, ['LOW', 'DIRECT']],
  particle: [fx.particleVS, fx.particleFS, ['DIRECT']],
  beam: [fx.beamVS, fx.beamFS, ['DIRECT']],
  blob: [fx.blobVS, fx.blobFS, []],
  label: [fx.labelVS, fx.labelFS, []],
  down: [sky.screenVS, post.downFS, []],
  up: [sky.screenVS, post.upFS, []],
  grade: [sky.screenVS, post.gradeFS, []],
};
const MAIN = ['deck', 'prop', 'kettle', 'sky', 'particle', 'beam', 'blob', 'label'];

export class Programs {
  constructor(gl) {
    this.gl = gl;
    this.built = new Map();
    this.flags = { LOW: false, DIRECT: false, SHADOWS: false };
    this.current = {};
  }

  // the variant every get() returns from now on
  setVariant(flags) {
    this.flags = flags;
    this.current = {};
  }

  get(name) {
    let program = this.current[name];
    if (program) return program;
    const [vs, fs, uses] = TABLE[name];
    const defines = uses.filter((f) => this.flags[f]).map((f) => `#define ${f} 1\n`).join('');
    const key = `${name}|${defines}`;
    program = this.built.get(key);
    if (!program) {
      program = new Program(this.gl, vs, fs, defines, (source, d) => HEAD + d + source);
      this.built.set(key, program);
    }
    this.current[name] = program;
    return program;
  }

  warm({ hdr, shadows }) {
    for (const name of MAIN) this.get(name);
    if (shadows) for (const name of ['deckDepth', 'propDepth', 'kettleDepth']) this.get(name);
    if (hdr) for (const name of ['down', 'up', 'grade']) this.get(name);
    this.gl.flush();
  }
}
