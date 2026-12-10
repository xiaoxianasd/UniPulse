<template>
  <div class="spatial-stage">
    <canvas ref="canvasRef" class="spatial-layer"></canvas>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';

const props = defineProps({
  paused: { type: Boolean, default: false }
});

const canvasRef = ref(null);

let rafId = null;
let paused = false;
let lastFrameTs = 0;
let width = 0;
let height = 0;
let dpr = 1;

// 离屏静态底板缓存（稳锁 60fps）
let staticBgCanvas = null;

let targetPX = 0;
let targetPY = 0;
let curPX = 0;
let curPY = 0;
let scrollOffset = 0;

let particles = [];
let sweeps = [];

function initParticles(w, h) {
  const count = 18;
  particles = Array.from({ length: count }, (_, i) => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.35) * 0.22,
    vy: -0.14 - Math.random() * 0.24,
    size: i % 4 === 0 ? 2.6 : 1.8,
    kind: i % 3,
    alpha: 0.16 + Math.random() * 0.28,
    phase: Math.random() * Math.PI * 2
  }));

  sweeps = [
    { progress: 0.12, speed: 0.0022, yRatio: 0.22, len: 96 },
    { progress: 0.65, speed: 0.0017, yRatio: 0.72, len: 120 }
  ];
}

function buildStaticBase(w, h, ratio) {
  const off = document.createElement('canvas');
  off.width = Math.floor(w * ratio);
  off.height = Math.floor(h * ratio);
  const ctx = off.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  // 1. 高明度纯净制图渐变底
  const bgGrad = ctx.createRadialGradient(w * 0.65, h * 0.18, 16, w * 0.5, h * 0.48, Math.max(w, h) * 0.85);
  bgGrad.addColorStop(0, '#ffffff');
  bgGrad.addColorStop(0.58, '#f6f8fc');
  bgGrad.addColorStop(1, '#ecf1f8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. 缩小比例后的精密方格网（36px 步长）
  ctx.strokeStyle = 'rgba(26, 92, 255, 0.045)';
  ctx.lineWidth = 1;
  const step = 36;
  ctx.beginPath();
  for (let x = 0; x <= w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  // 3. 等比缩小后的衬线体背景水印（保证 GLANCE / IV / AT 完整看全不被裁边）
  const glanceSize = Math.min(72, Math.max(44, w * 0.145));
  ctx.fillStyle = 'rgba(176, 191, 212, 0.22)';
  ctx.font = `700 ${glanceSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText('GLANCE', w * 0.08, h * 0.21);

  const atSize = Math.min(58, Math.max(36, w * 0.11));
  ctx.font = `700 ${atSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText('AT', w * 0.66, h * 0.84);

  const ivSize = Math.min(38, Math.max(24, w * 0.075));
  ctx.fillStyle = 'rgba(26, 92, 255, 0.11)';
  ctx.font = `700 ${ivSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText('IV', w * 0.19, h * 0.30);

  staticBgCanvas = off;
}

function resizeCanvas() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  dpr = window.cordova ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  width = canvas.clientWidth || window.innerWidth + 56;
  height = canvas.clientHeight || window.innerHeight + 56;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  buildStaticBase(width, height, dpr);
  initParticles(width, height);
}

function renderFrame(ts) {
  if (paused || props.paused) {
    rafId = null;
    return;
  }
  if (window.cordova && lastFrameTs && ts - lastFrameTs < 32) {
    rafId = requestAnimationFrame(renderFrame);
    return;
  }
  lastFrameTs = ts;
  const canvas = canvasRef.value;
  if (!canvas || !staticBgCanvas) {
    rafId = requestAnimationFrame(renderFrame);
    return;
  }

  const ctx = canvas.getContext('2d');
  const t = ts * 0.001;

  curPX += (targetPX - curPX) * 0.08;
  curPY += (targetPY - curPY) * 0.08;
  const scrollShift = Math.min(180, scrollOffset * 0.09);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // A. 静态底板拷贝（远景 0.3x 视差）
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(
    staticBgCanvas,
    0,
    0,
    staticBgCanvas.width,
    staticBgCanvas.height,
    curPX * 0.3,
    curPY * 0.3 - scrollShift * 0.35,
    width,
    height
  );

  // B. 缩小比例的缓慢浮动斜切纯白几何刃面（贴近上半可视区到中景）
  ctx.save();
  const bladeFloatX = Math.sin(t * 0.65) * 6 + curPX * 0.5;
  const bladeFloatY = Math.cos(t * 0.52) * 5 + curPY * 0.5 - scrollShift * 0.5;
  ctx.translate(bladeFloatX, bladeFloatY);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = 'rgba(130, 148, 172, 0.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width * 0.58, height * 0.25);
  ctx.lineTo(width * 0.615, height * 0.285);
  ctx.lineTo(width * 0.39, height * 0.68);
  ctx.lineTo(width * 0.36, height * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const subFloat = Math.sin(t * 0.8 + 1.4) * 5;
  ctx.fillStyle = 'rgba(214, 226, 242, 0.42)';
  ctx.beginPath();
  ctx.moveTo(width * 0.72 + subFloat, height * 0.44);
  ctx.lineTo(width * 0.53 + subFloat, height * 0.69);
  ctx.lineTo(width * 0.59 + subFloat, height * 0.69);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // C. 中景动态笛卡尔坐标仪与星盘圆环（聚焦在上方黄金可视带 axisY = 0.27h）
  ctx.save();
  ctx.translate(curPX * 0.85, curPY * 0.85 - scrollShift * 0.85);

  const axisY = Math.round(height * 0.27) + 0.5;
  const axisX = Math.round(width * 0.20) + 0.5;
  const subAxisX = Math.round(width * 0.56) + 0.5;

  // C1. 缩小后的纵向基准圆环列 + 微旋星盘弧段
  const r = Math.min(22, Math.max(15, width * 0.024));
  ctx.strokeStyle = 'rgba(26, 92, 255, 0.24)';
  ctx.lineWidth = 1;
  let ringIdx = 0;
  for (let cy = r * 2.2; cy < height * 0.92; cy += r * 2.3) {
    ctx.beginPath();
    ctx.arc(axisX, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    if (ringIdx % 2 === 0) {
      const startAngle = t * (ringIdx % 4 === 0 ? 0.55 : -0.45) + ringIdx;
      ctx.save();
      ctx.strokeStyle = 'rgba(26, 92, 255, 0.52)';
      ctx.beginPath();
      ctx.arc(axisX, cy, r + 3.2, startAngle, startAngle + Math.PI * 0.62);
      ctx.stroke();
      ctx.restore();
    }
    ringIdx++;
  }

  // 坐标交汇点校准声呐波纹（缩小扩散半径至 86px）
  const pulseCycle = (t * 0.4) % 1;
  const pulseRadius = 8 + pulseCycle * 86;
  const pulseAlpha = (1 - pulseCycle) * 0.5;
  ctx.strokeStyle = `rgba(26, 92, 255, ${pulseAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(subAxisX, axisY, pulseRadius, 0, Math.PI * 2);
  ctx.stroke();

  // 旋转十字星盘仪（缩小半径至 28px）
  ctx.save();
  ctx.translate(subAxisX, axisY);
  ctx.rotate(t * 0.34);
  ctx.strokeStyle = 'rgba(26, 92, 255, 0.46)';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // C2. 1px 钴蓝主十字坐标轴
  ctx.strokeStyle = 'rgba(26, 92, 255, 0.66)';
  ctx.beginPath();
  ctx.moveTo(width * 0.04, axisY);
  ctx.lineTo(width * 0.96, axisY);
  ctx.moveTo(subAxisX, height * 0.08);
  ctx.lineTo(subAxisX, height * 0.88);
  ctx.stroke();

  // 纵轴刻度线
  ctx.beginPath();
  for (let ty = height * 0.10; ty < height * 0.86; ty += 28) {
    const py = Math.round(ty) + 0.5;
    ctx.moveTo(subAxisX - 3.5, py);
    ctx.lineTo(subAxisX + 4.5, py);
  }
  ctx.stroke();

  // C3. 精密测量游标与实时坐标读数
  const vernierX = width * 0.48 + Math.sin(t * 0.48) * (width * 0.24);
  const vernierY = height * 0.32 + Math.cos(t * 0.38) * (height * 0.16);

  ctx.fillStyle = '#1a5cff';
  ctx.fillRect(vernierX - 2.5, axisY - 2.5, 5, 5);
  ctx.font = '9.5px Consolas, monospace';
  ctx.fillStyle = 'rgba(26, 92, 255, 0.84)';
  ctx.fillText(`X:${(vernierX - axisX).toFixed(0)}`, vernierX + 5, axisY - 6);

  ctx.fillStyle = '#181b20';
  ctx.fillRect(subAxisX - 2.5, vernierY - 2.5, 5, 5);
  ctx.fillStyle = 'rgba(24, 27, 32, 0.68)';
  ctx.fillText(`Y:${(axisY - vernierY).toFixed(0)}`, subAxisX + 6, vernierY + 3);

  // -X AXIS 固定黑底微标与制图注释
  const tagX = axisX - 21;
  ctx.fillStyle = '#181b20';
  ctx.fillRect(tagX, axisY - 6.5, 44, 13);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 8px Consolas, monospace';
  ctx.fillText('-X AXIS', tagX + 4, axisY + 2.5);

  ctx.fillStyle = 'rgba(24, 27, 32, 0.7)';
  ctx.font = 'bold 9.5px Georgia, serif';
  ctx.fillText('O,O', width * 0.05, axisY + 14);
  ctx.fillText('Y1', axisX - 38, axisY - 58);
  ctx.fillText('-Y1', axisX - 38, axisY + 66);

  const blinkBits = Math.floor(t * 3) % 2 === 0 ? '00010110' : '00010111';
  ctx.fillStyle = 'rgba(26, 92, 255, 0.58)';
  ctx.font = '9px Consolas, monospace';
  ctx.fillText(`OBS // ${blinkBits}`, width * 0.59, height * 0.12);

  // 缩小后的蓝色取景框 1↵/ (56x36)
  const boxPulse = Math.sin(t * 1.3) * 1.5;
  const bx = axisX + 28;
  const by = axisY - 68;
  ctx.strokeStyle = 'rgba(26, 92, 255, 0.45)';
  ctx.strokeRect(bx - boxPulse * 0.5, by - boxPulse * 0.5, 56 + boxPulse, 36 + boxPulse);
  ctx.fillStyle = '#1a5cff';
  ctx.fillRect(bx, by - 11, 22, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 7.5px Consolas, monospace';
  ctx.fillText('1↵/', bx + 3, by - 3.5);
  ctx.restore();

  // D. 空气感几何微粒与斜向扫描线
  ctx.save();
  for (const s of sweeps) {
    s.progress += s.speed;
    if (s.progress > 1.25) s.progress = -0.2;
    const sx = s.progress * width;
    const sy = height * s.yRatio - (s.progress - 0.5) * 65;
    const grad = ctx.createLinearGradient(sx - s.len, sy + 20, sx, sy);
    grad.addColorStop(0, 'rgba(26, 92, 255, 0)');
    grad.addColorStop(1, 'rgba(26, 92, 255, 0.34)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sx - s.len, sy + 20);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }

  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    if (p.y < -12) p.y = height + 12;
    if (p.x < -12) p.x = width + 12;
    if (p.x > width + 12) p.x = -12;

    const twinkle = p.alpha * (0.65 + 0.35 * Math.sin(t * 1.8 + p.phase));
    ctx.strokeStyle = `rgba(26, 92, 255, ${twinkle.toFixed(3)})`;
    ctx.fillStyle = `rgba(26, 92, 255, ${twinkle.toFixed(3)})`;
    ctx.lineWidth = 1;

    if (p.kind === 0) {
      ctx.beginPath();
      ctx.moveTo(p.x - p.size, p.y);
      ctx.lineTo(p.x + p.size, p.y);
      ctx.moveTo(p.x, p.y - p.size);
      ctx.lineTo(p.x, p.y + p.size);
      ctx.stroke();
    } else if (p.kind === 1) {
      ctx.strokeRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
    } else {
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }
  ctx.restore();

  ctx.restore();
  rafId = requestAnimationFrame(renderFrame);
}

function onOrientation(e) {
  if (e.gamma == null || e.beta == null) return;
  const gx = Math.max(-25, Math.min(25, e.gamma));
  const by = Math.max(-25, Math.min(25, e.beta - 35));
  targetPX = (gx / 25) * 16;
  targetPY = (by / 25) * 12;
}

function onPointerMove(e) {
  const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
  const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  targetPX = -nx * 12;
  targetPY = -ny * 9;
}

function syncPauseState() {
  const shouldStop = document.hidden || props.paused;
  if (shouldStop) {
    paused = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  } else if (paused || !rafId) {
    paused = false;
    lastFrameTs = 0;
    rafId = requestAnimationFrame(renderFrame);
  }
}

watch(() => props.paused, syncPauseState);

function onVisibilityChange() {
  syncPauseState();
}

function updateByScroll(scrollTop) {
  scrollOffset = scrollTop || 0;
}

onMounted(() => {
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('deviceorientation', onOrientation, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  syncPauseState();
});

onUnmounted(() => {
  paused = true;
  if (rafId) cancelAnimationFrame(rafId);
  window.removeEventListener('resize', resizeCanvas);
  window.removeEventListener('deviceorientation', onOrientation);
  window.removeEventListener('pointermove', onPointerMove);
  document.removeEventListener('visibilitychange', onVisibilityChange);
});

defineExpose({ updateByScroll });
</script>
