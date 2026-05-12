'use strict';

// ─── Belly button type database ────────────────────────────────────────────
const BELLY_BUTTON_TYPES = [
  {
    type: 'Classic Innie',
    description: 'The gold standard of navels. 94% of humans share your configuration. Symmetric, balanced, and universally admired by naval scientists worldwide.',
    confidence: () => `${94 + Math.floor(Math.random() * 5)}%`,
    rarity: 'COMMON',
  },
  {
    type: 'Deep Void Innie',
    description: 'Scientists have yet to determine its full depth. Some theorize it extends into a pocket dimension. Do not leave small objects near it.',
    confidence: () => `${88 + Math.floor(Math.random() * 8)}%`,
    rarity: 'UNCOMMON',
  },
  {
    type: 'Outie',
    description: 'Only ~10% of people have an outie. You are statistically significant. Ancient cultures considered the outie a mark of great fortune.',
    confidence: () => `${91 + Math.floor(Math.random() * 7)}%`,
    rarity: 'RARE',
  },
  {
    type: 'Horizontal Crease',
    description: 'Aerodynamically optimized. Nature\'s wind tunnel. Wind resistance reduced by 0.003%. Ideal for competitive swimming.',
    confidence: () => `${85 + Math.floor(Math.random() * 10)}%`,
    rarity: 'UNCOMMON',
  },
  {
    type: 'Vertical Slot',
    description: 'Precision-engineered. Very tidy. The vertical slot configuration suggests strong organizational instincts and a preference for clean lines.',
    confidence: () => `${89 + Math.floor(Math.random() * 8)}%`,
    rarity: 'UNCOMMON',
  },
  {
    type: 'Swirl Formation',
    description: 'A rare topological anomaly. Your belly button rotates counterclockwise in the northern hemisphere and clockwise in the southern. We cannot explain this.',
    confidence: () => `${82 + Math.floor(Math.random() * 12)}%`,
    rarity: 'VERY RARE',
  },
  {
    type: 'The Hybrid',
    description: 'Neither fully innie nor outie — a true navel enigma. Only 2.7% of the population occupies this liminal belly-button space. You defy categorization.',
    confidence: () => `${87 + Math.floor(Math.random() * 9)}%`,
    rarity: 'RARE',
  },
  {
    type: 'Perfect Circle',
    description: 'Mathematically improbable. Measurements confirm a near-perfect circular topology within ±0.01mm. You may be a simulation. Or just lucky.',
    confidence: () => `${96 + Math.floor(Math.random() * 4)}%`,
    rarity: 'LEGENDARY',
  },
];

// ─── MediaPipe landmark indices ──────────────────────────────────────────────
const LM = {
  LEFT_SHOULDER:  11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP:       23,
  RIGHT_HIP:      24,
};

const VISIBILITY_THRESHOLD = 0.55;

// ─── PoseDetector ────────────────────────────────────────────────────────────
class PoseDetector {
  constructor(onResults) {
    this._onResults = onResults;
    this._pose = null;
    this._ready = false;
  }

  async init() {
    this._pose = new Pose({
      locateFile: (file) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5/${file}`,
    });

    this._pose.setOptions({
      modelComplexity: 1,
      smoothLandmarks: true,
      enableSegmentation: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    this._pose.onResults((results) => {
      this._onResults(results);
    });

    await this._pose.initialize();
    this._ready = true;
  }

  async send(videoElement) {
    if (!this._ready) return;
    await this._pose.send({ image: videoElement });
  }

  // Returns { x, y } in normalised [0,1] coords, or null if belly not visible
  static getBellyPosition(landmarks) {
    if (!landmarks) return null;

    const ls = landmarks[LM.LEFT_SHOULDER];
    const rs = landmarks[LM.RIGHT_SHOULDER];
    const lh = landmarks[LM.LEFT_HIP];
    const rh = landmarks[LM.RIGHT_HIP];

    if (
      ls.visibility < VISIBILITY_THRESHOLD ||
      rs.visibility < VISIBILITY_THRESHOLD ||
      lh.visibility < VISIBILITY_THRESHOLD ||
      rh.visibility < VISIBILITY_THRESHOLD
    ) {
      return null;
    }

    // Mid-hip point
    const hipMidX = (lh.x + rh.x) / 2;
    const hipMidY = (lh.y + rh.y) / 2;

    // Mid-shoulder point
    const shoulderMidX = (ls.x + rs.x) / 2;
    const shoulderMidY = (ls.y + rs.y) / 2;

    // Belly button sits roughly 40% of the way from hips to shoulders
    const t = 0.40;
    return {
      x: hipMidX + t * (shoulderMidX - hipMidX),
      y: hipMidY + t * (shoulderMidY - hipMidY),
    };
  }
}

// ─── ARRenderer ─────────────────────────────────────────────────────────────
class ARRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this._rings = [];
    this._sweepY = 0;
    this._sweepDir = 1;
    this._frameCount = 0;
    this._fpsTime = performance.now();
    this._fps = 0;
    this._scanning = false;
    this._bellyPos = null; // { x, y } normalised
    this._animId = null;
    this._loop();
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  setScanning(active) {
    this._scanning = active;
    if (active) {
      this._rings = [];
      this._sweepY = 0;
    }
  }

  setBellyPosition(normPos) {
    this._bellyPos = normPos;
  }

  _loop() {
    this._animId = requestAnimationFrame(() => this._loop());
    this._draw();
  }

  _draw() {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    this._updateFPS();

    if (!this._bellyPos || !this._scanning) return;

    const cx = this._bellyPos.x * canvas.width;
    const cy = this._bellyPos.y * canvas.height;

    this._drawSweepLine(cx, cy);
    this._spawnRings(cx, cy);
    this._drawRings();
    this._drawReticle(cx, cy);
  }

  _drawReticle(cx, cy) {
    const { ctx } = this;
    const r = 44;
    const tick = 14;

    ctx.save();
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 10;

    // Outer circle
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner dot
    ctx.fillStyle = '#00ff88';
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Crosshair ticks
    ctx.globalAlpha = 1;
    const offsets = [[0, -r - 8, 0, -r - 8 - tick], [0, r + 8, 0, r + 8 + tick],
                     [-r - 8, 0, -r - 8 - tick, 0], [r + 8, 0, r + 8 + tick, 0]];
    offsets.forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath();
      ctx.moveTo(cx + x1, cy + y1);
      ctx.lineTo(cx + x2, cy + y2);
      ctx.stroke();
    });

    ctx.restore();
  }

  _spawnRings(cx, cy) {
    if (Math.random() < 0.06) {
      this._rings.push({ cx, cy, r: 44, maxR: 44 + 80 + Math.random() * 60, age: 0 });
    }
  }

  _drawRings() {
    const { ctx } = this;
    const speed = 1.4;
    this._rings = this._rings.filter(ring => ring.r < ring.maxR);
    this._rings.forEach(ring => {
      ring.r += speed;
      ring.age++;
      const progress = (ring.r - 44) / (ring.maxR - 44);
      ctx.save();
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = (1 - progress) * 0.6;
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(ring.cx, ring.cy, ring.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  _drawSweepLine(cx, cy) {
    const { ctx, canvas } = this;
    const scanHeight = 140;
    const top = cy - scanHeight / 2;
    const bottom = cy + scanHeight / 2;

    this._sweepY += this._sweepDir * 2.2;
    if (this._sweepY > scanHeight) { this._sweepY = scanHeight; this._sweepDir = -1; }
    if (this._sweepY < 0)          { this._sweepY = 0;          this._sweepDir =  1; }

    const lineY = top + this._sweepY;
    const w = canvas.width;

    ctx.save();
    const grad = ctx.createLinearGradient(0, lineY - 6, 0, lineY + 6);
    grad.addColorStop(0, 'rgba(0,255,136,0)');
    grad.addColorStop(0.5, 'rgba(0,255,136,0.55)');
    grad.addColorStop(1, 'rgba(0,255,136,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, lineY - 6, w, 12);
    ctx.restore();
  }

  _updateFPS() {
    this._frameCount++;
    const now = performance.now();
    if (now - this._fpsTime >= 1000) {
      this._fps = this._frameCount;
      this._frameCount = 0;
      this._fpsTime = now;
      document.getElementById('frame-counter').textContent = `FPS: ${this._fps}`;
    }
  }

  destroy() {
    if (this._animId) cancelAnimationFrame(this._animId);
  }
}

// ─── ScannerApp ───────────────────────────────────────────────────────────────
class ScannerApp {
  constructor() {
    this._state = 'INIT';
    this._video = document.getElementById('camera');
    this._canvas = document.getElementById('ar-overlay');
    this._renderer = null;
    this._detector = null;
    this._scanProgress = 0;
    this._scanInterval = null;
    this._coordInterval = null;
    this._currentBellyPos = null;
  }

  async start() {
    this._renderer = new ARRenderer(this._canvas);
    this._resizeCanvas();
    window.addEventListener('resize', () => this._resizeCanvas());

    document.getElementById('rescan-btn').addEventListener('click', () => this._rescan());

    try {
      await this._startCamera();
      await this._initPose();
      this._startCoordTicker();
      this._setState('DETECTING');
    } catch (err) {
      console.error('Scanner init failed:', err);
      this._showError(err.message);
    }
  }

  _resizeCanvas() {
    if (this._renderer) this._renderer.resize();
  }

  async _startCamera() {
    const constraints = {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    };

    // Fallback: any camera
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    this._video.srcObject = stream;
    await new Promise((resolve, reject) => {
      this._video.onloadedmetadata = resolve;
      this._video.onerror = reject;
    });
    await this._video.play();
  }

  async _initPose() {
    this._detector = new PoseDetector((results) => this._onPoseResults(results));
    await this._detector.init();

    // Feed frames via Camera utility from MediaPipe
    this._camera = new Camera(this._video, {
      onFrame: async () => {
        await this._detector.send(this._video);
      },
      width: 640,
      height: 480,
      facingMode: 'environment',
    });
    this._camera.start();
  }

  _onPoseResults(results) {
    if (this._state !== 'DETECTING') return;

    const pos = PoseDetector.getBellyPosition(results.poseLandmarks);
    this._currentBellyPos = pos;

    if (pos) {
      this._renderer.setBellyPosition(pos);
      this._startScan();
    }
  }

  _startScan() {
    if (this._state !== 'DETECTING') return;
    this._setState('SCANNING');
    this._renderer.setScanning(true);
    this._scanProgress = 0;

    const depthEl   = document.getElementById('dl-depth');
    const topoEl    = document.getElementById('dl-topo');
    const curveEl   = document.getElementById('dl-curve');
    const pctEl     = document.getElementById('scan-percent');

    // Randomise fake data values as it progresses
    const depths    = ['12.4mm', '18.7mm', '9.2mm', '23.1mm', '15.5mm'];
    const topos     = ['CONCAVE', 'CONVEX', 'HYBRID', 'TOROIDAL'];
    const curves    = ['0.034r', '0.071r', '0.018r', '0.099r'];

    this._scanInterval = setInterval(() => {
      this._scanProgress += 1;
      pctEl.textContent = `${this._scanProgress}%`;

      if (this._scanProgress % 8 === 0) {
        depthEl.textContent = depths[Math.floor(Math.random() * depths.length)];
        topoEl.textContent  = topos[Math.floor(Math.random() * topos.length)];
        curveEl.textContent = curves[Math.floor(Math.random() * curves.length)];
      }

      if (this._scanProgress >= 100) {
        clearInterval(this._scanInterval);
        this._scanInterval = null;
        setTimeout(() => this._showResult(), 300);
      }
    }, 30); // 3 seconds total
  }

  _showResult() {
    this._setState('RESULT');
    this._renderer.setScanning(false);
    this._renderer.setBellyPosition(null);

    const entry = BELLY_BUTTON_TYPES[Math.floor(Math.random() * BELLY_BUTTON_TYPES.length)];
    document.getElementById('result-type').textContent  = entry.type;
    document.getElementById('result-desc').textContent  = entry.description;
    document.getElementById('stat-confidence').textContent = entry.confidence();
    document.getElementById('stat-rarity').textContent     = entry.rarity;
  }

  _rescan() {
    if (this._scanInterval) {
      clearInterval(this._scanInterval);
      this._scanInterval = null;
    }
    this._renderer.setScanning(false);
    this._renderer.setBellyPosition(null);
    this._setState('DETECTING');
  }

  _setState(state) {
    const panels = ['loading', 'detecting', 'scanning', 'result'];
    panels.forEach(p => {
      const el = document.getElementById(`state-${p}`);
      if (el) el.classList.add('hidden');
    });

    const map = {
      INIT:      'loading',
      DETECTING: 'detecting',
      SCANNING:  'scanning',
      RESULT:    'result',
    };

    const id = map[state];
    if (id) {
      const el = document.getElementById(`state-${id}`);
      if (el) el.classList.remove('hidden');
    }

    this._state = state;
  }

  _startCoordTicker() {
    const coordEl = document.getElementById('coords-text');
    const update = () => {
      const lat = (Math.random() * 0.002 - 0.001 + 37.7749).toFixed(4);
      const lon = (Math.random() * 0.002 - 0.001 - 122.4194).toFixed(4);
      coordEl.textContent = `LAT: ${lat}  LON: ${lon}`;
    };
    update();
    this._coordInterval = setInterval(update, 2500);
  }

  _showError(msg) {
    const el = document.getElementById('state-loading');
    if (el) {
      el.innerHTML = `
        <div style="color:#ff4455;font-size:14px;text-align:center;padding:24px">
          <p style="font-size:28px;margin-bottom:12px">⚠️</p>
          <p>Camera error</p>
          <p style="font-size:11px;margin-top:8px;color:rgba(255,68,85,0.7)">${msg}</p>
          <p style="font-size:11px;margin-top:16px;color:rgba(255,255,255,0.4)">Allow camera access and reload.</p>
        </div>`;
    }
  }
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const app = new ScannerApp();
  app.start();
});
