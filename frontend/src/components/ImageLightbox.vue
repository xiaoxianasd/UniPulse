<template>
  <div v-if="src" class="lightbox-backdrop" @click.self="$emit('close')">
    <div class="lightbox-bar">
      <div class="glass-window-label">
        <span>PREVIEW // {{ title || '图片预览' }}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
        <button type="button" class="ddl-pill-btn" @click="zoomed = !zoomed">
          {{ zoomed ? '1.0x' : '1.9x' }}
        </button>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>
    </div>

    <div class="lightbox-stage" @click.self="$emit('close')">
      <img
        :src="src"
        :alt="title || '预览图'"
        class="lightbox-img"
        :class="{ zoomed }"
        @click.stop="zoomed = !zoomed"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
  src: { type: String, default: '' },
  title: { type: String, default: '' }
});

defineEmits(['close']);

const zoomed = ref(false);

watch(
  () => props.src,
  () => {
    zoomed.value = false;
  }
);
</script>
