<template>
  <div class="glass-backdrop" @click.self="$emit('close')">
    <div class="glass-window">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>PROFILE // 我的 · 账号课程、离线同步与原生诊断</span>
        </div>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>

      <div class="glass-window-body panel-pad">
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(250px, 1fr));gap:14px">
          <!-- 个人卡片 & 自定义资料编辑 + 演示身份切换 -->
          <div class="up-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div style="display:flex;align-items:center;gap:12px;min-width:0">
                <span class="avatar-dot lg" style="width:44px;height:44px;font-size:18px" :style="{ background: currentUser.avatar_color || '#25C7C1' }">
                  {{ currentUser.avatar_text }}
                </span>
                <div style="min-width:0">
                  <div style="font-size:16px;font-weight:800">{{ currentUser.name }}</div>
                  <div style="font-family:var(--up-mono);font-size:11.5px;color:var(--up-ink-mute);word-break:break-word">
                    学号：{{ currentUser.student_no || '20241060210' }} · {{ currentUser.bio }}
                  </div>
                </div>
              </div>
              <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px;flex-shrink:0" @click="toggleProfileEdit">
                {{ editingProfile ? '收起' : '编辑资料' }}
              </button>
            </div>

            <!-- 个人真实资料编辑区 -->
            <div v-if="editingProfile" style="padding:10px;border-radius:2px;background:rgba(24,27,32,0.04);border:1px solid rgba(24,27,32,0.08);display:grid;gap:8px">
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(120px, 1fr));gap:8px">
                <input v-model="profileForm.name" type="text" class="up-input" placeholder="你的姓名/昵称" />
                <input v-model="profileForm.student_no" type="text" class="up-input" placeholder="学号" />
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

            <div>
              <div style="font-size:12px;font-weight:700;margin-bottom:6px">快速切换演示身份（方便双端同课提醒演示）</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button
                  v-for="preset in presetUsers"
                  :key="preset.id"
                  type="button"
                  class="up-btn"
                  :class="currentUser.id === preset.id ? 'up-btn-dark' : 'up-btn-ghost'"
                  style="padding:5px 10px;font-size:11.5px"
                  @click="$emit('switch-user', preset)"
                >
                  {{ preset.name }}
                </button>
              </div>
            </div>

            <!-- 本学期选修课程配置（驱动学习组同课匹配） -->
            <div>
              <div style="font-size:12px;font-weight:700;margin-bottom:6px">本学期已选课程（用于同课 DDL 自动提醒匹配）</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button
                  v-for="c in courses"
                  :key="c.id"
                  type="button"
                  class="up-btn"
                  :class="hasCourse(c.code || c.id) ? 'up-btn-primary' : 'up-btn-ghost'"
                  style="padding:5px 10px;font-size:11.5px"
                  @click="$emit('toggle-user-course', c.code || c.id)"
                >
                  {{ hasCourse(c.code || c.id) ? '✓ ' : '' }}{{ c.name }}
                </button>
              </div>
            </div>
          </div>

          <!-- 网络状态、后端地址、离线同步队列、原生插件诊断 -->
          <div class="up-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:13.5px;font-weight:800">离线优先存储与后端联调</span>
              <span style="padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700" :style="{ background: wsConnected ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.14)', color: wsConnected ? '#047857' : '#dc2626' }">
                {{ wsConnected ? '● 实时连接中' : '○ 离线单机模式' }}
              </span>
            </div>

            <div style="font-size:12px;color:var(--up-ink-sub)">
              <div>端侧数据库引擎：<strong>{{ storageEngine }}</strong></div>
              <div>网络类型：<strong>{{ networkState.online ? '在线' : '离线' }} ({{ networkState.type }})</strong></div>
              <div>离线待同步队列：<strong>{{ syncQueueCount }} 条</strong></div>
            </div>

            <div>
              <label style="display:block;font-size:11.5px;color:var(--up-ink-sub);margin-bottom:4px">
                后端服务地址（模拟器默认 <code>http://10.0.2.2:3001</code>，真机填电脑局域网 IP）
              </label>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <input v-model="serverUrlInput" type="text" class="up-input" style="flex:1;min-width:150px" placeholder="http://10.0.2.2:3001" />
                <button type="button" class="up-btn up-btn-ghost" :disabled="pingBusy" @click="runPing">
                  {{ pingBusy ? '检测中...' : '测速' }}
                </button>
                <button type="button" class="up-btn up-btn-dark" style="flex-shrink:0" @click="saveUrl">应用重连</button>
              </div>
              <div v-if="pingResult" style="margin-top:6px;font-family:var(--up-mono);font-size:11px;line-height:1.5" :style="{ color: pingResult.ok ? '#15803d' : '#d9383a' }">
                <div v-if="pingResult.ok">
                  ✓ 连通正常 · 延迟 {{ pingResult.latencyMs }}ms · 在线客户端 {{ pingResult.wsClients }}
                </div>
                <div v-else>
                  × 无法连接（{{ pingResult.error }}）
                </div>
                <div v-if="pingResult.localIps?.length" style="color:var(--up-ink-sub)">
                  电脑局域网地址（供手机扫码/手填）：{{ pingResult.localIps.map(ip => `http://${ip}:3001`).join(' , ') }}
                </div>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="up-btn up-btn-primary" @click="$emit('flush-sync')">
                立即同步队列 ({{ syncQueueCount }})
              </button>
              <button type="button" class="up-btn up-btn-ghost" @click="testNativeNotice">
                测试原生通知
              </button>
              <button type="button" class="up-btn up-btn-ghost" @click="$emit('export-backup')">
                导出备份 (.json)
              </button>
              <button type="button" class="up-btn up-btn-ghost" @click="triggerImportBackup">
                导入恢复备份
              </button>
            </div>

            <div style="padding:10px 12px;border-radius:9px;background:rgba(30,36,43,0.045);font-family:var(--up-mono);font-size:11px;line-height:1.65;color:#334155">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <strong>[自定义插件诊断] UniPulseNative v{{ diag.pluginVersion }}</strong>
                <button type="button" class="comment-op-btn" style="color:var(--up-blue)" @click="cleanMediaCache">
                  清理图片缓存
                </button>
              </div>
              <div>设备：{{ diag.deviceModel }} | {{ diag.androidVersion }}</div>
              <div>OCR引擎：{{ diag.ocrEngine }}</div>
              <div>私有媒体缓存：{{ diag.mediaCount }} 个 ({{ diag.mediaSizeKB }} KB) · 可用空间 {{ diag.availableStorageMB }} MB</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { getDefaultServerUrl, pingServer, setServerUrl } from '../services/api.js';
import {
  clearNativeMediaCache,
  getDeviceDiagnostics,
  getNetworkStatus,
  nativeConfirm,
  pickJsonFile,
  sendNativeNotification
} from '../services/nativeBridge.js';
import { getStorageEngineName } from '../services/storage.js';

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
  'switch-user',
  'update-profile',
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
const pingBusy = ref(false);
const pingResult = ref(null);

const avatarColors = ['#1A5CFF', '#25C7C1', '#3B82F6', '#F59E0B', '#EC4899', '#181B20'];
const profileForm = reactive({
  name: props.currentUser.name || '',
  student_no: props.currentUser.student_no || '',
  bio: props.currentUser.bio || '',
  avatar_color: props.currentUser.avatar_color || '#25C7C1'
});

const diag = reactive({
  deviceModel: '检测中...',
  androidVersion: '',
  ocrEngine: '检测中...',
  mediaCount: 0,
  mediaSizeKB: 0,
  availableStorageMB: '--',
  pluginVersion: '1.1.0'
});

const presetUsers = [
  { id: 'u_wangkai', name: '王凯', student_no: '20241060210', avatar_text: '凯', avatar_color: '#25C7C1', bio: '计科24级 · 正在赶移动开发期末', courses: ['MOBILE_DEV', 'OS_SYS', 'NET_COMP', 'DATA_STRUCT'] },
  { id: 'u_linxi', name: '林汐', student_no: '20241060218', avatar_text: '汐', avatar_color: '#3B82F6', bio: '熬夜画思维导图选手 / 图书馆常驻', courses: ['MOBILE_DEV', 'OS_SYS', 'NET_COMP'] },
  { id: 'u_chenmo', name: '陈默', student_no: '20241060205', avatar_text: '默', avatar_color: '#F59E0B', bio: '食堂测评员 & 后端踩坑实录', courses: ['OS_SYS', 'NET_COMP', 'DATA_STRUCT'] }
];

function toggleProfileEdit() {
  if (!editingProfile.value) {
    profileForm.name = props.currentUser.name || '';
    profileForm.student_no = props.currentUser.student_no || '';
    profileForm.bio = props.currentUser.bio || '';
    profileForm.avatar_color = props.currentUser.avatar_color || '#25C7C1';
  }
  editingProfile.value = !editingProfile.value;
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

async function testNativeNotice() {
  await sendNativeNotification('课伴 UniPulse 原生提醒测试', 'Android 原生状态栏通知渠道与短震动通道运行正常！', 'urgent');
  emit('toast', '已触发原生通知测试');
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
    Object.assign(diag, d);
  } catch {
    // ignore
  }
}

async function cleanMediaCache() {
  const ok = await nativeConfirm('清理媒体缓存', '仅清理原生插件压缩生成的临时缓存文件（不影响已保存到笔记的图文），确认继续？');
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
