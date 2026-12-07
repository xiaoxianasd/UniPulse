<template>
  <div class="top-left-nav-wrap" @touchstart="onTouchStart" @touchend="onTouchEnd">
    <!-- 复刻参考图左上角：深炭黑硬朗双格导航条 [ < | 多面体网格徽标 ] -->
    <div class="ark-top-bar" @click="handleBarClick">
      <div class="ark-top-cell-left">
        <!-- 二级页面显示锐利返回箭头 -->
        <svg v-if="activeView !== 'channel'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="square">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        <!-- 主频道显示三横线/收起指示 -->
        <svg v-else width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="square">
          <path v-if="!drawerOpen" d="M4 7h16M4 12h11M4 17h16" />
          <path v-else d="M6 15l6-6 6 6" />
        </svg>
      </div>

      <div class="ark-top-cell-right">
        <!-- 背景多面体星座线框 SVG -->
        <svg class="ark-poly-bg" viewBox="0 0 160 40" fill="none">
          <path d="M12 38L34 6L68 2L96 20L74 39L38 34L12 38Z" stroke="#ffffff" stroke-width="0.9" />
          <path d="M34 6L74 39M68 2L38 34M96 20L34 6M96 20L138 4L154 32L96 20Z" stroke="#ffffff" stroke-width="0.7" />
          <circle cx="34" cy="6" r="1.6" fill="#ffffff" />
          <circle cx="68" cy="2" r="1.6" fill="#ffffff" />
          <circle cx="96" cy="20" r="1.8" fill="#60a5fa" />
          <circle cx="38" cy="34" r="1.5" fill="#ffffff" />
        </svg>

        <div class="ark-brand-text">
          <strong>UNIPULSE //</strong>
          <span>{{ viewSubtitles[activeView] || 'CHANNEL.01' }}</span>
        </div>

        <!-- 中心白色屋脊几何小锚标 -->
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#ffffff" style="position:relative;z-index:1;opacity:0.92">
          <path d="M12 4L3 11.5h2.6V20h5v-5h2.8v5h5v-8.5H21L12 4z" />
        </svg>
      </div>
    </div>

    <!-- 深色亚克力垂直抽拉导航轨（Coordinated 协调错峰滑入） -->
    <transition name="nav-drawer">
      <div v-if="drawerOpen" class="nav-pull-drawer">
        <div class="nav-drawer-tools">
          <input
            :value="searchQuery"
            type="text"
            class="nav-drawer-search"
            placeholder="搜索动态 / 课程 / 作者..."
            @input="$emit('update:searchQuery', $event.target.value)"
            @keydown.enter.prevent="handleSearchEnter"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="nav-drawer-clear"
            @click="$emit('update:searchQuery', '')"
          >
            ×
          </button>
        </div>

        <button
          v-for="(item, idx) in navItems"
          :key="item.key"
          type="button"
          class="nav-pull-item"
          :class="{ active: activeView === item.key }"
          :style="{ animationDelay: `${idx * 28}ms` }"
          @click="selectNav(item.key)"
        >
          <span>{{ item.label }}</span>
          <span class="nav-pull-tag">{{ item.tag }}</span>
        </button>

        <div class="nav-pull-divider"></div>

        <button type="button" class="nav-pull-refresh" @click="handleRefresh">
          SYNC // 刷新频道
        </button>

        <button type="button" class="nav-pull-compose" @click="handleCompose">
          + POST // 发布动态
        </button>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { ref } from 'vue';

const props = defineProps({
  activeView: { type: String, default: 'channel' },
  searchQuery: { type: String, default: '' }
});

const emit = defineEmits(['navigate', 'compose', 'update:searchQuery', 'refresh']);

const drawerOpen = ref(false);
let touchStartY = 0;

const viewSubtitles = {
  channel: 'GLANCE // FEED',
  schedule: 'OPERATION // DDL',
  courseware: 'ARCHIVE // OCR',
  groups: 'SQUAD // SYNC',
  profile: 'TERMINAL // ME'
};

const navItems = [
  { key: 'channel', label: '分享频道', tag: '01/FEED' },
  { key: 'schedule', label: '编辑日程', tag: '02/DDL' },
  { key: 'courseware', label: '课件整理', tag: '03/OCR' },
  { key: 'groups', label: '学习组', tag: '04/GRP' },
  { key: 'profile', label: '我的', tag: '05/ME' }
];

function handleBarClick() {
  if (props.activeView !== 'channel') {
    drawerOpen.value = false;
    emit('navigate', 'channel');
    return;
  }
  drawerOpen.value = !drawerOpen.value;
}

function selectNav(key) {
  drawerOpen.value = false;
  emit('navigate', key);
}

function handleCompose() {
  drawerOpen.value = false;
  emit('compose');
}

function handleRefresh() {
  drawerOpen.value = false;
  emit('refresh');
}

function handleSearchEnter() {
  drawerOpen.value = false;
  if (props.activeView !== 'channel') {
    emit('navigate', 'channel');
  }
}

function onTouchStart(e) {
  if (e.touches && e.touches[0]) {
    touchStartY = e.touches[0].clientY;
  }
}

function onTouchEnd(e) {
  if (!e.changedTouches || !e.changedTouches[0]) return;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (dy > 26 && props.activeView === 'channel') {
    drawerOpen.value = true;
  } else if (dy < -24) {
    drawerOpen.value = false;
  }
}

defineExpose({
  closeDrawer() {
    drawerOpen.value = false;
  },
  isOpen() {
    return drawerOpen.value;
  }
});
</script>
