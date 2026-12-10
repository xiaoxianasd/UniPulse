<template>
  <div class="glass-backdrop" @click.self="$emit('close')">
    <div class="glass-window">
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>STUDY GROUP // 学习组 · 聊天室、同课 DDL 与大纲共享</span>
        </div>
        <button type="button" class="cyan-close-btn" @click="$emit('close')">×</button>
      </div>

      <div class="glass-window-body panel-pad" :class="{ 'chat-body-mode': subTab === 'chat' }">
        <!-- 群组选择 + 创建 / 邀请码加入 -->
        <div class="up-card" style="margin-bottom:10px;flex-shrink:0" :style="subTab === 'chat' ? 'padding:10px 12px' : ''">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <button
                v-for="g in groups"
                :key="g.code"
                type="button"
                class="up-btn"
                :class="activeCode === g.code ? 'up-btn-dark' : 'up-btn-ghost'"
                style="padding:5px 10px;font-size:11.5px"
                @click="selectGroup(g.code)"
              >
                <span>{{ g.name }}</span>
                <span style="font-family:var(--up-mono);font-size:10px;opacity:0.75">#{{ g.code }}</span>
              </button>
            </div>

            <div style="display:flex;gap:6px">
              <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="modeBox = modeBox === 'join' ? '' : 'join'">邀请码加入</button>
              <button type="button" class="up-btn up-btn-primary" style="padding:5px 10px;font-size:11.5px" @click="modeBox = modeBox === 'create' ? '' : 'create'">＋ 创建小组</button>
            </div>
          </div>

          <div v-if="modeBox === 'join'" style="margin-top:9px;display:flex;gap:8px">
            <input v-model="joinCode" type="text" class="up-input" placeholder="输入 6 位小组邀请码（如 CS2026 或 NET404）" />
            <button type="button" class="up-btn up-btn-primary" @click="handleJoinGroup">加入</button>
          </div>

          <div v-if="modeBox === 'create'" style="margin-top:9px;display:grid;gap:8px">
            <input v-model="newGroup.name" type="text" class="up-input" placeholder="小组名称（如：计科考研冲刺组）" />
            <div style="display:flex;gap:8px">
              <input v-model="newGroup.description" type="text" class="up-input" placeholder="小组简介" />
              <button type="button" class="up-btn up-btn-primary" @click="handleCreateGroup">确认创建</button>
            </div>
          </div>

          <!-- 聊天室模式保留紧凑成员数与复制邀请码；其它子区完整展示成员头像与操作 -->
          <div v-if="currentGroup && subTab === 'chat'" style="margin-top:7px;padding-top:7px;border-top:1px dashed rgba(30,36,43,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--up-ink-sub)">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              成员 {{ currentGroup.members?.length || 0 }} 人：{{ (currentGroup.members || []).map(m => m.user_name).join(' · ') }}
            </span>
            <div style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0">
              <button type="button" class="comment-op-btn" style="font-family:var(--up-mono);color:var(--up-cyan-dark)" @click="copyInviteCode">
                复制 #{{ currentGroup.code }}
              </button>
              <button v-if="groups.length > 1" type="button" class="comment-op-btn" style="color:#ef4444" @click="handleLeaveGroup">
                退出
              </button>
            </div>
          </div>

          <div v-else-if="currentGroup" style="margin-top:10px;padding-top:10px;border-top:1px dashed rgba(30,36,43,0.1);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="font-size:11.5px;color:var(--up-ink-sub)">群成员 ({{ currentGroup.members?.length || 0 }}):</span>
              <span
                v-for="m in currentGroup.members || []"
                :key="m.user_id"
                style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 3px;border-radius:99px;background:rgba(30,36,43,0.06);font-size:11.5px"
              >
                <span class="avatar-dot" style="width:18px;height:18px;font-size:9px" :style="{ background: m.avatar_color || '#25C7C1' }">{{ m.avatar_text }}</span>
                <span>{{ m.user_name }}</span>
              </span>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <button type="button" class="comment-op-btn" style="font-family:var(--up-mono);color:var(--up-cyan-dark)" @click="copyInviteCode">
                复制邀请码: {{ currentGroup.code }}
              </button>
              <button v-if="groups.length > 1" type="button" class="comment-op-btn" style="color:#ef4444" @click="handleLeaveGroup">
                退出小组
              </button>
            </div>
          </div>
        </div>

        <!-- 子导航：聊天室 vs 同课 DDL 联动 vs 复习大纲 -->
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;flex-shrink:0">
          <div class="up-tabs" style="margin-bottom:0">
            <button type="button" class="up-tab" :class="{ active: subTab === 'chat' }" @click="switchSubTab('chat')">
              聊天室 ({{ messages.length }})
            </button>
            <button type="button" class="up-tab" :class="{ active: subTab === 'ddls' }" @click="switchSubTab('ddls')">
              同课 DDL ({{ sharedDdls.length }})
            </button>
            <button type="button" class="up-tab" :class="{ active: subTab === 'outlines' }" @click="switchSubTab('outlines')">
              复习大纲 ({{ outlines.length }})
            </button>
          </div>

          <span v-if="subTab === 'chat'" class="chat-ws-badge" :class="{ online: wsConnected }">
            {{ wsConnected ? 'WS // 实时在线' : 'LOCAL // 离线缓存' }}
          </span>
          <button v-else type="button" class="up-btn up-btn-dark" style="padding:6px 11px;font-size:11.5px" @click="showComposer = !showComposer">
            {{ showComposer ? '收起' : (subTab === 'ddls' ? '+ 发布同课 DDL' : '+ 分享复习大纲') }}
          </button>
        </div>

        <!-- 子区 0：学习组实时聊天室 -->
        <div v-if="subTab === 'chat'" class="group-chat-box">
          <div class="chat-room-bar">
            <span class="chat-room-title">
              #{{ activeCode }} · {{ currentGroup?.name || '学习组聊天室' }}
            </span>
            <select v-model="chatFilterCourse" class="chat-mini-select">
              <option value="">全部话题</option>
              <option v-for="c in courses" :key="c.id" :value="c.code || c.id">{{ c.name }}</option>
            </select>
          </div>

          <div ref="chatListRef" class="chat-msg-list">
            <div v-if="filteredMessages.length === 0" style="margin:auto;text-align:center;color:var(--up-ink-mute);font-size:12.5px;padding:24px 12px">
              暂无该课程的群聊消息，在下方输入框发一条问题开启讨论吧。
            </div>

            <div
              v-for="msg in filteredMessages"
              :key="msg.id"
              class="chat-msg-row"
              :class="{ 'is-mine': msg.sender_id === currentUser.id }"
            >
              <span class="avatar-dot" :style="{ background: msg.avatar_color || '#1A5CFF' }">
                {{ msg.avatar_text || '友' }}
              </span>

              <div class="chat-msg-main">
                <div class="chat-msg-meta">
                  <span class="chat-sender">{{ msg.sender_name }}</span>
                  <span v-if="msg.course_name" class="chat-course-chip">{{ msg.course_name }}</span>
                  <span class="chat-time">{{ formatRelativeTime(msg.created_at) }}</span>
                  <button type="button" class="chat-reply-trigger" @click="setReply(msg)">回复</button>
                  <button
                    v-if="msg.sender_id === currentUser.id"
                    type="button"
                    class="chat-reply-trigger"
                    style="color:#ef4444"
                    @click="recallMessage(msg)"
                  >
                    撤回
                  </button>
                </div>

                <div class="chat-bubble">
                  <div v-if="msg.reply_to_name" class="chat-quote-box">
                    @{{ msg.reply_to_name }}：{{ msg.reply_preview }}
                  </div>

                  <div
                    v-if="(msg.msg_type === 'ddl_card' || msg.msg_type === 'outline_card') && msg.ref_title"
                    class="chat-ref-card"
                    @click="subTab = msg.msg_type === 'ddl_card' ? 'ddls' : 'outlines'"
                  >
                    <span class="chat-ref-tag">{{ msg.msg_type === 'ddl_card' ? 'DDL 协同' : '大纲共享' }}</span>
                    <span class="chat-ref-title">{{ msg.ref_title }}</span>
                    <span class="chat-ref-jump">跳转查看 →</span>
                  </div>

                  <img
                    v-if="msg.image_data"
                    :src="msg.image_data"
                    class="chat-img-thumb"
                    @click="$emit('preview-image', { src: msg.image_data, title: `${msg.sender_name} 分享的图片` })"
                  />

                  <div v-if="msg.content && !(msg.image_data && msg.content === '[图片]')" class="chat-text">
                    {{ msg.content }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-if="replyTarget" class="chat-reply-banner">
            <span class="chat-reply-text">回复 @{{ replyTarget.sender_name }}：{{ replyTarget.content }}</span>
            <button type="button" class="chat-reply-cancel" @click="replyTarget = null">取消</button>
          </div>

          <div class="chat-input-bar">
            <select v-model="chatCourseCode" class="up-select chat-course-select" title="关联课程标签">
              <option value="">不限课程</option>
              <option v-for="c in courses" :key="c.id" :value="c.code || c.id">{{ c.name }}</option>
            </select>
            <button
              type="button"
              class="up-btn up-btn-ghost chat-img-btn"
              :disabled="sendingMsg"
              title="发送图片到群聊"
              @click="sendChatImage"
            >
              图片
            </button>
            <input
              v-model="chatInput"
              type="text"
              class="up-input chat-text-input"
              placeholder="输入问题或进度，实时交流..."
              @keydown.enter.prevent="sendChatMessage()"
            />
            <button
              type="button"
              class="up-btn up-btn-primary chat-send-btn"
              :disabled="sendingMsg || !chatInput.trim()"
              @click="sendChatMessage()"
            >
              发送
            </button>
          </div>
        </div>

        <!-- 发布同课 DDL 或 复习大纲表单 -->
        <div v-if="subTab !== 'chat' && showComposer" class="up-card" style="margin-bottom:14px">
          <div v-if="subTab === 'ddls'" style="display:grid;gap:9px">
            <div style="font-weight:700;font-size:13px">发布公共同课 DDL（同课组员将收到实时提醒）</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:8px">
              <select v-model="ddlForm.courseCode" class="up-select">
                <option v-for="c in courses" :key="c.id" :value="c.code || c.id">{{ c.name }}</option>
                <option value="__CUSTOM__">+ 手动输入其它课程...</option>
              </select>
              <input v-model="ddlForm.dueStr" type="datetime-local" class="up-input" />
            </div>
            <input v-if="ddlForm.courseCode === '__CUSTOM__'" v-model="ddlForm.customCourseName" type="text" class="up-input" placeholder="输入课程名称（如：高等数学、线性代数）" />
            <input v-model="ddlForm.title" type="text" class="up-input" placeholder="DDL 标题（如：第三次实验报告提交）" />
            <input v-model="ddlForm.note" type="text" class="up-input" placeholder="提交要求与注意事项" />
            <div style="display:flex;justify-content:flex-end">
              <button type="button" class="up-btn up-btn-primary" @click="submitSharedDdl">发布并广播提醒同课同学</button>
            </div>
          </div>

          <div v-else style="display:grid;gap:9px">
            <div style="font-weight:700;font-size:13px">分享复习大纲 / 重点知识点（支持 Markdown）</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:8px">
              <select v-model="outlineForm.courseCode" class="up-select">
                <option v-for="c in courses" :key="c.id" :value="c.code || c.id">{{ c.name }}</option>
                <option value="__CUSTOM__">+ 手动输入其它课程...</option>
              </select>
              <input v-model="outlineForm.title" type="text" class="up-input" placeholder="大纲标题" />
            </div>
            <input v-if="outlineForm.courseCode === '__CUSTOM__'" v-model="outlineForm.customCourseName" type="text" class="up-input" placeholder="输入课程名称（如：大学物理、概率论）" />
            <input v-model="outlineForm.summary" type="text" class="up-input" placeholder="一句话摘要（选填）" />
            <textarea v-model="outlineForm.contentMd" rows="5" class="up-textarea" placeholder="支持 # 标题、**加粗**、列表与代码片段..."></textarea>
            <div style="display:flex;justify-content:flex-end">
              <button type="button" class="up-btn up-btn-primary" @click="submitOutline">发布到共享学习区</button>
            </div>
          </div>
        </div>

        <!-- 子区 1：同课 DDL 联动列表 -->
        <div v-if="subTab === 'ddls'" style="display:flex;flex-direction:column;gap:10px">
          <div v-for="d in sharedDdls" :key="d.id" class="up-card" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                <span style="padding:2px 8px;border-radius:99px;background:var(--up-ink);color:var(--up-cyan);font-size:11px;font-weight:700">
                  {{ d.course_name }}
                </span>
                <span v-if="isMyCourse(d.course_code)" style="padding:2px 7px;border-radius:99px;background:rgba(16,185,129,0.14);color:#047857;font-size:10.5px;font-weight:700">
                  我的同课
                </span>
                <span style="font-family:var(--up-mono);font-size:11px;color:var(--up-ink-mute)">
                  发起人: {{ d.author_name }} · {{ formatCountdownParts(d.due_at, nowTs).short }}
                </span>
              </div>

              <span style="font-family:var(--up-mono);font-size:11.5px;font-weight:700;color:var(--up-cyan-dark)">
                组内进度 {{ d.completedCount }}/{{ d.targetTotal }}
              </span>
            </div>

            <div style="font-size:14.5px;font-weight:800;color:var(--up-ink)">{{ d.title }}</div>
            <div v-if="d.note" style="font-size:12px;color:var(--up-ink-sub)">{{ d.note }}</div>

            <!-- 组内进度条 -->
            <div style="height:6px;border-radius:99px;background:rgba(30,36,43,0.08);overflow:hidden">
              <div
                style="height:100%;background:linear-gradient(90deg,var(--up-cyan),#10b981);transition:width 0.3s ease"
                :style="{ width: Math.min(100, Math.round((d.completedCount / Math.max(1, d.targetTotal)) * 100)) + '%' }"
              ></div>
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
              <div style="font-size:11.5px;color:var(--up-ink-mute)">
                同课成员：{{ (d.sameCourseMembers || []).join('、') || '全组' }}
              </div>
              <div style="display:flex;gap:7px;flex-wrap:wrap">
                <button v-if="d.author_id === currentUser.id" type="button" class="comment-op-btn" style="color:#ef4444" @click="deleteSharedDdl(d)">
                  删除
                </button>
                <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="shareDdlToChat(d)">
                  发到群聊
                </button>
                <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="syncToMySchedule(d)">
                  同步到日程
                </button>
                <button
                  type="button"
                  class="up-btn"
                  :class="d.completedByMe ? 'up-btn-dark' : 'up-btn-ghost'"
                  style="padding:5px 10px;font-size:11.5px"
                  @click="toggleSharedDdl(d)"
                >
                  {{ d.completedByMe ? '已完成' : '标记完成' }}
                </button>
                <button type="button" class="up-btn up-btn-primary" style="padding:5px 11px;font-size:11.5px" @click="remindClassmates(d)">
                  提醒同课同学
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 子区 2：复习大纲与知识点分享 -->
        <div v-else-if="subTab === 'outlines'">
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
            <button
              type="button"
              class="up-btn"
              :class="outlineCourseFilter === '' ? 'up-btn-dark' : 'up-btn-ghost'"
              style="padding:5px 11px;font-size:11.5px"
              @click="outlineCourseFilter = ''"
            >
              全部课程
            </button>
            <button
              v-for="c in courses"
              :key="c.id"
              type="button"
              class="up-btn"
              :class="outlineCourseFilter === (c.code || c.id) ? 'up-btn-dark' : 'up-btn-ghost'"
              style="padding:5px 11px;font-size:11.5px"
              @click="outlineCourseFilter = c.code || c.id"
            >
              {{ c.name }}
            </button>
          </div>

          <div style="display:flex;flex-direction:column;gap:12px">
            <div v-for="o in filteredOutlines" :key="o.id" class="up-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:6px">
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="padding:2px 8px;border-radius:99px;background:var(--up-cyan-soft);color:var(--up-cyan-dark);font-size:11px;font-weight:700">
                    {{ o.course_name }}
                  </span>
                  <span style="font-size:12px;font-weight:600;color:var(--up-ink-sub)">by {{ o.author_name }}</span>
                </div>
                <div style="display:flex;align-items:center;gap:10px">
                  <span style="font-family:var(--up-mono);font-size:11px;color:var(--up-ink-mute)">{{ formatRelativeTime(o.created_at) }}</span>
                  <button v-if="o.author_id === currentUser.id" type="button" class="comment-op-btn" style="color:#ef4444" @click="deleteOutline(o)">
                    删除
                  </button>
                </div>
              </div>

              <h3 style="margin:0 0 4px;font-size:15px;color:var(--up-ink)">{{ o.title }}</h3>
              <div v-if="o.summary" style="font-size:12px;color:var(--up-ink-sub);margin-bottom:8px">{{ o.summary }}</div>

              <img
                v-if="o.image_data"
                :src="o.image_data"
                style="width:100%;max-height:190px;object-fit:cover;border-radius:8px;margin-bottom:8px;cursor:zoom-in"
                @click="$emit('preview-image', { src: o.image_data, title: o.title })"
              />

              <div class="md-prose" style="padding:10px 12px;border-radius:9px;background:rgba(30,36,43,0.035)" v-html="renderMd(o.content_md)"></div>

              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:10px">
                <button type="button" class="ricc-like-btn" @click="likeOutline(o)">
                  <span class="ricc-like-circle" style="width:24px;height:24px">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.7 5.2 6.3 4.5c2.2-.4 4.3.6 5.7 2.3 1.4-1.7 3.5-2.7 5.7-2.3 3.6.7 5.2 4.6 3.5 7.8C19 16.4 12 21 12 21z" />
                    </svg>
                  </span>
                  <span>有用 ({{ o.likes || 0 }})</span>
                </button>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="shareOutlineToChat(o)">
                    发到群聊
                  </button>
                  <button type="button" class="up-btn up-btn-ghost" style="padding:5px 10px;font-size:11.5px" @click="collectToCourseware(o)">
                    收藏到课件库
                  </button>
                  <button type="button" class="up-btn up-btn-primary" style="padding:5px 10px;font-size:11.5px" @click="exportOutline(o)">
                    导出大纲 (.md)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { marked } from 'marked';
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue';
import { apiRequest, apiWithOfflineQueue } from '../services/api.js';
import { capturePhoto, copyToClipboard, exportTextFile, nativeConfirm, processImageWithWatermark } from '../services/nativeBridge.js';
import { getGroupCache, setGroupCache } from '../services/storage.js';
import { formatCountdownParts, formatRelativeTime } from '../utils/time.js';

const props = defineProps({
  currentUser: { type: Object, required: true },
  courses: { type: Array, default: () => [] },
  wsConnected: { type: Boolean, default: false },
  initialSubTab: { type: String, default: 'chat' }
});

const emit = defineEmits(['close', 'sync-ddl-local', 'collect-outline-note', 'queue-updated', 'preview-image', 'toast']);

const groups = ref([]);
const activeCode = ref(localStorage.getItem('unipulse_active_group') || 'CS2026');
const sharedDdls = ref([]);
const outlines = ref([]);
const messages = ref([]);
const subTab = ref(props.initialSubTab || 'chat');
const modeBox = ref('');
const showComposer = ref(false);
const joinCode = ref('');
const outlineCourseFilter = ref('');
const nowTs = ref(Date.now());
let countdownTimer = null;
let reloadTimer = null;

function reloadDebounced() {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    loadAll();
  }, 350);
}

const chatInput = ref('');
const chatCourseCode = ref('');
const chatFilterCourse = ref('');
const replyTarget = ref(null);
const sendingMsg = ref(false);
const chatListRef = ref(null);

const newGroup = reactive({ name: '', description: '' });

function defaultLocalDatetime(offsetHours) {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ddlForm = reactive({
  courseCode: props.courses[0]?.code || '__CUSTOM__',
  customCourseName: '',
  title: '',
  dueStr: defaultLocalDatetime(30),
  note: ''
});

const outlineForm = reactive({
  courseCode: props.courses[0]?.code || '__CUSTOM__',
  customCourseName: '',
  title: '',
  summary: '',
  contentMd: ''
});

const currentGroup = computed(() => groups.value.find((g) => g.code === activeCode.value) || groups.value[0]);

const filteredOutlines = computed(() => {
  if (!outlineCourseFilter.value) return outlines.value;
  return outlines.value.filter((o) => o.course_code === outlineCourseFilter.value);
});

const filteredMessages = computed(() => {
  if (!chatFilterCourse.value) return messages.value;
  return messages.value.filter((m) => m.course_code === chatFilterCourse.value);
});

function isMyCourse(code) {
  return Array.isArray(props.currentUser.courses) && props.currentUser.courses.includes(code);
}

function courseNameOf(code) {
  if (!code) return '';
  const found = props.courses.find((c) => c.code === code || c.id === code);
  return found ? found.name : code;
}

function renderMd(md) {
  return marked.parse(md || '');
}

function fallbackGroups() {
  return [
    {
      code: 'CS2026',
      name: '计科24级期末冲刺组',
      description: '同课 DDL 实时互相提醒 · 板书 OCR 与复习大纲共享区',
      members: [
        { user_id: 'u_wangkai', user_name: '王凯', avatar_text: '凯', avatar_color: '#25C7C1' },
        { user_id: 'u_linxi', user_name: '林汐', avatar_text: '汐', avatar_color: '#3B82F6' },
        { user_id: 'u_chenmo', user_name: '陈默', avatar_text: '默', avatar_color: '#F59E0B' },
        { user_id: 'u_zhouye', user_name: '周也', avatar_text: '也', avatar_color: '#EC4899' }
      ]
    },
    {
      code: 'NET404',
      name: '计网与OS夜校分队',
      description: '专注四大件刷题与实验排错交流',
      members: [
        { user_id: 'u_chenmo', user_name: '陈默', avatar_text: '默', avatar_color: '#F59E0B' },
        { user_id: 'u_wangkai', user_name: '王凯', avatar_text: '凯', avatar_color: '#25C7C1' }
      ]
    }
  ];
}

function fallbackDdls(code) {
  if (code !== 'CS2026') return [];
  const now = Date.now();
  const h = 3600 * 1000;
  return [
    {
      id: 'sddl_2', group_code: 'CS2026', course_code: 'OS_SYS', course_name: '操作系统',
      title: '实验四：银行家算法模拟与进程调度对比报告', due_at: now + 18 * h,
      author_id: 'u_chenmo', author_name: '陈默', completedCount: 1, targetTotal: 3,
      sameCourseMembers: ['王凯', '林汐', '陈默'], completedByMe: false
    },
    {
      id: 'sddl_3', group_code: 'CS2026', course_code: 'NET_COMP', course_name: '计算机网络',
      title: 'Wireshark TCP 三次握手抓包分析作业', due_at: now + 54 * h,
      author_id: 'u_linxi', author_name: '林汐', completedCount: 1, targetTotal: 3,
      sameCourseMembers: ['王凯', '林汐', '陈默'], completedByMe: false
    }
  ];
}

function fallbackOutlines(code) {
  if (code !== 'CS2026') return [];
  const now = Date.now();
  return [
    {
      id: 'out_1', group_code: 'CS2026', course_code: 'OS_SYS', course_name: '操作系统',
      title: '操作系统期末高频大纲（调度算法 + 银行家 + 页面置换）',
      summary: '覆盖计算大题 80% 分值，含公式速查与 Belady 异常辨析。',
      content_md: '# 操作系统期末冲刺\n- 周转时间 = 完成时间 - 到达时间\n- Need = Max - Allocation',
      image_data: 'covers/cover-os-board.png', author_id: 'u_linxi', author_name: '林汐', likes: 12, created_at: now - 14 * 3600000
    }
  ];
}

function fallbackMessages(code) {
  const now = Date.now();
  const m = 60 * 1000;
  if (code === 'NET404') {
    return [
      {
        id: 'gmsg_6', group_code: 'NET404', sender_id: 'u_chenmo', sender_name: '陈默',
        avatar_text: '默', avatar_color: '#F59E0B', course_code: 'NET_COMP', course_name: '计算机网络',
        msg_type: 'text', ref_title: '', content: '夜校分队今晚九点半刷计网路由协议和拥塞控制大题，要上的扣 1。',
        reply_to_id: '', reply_to_name: '', reply_preview: '', image_data: '', created_at: now - 54 * m
      }
    ];
  }
  return [
    {
      id: 'gmsg_1', group_code: 'CS2026', sender_id: 'u_linxi', sender_name: '林汐',
      avatar_text: '汐', avatar_color: '#3B82F6', course_code: 'OS_SYS', course_name: '操作系统',
      msg_type: 'outline_card', ref_title: '操作系统期末高频大纲（调度算法 + 银行家 + 页面置换）',
      content: '大家晚上好，我把第14周操作系统银行家算法和 LRU 板书大纲整理好了，有错漏欢迎在群里补充。',
      reply_to_id: '', reply_to_name: '', reply_preview: '', image_data: '', created_at: now - 95 * m
    },
    {
      id: 'gmsg_2', group_code: 'CS2026', sender_id: 'u_chenmo', sender_name: '陈默',
      avatar_text: '默', avatar_color: '#F59E0B', course_code: 'OS_SYS', course_name: '操作系统',
      msg_type: 'text', ref_title: '',
      content: '收到！我刚跑通实验四的死锁检测代码，提醒一下大家测试矩阵里 Need 别和 Allocation 写反了。',
      reply_to_id: 'gmsg_1', reply_to_name: '林汐', reply_preview: '大家晚上好，我把第14周操作系统银行家算法和 LRU 板书大纲整理好了...', image_data: '', created_at: now - 72 * m
    },
    {
      id: 'gmsg_3', group_code: 'CS2026', sender_id: 'u_zhouye', sender_name: '周也',
      avatar_text: '也', avatar_color: '#EC4899', course_code: 'DATA_STRUCT', course_name: '数据结构与算法',
      msg_type: 'ddl_card', ref_title: '红黑树与B+树综合实验代码提交',
      content: '大家记得检查红黑树删除节点的双黑调整边界条件，测试集第三组很容易挂。',
      reply_to_id: '', reply_to_name: '', reply_preview: '', image_data: '', created_at: now - 48 * m
    }
  ];
}

async function scrollChatToBottom() {
  await nextTick();
  const el = chatListRef.value;
  if (el) {
    el.scrollTop = el.scrollHeight;
  }
}

function switchSubTab(tab) {
  subTab.value = tab;
  showComposer.value = false;
  if (tab === 'chat') {
    scrollChatToBottom();
  }
}

async function loadAll() {
  if (groups.value.length === 0) {
    const cached = await getGroupCache('groups', []);
    groups.value = cached && cached.length > 0 ? cached : fallbackGroups();
    if (groups.value.length > 0 && !groups.value.some((g) => g.code === activeCode.value)) {
      activeCode.value = groups.value[0].code;
    }
  }
  // 先读本地缓存秒开当前小组聊天/DDL，再后台静默拉取云端最新数据
  const detailPromise = loadGroupDetails(activeCode.value);
  try {
    const gRes = await apiRequest(`/api/groups?userId=${encodeURIComponent(props.currentUser.id)}`);
    groups.value = gRes.groups || [];
    await setGroupCache('groups', groups.value);
    if (groups.value.length > 0 && !groups.value.some((g) => g.code === activeCode.value)) {
      activeCode.value = groups.value[0].code;
      await loadGroupDetails(activeCode.value);
    }
  } catch {
    // 保留本地缓存或降级数据
  }
  localStorage.setItem('unipulse_active_group', activeCode.value);
  await detailPromise;
}

async function loadGroupDetails(code) {
  if (!code) return;
  const [cachedDdls, cachedOutlines, cachedMsgs] = await Promise.all([
    getGroupCache(`ddls_${code}`, []),
    getGroupCache(`outlines_${code}`, []),
    getGroupCache(`msgs_${code}`, [])
  ]);
  sharedDdls.value = cachedDdls && cachedDdls.length > 0 ? cachedDdls : fallbackDdls(code);
  outlines.value = cachedOutlines && cachedOutlines.length > 0 ? cachedOutlines : fallbackOutlines(code);
  messages.value = cachedMsgs && cachedMsgs.length > 0 ? cachedMsgs : fallbackMessages(code);
  if (subTab.value === 'chat') {
    await scrollChatToBottom();
  }

  try {
    const [dRes, oRes, mRes] = await Promise.all([
      apiRequest(`/api/groups/${encodeURIComponent(code)}/ddls?userId=${encodeURIComponent(props.currentUser.id)}`),
      apiRequest(`/api/groups/${encodeURIComponent(code)}/outlines`),
      apiRequest(`/api/groups/${encodeURIComponent(code)}/messages`)
    ]);
    if (activeCode.value !== code) return;
    sharedDdls.value = dRes.ddls || [];
    outlines.value = oRes.outlines || [];
    messages.value = mRes.messages || [];
    await Promise.all([
      setGroupCache(`ddls_${code}`, sharedDdls.value),
      setGroupCache(`outlines_${code}`, outlines.value),
      setGroupCache(`msgs_${code}`, messages.value)
    ]);
    if (subTab.value === 'chat') {
      await scrollChatToBottom();
    }
  } catch {
    // 离线保持缓存展示
  }
}

function selectGroup(code) {
  activeCode.value = code;
  localStorage.setItem('unipulse_active_group', code);
  replyTarget.value = null;
  chatFilterCourse.value = '';
  loadGroupDetails(code);
}

async function copyInviteCode() {
  if (!currentGroup.value) return;
  const ok = await copyToClipboard(currentGroup.value.code);
  emit('toast', ok ? `已复制小组邀请码 #${currentGroup.value.code}` : `邀请码：#${currentGroup.value.code}`);
}

function setReply(msg) {
  replyTarget.value = msg;
}

async function sendChatImage() {
  if (sendingMsg.value) return;
  try {
    const raw = await capturePhoto('library');
    sendingMsg.value = true;
    const processed = await processImageWithWatermark(raw, 'course', currentGroup.value?.name || activeCode.value);
    const imgUrl = processed.dataUrl || raw;
    sendingMsg.value = false;
    await sendChatMessage({
      msgType: 'image',
      imageData: imgUrl,
      courseCode: chatCourseCode.value,
      courseName: courseNameOf(chatCourseCode.value),
      content: chatInput.value.trim() || '[图片]'
    });
    chatInput.value = '';
  } catch (err) {
    sendingMsg.value = false;
    emit('toast', err.message || '未选择图片');
  }
}

async function sendChatMessage(customPayload = null) {
  const text = customPayload ? (customPayload.content || '[图片]') : chatInput.value.trim();
  const hasImage = Boolean(customPayload?.imageData);
  if (!text && !hasImage) return;

  const code = activeCode.value;
  const msgId = `gmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const courseCode = customPayload ? (customPayload.courseCode || '') : chatCourseCode.value;
  const courseName = customPayload ? (customPayload.courseName || courseNameOf(courseCode)) : courseNameOf(courseCode);
  const reply = customPayload ? null : replyTarget.value;
  const preview = reply ? String(reply.content || '').slice(0, 40) : '';

  const localMsg = {
    id: msgId,
    group_code: code,
    sender_id: props.currentUser.id,
    sender_name: props.currentUser.name,
    avatar_text: props.currentUser.avatar_text,
    avatar_color: props.currentUser.avatar_color,
    course_code: courseCode,
    course_name: courseName,
    msg_type: customPayload?.msgType || 'text',
    ref_title: customPayload?.refTitle || '',
    image_data: customPayload?.imageData || '',
    content: text,
    reply_to_id: reply ? reply.id : '',
    reply_to_name: reply ? reply.sender_name : '',
    reply_preview: preview,
    created_at: Date.now()
  };

  messages.value.push(localMsg);
  setGroupCache(`msgs_${code}`, messages.value);
  if (!customPayload) {
    chatInput.value = '';
    replyTarget.value = null;
  }
  scrollChatToBottom();

  apiWithOfflineQueue(
    'send_group_msg',
    `/api/groups/${encodeURIComponent(code)}/messages`,
    'POST',
    {
      id: msgId,
      senderId: localMsg.sender_id,
      senderName: localMsg.sender_name,
      avatarText: localMsg.avatar_text,
      avatarColor: localMsg.avatar_color,
      courseCode: localMsg.course_code,
      courseName: localMsg.course_name,
      msgType: localMsg.msg_type,
      refTitle: localMsg.ref_title,
      imageData: localMsg.image_data,
      content: localMsg.content,
      replyToId: localMsg.reply_to_id,
      replyToName: localMsg.reply_to_name,
      replyPreview: localMsg.reply_preview
    }
  ).then((res) => {
    if (res.synced && res.data?.message) {
      const idx = messages.value.findIndex((m) => m.id === msgId);
      if (idx >= 0) messages.value[idx] = res.data.message;
      setGroupCache(`msgs_${code}`, messages.value);
    } else if (!res.synced) {
      emit('queue-updated');
      emit('toast', '当前离线，消息已本地保存并加入同步队列');
    }
  });
}

async function recallMessage(msg) {
  const ok = await nativeConfirm('撤回消息', '确定撤回并删除这条群聊消息吗？');
  if (!ok) return;
  const code = activeCode.value;
  messages.value = messages.value.filter((m) => m.id !== msg.id);
  setGroupCache(`msgs_${code}`, messages.value);
  emit('toast', '消息已撤回');
  apiWithOfflineQueue(
    'delete_group_msg',
    `/api/groups/${encodeURIComponent(code)}/messages/${encodeURIComponent(msg.id)}`,
    'DELETE',
    {}
  ).then(() => emit('queue-updated'));
}

async function appendIncomingMessage(incoming) {
  if (!incoming || !incoming.group_code) return;
  if (incoming.group_code !== activeCode.value) {
    const cached = (await getGroupCache(`msgs_${incoming.group_code}`, [])) || [];
    if (!cached.some((m) => m.id === incoming.id)) {
      cached.push(incoming);
      await setGroupCache(`msgs_${incoming.group_code}`, cached);
    }
    return;
  }
  const idx = messages.value.findIndex((m) => m.id === incoming.id);
  if (idx >= 0) {
    messages.value[idx] = incoming;
  } else {
    messages.value.push(incoming);
  }
  await setGroupCache(`msgs_${activeCode.value}`, messages.value);
  if (subTab.value === 'chat') {
    await scrollChatToBottom();
  }
}

async function removeIncomingMessage(id, groupCode) {
  if (!id) return;
  if (!groupCode || groupCode === activeCode.value) {
    messages.value = messages.value.filter((m) => m.id !== id);
    await setGroupCache(`msgs_${activeCode.value}`, messages.value);
  }
}

async function shareDdlToChat(d) {
  subTab.value = 'chat';
  await sendChatMessage({
    msgType: 'ddl_card',
    refTitle: d.title,
    courseCode: d.course_code,
    courseName: d.course_name,
    content: `大家留意「${d.course_name}」截止时间：${d.title}`
  });
  emit('toast', '已分享到学习组聊天室');
}

async function shareOutlineToChat(o) {
  subTab.value = 'chat';
  await sendChatMessage({
    msgType: 'outline_card',
    refTitle: o.title,
    courseCode: o.course_code,
    courseName: o.course_name,
    content: `我分享了一份「${o.course_name}」复习大纲：${o.title}`
  });
  emit('toast', '已分享到学习组聊天室');
}

async function handleJoinGroup() {
  if (!joinCode.value.trim()) return;
  try {
    await apiRequest('/api/groups/join', {
      method: 'POST',
      body: {
        code: joinCode.value.trim(),
        userId: props.currentUser.id,
        userName: props.currentUser.name,
        avatarText: props.currentUser.avatar_text,
        avatarColor: props.currentUser.avatar_color,
        courses: props.currentUser.courses || []
      }
    });
    activeCode.value = joinCode.value.trim().toUpperCase();
    localStorage.setItem('unipulse_active_group', activeCode.value);
    joinCode.value = '';
    modeBox.value = '';
    emit('toast', '成功加入学习小组！');
    await loadAll();
  } catch (err) {
    emit('toast', err.message || '加入失败');
  }
}

async function handleCreateGroup() {
  if (!newGroup.name.trim()) return;
  const cleanName = newGroup.name.trim();
  const cleanDesc = newGroup.description.trim() || '同课共学与复习资料共享组';
  try {
    const res = await apiRequest('/api/groups', {
      method: 'POST',
      body: {
        name: cleanName,
        description: cleanDesc,
        ownerId: props.currentUser.id,
        ownerName: props.currentUser.name,
        avatarText: props.currentUser.avatar_text,
        avatarColor: props.currentUser.avatar_color,
        courses: props.currentUser.courses || []
      }
    });
    activeCode.value = res.code;
    localStorage.setItem('unipulse_active_group', res.code);
    newGroup.name = '';
    newGroup.description = '';
    modeBox.value = '';
    emit('toast', `创建成功，邀请码：${res.code}`);
    await loadAll();
  } catch {
    const localCode = Math.random().toString(36).slice(2, 8).toUpperCase();
    const localGroup = {
      code: localCode,
      name: cleanName,
      description: cleanDesc,
      members: [
        {
          user_id: props.currentUser.id,
          user_name: props.currentUser.name,
          avatar_text: props.currentUser.avatar_text,
          avatar_color: props.currentUser.avatar_color
        }
      ]
    };
    groups.value.unshift(localGroup);
    activeCode.value = localCode;
    localStorage.setItem('unipulse_active_group', localCode);
    await setGroupCache('groups', groups.value);
    newGroup.name = '';
    newGroup.description = '';
    modeBox.value = '';
    emit('toast', `离线创建小组成功：#${localCode}`);
    await loadGroupDetails(localCode);
  }
}

async function handleLeaveGroup() {
  if (!currentGroup.value || groups.value.length <= 1) return;
  const ok = await nativeConfirm('退出学习小组', `确定退出「${currentGroup.value.name}」吗？`);
  if (!ok) return;
  const code = currentGroup.value.code;
  groups.value = groups.value.filter((g) => g.code !== code);
  await setGroupCache('groups', groups.value);
  await apiWithOfflineQueue('leave_group', `/api/groups/${encodeURIComponent(code)}/leave`, 'POST', {
    userId: props.currentUser.id
  });
  activeCode.value = groups.value[0]?.code || 'CS2026';
  localStorage.setItem('unipulse_active_group', activeCode.value);
  emit('queue-updated');
  emit('toast', `已退出小组 #${code}`);
  await loadGroupDetails(activeCode.value);
}

async function submitSharedDdl() {
  if (!ddlForm.title.trim()) return;
  let courseCode = ddlForm.courseCode;
  let courseName = courseNameOf(courseCode);
  if (courseCode === '__CUSTOM__') {
    const cname = ddlForm.customCourseName.trim();
    if (!cname) {
      emit('toast', '请填写课程名称');
      return;
    }
    courseCode = cname;
    courseName = cname;
  }
  const code = activeCode.value;
  const dueAt = new Date(ddlForm.dueStr).getTime() || Date.now() + 24 * 3600 * 1000;
  const payload = {
    courseCode,
    courseName,
    title: ddlForm.title.trim(),
    dueAt,
    priority: 'high',
    note: ddlForm.note.trim(),
    authorId: props.currentUser.id,
    authorName: props.currentUser.name
  };
  const optimistic = {
    id: `sddl_local_${Date.now()}`,
    group_code: code,
    course_code: payload.courseCode,
    course_name: payload.courseName,
    title: payload.title,
    due_at: payload.dueAt,
    note: payload.note,
    author_id: payload.authorId,
    author_name: payload.authorName,
    completedCount: 0,
    targetTotal: 1,
    sameCourseMembers: [props.currentUser.name],
    completedByMe: false
  };
  sharedDdls.value.unshift(optimistic);
  setGroupCache(`ddls_${code}`, sharedDdls.value);
  ddlForm.title = '';
  ddlForm.note = '';
  ddlForm.customCourseName = '';
  showComposer.value = false;
  emit('toast', '已发布同课 DDL');

  apiWithOfflineQueue('add_shared_ddl', `/api/groups/${encodeURIComponent(code)}/ddls`, 'POST', payload).then((res) => {
    if (res.synced && res.data?.ddl) {
      const idx = sharedDdls.value.findIndex((item) => item.id === optimistic.id);
      if (idx >= 0) {
        sharedDdls.value[idx] = { ...optimistic, ...res.data.ddl };
      }
      setGroupCache(`ddls_${code}`, sharedDdls.value);
    } else if (!res.synced) {
      emit('queue-updated');
    }
  });
}

async function deleteSharedDdl(d) {
  const ok = await nativeConfirm('删除同课 DDL', `确定删除「${d.title}」吗？`);
  if (!ok) return;
  const code = activeCode.value;
  sharedDdls.value = sharedDdls.value.filter((item) => item.id !== d.id);
  setGroupCache(`ddls_${code}`, sharedDdls.value);
  emit('toast', '已删除同课 DDL');
  apiWithOfflineQueue('delete_shared_ddl', `/api/shared-ddls/${encodeURIComponent(d.id)}`, 'DELETE', {}).then(() => {
    emit('queue-updated');
  });
}

async function toggleSharedDdl(d) {
  const code = activeCode.value;
  d.completedByMe = !d.completedByMe;
  d.completedCount = Math.max(0, (d.completedCount || 0) + (d.completedByMe ? 1 : -1));
  setGroupCache(`ddls_${code}`, sharedDdls.value);
  apiWithOfflineQueue('toggle_shared_ddl', `/api/shared-ddls/${encodeURIComponent(d.id)}/toggle`, 'POST', {
    userId: props.currentUser.id,
    userName: props.currentUser.name
  }).then((res) => {
    if (!res.synced) emit('queue-updated');
  });
}

async function remindClassmates(d) {
  try {
    await apiRequest(`/api/shared-ddls/${encodeURIComponent(d.id)}/remind`, {
      method: 'POST',
      body: {
        senderId: props.currentUser.id,
        senderName: props.currentUser.name
      }
    });
    emit('toast', `已向修读「${d.course_name}」的组员发出实时原生提醒！`);
  } catch (err) {
    emit('toast', `提醒失败（需连接服务器）：${err.message}`);
  }
}

function syncToMySchedule(d) {
  emit('sync-ddl-local', {
    id: `ddl_sync_${d.id}`,
    course_id: d.course_code,
    shared_id: d.id,
    title: d.title,
    due_at: d.due_at,
    priority: d.priority || 'high',
    remind_before_min: 60,
    completed: d.completedByMe ? 1 : 0,
    completed_at: d.completedByMe ? Date.now() : 0,
    note: `[小组 ${d.group_code || activeCode.value}] ${d.note || ''}`
  });
}

async function submitOutline() {
  if (!outlineForm.title.trim() || !outlineForm.contentMd.trim()) return;
  let courseCode = outlineForm.courseCode;
  let courseName = courseNameOf(courseCode);
  if (courseCode === '__CUSTOM__') {
    const cname = outlineForm.customCourseName.trim();
    if (!cname) {
      emit('toast', '请填写课程名称');
      return;
    }
    courseCode = cname;
    courseName = cname;
  }
  const code = activeCode.value;
  const payload = {
    courseCode,
    courseName,
    title: outlineForm.title.trim(),
    summary: outlineForm.summary.trim(),
    contentMd: outlineForm.contentMd.trim(),
    authorId: props.currentUser.id,
    authorName: props.currentUser.name
  };
  const optimistic = {
    id: `out_local_${Date.now()}`,
    group_code: code,
    course_code: payload.courseCode,
    course_name: payload.courseName,
    title: payload.title,
    summary: payload.summary,
    content_md: payload.contentMd,
    author_id: payload.authorId,
    author_name: payload.authorName,
    likes: 0,
    created_at: Date.now()
  };
  outlines.value.unshift(optimistic);
  setGroupCache(`outlines_${code}`, outlines.value);
  outlineForm.title = '';
  outlineForm.summary = '';
  outlineForm.contentMd = '';
  outlineForm.customCourseName = '';
  showComposer.value = false;
  emit('toast', '复习大纲已分享到学习组');

  apiWithOfflineQueue('add_outline', `/api/groups/${encodeURIComponent(code)}/outlines`, 'POST', payload).then((res) => {
    if (res.synced && res.data?.outline) {
      const idx = outlines.value.findIndex((item) => item.id === optimistic.id);
      if (idx >= 0) outlines.value[idx] = res.data.outline;
      setGroupCache(`outlines_${code}`, outlines.value);
    } else if (!res.synced) {
      emit('queue-updated');
    }
  });
}

async function deleteOutline(o) {
  const ok = await nativeConfirm('删除复习大纲', `确定删除「${o.title}」吗？`);
  if (!ok) return;
  const code = activeCode.value;
  outlines.value = outlines.value.filter((item) => item.id !== o.id);
  setGroupCache(`outlines_${code}`, outlines.value);
  emit('toast', '已删除复习大纲');
  apiWithOfflineQueue('delete_outline', `/api/outlines/${encodeURIComponent(o.id)}`, 'DELETE', {}).then(() => {
    emit('queue-updated');
  });
}

async function likeOutline(o) {
  o.likes = (o.likes || 0) + 1;
  try {
    const res = await apiRequest(`/api/outlines/${encodeURIComponent(o.id)}/like`, { method: 'POST' });
    if (res.outline) o.likes = res.outline.likes;
  } catch {
    // 离线保持乐观点赞
  }
}

function collectToCourseware(o) {
  emit('collect-outline-note', {
    id: `note_out_${o.id}`,
    course_id: o.course_code,
    title: `[共享大纲] ${o.title}`,
    image_path: o.image_data || '',
    image_data: o.image_data || '',
    ocr_text: o.content_md,
    tags: `共享收藏,${o.author_name}`,
    created_at: Date.now()
  });
}

async function exportOutline(o) {
  try {
    const res = await exportTextFile(`${o.course_name}_${o.title.slice(0, 14)}.md`, o.content_md);
    emit('toast', `大纲已导出：${res.path}`);
  } catch (err) {
    emit('toast', `导出失败：${err.message}`);
  }
}

onMounted(() => {
  loadAll();
  countdownTimer = setInterval(() => {
    nowTs.value = Date.now();
  }, 15000);
});

onUnmounted(() => {
  if (countdownTimer) clearInterval(countdownTimer);
  if (reloadTimer) clearTimeout(reloadTimer);
});

defineExpose({ reload: loadAll, reloadDebounced, appendIncomingMessage, removeIncomingMessage });
</script>
