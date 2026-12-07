<template>
  <div v-if="open" class="glass-backdrop" @click.self="$emit('close')">
    <div class="glass-window" style="max-width:560px;height:auto;max-height:86vh">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>{{ editingPost ? 'EDIT POST // 编辑已发布动态' : 'NEW POST // 发布生活与学习动态' }}</span>
        </div>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>

      <div class="glass-window-body panel-pad">
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button
              v-for="t in tags"
              :key="t.tagLabel"
              type="button"
              class="up-tab"
              :class="{ active: form.tagLabel === t.tagLabel }"
              style="border:1px solid rgba(30,36,43,0.12)"
              @click="selectType(t)"
            >
              {{ t.label }}
            </button>
          </div>

          <input v-model="form.title" type="text" class="up-input" placeholder="写个吸睛标题（例如：图书馆抓拍的晚霞 / 计网考点整理）" />

          <textarea v-model="form.content" rows="4" class="up-textarea" placeholder="分享此刻的校园日常、美食测评、期末吐槽或复习心得..."></textarea>

          <div v-if="form.category === 'study'">
            <label style="display:block;font-size:12px;color:var(--up-ink-sub);margin-bottom:4px">关联课程（可选）</label>
            <select v-model="form.courseCode" class="up-select">
              <option value="">不绑定课程</option>
              <option v-for="c in courses" :key="c.id" :value="c.code || c.id">{{ c.name }}</option>
            </select>
          </div>

          <!-- 拍照 / 选图配胶片水印 -->
          <div class="up-card" style="padding:10px 12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span style="font-size:12.5px;font-weight:600">配图（自动压缩并添加胶片时间戳水印）</span>
              <div style="display:flex;gap:6px">
                <button type="button" class="up-btn up-btn-ghost" @click="pickImage('camera')">拍照</button>
                <button type="button" class="up-btn up-btn-ghost" @click="pickImage('library')">相册</button>
              </div>
            </div>
            <div v-if="processing" style="font-size:12px;color:var(--up-cyan-dark);margin-top:8px">正在调用原生图像引擎压缩并合成水印...</div>
            <div v-if="form.imageData" style="margin-top:10px;position:relative">
              <img :src="form.imageData" style="width:100%;max-height:220px;object-fit:cover;border-radius:8px" />
              <button type="button" class="cyan-close-btn" style="position:absolute;top:6px;right:6px" @click="form.imageData = ''">×</button>
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px">
            <button type="button" class="up-btn up-btn-ghost" @click="$emit('close')">取消</button>
            <button type="button" class="up-btn up-btn-primary" :disabled="!form.title.trim() || !form.content.trim() || publishing" @click="publish">
              {{ publishing ? '保存中...' : (editingPost ? '保存修改' : '立即发布到频道') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue';
import { capturePhoto, processImageWithWatermark } from '../services/nativeBridge.js';

const props = defineProps({
  open: { type: Boolean, default: false },
  courses: { type: Array, default: () => [] },
  userName: { type: String, default: 'UniPulse' },
  editingPost: { type: Object, default: null }
});

const emit = defineEmits(['close', 'publish', 'toast']);

const processing = ref(false);
const publishing = ref(false);

const tags = [
  { value: 'life', tagLabel: 'Life.', label: '校园生活' },
  { value: 'study', tagLabel: 'Note.', label: '学习分享' },
  { value: 'pic', tagLabel: 'Pic.', label: '随手拍' }
];

const form = reactive({
  category: 'life',
  tagLabel: 'Life.',
  courseCode: '',
  title: '',
  content: '',
  imageData: ''
});

watch(
  () => [props.open, props.editingPost],
  ([isOpen]) => {
    if (!isOpen) return;
    if (props.editingPost) {
      form.category = props.editingPost.category || 'life';
      form.tagLabel = props.editingPost.tag_label || 'Life.';
      form.courseCode = props.editingPost.course_code || '';
      form.title = props.editingPost.title || '';
      form.content = props.editingPost.content || '';
      form.imageData = props.editingPost.image_data || '';
    } else {
      form.category = 'life';
      form.tagLabel = 'Life.';
      form.courseCode = '';
      form.title = '';
      form.content = '';
      form.imageData = '';
    }
  }
);

function selectType(t) {
  form.category = t.value === 'pic' ? 'life' : t.value;
  form.tagLabel = t.tagLabel;
}

async function pickImage(source) {
  try {
    const raw = await capturePhoto(source);
    processing.value = true;
    const processed = await processImageWithWatermark(raw, 'life', props.userName);
    form.imageData = processed.dataUrl || raw;
  } catch (err) {
    emit('toast', err.message || '未选择图片');
  } finally {
    processing.value = false;
  }
}

async function publish() {
  publishing.value = true;
  try {
    await emit('publish', {
      id: props.editingPost?.id || '',
      category: form.category,
      tagLabel: form.tagLabel,
      courseCode: form.courseCode,
      title: form.title.trim(),
      content: form.content.trim(),
      imageData: form.imageData
    });
    form.title = '';
    form.content = '';
    form.imageData = '';
    form.courseCode = '';
  } finally {
    publishing.value = false;
  }
}
</script>
