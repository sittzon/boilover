// What a thing that happened looks and sounds like.
const WHITE = [1.3, 1.3, 1.3], GOLD = [2.4, 1.6, 0.5];

export class Cues {
  constructor(particles, audio, rig, haptic) {
    Object.assign(this, { particles, audio, rig, haptic });
  }

  // event: from animate(); f: the figure; mine: this player's
  move(event, f, mine) {
    const { particles: fx, audio } = this, at = mine ? null : [f.x, f.y + 1, f.z];
    switch (event) {
      case 'jump':
        fx.dust(f.x, f.y, f.z, mine ? 4 : 2);
        audio.jump(at);
        break;
      case 'land':
        fx.dust(f.x, f.y, f.z, mine ? 7 : 3);
        audio.land(at);
        break;
      case 'blast': {
        const bx = Math.sin(f.yaw), bz = Math.cos(f.yaw);
        fx.steam(f.x + bx * 0.6, f.y + 0.55, f.z + bz * 0.6, bx * 6, 1, bz * 6, mine ? 12 : 6, 0.35);
        fx.ring(f.x, f.y + 0.1, f.z, WHITE, 0.4, 5);
        audio.blast(at);
        if (mine) { this.rig.shake = 0.5; this.haptic(18); }
        break;
      }
      case 'stun':
        fx.sparks(f.x, f.y + 1, f.z, mine ? 18 : 8);
        audio.bonk(at);
        if (mine) { this.rig.shake = 1.3; this.haptic([30, 30, 30]); }
        break;
      case 'launch':
        fx.steam(f.x, f.y + 0.2, f.z, 0, 8, 0, 10, 0.5);
        audio.vent(at);
        if (mine) this.haptic(25);
        break;
      default:
    }
  }

  running(f, dt, mine) {
    if (f.rattle > 0.6 && Math.random() < dt * 22) {
      this.particles.steam(f.x + Math.sin(f.yaw) * 0.6, f.y + 0.6, f.z + Math.cos(f.yaw) * 0.6, 0, 1.5, 0, 1, 0.25);
    } else if (f.run > 0.8 && Math.random() < dt * (mine ? 5 : 1.2)) {
      this.particles.steam(f.x + Math.cos(f.yaw) * 0.74, f.y + 1.28, f.z - Math.sin(f.yaw) * 0.74, 0, 1.2, 0, 1, 0.11);
    }
  }

  qualified(f, mine) {
    this.particles.confetti(f.x, f.y + 1, f.z, mine ? 120 : 16);
    this.particles.ring(f.x, f.y, f.z, GOLD, 0.6, 6);
    if (mine) this.audio.qualified();
    else this.audio.ding([f.x, f.y, f.z]);
  }

  eliminated(f, mine) {
    this.particles.steam(f.x, f.y + 1, f.z, 0, 3, 0, 12, 0.4);
    if (mine) this.audio.eliminated();
  }

  emote(f, n, mine) {
    const at = mine ? null : [f.x, f.y + 1, f.z];
    if (n === 0) {
      this.particles.steam(f.x, f.y + 1.4, f.z, 0, 4, 0, 8, 0.25);
      this.audio.whistle(at);
    } else {
      this.audio.pip(at, n);
    }
  }

  strike(x, y, z, storm) {
    const { particles: fx } = this;
    if (storm) {
      fx.sparks(x, y + 0.5, z, 30, [1.4, 2.2, 3.4], 11);
      fx.ring(x, y, z, [1.5, 2.2, 3], 1, 16);
      this.audio.thunder([x, y, z]);
      this.rig.shake = Math.max(this.rig.shake, 0.9);
    } else {
      fx.dust(x, y, z, 14);
      this.audio.crumble([x, y, z]);
    }
  }
}
