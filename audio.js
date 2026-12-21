(() => {
  'use strict';

  class DinoAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.last = '';
      this.played = [];
      this._gainScale = 1;
      this.deathVolume = 1;
      this.pauseVolume = 1;
    }

    unlock() {
      try {
        if (!this.ctx) {
          const AudioCtor = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtor) return;
          this.ctx = new AudioCtor();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.6;
          this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch {
        this.ctx = null;
      }
    }

    tone({ freq = 440, to = null, dur = 0.1, type = 'square', vol = 0.12, delay = 0 }) {
      if (!this.ctx || !this.master) return;
      try {
        const start = this.ctx.currentTime + delay;
        const oscillator = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(Math.max(20, freq), start);
        if (to !== null) {
          oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
        }
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * (this._gainScale || 1)), start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        oscillator.connect(gain).connect(this.master);
        oscillator.start(start);
        oscillator.stop(start + dur + 0.03);
      } catch {
        // 单次音频调度失败不影响后续声音或游戏。
      }
    }

    noise({ dur = 0.12, vol = 0.12, delay = 0, cutoff = 1800, q = 0.8 }) {
      if (!this.ctx || !this.master) return;
      try {
        const start = this.ctx.currentTime + delay;
        const length = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cutoff, start);
        filter.Q.value = q;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(Math.max(0.0001, vol * (this._gainScale || 1)), start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        source.connect(filter).connect(gain).connect(this.master);
        source.start(start);
      } catch {
        // 忽略音频设备限制。
      }
    }

    play(name) {
      this.unlock();
      if (this.muted || !this.ctx) return;
      if (this.ctx.state !== 'running') {
        // 浏览器可能把 AudioContext 挂起（切后台/暂停）；恢复后补播这次音效，避免暂停/死亡音效静默丢失。
        this.ctx.resume().then(() => this.play(name)).catch(() => {});
        return;
      }
      this.last = name;
      this.played.push(name);
      if (this.played.length > 240) this.played.shift();

      this._gainScale = name === 'death' ? this.deathVolume : name === 'pause' ? this.pauseVolume : 1;
      switch (name) {
        case 'jump':
          this.tone({ freq: 330, to: 660, dur: 0.12, type: 'square', vol: 0.1 });
          break;
        case 'doubleJump':
          this.tone({ freq: 520, to: 980, dur: 0.12, type: 'square', vol: 0.1 });
          this.tone({ freq: 780, to: 1240, dur: 0.07, type: 'triangle', vol: 0.06, delay: 0.03 });
          break;
        case 'attackSword':
          this.noise({ dur: 0.075, vol: 0.11, cutoff: 3200 });
          this.tone({ freq: 760, to: 260, dur: 0.1, type: 'triangle', vol: 0.09 });
          break;
        case 'attackGun':
          this.noise({ dur: 0.075, vol: 0.17, cutoff: 1500 });
          this.tone({ freq: 180, to: 70, dur: 0.09, type: 'square', vol: 0.12 });
          break;
        case 'attackKnife':
          this.tone({ freq: 900, to: 320, dur: 0.07, type: 'triangle', vol: 0.09 });
          break;
        case 'attackLaser':
          this.tone({ freq: 1400, to: 280, dur: 0.11, type: 'sawtooth', vol: 0.09 });
          break;
        case 'attackShotgun':
          this.noise({ dur: 0.14, vol: 0.19, cutoff: 820 });
          this.tone({ freq: 110, to: 48, dur: 0.15, type: 'square', vol: 0.14 });
          break;
        case 'attackRocket':
          this.tone({ freq: 95, to: 54, dur: 0.2, type: 'sawtooth', vol: 0.12 });
          this.noise({ dur: 0.18, vol: 0.1, cutoff: 500 });
          break;
        case 'explosion':
          this.noise({ dur: 0.42, vol: 0.22, cutoff: 520, q: 1.3 });
          this.tone({ freq: 75, to: 34, dur: 0.35, type: 'triangle', vol: 0.16 });
          break;
        case 'hurt':
          this.tone({ freq: 240, to: 85, dur: 0.2, type: 'sawtooth', vol: 0.12 });
          break;
        case 'shieldBlock':
          this.tone({ freq: 560, to: 880, dur: 0.1, type: 'triangle', vol: 0.09 });
          this.tone({ freq: 880, to: 1320, dur: 0.08, type: 'sine', vol: 0.06, delay: 0.04 });
          break;
        case 'death':
          this.noise({ dur: 0.24, vol: 0.24, cutoff: 1000 });
          this.tone({ freq: 520, to: 95, dur: 0.2, type: 'square', vol: 0.26 });
          this.tone({ freq: 980, to: 160, dur: 0.12, type: 'square', vol: 0.2, delay: 0.05 });
          this.tone({ freq: 360, to: 55, dur: 0.62, type: 'square', vol: 0.28, delay: 0.15 });
          this.tone({ freq: 230, to: 42, dur: 0.72, type: 'triangle', vol: 0.24, delay: 0.26 });
          this.tone({ freq: 120, to: 28, dur: 0.86, type: 'sawtooth', vol: 0.22, delay: 0.38 });
          this.tone({ freq: 720, to: 120, dur: 0.16, type: 'square', vol: 0.16, delay: 0.62 });
          break;
        case 'pause':
          this.tone({ freq: 960, to: 480, dur: 0.11, type: 'square', vol: 0.26 });
          this.tone({ freq: 480, to: 150, dur: 0.2, type: 'sawtooth', vol: 0.24, delay: 0.1 });
          this.noise({ dur: 0.12, vol: 0.15, cutoff: 1600 });
          this.tone({ freq: 1320, to: 820, dur: 0.06, type: 'triangle', vol: 0.16, delay: 0.24 });
          break;
        case 'resume':
          this.tone({ freq: 180, to: 720, dur: 0.11, type: 'square', vol: 0.22 });
          this.tone({ freq: 720, to: 1180, dur: 0.13, type: 'triangle', vol: 0.18, delay: 0.09 });
          this.noise({ dur: 0.08, vol: 0.09, cutoff: 2000 });
          break;
        case 'pickup':
          this.tone({ freq: 660, to: 990, dur: 0.08, type: 'square', vol: 0.08 });
          break;
        case 'heal':
          this.tone({ freq: 520, to: 780, dur: 0.09, type: 'sine', vol: 0.1 });
          this.tone({ freq: 780, to: 1040, dur: 0.1, type: 'sine', vol: 0.08, delay: 0.07 });
          break;
        case 'pill':
          this.tone({ freq: 300, to: 720, dur: 0.12, type: 'triangle', vol: 0.09 });
          break;
        case 'debuff':
          this.tone({ freq: 300, to: 120, dur: 0.22, type: 'sawtooth', vol: 0.1 });
          break;
        case 'stomp':
          this.tone({ freq: 190, to: 90, dur: 0.08, type: 'square', vol: 0.11 });
          break;
        case 'thunder':
          this.noise({ dur: 0.7, vol: 0.22, cutoff: 360, q: 0.6 });
          this.tone({ freq: 58, to: 30, dur: 0.55, type: 'sawtooth', vol: 0.1, delay: 0.04 });
          break;

        case 'boss:skull':
          [420, 300, 210].forEach((freq, index) => this.tone({ freq, to: freq * 0.82, dur: 0.16, type: 'square', vol: 0.08, delay: index * 0.12 }));
          break;
        case 'bossAttack:skull':
          this.tone({ freq: 520, to: 180, dur: 0.1, type: 'square', vol: 0.06 });
          break;
        case 'boss:ufo':
          this.tone({ freq: 180, to: 760, dur: 0.5, type: 'sine', vol: 0.09 });
          this.tone({ freq: 190, to: 800, dur: 0.5, type: 'triangle', vol: 0.05, delay: 0.06 });
          break;
        case 'bossAttack:ufo':
          this.tone({ freq: 700, to: 260, dur: 0.12, type: 'sine', vol: 0.07 });
          break;
        case 'boss:moonLord':
          [90, 140, 70].forEach((freq, index) => this.tone({ freq, to: freq * 0.72, dur: 0.42, type: 'sawtooth', vol: 0.08, delay: index * 0.16 }));
          break;
        case 'bossAttack:moonLord':
          this.tone({ freq: 170, to: 95, dur: 0.22, type: 'sawtooth', vol: 0.07 });
          break;
        case 'boss:blackSabbath':
          [110, 73, 55].forEach((freq, index) => this.tone({ freq, dur: 0.3, type: 'square', vol: 0.09, delay: index * 0.17 }));
          break;
        case 'bossAttack:blackSabbath':
          this.noise({ dur: 0.14, vol: 0.09, cutoff: 700 });
          this.tone({ freq: 130, to: 70, dur: 0.13, type: 'square', vol: 0.07 });
          break;
        case 'boss:eyeOfGod':
          [523, 659, 784, 1047].forEach((freq, index) => this.tone({ freq, dur: 0.22, type: 'triangle', vol: 0.06, delay: index * 0.1 }));
          break;
        case 'bossAttack:eyeOfGod':
          this.tone({ freq: 1100, to: 680, dur: 0.12, type: 'sawtooth', vol: 0.06 });
          break;
        case 'boss:skyTrumpet':
          this.tone({ freq: 196, to: 392, dur: 0.3, type: 'sawtooth', vol: 0.08 });
          this.tone({ freq: 294, dur: 0.4, type: 'triangle', vol: 0.07, delay: 0.22 });
          break;
        case 'bossAttack:skyTrumpet':
          this.tone({ freq: 310, to: 410, dur: 0.18, type: 'sawtooth', vol: 0.06 });
          break;
        case 'boss:megalophobia':
          [55, 43, 36, 30].forEach((freq, index) => this.tone({ freq, dur: 0.45, type: 'sine', vol: 0.12, delay: index * 0.23 }));
          break;
        case 'bossAttack:megalophobia':
          this.noise({ dur: 0.26, vol: 0.11, cutoff: 420 });
          break;
        case 'boss:fleshEye':
          [146, 123, 98, 73].forEach((freq, index) => this.tone({ freq, to: freq * 0.88, dur: 0.5, type: 'sawtooth', vol: 0.08, delay: index * 0.2 }));
          this.noise({ dur: 0.5, vol: 0.07, cutoff: 300 });
          break;
        case 'bossAttack:fleshEye':
          this.tone({ freq: 165, to: 82, dur: 0.25, type: 'sawtooth', vol: 0.08 });
          this.noise({ dur: 0.12, vol: 0.05, cutoff: 650 });
          break;
        case 'boss:giantWorm':
          [68, 54, 86, 64].forEach((freq, index) => this.tone({ freq, to: freq * 0.7, dur: 0.34, type: 'sawtooth', vol: 0.18, delay: index * 0.16 }));
          this.noise({ dur: 0.38, vol: 0.14, cutoff: 420 });
          break;
        case 'bossAttack:giantWorm':
          this.tone({ freq: 120, to: 48, dur: 0.22, type: 'square', vol: 0.16 });
          this.noise({ dur: 0.18, vol: 0.12, cutoff: 520 });
          break;
        case 'boss:demonSummoner':
          [330, 247, 196, 147].forEach((freq, index) => this.tone({ freq, to: freq * 0.82, dur: 0.32, type: 'triangle', vol: 0.16, delay: index * 0.18 }));
          break;
        case 'bossAttack:demonSummoner':
          this.tone({ freq: 520, to: 180, dur: 0.24, type: 'sawtooth', vol: 0.15 });
          this.tone({ freq: 780, to: 260, dur: 0.16, type: 'square', vol: 0.1, delay: 0.08 });
          break;

        case 'event:haunted':
          this.tone({ freq: 640, to: 320, dur: 0.6, type: 'sine', vol: 0.07 });
          this.tone({ freq: 450, to: 240, dur: 0.55, type: 'triangle', vol: 0.05, delay: 0.18 });
          break;
        case 'event:zombieHands':
          this.tone({ freq: 80, to: 48, dur: 0.4, type: 'sawtooth', vol: 0.09 });
          this.noise({ dur: 0.22, vol: 0.06, cutoff: 380, delay: 0.08 });
          break;
        case 'event:graveyard':
          [392, 311, 261].forEach((freq, index) => this.tone({ freq, dur: 0.45, type: 'triangle', vol: 0.07, delay: index * 0.25 }));
          break;
        case 'event:lowGravity':
          this.tone({ freq: 160, to: 640, dur: 0.7, type: 'sine', vol: 0.08 });
          this.tone({ freq: 240, to: 960, dur: 0.65, type: 'triangle', vol: 0.04, delay: 0.08 });
          break;
        case 'event:city':
          [262, 330, 392, 523].forEach((freq, index) => this.tone({ freq, dur: 0.32, type: 'triangle', vol: 0.055, delay: index * 0.09 }));
          break;
        case 'event:rain':
          this.noise({ dur: 0.8, vol: 0.07, cutoff: 2800 });
          this.tone({ freq: 220, to: 147, dur: 0.4, type: 'sine', vol: 0.045 });
          break;
        case 'event:bloodMoon':
          this.tone({ freq: 70, to: 130, dur: 1.0, type: 'sawtooth', vol: 0.09 });
          this.tone({ freq: 62, to: 55, dur: 0.3, type: 'sine', vol: 0.09, delay: 0.35 });
          this.tone({ freq: 62, to: 55, dur: 0.3, type: 'sine', vol: 0.08, delay: 0.7 });
          break;
        case 'event:sea':
          this.noise({ dur: 1.0, vol: 0.085, cutoff: 900, q: 0.6 });
          this.tone({ freq: 196, to: 147, dur: 0.8, type: 'sine', vol: 0.05 });
          break;
        case 'event:house':
          this.tone({ freq: 196, dur: 0.24, type: 'triangle', vol: 0.06 });
          this.tone({ freq: 246, dur: 0.24, type: 'triangle', vol: 0.05, delay: 0.18 });
          break;
        case 'coin':
          this.tone({ freq: 988, to: 1319, dur: 0.07, type: 'square', vol: 0.07 });
          this.tone({ freq: 1319, dur: 0.09, type: 'triangle', vol: 0.06, delay: 0.055 });
          break;
        case 'key':
          this.tone({ freq: 880, dur: 0.08, type: 'triangle', vol: 0.07 });
          this.tone({ freq: 1175, dur: 0.09, type: 'triangle', vol: 0.07, delay: 0.07 });
          break;
        case 'manhole':
          this.noise({ dur: 0.38, vol: 0.16, cutoff: 650, q: 1.1 });
          this.tone({ freq: 240, to: 48, dur: 0.42, type: 'sawtooth', vol: 0.11 });
          break;
        case 'sofaBounce':
          this.tone({ freq: 260, to: 720, dur: 0.16, type: 'triangle', vol: 0.1 });
          this.tone({ freq: 520, to: 1040, dur: 0.1, type: 'sine', vol: 0.06, delay: 0.04 });
          break;
        case 'skillHeal':
          [523, 659, 784, 1047].forEach((freq, index) => this.tone({ freq, dur: 0.16, type: 'sine', vol: 0.08, delay: index * 0.06 }));
          break;
        case 'skillPower':
          this.tone({ freq: 220, to: 880, dur: 0.2, type: 'sawtooth', vol: 0.09 });
          this.tone({ freq: 440, to: 1320, dur: 0.18, type: 'square', vol: 0.06, delay: 0.08 });
          break;
        case 'skillMagnet':
          this.tone({ freq: 520, to: 260, dur: 0.3, type: 'sine', vol: 0.09 });
          this.tone({ freq: 780, to: 390, dur: 0.28, type: 'triangle', vol: 0.05, delay: 0.08 });
          break;
        case 'skillPurge':
          this.noise({ dur: 0.36, vol: 0.16, cutoff: 2000 });
          this.tone({ freq: 1047, to: 262, dur: 0.34, type: 'triangle', vol: 0.1 });
          break;
        case 'truckStart':
          this.tone({ freq: 82, to: 146, dur: 0.32, type: 'sawtooth', vol: 0.12 });
          this.noise({ dur: 0.2, vol: 0.09, cutoff: 520 });
          break;
        case 'truckHit':
          this.noise({ dur: 0.18, vol: 0.17, cutoff: 700, q: 1.2 });
          this.tone({ freq: 110, to: 55, dur: 0.18, type: 'square', vol: 0.12 });
          break;
        case 'truckSmash':
          this.noise({ dur: 0.13, vol: 0.14, cutoff: 1300 });
          this.tone({ freq: 220, to: 80, dur: 0.12, type: 'sawtooth', vol: 0.09 });
          break;
        case 'truckExplode':
          this.noise({ dur: 0.6, vol: 0.24, cutoff: 480, q: 1.2 });
          this.tone({ freq: 90, to: 28, dur: 0.6, type: 'sawtooth', vol: 0.16 });
          break;
        case 'uiClick':
          this.tone({ freq: 760, to: 980, dur: 0.045, type: 'square', vol: 0.07 });
          break;
        case 'truckStop':
          this.tone({ freq: 190, to: 90, dur: 0.18, type: 'triangle', vol: 0.08 });
          break;
        default:
          this.tone({ freq: 440, dur: 0.07, type: 'square', vol: 0.05 });
      }
      this._gainScale = 1;
    }

    setEffectVolumes({ death = 1, pause = 1 } = {}) {
      this.deathVolume = Math.max(0, Math.min(2, Number(death) || 0));
      this.pauseVolume = Math.max(0, Math.min(2, Number(pause) || 0));
    }
  }

  window.DinoAudio = new DinoAudio();
})();
