<template>
  <div class="right-ddl-stack" :class="{ 'is-collapsed': !visible }">
    <!-- 展开状态：复刻 MT-6 / MT-7 关卡牌造型，每条独立扁长硬朗矩形，依次果冻跳出 -->
    <template v-if="visible">
      <div
        v-for="(bar, idx) in stackItems"
        :key="bar.key"
        class="mt-ddl-plaque"
        :class="{ leaving: leavingKeys.has(bar.key) }"
        :style="{ animationDelay: `${idx * 85}ms`, marginRight: `${idx * (isCompactMobile ? 3 : 5)}px` }"
      >
        <div class="mt-ddl-box">
          <div class="mt-ddl-crown">
            <span>{{ bar.codeLabel }}</span>
            <span>{{ bar.type === 'exam' ? 'COUNTDOWN' : 'OPERATION' }}</span>
          </div>
          <div class="mt-ddl-row">
            <span class="ddl-bar-title" @click="$emit('open-schedule')">{{ bar.title }}</span>
            <span class="ddl-bar-time" :class="bar.tone">{{ bar.timeLabel }}</span>
          </div>
        </div>

        <!-- 左侧立体六边形锚点（点击六边形即可果冻勾选完成 DDL） -->
        <button
          type="button"
          class="mt-hex-node"
          :title="bar.type === 'exam' ? '查看考试倒计时' : '点击标记完成'"
          @click.stop="bar.type === 'exam' ? $emit('open-schedule') : checkOffDdl(bar)"
        >
          <svg width="100%" height="100%" viewBox="0 0 24 26" fill="none">
            <polygon
              points="12,1 22.5,7 22.5,19 12,25 1.5,19 1.5,7"
              :fill="hexColor(bar.tone)"
              stroke="#ffffff"
              stroke-width="1.5"
            />
            <polygon
              points="12,4.5 19.2,8.7 19.2,17.3 12,21.5 4.8,17.3 4.8,8.7"
              fill="none"
              stroke="rgba(255,255,255,0.45)"
              stroke-width="0.9"
            />
          </svg>
        </button>
      </div>

      <div class="ddl-stack-controls" :style="{ animationDelay: `${stackItems.length * 85}ms` }">
        <button type="button" class="ddl-pill-btn" @click="$emit('open-schedule')">
          SCHEDULE · {{ String(pendingCount).padStart(2, '0') }}
        </button>
        <button type="button" class="ddl-pill-btn" @click="$emit('dismiss')">
          HIDE ↵/
        </button>
      </div>
    </template>

    <!-- 收起后的右上角独立可点击铭牌 -->
    <button
      v-else
      type="button"
      class="ddl-reopen-pill"
      title="展开近期 DDL 与考试倒计时"
      @click.stop="$emit('reopen')"
    >
      <span class="pulse-dot" :class="topTone"></span>
      <span>DDL // {{ String(pendingCount).padStart(2, '0') }}</span>
      <span class="ddl-reopen-arrow">▾</span>
    </button>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { formatCountdownParts, getUrgencyLevel } from '../utils/time.js';

const props = defineProps({
  visible: { type: Boolean, default: true },
  deadlines: { type: Array, default: () => [] },
  exams: { type: Array, default: () => [] }
});

const emit = defineEmits(['dismiss', 'reopen', 'toggle-ddl', 'open-schedule']);

const nowTs = ref(Date.now());
const isCompactMobile = ref(typeof window !== 'undefined' ? window.innerWidth < 720 : false);
const leavingKeys = reactive(new Set());
let timer = null;

function onResize() {
  isCompactMobile.value = window.innerWidth < 720;
}

const pendingDdls = computed(() =>
  props.deadlines.filter((d) => !d.completed).sort((a, b) => a.due_at - b.due_at)
);

const pendingCount = computed(() => pendingDdls.value.length);

const nearestExam = computed(() => {
  const upcoming = props.exams.filter((e) => e.exam_at > nowTs.value).sort((a, b) => a.exam_at - b.exam_at);
  return upcoming[0] || props.exams[0] || null;
});

function formatCompactCountdown(ts, isExam = false) {
  const p = formatCountdownParts(ts, nowTs.value);
  if (p.overdue) return 'OVERDUE';
  if (isExam) {
    return p.days > 0 ? `${p.days}D ${p.padH}:${p.padM}` : `${p.padH}:${p.padM}:${p.padS}`;
  }
  if (p.days > 0) return `${p.days}D ${p.hours}H`;
  if (p.hours > 0) return `${p.hours}H ${p.minutes}M`;
  return `${p.minutes}M`;
}

function hexColor(tone) {
  if (tone === 'urgent') return '#d9383a';
  if (tone === 'warning') return '#d97706';
  if (tone === 'exam') return '#181b20';
  return '#1a5cff';
}

const stackItems = computed(() => {
  const list = [];
  if (nearestExam.value) {
    list.push({
      key: `exam_${nearestExam.value.id}`,
      type: 'exam',
      tone: 'exam',
      codeLabel: 'EX-01',
      title: nearestExam.value.title,
      timeLabel: formatCompactCountdown(nearestExam.value.exam_at, true),
      raw: nearestExam.value
    });
  }
  const maxDdls = isCompactMobile.value ? (nearestExam.value ? 1 : 2) : 2;
  pendingDdls.value.slice(0, maxDdls).forEach((d, i) => {
    list.push({
      key: `ddl_${d.id}`,
      type: 'ddl',
      tone: getUrgencyLevel(d.due_at, d.completed, nowTs.value),
      codeLabel: `DL-0${i + 1}`,
      title: d.title,
      timeLabel: formatCompactCountdown(d.due_at, false),
      raw: d
    });
  });
  return list;
});

const topTone = computed(() => {
  if (pendingDdls.value.length === 0) return 'normal';
  return getUrgencyLevel(pendingDdls.value[0].due_at, false, nowTs.value);
});

function checkOffDdl(bar) {
  if (leavingKeys.has(bar.key)) return;
  leavingKeys.add(bar.key);
  setTimeout(() => {
    leavingKeys.delete(bar.key);
    emit('toggle-ddl', bar.raw);
  }, 220);
}

onMounted(() => {
  window.addEventListener('resize', onResize);
  timer = setInterval(() => {
    nowTs.value = Date.now();
  }, 1000);
});

onUnmounted(() => {
  window.removeEventListener('resize', onResize);
  if (timer) clearInterval(timer);
});
</script>
