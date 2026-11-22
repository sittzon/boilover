// The browser bits round the game: the worker, installing, full screen, staying awake, the URL.
import { registerWorker, installPrompt } from '../../engine/client/pwa.js';

const SEAT_KEY = 'boilover.seat';
const UPDATE_EVERY_MS = 30 * 1000;
const JUST_OPENED_MS = 20 * 1000;   // an update this soon after loading reloads even into a held seat

export class Platform {
  constructor({ canReload, onInstallable }) {
    this.wake = null;
    this.install = null;
    this.updatePending = false;
    registerWorker({
      every: UPDATE_EVERY_MS,
      onUpdate: () => {
        if (canReload() || performance.now() < JUST_OPENED_MS) location.reload();
        else this.updatePending = true;
      },
    });
    // coming back to the tab or the installed app is when an update is most likely waiting
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.checkForUpdate();
    });
    installPrompt((prompt) => {
      this.install = prompt;
      onInstallable();
    });
  }

  async checkForUpdate() {
    try {
      await (await navigator.serviceWorker?.getRegistration())?.update();
    } catch { /* offline */ }
  }

  promptInstall() {
    this.install?.();
  }

  get canFullscreen() {
    return !!document.documentElement.requestFullscreen;
  }

  enterFullscreen() {
    if (document.fullscreenElement || !this.canFullscreen) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else this.enterFullscreen();
  }

  async stayAwake(on) {
    try {
      if (on && !this.wake && navigator.wakeLock) {
        const lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { if (this.wake === lock) this.wake = null; });
        this.wake = lock;
      } else if (!on && this.wake) {
        await this.wake.release();
        this.wake = null;
      }
    } catch { /* not allowed now */ }
  }

  inviteUrl(code) {
    return `${location.origin}/?party=${encodeURIComponent(code)}`;
  }

  // stays in the URL until the party answers, so an update's reload does not lose it
  readInvite() {
    return new URLSearchParams(location.search).get('party')?.toUpperCase() || '';
  }

  clearInvite() {
    if (location.search) history.replaceState(null, '', '/');
  }

  // the seat held for this tab, to take back after a reload
  rememberSeat({ kind, code }) {
    try { sessionStorage.setItem(SEAT_KEY, JSON.stringify({ kind, code })); } catch { /* no storage */ }
  }

  seat() {
    try { return JSON.parse(sessionStorage.getItem(SEAT_KEY)); } catch { return null; }
  }

  forgetSeat() {
    try {
      sessionStorage.removeItem(SEAT_KEY);
      sessionStorage.removeItem('boilover.token');
    } catch { /* no storage */ }
  }

  applyPendingUpdate() {
    if (this.updatePending) location.reload();
  }

  async onlineStatus() {
    try {
      const res = await fetch('/api/status', { signal: AbortSignal.timeout?.(4000) });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }
}
