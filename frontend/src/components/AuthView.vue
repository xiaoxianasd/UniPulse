<template>
  <div class="auth-viewport">
    <div class="auth-card glass-window">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>UNIPULSE // 课伴 · 账号登录与注册</span>
        </div>
        <button
          type="button"
          class="comment-op-btn"
          style="color:rgba(255,255,255,0.88);font-family:var(--up-mono);font-size:11px"
          @click="showServerConfig = !showServerConfig"
        >
          {{ showServerConfig ? '收起网络设置' : '服务器设置' }}
        </button>
      </div>

      <div class="glass-window-body panel-pad" style="display:flex;flex-direction:column;gap:14px">
        <div>
          <div style="font-size:20px;font-weight:900;color:var(--up-ink);letter-spacing:0.3px">
            课伴 UniPulse
          </div>
          <div style="font-size:12.5px;color:var(--up-ink-sub);margin-top:3px">
            课程日程提醒、板书拍照提取与同课学习组协作空间
          </div>
        </div>

        <div class="up-tabs" style="margin-bottom:0">
          <button
            type="button"
            class="up-tab"
            :class="{ active: mode === 'signin' }"
            @click="switchMode('signin')"
          >
            账号登录
          </button>
          <button
            type="button"
            class="up-tab"
            :class="{ active: mode === 'register' }"
            @click="switchMode('register')"
          >
            新用户注册
          </button>
        </div>

        <div
          v-if="errorMsg"
          style="padding:9px 12px;border-radius:4px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.28);color:#dc2626;font-size:12px;font-weight:600"
        >
          {{ errorMsg }}
        </div>

        <!-- 账号登录 -->
        <form v-if="mode === 'signin'" style="display:grid;gap:12px" @submit.prevent="handleSignin">
          <div>
            <label class="auth-label">学号 / 账号</label>
            <input
              v-model="signinForm.account"
              type="text"
              class="up-input"
              autocomplete="username"
              placeholder="输入你的学号或注册姓名"
            />
          </div>

          <div>
            <label class="auth-label">登录密码</label>
            <div style="display:flex;gap:6px">
              <input
                v-model="signinForm.password"
                :type="showPwd ? 'text' : 'password'"
                class="up-input"
                autocomplete="current-password"
                placeholder="输入登录密码"
              />
              <button
                type="button"
                class="up-btn up-btn-ghost"
                style="flex-shrink:0;padding:0 12px"
                @click="showPwd = !showPwd"
              >
                {{ showPwd ? '隐藏' : '显示' }}
              </button>
            </div>
          </div>

          <button type="submit" class="up-btn up-btn-primary" style="height:40px;font-size:14px" :disabled="busy">
            {{ busy ? '登录中...' : '登录进入课伴' }}
          </button>
        </form>

        <!-- 新用户注册 -->
        <form v-else style="display:grid;gap:11px" @submit.prevent="handleRegister">
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:8px">
            <div>
              <label class="auth-label">学号 / 登录账号 *</label>
              <input
                v-model="regForm.account"
                type="text"
                class="up-input"
                placeholder="至少 3 位字符"
              />
            </div>
            <div>
              <label class="auth-label">姓名 / 昵称 *</label>
              <input
                v-model="regForm.name"
                type="text"
                class="up-input"
                placeholder="例如：张同学"
              />
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:8px">
            <div>
              <label class="auth-label">设置密码（至少 6 位）*</label>
              <input
                v-model="regForm.password"
                :type="showPwd ? 'text' : 'password'"
                class="up-input"
                placeholder="不少于 6 位字符"
              />
            </div>
            <div>
              <label class="auth-label">确认密码 *</label>
              <input
                v-model="regForm.confirmPassword"
                :type="showPwd ? 'text' : 'password'"
                class="up-input"
                placeholder="再次输入密码"
              />
            </div>
          </div>

          <div>
            <label class="auth-label">专业年级 / 个人签名</label>
            <input
              v-model="regForm.bio"
              type="text"
              class="up-input"
              placeholder="例如：软件工程 2024级"
            />
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div style="display:flex;align-items:center;gap:7px">
              <span style="font-size:12px;color:var(--up-ink-sub)">头像颜色：</span>
              <button
                v-for="clr in avatarColors"
                :key="clr"
                type="button"
                class="profile-color-dot"
                :class="{ active: regForm.avatarColor === clr }"
                :style="{ background: clr }"
                @click="regForm.avatarColor = clr"
              ></button>
            </div>
            <button type="button" class="comment-op-btn" @click="showPwd = !showPwd">
              {{ showPwd ? '隐藏密码' : '显示密码' }}
            </button>
          </div>

          <!-- 注册时自由添加本学期课程 -->
          <div class="up-card" style="padding:10px 12px;display:grid;gap:8px">
            <div style="font-size:12px;font-weight:700;color:var(--up-ink)">
              添加本学期课程（选填，登录后也可在「我的」或日程随时增删）
            </div>
            <div style="display:flex;gap:6px">
              <input
                v-model="newCourseName"
                type="text"
                class="up-input"
                placeholder="输入课程名称（如：高等数学、数据库）"
                @keydown.enter.prevent="addInitialCourse"
              />
              <button type="button" class="up-btn up-btn-ghost" style="flex-shrink:0" @click="addInitialCourse">
                + 添加
              </button>
            </div>
            <div v-if="initialCourses.length > 0" style="display:flex;flex-wrap:wrap;gap:6px">
              <span
                v-for="(c, idx) in initialCourses"
                :key="c.id"
                style="display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:3px;background:rgba(26,92,255,0.08);border:1px solid rgba(26,92,255,0.22);font-size:12px;font-weight:600"
              >
                <span>{{ c.name }}</span>
                <button type="button" class="comment-op-btn" style="color:#ef4444;padding:0 2px" @click="initialCourses.splice(idx, 1)">×</button>
              </span>
            </div>
          </div>

          <button type="submit" class="up-btn up-btn-primary" style="height:40px;font-size:14px" :disabled="busy">
            {{ busy ? '正在创建账号...' : '注册并进入课伴' }}
          </button>
        </form>

        <!-- 可折叠云端服务设置 -->
        <div v-if="showServerConfig" class="up-card" style="padding:10px 12px;display:grid;gap:8px">
          <div style="font-size:12px;font-weight:700;color:var(--up-ink-sub)">云端服务地址（离线单机可不填）</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <input v-model="serverUrlInput" type="text" class="up-input" style="flex:1;min-width:150px" placeholder="http://localhost:3001" />
            <button type="button" class="up-btn up-btn-ghost" :disabled="pingBusy" @click="checkServer">
              {{ pingBusy ? '检测中...' : '检测连接' }}
            </button>
            <button type="button" class="up-btn up-btn-dark" @click="applyServerUrl">保存</button>
          </div>
          <div v-if="pingStatus" style="font-family:var(--up-mono);font-size:11px" :style="{ color: pingStatus.ok ? '#15803d' : '#d9383a' }">
            {{ pingStatus.ok ? `✓ 连接正常 · 延迟 ${pingStatus.latencyMs}ms` : `× 无法连接（${pingStatus.error}），当前将使用本机离线账号` }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { apiRequest, apiWithOfflineQueue, getDefaultServerUrl, pingServer, setServerUrl } from '../services/api.js';
import {
  hashPasswordLocal,
  registerLocalAccount,
  saveCourse,
  setActiveStorageUser,
  upsertLocalAccount,
  verifyLocalSignin
} from '../services/storage.js';

const emit = defineEmits(['authenticated', 'toast']);

const mode = ref('signin');
const showPwd = ref(false);
const busy = ref(false);
const errorMsg = ref('');
const showServerConfig = ref(false);
const pingBusy = ref(false);
const pingStatus = ref(null);
const serverUrlInput = ref(getDefaultServerUrl());

const avatarColors = ['#1A5CFF', '#25C7C1', '#3B82F6', '#F59E0B', '#EC4899', '#181B20'];
const signinForm = reactive({ account: '', password: '' });
const regForm = reactive({
  account: '',
  name: '',
  password: '',
  confirmPassword: '',
  bio: '',
  avatarColor: '#1A5CFF'
});

const newCourseName = ref('');
const initialCourses = ref([]);

function switchMode(next) {
  mode.value = next;
  errorMsg.value = '';
}

function addInitialCourse() {
  const name = newCourseName.value.trim();
  if (!name) return;
  if (initialCourses.value.some((c) => c.name === name)) {
    emit('toast', '该课程已在列表中');
    return;
  }
  const cid = `COURSE_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const color = avatarColors[initialCourses.value.length % avatarColors.length];
  initialCourses.value.push({ id: cid, code: cid, name, teacher: '', color, location: '' });
  newCourseName.value = '';
}

async function checkServer() {
  pingBusy.value = true;
  try {
    pingStatus.value = await pingServer(serverUrlInput.value);
  } finally {
    pingBusy.value = false;
  }
}

function applyServerUrl() {
  const clean = setServerUrl(serverUrlInput.value);
  emit('toast', `已保存服务器地址：${clean}`);
}

async function handleSignin() {
  errorMsg.value = '';
  const account = signinForm.account.trim();
  const password = signinForm.password;
  if (!account || !password) {
    errorMsg.value = '请输入学号/账号和密码';
    return;
  }

  busy.value = true;
  try {
    let user = null;
    try {
      const res = await apiRequest('/api/auth/signin', {
        method: 'POST',
        body: { account, password }
      });
      user = res.user;
      if (user) {
        await upsertLocalAccount({ ...user, password_hash: hashPasswordLocal(password) });
      }
    } catch (err) {
      if (err && (err.status === 400 || err.status === 401)) {
        errorMsg.value = err.message || '账号或密码错误';
        return;
      }
      // 网络不可达或服务端未启动时回退至本地 SQLite 账号验证
      user = await verifyLocalSignin(account, password);
    }

    if (!user) {
      errorMsg.value = '登录失败，请重试';
      return;
    }
    setActiveStorageUser(user.id);
    emit('authenticated', user);
  } catch (err) {
    errorMsg.value = err.message || '登录失败';
  } finally {
    busy.value = false;
  }
}

async function handleRegister() {
  errorMsg.value = '';
  const account = regForm.account.trim();
  const name = regForm.name.trim();
  const password = regForm.password;
  if (account.length < 3) {
    errorMsg.value = '学号或登录账号至少需要 3 个字符';
    return;
  }
  if (!name) {
    errorMsg.value = '请填写姓名或昵称';
    return;
  }
  if (password.length < 6) {
    errorMsg.value = '密码长度至少需要 6 位';
    return;
  }
  if (password !== regForm.confirmPassword) {
    errorMsg.value = '两次输入的密码不一致';
    return;
  }

  // 若输入框里还留着未点添加的课程名称，自动顺手收进列表
  if (newCourseName.value.trim()) {
    addInitialCourse();
  }

  const courseIds = initialCourses.value.map((c) => c.id);
  const pwdHash = hashPasswordLocal(password);
  busy.value = true;

  try {
    let user = null;
    try {
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          account,
          password,
          name,
          bio: regForm.bio.trim(),
          avatarColor: regForm.avatarColor,
          courses: courseIds
        }
      });
      user = res.user;
      if (user) {
        await upsertLocalAccount({ ...user, password_hash: pwdHash });
      }
    } catch (err) {
      if (err && (err.status === 400 || err.status === 409)) {
        errorMsg.value = err.message || '注册失败';
        return;
      }
      // 纯离线注册：写入本地 SQLite 并加入云端待同步队列
      const localReg = await registerLocalAccount({
        account,
        password,
        name,
        bio: regForm.bio.trim(),
        avatarColor: regForm.avatarColor,
        courses: courseIds
      });
      user = localReg.user;
      await apiWithOfflineQueue('register_sync', '/api/auth/login', 'POST', {
        id: user.id,
        name: user.name,
        studentNo: user.student_no,
        passwordHash: localReg.passwordHash,
        avatarColor: user.avatar_color,
        avatarText: user.avatar_text,
        bio: user.bio,
        courses: user.courses
      });
    }

    if (!user) {
      errorMsg.value = '注册失败，请重试';
      return;
    }

    setActiveStorageUser(user.id);
    for (const c of initialCourses.value) {
      await saveCourse({ ...c, user_id: user.id });
    }
    emit('authenticated', user);
  } catch (err) {
    errorMsg.value = err.message || '注册失败';
  } finally {
    busy.value = false;
  }
}
</script>
