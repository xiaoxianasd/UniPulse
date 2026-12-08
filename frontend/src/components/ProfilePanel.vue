<template>
  <div class="glass-backdrop" @click.self="$emit('close')">
    <div class="glass-window">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>PROFILE // 我的 · 个人资料、课程管理与数据同步</span>
        </div>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>

      <div class="glass-window-body panel-pad">
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:14px">
          <!-- 左栏：个人账号资料 + 密码安全 + 我的课程完整增删改 -->
          <div class="up-card" style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:12px;min-width:0">
                <span class="avatar-dot lg" style="width:44px;height:44px;font-size:18px" :style="{ background: currentUser.avatar_color || '#25C7C1' }">
                  {{ currentUser.avatar_text }}
                </span>
                <div style="min-width:0">
                  <div style="font-size:16px;font-weight:800">{{ currentUser.name }}</div>
                  <div style="font-family:var(--up-mono);font-size:11.5px;color:var(--up-ink-mute);word-break:break-word">
                    账号：{{ currentUser.student_no || currentUser.id }} · {{ currentUser.bio || 'UniPulse 用户' }}
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0">
                <button type="button" class="up-btn up-btn-ghost" style="padding:5px 9px;font-size:11.5px" @click="toggleProfileEdit">
                  {{ editingProfile ? '收起资料' : '编辑资料' }}
                </button>
                <button type="button" class="up-btn up-btn-ghost" style="padding:5px 9px;font-size:11.5px" @click="togglePwdEdit">
                  {{ editingPwd ? '收起' : '修改密码' }}
                </button>
                <button type="button" class="up-btn up-btn-ghost" style="padding:5px 9px;font-size:11.5px;color:#dc2626" @click="$emit('logout')">
                  退出登录
                </button>
              </div>
            </div>

            <!-- 个人资料编辑区 -->
            <div v-if="editingProfile" style="padding:10px;border-radius:2px;background:rgba(24,27,32,0.04);border:1px solid rgba(24,27,32,0.08);display:grid;gap:8px">
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(120px, 1fr));gap:8px">
                <input v-model="profileForm.name" type="text" class="up-input" placeholder="你的姓名/昵称" />
                <input v-model="profileForm.student_no" type="text" class="up-input" placeholder="学号/账号" />
              </div>
              <input v-model="profileForm.bio" type="text" class="up-input" placeholder="个人签名 / 专业年级" />
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <div style="display:flex;align-items:center;gap:6px">
                  <span style="font-size:11px;color:var(--up-ink-sub)">头像色：</span>
                  <button
                    v-for="clr in avatarColors"
                    :key="clr"
                    type="button"
                    class="profile-color-dot"
                    :class="{ active: profileForm.avatar_color === clr }"
                    :style="{ background: clr }"
                    @click="profileForm.avatar_color = clr"
                  ></button>
                </div>
                <button type="button" class="up-btn up-btn-primary" style="padding:5px 12px;font-size:11.5px" @click="saveProfile">
                  保存资料
                </button>
              </div>
            </div>

            <!-- 修改密码区 -->
            <div v-if="editingPwd" style="padding:10px;border-radius:2px;background:rgba(24,27,32,0.04);border:1px solid rgba(24,27,32,0.08);display:grid;gap:8px">
              <div style="font-size:12px;font-weight:700">修改登录密码</div>
              <input v-model="pwdForm.oldPwd" type="password" class="up-input" placeholder="当前密码" />
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(120px, 1fr));gap:8px">
                <input v-model="pwdForm.newPwd" type="password" class="up-input" placeholder="新密码（至少6位）" />
                <input v-model="pwdForm.confirmPwd" type="password" class="up-input" placeholder="确认新密码" />
              </div>
              <div style="display:flex;justify-content:flex-end;gap:8px">
                <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="editingPwd = false">取消</button>
                <button type="button" class="up-btn up-btn-primary" style="padding:5px 12px;font-size:11.5px" :disabled="pwdBusy" @click="submitChangePassword">
                  {{ pwdBusy ? '提交中...' : '确认修改' }}
                </button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;padding:8px;border-radius:9px;background:rgba(30,36,43,0.045)">
              <div>
                <div style="font-family:var(--up-mono);font-size:16px;font-weight:800;color:var(--up-cyan-dark)">{{ likedCount }}</div>
                <div style="font-size:11px;color:var(--up-ink-sub)">已点赞帖</div>
              </div>
              <div>
                <div style="font-family:var(--up-mono);font-size:16px;font-weight:800;color:var(--up-cyan-dark)">{{ followingCount }}</div>
                <div style="font-size:11px;color:var(--up-ink-sub)">关注同学</div>
              </div>
              <div>
                <div style="font-family:var(--up-mono);font-size:16px;font-weight:800;color:var(--up-cyan-dark)">{{ pendingDdlCount }}</div>
                <div style="font-size:11px;color:var(--up-ink-sub)">待办 DDL</div>
              </div>
            </div>

            <!-- 我的课程完整管理（支持自定义添加、编辑、删除及开关学习组提醒匹配） -->
            <div style="display:flex;flex-direction:column;gap:8px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <div style="font-size:12.5px;font-weight:800">我的课程管理（{{ courses.length }} 门）</div>
                <button type="button" class="up-btn up-btn-primary" style="padding:4px 10px;font-size:11.5px" @click="openNewCourseForm">
                  {{ showCourseForm && !courseForm.id ? '收起' : '+ 添加课程' }}
                </button>
              </div>

              <div v-if="showCourseForm" style="padding:10px;border-radius:4px;background:rgba(24,27,32,0.04);border:1px solid rgba(24,27,32,0.08);display:grid;gap:8px">
                <div style="font-size:12px;font-weight:700">{{ courseForm.id ? '编辑课程信息' : '新增本学期课程' }}</div>
                <input v-model="courseForm.name" type="text" class="up-input" placeholder="课程名称（如：编译原理、高等数学）*" />
                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(120px, 1fr));gap:8px">
                  <input v-model="courseForm.teacher" type="text" class="up-input" placeholder="任课教师（选填）" />
                  <input v-model="courseForm.location" type="text" class="up-input" placeholder="上课教室（选填）" />
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <div style="display:flex;align-items:center;gap:6px">
                    <span style="font-size:11px;color:var(--up-ink-sub)">标记色：</span>
                    <button
                      v-for="clr in avatarColors"
                      :key="clr"
                      type="button"
                      class="profile-color-dot"
                      :class="{ active: courseForm.color === clr }"
                      :style="{ background: clr }"
                      @click="courseForm.color = clr"
                    ></button>
                  </div>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="cancelCourseForm">取消</button>
                    <button type="button" class="up-btn up-btn-primary" style="padding:5px 12px;font-size:11.5px" :disabled="!courseForm.name.trim()" @click="submitCourse">
                      {{ courseForm.id ? '保存修改' : '确认添加' }}
                    </button>
                  </div>
                </div>
              </div>

              <div v-if="courses.length === 0" style="padding:12px;border-radius:4px;background:rgba(24,27,32,0.035);font-size:12px;color:var(--up-ink-mute);text-align:center">
                暂未添加课程，点击右上角「+ 添加课程」建立你的个人课表。
              </div>

              <div v-else style="display:flex;flex-direction:column;gap:6px">
                <div
                  v-for="c in courses"
                  :key="c.id"
                  style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:4px;background:rgba(24,27,32,0.035);border:1px solid rgba(24,27,32,0.08)"
                >
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
                    <span style="width:9px;height:9px;border-radius:50%;flex-shrink:0" :style="{ background: c.color || '#25C7C1' }"></span>
                    <div style="min-width:0">
                      <div style="font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ c.name }}</div>
                      <div v-if="c.teacher || c.location" style="font-size:11px;color:var(--up-ink-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                        {{ [c.teacher, c.location].filter(Boolean).join(' · ') }}
                      </div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
                    <button
                      type="button"
                      class="up-btn"
                      :class="hasCourse(c.code || c.id) ? 'up-btn-primary' : 'up-btn-ghost'"
                      style="padding:3px 8px;font-size:11px"
                      title="切换同课组群 DDL 提醒匹配"
                      @click="$emit('toggle-user-course', c.code || c.id)"
                    >
                      {{ hasCourse(c.code || c.id) ? '提醒开' : '已静音' }}
                    </button>
                    <button type="button" class="comment-op-btn" style="color:var(--up-blue)" @click="startEditCourse(c)">编辑</button>
                    <button type="button" class="comment-op-btn" style="color:#ef4444" @click="$emit('delete-course', c.id)">删除</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 右栏：云端同步与数据备份 -->
          <div class="up-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:13.5px;font-weight:800">离线存储与云端同步</span>
              <span style="padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700" :style="{ background: wsConnected ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.14)', color: wsConnected ? '#047857' : '#dc2626' }">
                {{ wsConnected ? '● 云端已连接' : '○ 离线本地模式' }}
              </span>
            </div>

            <div style="font-size:12px;color:var(--up-ink-sub);line-height:1.7">
              <div>本地存储引擎：<strong>{{ storageEngine }}</strong></div>
              <div>当前网络状态：<strong>{{ networkState.online ? '在线' : '离线' }} ({{ networkState.type }})</strong></div>
              <div>待上传同步队列：<strong>{{ syncQueueCount }} 条</strong></div>
            </div>

            <div>
              <label style="display:block;font-size:11.5px;color:var(--up-ink-sub);margin-bottom:4px">
                云端协同服务器地址
              </label>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <input v-model="serverUrlInput" type="text" class="up-input" style="flex:1;min-width:150px" placeholder="http://127.0.0.1:3001" />
                <button type="button" class="up-btn up-btn-ghost" :disabled="pingBusy" @click="runPing">
                  {{ pingBusy ? '检测中...' : '检测连接' }}
                </button>
                <button type="button" class="up-btn up-btn-dark" style="flex-shrink:0" @click="saveUrl">保存重连</button>
              </div>
              <div v-if="pingResult" style="margin-top:6px;font-family:var(--up-mono);font-size:11px;line-height:1.5" :style="{ color: pingResult.ok ? '#15803d' : '#d9383a' }">
                <div v-if="pingResult.ok">
                  ✓ 服务器连通正常 · 延迟 {{ pingResult.latencyMs }}ms · 当前在线 {{ pingResult.wsClients }} 端
                </div>
                <div v-else>
                  × 无法连接（{{ pingResult.error }}）
                </div>
                <div v-if="pingResult.localIps?.length" style="color:var(--up-ink-sub)">
                  局域网地址：{{ pingResult.localIps.map(ip => `http://${ip}:3001`).join(' , ') }}
                </div>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="up-btn up-btn-primary" @click="$emit('flush-sync')">
                立即同步队列 ({{ syncQueueCount }})
              </button>
              <button type="button" class="up-btn up-btn-ghost" @click="$emit('export-backup')">
                导出备份 (.json)
              </button>
              <button type="button" class="up-btn up-btn-ghost" @click="triggerImportBackup">
                导入恢复备份
              </button>
              <button type="button" class="up-btn up-btn-ghost" @click="cleanMediaCache">
                清理图片缓存
              </button>
            </div>

            <div style="margin-top:auto;padding:10px 12px;border-radius:6px;background:rgba(30,36,43,0.04);font-size:11.5px;color:var(--up-ink-sub);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px">
              <span>课伴 UniPulse v1.2.0</span>
              <span>本地图片缓存：{{ diag.mediaCount }} 个 ({{ diag.mediaSizeKB }} KB)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { apiRequest, getDefaultServerUrl, pingServer, setServerUrl } from '../services/api.js';
import {
  clearNativeMediaCache,
  getDeviceDiagnostics,
  getNetworkStatus,
  nativeConfirm,
  pickJsonFile
} from '../services/nativeBridge.js';
import { changeLocalPassword, getStorageEngineName } from '../services/storage.js';

const props = defineProps({
  currentUser: { type: Object, required: true },
  courses: { type: Array, default: () => [] },
  likedCount: { type: Number, default: 0 },
  followingCount: { type: Number, default: 0 },
  pendingDdlCount: { type: Number, default: 0 },
  syncQueueCount: { type: Number, default: 0 },
  wsConnected: { type: Boolean, default: false }
});

const emit = defineEmits([
  'close',
  'logout',
  'update-profile',
  'save-course',
  'delete-course',
  'toggle-user-course',
  'update-server-url',
  'flush-sync',
  'export-backup',
  'import-backup',
  'toast'
]);

const serverUrlInput = ref(getDefaultServerUrl());
const storageEngine = getStorageEngineName();
const networkState = ref(getNetworkStatus());
const editingProfile = ref(false);
const editingPwd = ref(false);
const pwdBusy = ref(false);
const showCourseForm = ref(false);
const pingBusy = ref(false);
const pingResult = ref(null);

const avatarColors = ['#1A5CFF', '#25C7C1', '#3B82F6', '#F59E0B', '#EC4899', '#181B20'];
const profileForm = reactive({
  name: props.currentUser.name || '',
  student_no: props.currentUser.student_no || '',
  bio: props.currentUser.bio || '',
  avatar_color: props.currentUser.avatar_color || '#25C7C1'
});

const pwdForm = reactive({ oldPwd: '', newPwd: '', confirmPwd: '' });
const courseForm = reactive({ id: '', name: '', teacher: '', location: '', color: '#1A5CFF' });

const diag = reactive({
  mediaCount: 0,
  mediaSizeKB: 0
});

function toggleProfileEdit() {
  if (!editingProfile.value) {
    profileForm.name = props.currentUser.name || '';
    profileForm.student_no = props.currentUser.student_no || '';
    profileForm.bio = props.currentUser.bio || '';
    profileForm.avatar_color = props.currentUser.avatar_color || '#25C7C1';
  }
  editingProfile.value = !editingProfile.value;
}

function togglePwdEdit() {
  editingPwd.value = !editingPwd.value;
  pwdForm.oldPwd = '';
  pwdForm.newPwd = '';
  pwdForm.confirmPwd = '';
}

function saveProfile() {
  const cleanName = profileForm.name.trim();
  if (!cleanName) {
    emit('toast', '昵称不能为空');
    return;
  }
  emit('update-profile', {
    name: cleanName,
    student_no: profileForm.student_no.trim(),
    bio: profileForm.bio.trim(),
    avatar_color: profileForm.avatar_color,
    avatar_text: cleanName.slice(-1)
  });
  editingProfile.value = false;
}

async function submitChangePassword() {
  if (!pwdForm.oldPwd || pwdForm.newPwd.length < 6) {
    emit('toast', '请输入当前密码，且新密码不少于 6 位');
    return;
  }
  if (pwdForm.newPwd !== pwdForm.confirmPwd) {
    emit('toast', '两次输入的新密码不一致');
    return;
  }
  pwdBusy.value = true;
  try {
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: {
          userId: props.currentUser.id,
          oldPassword: pwdForm.oldPwd,
          newPassword: pwdForm.newPwd
        }
      });
    } catch (err) {
      if (err && (err.status === 400 || err.status === 404)) {
        emit('toast', err.message || '修改密码失败');
        return;
      }
    }
    await changeLocalPassword(props.currentUser.id, pwdForm.oldPwd, pwdForm.newPwd);
    editingPwd.value = false;
    pwdForm.oldPwd = '';
    pwdForm.newPwd = '';
    pwdForm.confirmPwd = '';
    emit('toast', '登录密码已更新');
  } catch (err) {
    emit('toast', err.message || '修改密码失败');
  } finally {
    pwdBusy.value = false;
  }
}

function openNewCourseForm() {
  if (showCourseForm.value && !courseForm.id) {
    showCourseForm.value = false;
    return;
  }
  courseForm.id = '';
  courseForm.name = '';
  courseForm.teacher = '';
  courseForm.location = '';
  courseForm.color = avatarColors[props.courses.length % avatarColors.length];
  showCourseForm.value = true;
}

function startEditCourse(c) {
  courseForm.id = c.id;
  courseForm.name = c.name || '';
  courseForm.teacher = c.teacher || '';
  courseForm.location = c.location || '';
  courseForm.color = c.color || '#1A5CFF';
  showCourseForm.value = true;
}

function cancelCourseForm() {
  showCourseForm.value = false;
  courseForm.id = '';
}

function submitCourse() {
  const cleanName = courseForm.name.trim();
  if (!cleanName) return;
  const id = courseForm.id || `COURSE_${Date.now().toString(36).toUpperCase()}`;
  const existing = courseForm.id ? props.courses.find((c) => c.id === courseForm.id) : null;
  emit('save-course', {
    id,
    code: existing?.code || id,
    name: cleanName,
    teacher: courseForm.teacher.trim(),
    location: courseForm.location.trim(),
    color: courseForm.color
  });
  cancelCourseForm();
}

function hasCourse(code) {
  return Array.isArray(props.currentUser.courses) && props.currentUser.courses.includes(code);
}

function saveUrl() {
  const clean = setServerUrl(serverUrlInput.value);
  emit('update-server-url', clean);
}

async function runPing() {
  pingBusy.value = true;
  try {
    pingResult.value = await pingServer(serverUrlInput.value);
  } finally {
    pingBusy.value = false;
  }
}

async function triggerImportBackup() {
  try {
    const data = await pickJsonFile();
    emit('import-backup', data);
  } catch (err) {
    emit('toast', err.message || '取消恢复备份');
  }
}

async function refreshDiagnostics() {
  try {
    const d = await getDeviceDiagnostics();
    diag.mediaCount = d.mediaCount || 0;
    diag.mediaSizeKB = d.mediaSizeKB || 0;
  } catch {
    // ignore
  }
}

async function cleanMediaCache() {
  const ok = await nativeConfirm('清理图片缓存', '仅清理拍照压缩生成的临时缓存文件（不影响已保存笔记），确认继续？');
  if (!ok) return;
  try {
    const res = await clearNativeMediaCache();
    await refreshDiagnostics();
    emit('toast', `已清理 ${res.deletedCount || 0} 个缓存文件（释放 ${res.freedKB || 0} KB）`);
  } catch (err) {
    emit('toast', `清理失败：${err.message}`);
  }
}

onMounted(async () => {
  networkState.value = getNetworkStatus();
  await refreshDiagnostics();
});
</script>
