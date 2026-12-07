<template>
  <div class="bottom-left-orb-wrap">
    <!-- 展开的斜切筛选切片（沿 18° 斜轴协调滑入） -->
    <transition name="orb-menu">
      <div v-if="menuOpen" class="slant-filter-menu">
        <button
          v-for="(opt, idx) in options"
          :key="opt.key"
          type="button"
          class="slant-filter-btn"
          :class="{ active: modelValue === opt.key }"
          :style="{ animationDelay: `${idx * 30}ms`, marginLeft: `${(options.length - 1 - idx) * 5}px` }"
          @click="selectFilter(opt.key)"
        >
          <span>{{ opt.label }}</span>
          <span class="slant-filter-count">{{ String(counts[opt.key] ?? 0).padStart(2, '0') }}</span>
        </button>
      </div>
    </transition>

    <!-- 左下角并排斜切操作组：筛选铭牌 + 一键 CARD / NODE 视图切换 -->
    <div class="bottom-left-dock">
      <button type="button" class="slant-plaque-trigger" @click="menuOpen = !menuOpen" title="筛选主页面帖子">
        <span class="slant-plaque-ring"></span>
        <div class="slant-plaque-body">
          <span class="slant-plaque-dots">0000000000</span>
          <span class="slant-plaque-top">FILTER · {{ currentLabel }}</span>
          <div class="slant-plaque-main">
            <span>{{ String(currentCount).padStart(2, '0') }}</span>
            <span class="slant-plaque-ret">↵/</span>
          </div>
        </div>
      </button>

      <button
        type="button"
        class="view-mode-slant"
        title="切换轻量化卡片与极简节点视图"
        @click="$emit('update:viewMode', viewMode === 'card' ? 'node' : 'card')"
      >
        <div class="view-mode-row">
          <span :class="{ 'active-mode': viewMode === 'card' }">CARD</span>
          <span>/</span>
          <span :class="{ 'active-mode': viewMode === 'node' }">NODE</span>
        </div>
        <span class="view-mode-sub">{{ viewMode === 'card' ? '轻量卡片' : '航线节点' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';

const props = defineProps({
  modelValue: { type: String, default: 'all' },
  viewMode: { type: String, default: 'card' },
  counts: { type: Object, default: () => ({ all: 0, liked: 0, following: 0, study: 0 }) }
});

const emit = defineEmits(['update:modelValue', 'update:viewMode']);
const menuOpen = ref(false);

const options = [
  { key: 'all', label: '全部动态' },
  { key: 'liked', label: '已点赞贴' },
  { key: 'following', label: '关注的人' },
  { key: 'study', label: '学习干货' }
];

const currentLabel = computed(() => {
  const found = options.find((o) => o.key === props.modelValue);
  return found ? found.label : '全部动态';
});

const currentCount = computed(() => props.counts[props.modelValue] ?? 0);

function selectFilter(key) {
  emit('update:modelValue', key);
  menuOpen.value = false;
}
</script>
