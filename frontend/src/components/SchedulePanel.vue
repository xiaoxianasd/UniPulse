<template>
  <div class="glass-backdrop" @click.self="$emit('close')">
    <div class="glass-window">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>SCHEDULE // 编辑日程 · DDL 与考试倒计时</span>
        </div>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>

      <div class="glass-window-body panel-pad">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <div class="up-tabs" style="margin-bottom:0">
            <button type="button" class="up-tab" :class="{ active: subTab === 'ddl' }" @click="subTab = 'ddl'">
              DDL 倒计时 ({{ pendingDdls.length }})
            </button>
            <button type="button" class="up-tab" :class="{ active: subTab === 'exam' }" @click="subTab = 'exam'">
              考试倒计时 ({{ exams.length }})
            </button>
          </div>

          <button type="button" class="up-btn up-btn-primary" @click="toggleFormMode">
            {{ showAddForm ? '收起表单' : (subTab === 'ddl' ? '+ 新增 DDL' : '+ 新增考试') }}
          </button>
        </div>

        <!-- 状态概览条 -->
        <div class="schedule-summary-bar">
          <span>进行中 <strong>{{ pendingDdls.length }}</strong></span>
          <span>24h 紧急 <strong style="color:var(--up-urgent)">{{ urgentDdlCount }}</strong></span>
          <span>已完成 <strong style="color:var(--up-ok)">{{ doneDdls.length }}</strong></span>
          <span v-if="overdueDdls.length > 0">已逾期 <strong style="color:var(--up-urgent)">{{ overdueDdls.length }}</strong></span>
        </div>

        <!-- 新增 / 编辑表单 -->
        <div v-if="showAddForm" class="up-card" style="margin-bottom:14px">
          <div v-if="subTab === 'ddl'" style="display:grid;gap:10px">
            <div style="font-weight:700;font-size:13.5px">{{ editingDdlId ? '编辑作业 / 任务 DDL' : '新建作业 / 任务 DDL' }}</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(135px, 1fr));gap:8px">
              <div style="display:flex;gap:6px;align-items:center">
                <select v-model="ddlForm.course_id" class="up-select" style="flex:1;min-width:0">
                  <option v-for="c in courses" :key="c.id" :value="c.id">{{ c.name }}</option>
                  <option value="GENERAL">通用个人事项</option>
                </select>
                <button type="button" class="up-btn up-btn-ghost" style="padding:7px 9px;font-size:11.5px;flex-shrink:0" @click="quickCourseOpen = !quickCourseOpen">
                  + 课程
                </button>
              </div>
              <select v-model="ddlForm.priority" class="up-select">
                <option value="urgent">紧急重要</option>
                <option value="high">常规截止</option>
                <option value="normal">提前规划</option>
              </select>
            </div>
            <div v-if="quickCourseOpen" style="display:flex;gap:6px;flex-wrap:wrap;padding:8px;border-radius:4px;background:rgba(24,27,32,0.04)">
              <input v-model="quickCourseName" type="text" class="up-input" style="flex:1;min-width:130px" placeholder="新课程名称（如：概率论）" />
              <input v-model="quickCourseTeacher" type="text" class="up-input" style="width:110px" placeholder="教师(选填)" />
              <button type="button" class="up-btn up-btn-primary" style="padding:6px 11px;font-size:11.5px" @click="createQuickCourse('ddl')">添加并选中</button>
            </div>
            <input v-model="ddlForm.title" type="text" class="up-input" placeholder="任务名称（如：完成高数第三章习题）" />
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:8px">
              <input v-model="ddlForm.dueStr" type="datetime-local" class="up-input" />
              <select v-model.number="ddlForm.remind_before_min" class="up-select">
                <option :value="30">提前 30 分钟闹钟提醒</option>
                <option :value="60">提前 1 小时闹钟提醒</option>
                <option :value="180">提前 3 小时闹钟提醒</option>
                <option :value="1440">提前 24 小时闹钟提醒</option>
                <option :value="0">不开启定时提醒</option>
              </select>
            </div>
            <input v-model="ddlForm.note" type="text" class="up-input" placeholder="备注说明（提交平台、格式要求等）" />
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button v-if="editingDdlId" type="button" class="up-btn up-btn-ghost" @click="cancelEdit">取消编辑</button>
              <button type="button" class="up-btn up-btn-primary" @click="submitDdl">{{ editingDdlId ? '保存修改' : '保存 DDL' }}</button>
            </div>
          </div>

          <div v-else style="display:grid;gap:10px">
            <div style="font-weight:700;font-size:13.5px">{{ editingExamId ? '编辑期末考试安排' : '新建期末考试倒计时' }}</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(135px, 1fr));gap:8px">
              <div style="display:flex;gap:6px;align-items:center">
                <select v-model="examForm.course_id" class="up-select" style="flex:1;min-width:0">
                  <option v-for="c in courses" :key="c.id" :value="c.id">{{ c.name }}</option>
                  <option value="GENERAL">通用考试安排</option>
                </select>
                <button type="button" class="up-btn up-btn-ghost" style="padding:7px 9px;font-size:11.5px;flex-shrink:0" @click="quickCourseOpen = !quickCourseOpen">
                  + 课程
                </button>
              </div>
              <select v-model="examForm.exam_type" class="up-select">
                <option value="闭卷笔试">闭卷笔试</option>
                <option value="开卷笔试">开卷笔试</option>
                <option value="上机考核">上机考核</option>
                <option value="课程答辩 / 汇报">课程答辩 / 汇报</option>
              </select>
            </div>
            <div v-if="quickCourseOpen" style="display:flex;gap:6px;flex-wrap:wrap;padding:8px;border-radius:4px;background:rgba(24,27,32,0.04)">
              <input v-model="quickCourseName" type="text" class="up-input" style="flex:1;min-width:130px" placeholder="新课程名称（如：数据库系统）" />
              <input v-model="quickCourseTeacher" type="text" class="up-input" style="width:110px" placeholder="教师(选填)" />
              <button type="button" class="up-btn up-btn-primary" style="padding:6px 11px;font-size:11.5px" @click="createQuickCourse('exam')">添加并选中</button>
            </div>
            <input v-model="examForm.title" type="text" class="up-input" placeholder="考试名称（如：操作系统原理期末考试）" />
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(135px, 1fr));gap:8px">
              <input v-model="examForm.examStr" type="datetime-local" class="up-input" />
              <input v-model="examForm.room" type="text" class="up-input" placeholder="考场（明远楼201）" />
              <input v-model="examForm.seat" type="text" class="up-input" placeholder="座位号" />
            </div>
            <input v-model="examForm.memo" type="text" class="up-input" placeholder="重点提示 / 携带物品" />
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button v-if="editingExamId" type="button" class="up-btn up-btn-ghost" @click="cancelEdit">取消编辑</button>
              <button type="button" class="up-btn up-btn-primary" @click="submitExam">{{ editingExamId ? '保存修改' : '保存考试安排' }}</button>
            </div>
          </div>
        </div>

        <!-- 子视图 1：DDL 倒计时列表 -->
        <div v-if="subTab === 'ddl'">
          <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
            <button type="button" class="up-btn" :class="ddlFilter === 'all' ? 'up-btn-dark' : 'up-btn-ghost'" @click="ddlFilter = 'all'">全部 ({{ deadlines.length }})</button>
            <button type="button" class="up-btn" :class="ddlFilter === 'pending' ? 'up-btn-dark' : 'up-btn-ghost'" @click="ddlFilter = 'pending'">进行中 ({{ pendingDdls.length }})</button>
            <button v-if="overdueDdls.length > 0" type="button" class="up-btn" :class="ddlFilter === 'overdue' ? 'up-btn-dark' : 'up-btn-ghost'" @click="ddlFilter = 'overdue'">逾期 ({{ overdueDdls.length }})</button>
            <button type="button" class="up-btn" :class="ddlFilter === 'done' ? 'up-btn-dark' : 'up-btn-ghost'" @click="ddlFilter = 'done'">已完成 ({{ doneDdls.length }})</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:10px">
            <div
              v-for="item in filteredDdls"
              :key="item.id"
              class="up-card"
              style="display:flex;align-items:flex-start;gap:12px;border-left:5px solid"
              :style="{ borderLeftColor: urgencyColor(item), opacity: item.completed ? 0.72 : 1 }"
            >
              <button
                type="button"
                class="mini-check-btn"
                style="width:22px;height:22px;margin-top:2px"
                :class="{ checked: Boolean(item.completed) }"
                @click="$emit('toggle-ddl', item)"
                title="勾选完成/取消完成"
              >
                <span v-if="item.completed" style="font-size:13px;font-weight:900">✓</span>
              </button>

              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span style="padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;background:rgba(37,199,193,0.14);color:var(--up-cyan-dark)">
                    {{ courseNameOf(item.course_id) }}
                  </span>
                  <span v-if="item.shared_id" style="padding:2px 7px;border-radius:99px;font-size:10.5px;background:rgba(59,130,246,0.12);color:#2563eb;font-weight:600">
                    小组同课同步
                  </span>
                  <span style="font-family:var(--up-mono);font-size:11px;color:var(--up-ink-mute)">
                    截止：{{ formatDateTime(item.due_at) }}
                  </span>
                </div>

                <div style="margin:5px 0 3px;font-size:14.5px;font-weight:700" :style="{ textDecoration: item.completed ? 'line-through' : 'none' }">
                  {{ item.title }}
                </div>
                <div v-if="item.note" style="font-size:12px;color:var(--up-ink-sub)">{{ item.note }}</div>
              </div>

              <div style="text-align:right;flex-shrink:0">
                <div style="font-family:var(--up-mono);font-size:13px;font-weight:800" :style="{ color: urgencyColor(item) }">
                  {{ item.completed ? '已完成' : formatCountdownParts(item.due_at, nowTs).short }}
                </div>
                <div style="margin-top:6px;display:flex;gap:8px;justify-content:flex-end">
                  <button type="button" class="comment-op-btn" style="color:var(--up-blue)" @click="startEditDdl(item)">编辑</button>
                  <button type="button" class="comment-op-btn" @click="$emit('share-ddl-checkin', item)">打卡</button>
                  <button type="button" class="comment-op-btn" style="color:#ef4444" @click="$emit('delete-ddl', item.id)">删除</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 子视图 2：考试倒计时 -->
        <div v-else style="display:grid;grid-template-columns:repeat(auto-fill, minmax(250px, 1fr));gap:12px">
          <div v-for="ex in sortedExams" :key="ex.id" class="up-card" style="display:flex;flex-direction:column;gap:8px;position:relative;overflow:hidden">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span style="padding:2px 9px;border-radius:99px;background:var(--up-ink);color:var(--up-cyan);font-size:11px;font-weight:700">
                {{ courseNameOf(ex.course_id) }}
              </span>
              <span style="font-size:11.5px;color:var(--up-ink-sub);font-weight:600">{{ ex.exam_type }}</span>
            </div>

            <div style="font-size:15px;font-weight:800;color:var(--up-ink)">{{ ex.title }}</div>

            <!-- 精确到秒的大字号倒计时 -->
            <div style="padding:10px 12px;border-radius:10px;background:rgba(30,36,43,0.05);display:flex;align-items:baseline;justify-content:space-between">
              <span style="font-size:11.5px;color:var(--up-ink-sub)">距离开考</span>
              <span style="font-family:var(--up-mono);font-size:18px;font-weight:900;color:var(--up-cyan-dark)">
                {{ formatCountdownParts(ex.exam_at, nowTs).label }}
              </span>
            </div>

            <div style="font-size:12px;color:var(--up-ink-sub);display:flex;flex-wrap:wrap;gap:10px">
              <span>考场：{{ ex.room || '待定' }}</span>
              <span v-if="ex.seat">座位：{{ ex.seat }}</span>
              <span>{{ formatDateTime(ex.exam_at) }}</span>
            </div>

            <div v-if="ex.memo" style="font-size:12px;color:#475569;background:rgba(37,199,193,0.08);padding:7px 9px;border-radius:8px">
              {{ ex.memo }}
            </div>

            <!-- 关联复习准备度 -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--up-ink-sub);margin-bottom:4px">
                <span>本课复习准备度（已归档课件 {{ noteCountFor(ex.course_id) }} 份）</span>
                <strong>{{ readinessFor(ex.course_id) }}%</strong>
              </div>
              <div style="height:6px;border-radius:99px;background:rgba(30,36,43,0.1);overflow:hidden">
                <div style="height:100%;background:linear-gradient(90deg,var(--up-cyan),#10b981)" :style="{ width: readinessFor(ex.course_id) + '%' }"></div>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px">
              <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="$emit('jump-courseware', ex.course_id)">
                打开本课课件 →
              </button>
              <div style="display:flex;gap:10px;align-items:center">
                <button type="button" class="comment-op-btn" style="color:var(--up-blue)" @click="startEditExam(ex)">编辑</button>
                <button type="button" class="comment-op-btn" style="color:#ef4444" @click="$emit('delete-exam', ex.id)">删除</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { formatCountdownParts, formatDateTime, getUrgencyLevel } from '../utils/time.js';

const props = defineProps({
  courses: { type: Array, default: () => [] },
  deadlines: { type: Array, default: () => [] },
  exams: { type: Array, default: () => [] },
  notes: { type: Array, default: () => [] }
});

const nowTs = ref(Date.now());
let timer = null;
onMounted(() => {
  timer = setInterval(() => {
    nowTs.value = Date.now();
  }, 1000);
});
onUnmounted(() => {
  if (timer) clearInterval(timer);
});

const emit = defineEmits([
  'close',
  'add-course',
  'add-ddl',
  'toggle-ddl',
  'delete-ddl',
  'add-exam',
  'delete-exam',
  'share-ddl-checkin',
  'jump-courseware'
]);

const subTab = ref('ddl');
const ddlFilter = ref('all');
const showAddForm = ref(false);
const editingDdlId = ref('');
const editingExamId = ref('');
const quickCourseOpen = ref(false);
const quickCourseName = ref('');
const quickCourseTeacher = ref('');

function toLocalInputStr(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultLocalDatetime(offsetHours) {
  return toLocalInputStr(Date.now() + offsetHours * 3600 * 1000);
}

const ddlForm = reactive({
  course_id: props.courses[0]?.id || 'GENERAL',
  priority: 'high',
  title: '',
  dueStr: defaultLocalDatetime(24),
  remind_before_min: 60,
  note: ''
});

const examForm = reactive({
  course_id: props.courses[0]?.id || 'GENERAL',
  exam_type: '闭卷笔试',
  title: '',
  examStr: defaultLocalDatetime(120),
  room: '',
  seat: '',
  memo: ''
});

const pendingDdls = computed(() => props.deadlines.filter((d) => !d.completed));
const doneDdls = computed(() => props.deadlines.filter((d) => d.completed));
const overdueDdls = computed(() => props.deadlines.filter((d) => !d.completed && d.due_at < nowTs.value));
const urgentDdlCount = computed(() =>
  props.deadlines.filter((d) => !d.completed && d.due_at > nowTs.value && d.due_at - nowTs.value <= 24 * 3600000).length
);

const filteredDdls = computed(() => {
  if (ddlFilter.value === 'pending') return pendingDdls.value;
  if (ddlFilter.value === 'overdue') return overdueDdls.value;
  if (ddlFilter.value === 'done') return doneDdls.value;
  return props.deadlines;
});

const sortedExams = computed(() => [...props.exams].sort((a, b) => a.exam_at - b.exam_at));

function courseNameOf(id) {
  if (!id || id === 'GENERAL') return '个人事项';
  const found = props.courses.find((c) => c.id === id || c.code === id);
  return found ? found.name : id;
}

function createQuickCourse(targetForm) {
  const name = quickCourseName.value.trim();
  if (!name) return;
  const id = `COURSE_${Date.now().toString(36).toUpperCase()}`;
  emit('add-course', {
    id,
    code: id,
    name,
    teacher: quickCourseTeacher.value.trim(),
    color: '#1A5CFF',
    location: ''
  });
  if (targetForm === 'exam') examForm.course_id = id;
  else ddlForm.course_id = id;
  quickCourseName.value = '';
  quickCourseTeacher.value = '';
  quickCourseOpen.value = false;
}

function urgencyColor(item) {
  const lvl = getUrgencyLevel(item.due_at, item.completed, nowTs.value);
  if (lvl === 'done') return '#15803d';
  if (lvl === 'urgent') return '#d9383a';
  if (lvl === 'warning') return '#d97706';
  return '#1a5cff';
}

function noteCountFor(courseId) {
  return props.notes.filter((n) => n.course_id === courseId).length;
}

function readinessFor(courseId) {
  const courseDdls = props.deadlines.filter((d) => d.course_id === courseId);
  const doneCnt = courseDdls.filter((d) => d.completed).length;
  const noteCnt = noteCountFor(courseId);
  const score = Math.min(100, 35 + doneCnt * 25 + noteCnt * 20);
  return score;
}

function toggleFormMode() {
  if (showAddForm.value) {
    cancelEdit();
  } else {
    showAddForm.value = true;
  }
}

function cancelEdit() {
  editingDdlId.value = '';
  editingExamId.value = '';
  ddlForm.title = '';
  ddlForm.note = '';
  ddlForm.dueStr = defaultLocalDatetime(24);
  ddlForm.remind_before_min = 60;
  examForm.title = '';
  examForm.room = '';
  examForm.seat = '';
  examForm.memo = '';
  examForm.examStr = defaultLocalDatetime(120);
  showAddForm.value = false;
}

function startEditDdl(item) {
  subTab.value = 'ddl';
  editingDdlId.value = item.id;
  ddlForm.course_id = item.course_id || props.courses[0]?.id || 'MOBILE_DEV';
  ddlForm.priority = item.priority || 'high';
  ddlForm.title = item.title || '';
  ddlForm.dueStr = toLocalInputStr(item.due_at || Date.now() + 3600000);
  ddlForm.remind_before_min = Number(item.remind_before_min ?? 60);
  ddlForm.note = item.note || '';
  showAddForm.value = true;
}

function startEditExam(ex) {
  subTab.value = 'exam';
  editingExamId.value = ex.id;
  examForm.course_id = ex.course_id || props.courses[0]?.id || 'OS_SYS';
  examForm.exam_type = ex.exam_type || '闭卷笔试';
  examForm.title = ex.title || '';
  examForm.examStr = toLocalInputStr(ex.exam_at || Date.now() + 86400000);
  examForm.room = ex.room || '';
  examForm.seat = ex.seat || '';
  examForm.memo = ex.memo || '';
  showAddForm.value = true;
}

function submitDdl() {
  if (!ddlForm.title.trim()) return;
  const existing = editingDdlId.value ? props.deadlines.find((d) => d.id === editingDdlId.value) : null;
  const ts = new Date(ddlForm.dueStr).getTime() || Date.now() + 24 * 3600 * 1000;
  emit('add-ddl', {
    id: editingDdlId.value || `ddl_${Date.now()}`,
    course_id: ddlForm.course_id,
    shared_id: existing?.shared_id || '',
    title: ddlForm.title.trim(),
    due_at: ts,
    priority: ddlForm.priority,
    remind_before_min: ddlForm.remind_before_min,
    completed: existing?.completed ? 1 : 0,
    completed_at: existing?.completed_at || 0,
    note: ddlForm.note.trim()
  });
  cancelEdit();
}

function submitExam() {
  if (!examForm.title.trim()) return;
  const ts = new Date(examForm.examStr).getTime() || Date.now() + 72 * 3600 * 1000;
  emit('add-exam', {
    id: editingExamId.value || `exam_${Date.now()}`,
    course_id: examForm.course_id,
    title: examForm.title.trim(),
    exam_at: ts,
    room: examForm.room.trim(),
    seat: examForm.seat.trim(),
    exam_type: examForm.exam_type,
    memo: examForm.memo.trim()
  });
  cancelEdit();
}
</script>
