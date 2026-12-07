<template>
  <div class="glass-backdrop" @click.self="$emit('close')">
    <div class="glass-window">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>COURSEWARE // 课件整理 · Camera 一键归档与 OCR 文字提取</span>
        </div>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>

      <div class="glass-window-body panel-pad">
        <!-- 课程分类筛选胶囊栏 -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">
            <button
              type="button"
              class="up-btn"
              :class="activeCourseId === 'ALL' ? 'up-btn-dark' : 'up-btn-ghost'"
              style="padding:6px 12px"
              @click="activeCourseId = 'ALL'"
            >
              <span>全部课程 ({{ notes.length }})</span>
            </button>
            <div v-for="c in courses" :key="c.id" style="display:inline-flex;align-items:center;gap:2px">
              <button
                type="button"
                class="up-btn"
                :class="activeCourseId === c.id ? 'up-btn-dark' : 'up-btn-ghost'"
                style="padding:6px 12px"
                @click="activeCourseId = c.id"
              >
                <span style="width:8px;height:8px;border-radius:50%" :style="{ background: c.color || '#25C7C1' }"></span>
                <span>{{ c.name }}</span>
              </button>
              <button
                v-if="c.id.startsWith('COURSE_')"
                type="button"
                class="comment-op-btn"
                style="padding:2px 4px;color:#ef4444"
                title="移除自定义课程"
                @click.stop="handleDeleteCourse(c.id)"
              >
                ×
              </button>
            </div>
            <button type="button" class="up-btn up-btn-ghost" style="padding:6px 10px" @click="showNewCourse = !showNewCourse">
              ＋ 课程
            </button>
          </div>

          <button type="button" class="up-btn up-btn-primary" @click="exportCourseMarkdown">
            导出{{ activeCourseId === 'ALL' ? '全部' : '本课' }}复习手册 (.md)
          </button>
        </div>

        <!-- 添加课程行 -->
        <div v-if="showNewCourse" class="up-card" style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input v-model="newCourse.name" type="text" class="up-input" style="flex:1;min-width:150px" placeholder="新课程名称（如：编译原理）" />
          <input v-model="newCourse.teacher" type="text" class="up-input" style="width:120px" placeholder="授课教师" />
          <button type="button" class="up-btn up-btn-primary" @click="createCourse">创建分类</button>
        </div>

        <!-- 一键拍照导入当前课程 + 新建文字笔记 + 关键字搜索 -->
        <div class="up-card" style="margin-bottom:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="up-btn up-btn-primary" :disabled="importing" @click="importPhoto('camera')">
              拍照导入「{{ activeCourseName }}」
            </button>
            <button type="button" class="up-btn up-btn-ghost" :disabled="importing" @click="importPhoto('library')">
              相册导入
            </button>
            <button type="button" class="up-btn up-btn-ghost" :disabled="importing" @click="showTextNoteBox = !showTextNoteBox">
              ＋ 文字笔记
            </button>
            <button type="button" class="up-btn up-btn-ghost" :disabled="importing" @click="importDemoBoard">
              示例板书实测 OCR
            </button>
          </div>
          <input v-model="searchKeyword" type="text" class="up-input" style="max-width:240px" placeholder="搜索已提取文字或标题..." />
        </div>

        <!-- 新建纯文字/Markdown 笔记表单 -->
        <div v-if="showTextNoteBox" class="up-card" style="margin-bottom:14px;display:grid;gap:9px">
          <div style="font-weight:700;font-size:13px">新建文字/知识点笔记（归档至「{{ activeCourseName }}」）</div>
          <input v-model="textNoteForm.title" type="text" class="up-input" placeholder="笔记标题（如：第15周总复习错题汇总）" />
          <textarea v-model="textNoteForm.content" rows="4" class="up-textarea" placeholder="支持 Markdown 文本、公式笔记、代码片段..."></textarea>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button type="button" class="up-btn up-btn-ghost" @click="showTextNoteBox = false">取消</button>
            <button type="button" class="up-btn up-btn-primary" :disabled="!textNoteForm.title.trim()" @click="createTextNote">保存笔记</button>
          </div>
        </div>

        <div v-if="importing" style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:var(--up-cyan-soft);color:var(--up-cyan-dark);font-weight:700;font-size:12.5px">
          正在调用原生压缩与课程角标水印引擎归档至「{{ activeCourseName }}」...
        </div>

        <!-- 课件图文卡片列表 -->
        <div v-if="filteredNotes.length === 0" class="up-card" style="text-align:center;padding:30px 16px;color:var(--up-ink-mute)">
          当前课程暂无课件笔记，点击上方「拍照导入」或「＋ 文字笔记」开始整理课堂重点。
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(250px, 1fr));gap:14px">
          <div v-for="note in filteredNotes" :key="note.id" class="up-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div style="flex:1;min-width:0">
                <div v-if="editingTitleId === note.id" style="display:flex;gap:6px;align-items:center">
                  <input v-model="editingTitleVal" type="text" class="up-input" style="padding:5px 8px;font-size:13px" @keyup.enter="commitEditTitle(note)" />
                  <button type="button" class="up-btn up-btn-primary" style="padding:5px 9px;font-size:11px" @click="commitEditTitle(note)">保存</button>
                </div>
                <div v-else style="font-size:14px;font-weight:800;color:var(--up-ink);word-break:break-word">{{ note.title }}</div>
                <div style="font-family:var(--up-mono);font-size:10.5px;color:var(--up-ink-mute);margin-top:2px">
                  {{ formatDateTime(note.created_at) }}
                  <span v-if="saveStatusMap[note.id]" style="margin-left:8px;color:var(--up-blue)">{{ saveStatusMap[note.id] }}</span>
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-shrink:0">
                <button type="button" class="comment-op-btn" style="color:var(--up-blue)" @click="startEditTitle(note)">改名</button>
                <button type="button" class="comment-op-btn" style="color:#ef4444" @click="$emit('delete-note', note.id)">删除</button>
              </div>
            </div>

            <img
              v-if="note.image_data || note.image_path"
              :src="note.image_data || note.image_path"
              style="width:100%;max-height:200px;object-fit:cover;border-radius:6px;border:1px solid rgba(30,36,43,0.08);cursor:zoom-in"
              @click="$emit('preview-image', { src: note.image_data || note.image_path, title: note.title })"
            />

            <!-- OCR 文字提取区 & 分享操作 -->
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <button
                v-if="note.image_data || note.image_path"
                type="button"
                class="up-btn up-btn-dark"
                style="padding:6px 11px;font-size:12px"
                :disabled="ocrBusyId === note.id"
                @click="runOcr(note)"
              >
                {{ ocrBusyId === note.id ? '识别中 (OCR)...' : '一键提取文字 (OCR)' }}
              </button>

              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="up-btn up-btn-ghost" style="padding:6px 10px;font-size:11.5px" @click="copyNoteText(note)">
                  复制文字
                </button>
                <button type="button" class="up-btn up-btn-ghost" style="padding:6px 10px;font-size:11.5px" @click="$emit('share-note-to-group', note, activeGroupCode)">
                  分享到 #{{ activeGroupCode }}
                </button>
                <button type="button" class="up-btn up-btn-ghost" style="padding:6px 10px;font-size:11.5px" @click="$emit('share-note-to-feed', note)">
                  发到频道
                </button>
              </div>
            </div>

            <div v-if="ocrMeta[note.id]" style="font-family:var(--up-mono);font-size:10.5px;color:var(--up-cyan-dark)">
              引擎：{{ ocrMeta[note.id].engine }} · 耗时 {{ ocrMeta[note.id].elapsedMs }} ms
            </div>

            <textarea
              :value="getDraftText(note)"
              rows="5"
              class="up-textarea"
              placeholder="点击上方「一键提取文字」，或直接在此编辑知识点（支持自动防抖保存）..."
              @input="onEditOcr(note, $event.target.value)"
            ></textarea>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, reactive, ref, watch } from 'vue';
import { apiRequest } from '../services/api.js';
import {
  capturePhoto,
  copyToClipboard,
  exportTextFile,
  processImageWithWatermark,
  recognizeTextFromImage
} from '../services/nativeBridge.js';
import { formatDateTime } from '../utils/time.js';

const props = defineProps({
  courses: { type: Array, default: () => [] },
  notes: { type: Array, default: () => [] },
  initialCourseId: { type: String, default: '' }
});

const emit = defineEmits([
  'close',
  'add-course',
  'delete-course',
  'save-note',
  'delete-note',
  'share-note-to-group',
  'share-note-to-feed',
  'preview-image',
  'toast'
]);

const activeCourseId = ref(props.initialCourseId || 'ALL');
const activeGroupCode = ref(localStorage.getItem('unipulse_active_group') || 'CS2026');
const showNewCourse = ref(false);
const showTextNoteBox = ref(false);
const importing = ref(false);
const ocrBusyId = ref('');
const searchKeyword = ref('');
const ocrMeta = reactive({});
const localDrafts = reactive({});
const saveStatusMap = reactive({});
const editingTitleId = ref('');
const editingTitleVal = ref('');
const saveTimers = new Map();

const newCourse = reactive({ name: '', teacher: '' });
const textNoteForm = reactive({ title: '', content: '' });

watch(
  () => props.initialCourseId,
  (val) => {
    if (val) activeCourseId.value = val;
  }
);

const targetCourse = computed(() =>
  activeCourseId.value === 'ALL'
    ? (props.courses.find((c) => c.id === 'OS_SYS') || props.courses[0])
    : (props.courses.find((c) => c.id === activeCourseId.value) || props.courses[0])
);
const activeCourseName = computed(() => targetCourse.value?.name || '通用课程');

const filteredNotes = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase();
  return props.notes
    .filter((n) => activeCourseId.value === 'ALL' || n.course_id === activeCourseId.value)
    .filter((n) => {
      if (!kw) return true;
      return (n.title || '').toLowerCase().includes(kw) || (n.ocr_text || '').toLowerCase().includes(kw);
    });
});

function getDraftText(note) {
  return localDrafts[note.id] !== undefined ? localDrafts[note.id] : (note.ocr_text || '');
}

function createCourse() {
  if (!newCourse.name.trim()) return;
  const id = `COURSE_${Date.now().toString(36).toUpperCase()}`;
  emit('add-course', {
    id,
    code: id,
    name: newCourse.name.trim(),
    teacher: newCourse.teacher.trim() || '任课教师',
    color: '#1A5CFF',
    location: ''
  });
  activeCourseId.value = id;
  newCourse.name = '';
  newCourse.teacher = '';
  showNewCourse.value = false;
}

function handleDeleteCourse(courseId) {
  if (activeCourseId.value === courseId) {
    activeCourseId.value = 'ALL';
  }
  emit('delete-course', courseId);
}

function createTextNote() {
  if (!textNoteForm.title.trim()) return;
  const note = {
    id: `note_${Date.now()}`,
    course_id: targetCourse.value?.id || 'OS_SYS',
    title: textNoteForm.title.trim(),
    image_path: '',
    image_data: '',
    ocr_text: textNoteForm.content.trim(),
    tags: activeCourseName.value,
    created_at: Date.now()
  };
  emit('save-note', note);
  textNoteForm.title = '';
  textNoteForm.content = '';
  showTextNoteBox.value = false;
  emit('toast', `文字笔记已归档至「${activeCourseName.value}」`);
}

function startEditTitle(note) {
  editingTitleId.value = note.id;
  editingTitleVal.value = note.title || '';
}

function commitEditTitle(note) {
  const clean = editingTitleVal.value.trim();
  if (clean && clean !== note.title) {
    emit('save-note', { ...note, title: clean, ocr_text: getDraftText(note) });
    emit('toast', '课件标题已更新');
  }
  editingTitleId.value = '';
}

async function copyNoteText(note) {
  const txt = getDraftText(note).trim() || note.title;
  const ok = await copyToClipboard(txt);
  emit('toast', ok ? '已复制到系统剪贴板' : '复制失败，请长按文本复制');
}

async function importPhoto(source) {
  try {
    const raw = await capturePhoto(source);
    await saveProcessedImage(raw, `${activeCourseName.value}课堂实拍`);
  } catch (err) {
    emit('toast', err.message || '未获取图片');
  }
}

async function importDemoBoard() {
  const demoSrc = activeCourseId.value === 'NET_COMP' ? 'covers/cover-net-notes.png' : 'covers/cover-os-board.png';
  await saveProcessedImage(demoSrc, `${activeCourseName.value}板书实拍示例`);
}

async function saveProcessedImage(rawInput, defaultTitle) {
  importing.value = true;
  try {
    const processed = await processImageWithWatermark(rawInput, 'course', activeCourseName.value);
    const note = {
      id: `note_${Date.now()}`,
      course_id: targetCourse.value?.id || 'OS_SYS',
      title: `${defaultTitle} (${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })})`,
      image_path: processed.filePath || rawInput,
      image_data: processed.dataUrl || rawInput,
      ocr_text: '',
      tags: activeCourseName.value,
      created_at: Date.now()
    };
    emit('save-note', note);
    emit('toast', `已归档至「${activeCourseName.value}」，可点击提取文字`);
  } catch (err) {
    emit('toast', `导入失败：${err.message}`);
  } finally {
    importing.value = false;
  }
}

function cleanOcrText(raw) {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/\|\s*20\d{2}\.\d{2}\.\d{2}\s*$/.test(line))
    .join('\n')
    .trim();
}

async function runOcr(note) {
  ocrBusyId.value = note.id;
  try {
    const primaryInput = note.image_path || note.image_data;
    const serverOcr = async () => {
      return await apiRequest('/api/ocr/recognize', {
        method: 'POST',
        timeout: 25000,
        body: {
          imageData: note.image_data || note.image_path || '',
          hintPath: note.image_path || ''
        }
      });
    };

    let res = await recognizeTextFromImage(primaryInput, serverOcr, note.title);
    if ((!cleanOcrText(res.text) || res.engine === 'unavailable') && note.image_data && note.image_data !== primaryInput) {
      res = await recognizeTextFromImage(note.image_data, serverOcr, note.title);
    }
    if (!cleanOcrText(res.text) && res.engine !== 'rapidocr-ppocrv4') {
      try {
        res = await serverOcr();
      } catch {
        // 离线时保留端侧结果
      }
    }

    const extracted = cleanOcrText(res.text);
    ocrMeta[note.id] = { engine: res.engine || 'ocr', elapsedMs: res.elapsedMs || 0 };
    if (!extracted) {
      emit('toast', '图片中未检测到清晰文字，可调亮或拍近后重试');
      return;
    }
    localDrafts[note.id] = extracted;
    saveStatusMap[note.id] = '已保存';
    emit('save-note', { ...note, ocr_text: extracted });
    emit('toast', `文字提取完成（${res.engine || 'OCR'}）`);
  } catch (err) {
    emit('toast', `OCR 失败：${err.message}`);
  } finally {
    ocrBusyId.value = '';
  }
}

function onEditOcr(note, newText) {
  localDrafts[note.id] = newText;
  saveStatusMap[note.id] = '保存中...';
  if (saveTimers.has(note.id)) {
    clearTimeout(saveTimers.get(note.id));
  }
  const timer = setTimeout(() => {
    saveTimers.delete(note.id);
    emit('save-note', { ...note, ocr_text: newText });
    saveStatusMap[note.id] = '已自动保存';
  }, 480);
  saveTimers.set(note.id, timer);
}

onUnmounted(() => {
  for (const [noteId, timer] of saveTimers.entries()) {
    clearTimeout(timer);
    const found = props.notes.find((n) => n.id === noteId);
    if (found && localDrafts[noteId] !== undefined) {
      emit('save-note', { ...found, ocr_text: localDrafts[noteId] });
    }
  }
  saveTimers.clear();
});

async function exportCourseMarkdown() {
  const list = filteredNotes.value;
  const lines = [
    `# ${activeCourseName.value} 复习课件与 OCR 笔记汇编`,
    '',
    `> 导出时间：${new Date().toLocaleString('zh-CN')} | 课件数：${list.length}`,
    ''
  ];
  list.forEach((n, i) => {
    lines.push(`## ${i + 1}. ${n.title}`);
    lines.push(`- 归档时间：${formatDateTime(n.created_at)}`);
    lines.push('');
    const body = getDraftText(n);
    lines.push(body ? body : '（暂未提取文字）');
    lines.push('');
  });
  try {
    const res = await exportTextFile(`${activeCourseName.value}_复习手册.md`, lines.join('\n'));
    emit('toast', `导出成功：${res.path}`);
  } catch (err) {
    emit('toast', `导出失败：${err.message}`);
  }
}
</script>
