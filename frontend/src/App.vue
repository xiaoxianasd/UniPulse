<template>
  <div class="unipulse-root">
    <!-- 1. 超大三层视差制图背景（打开全屏二级面板/详情时自动暂停省电降噪） -->
    <SpatialCanvasBg
      ref="bgRef"
      :paused="Boolean(currentUser && (activeView !== 'channel' || selectedPost || composeOpen))"
    />

    <!-- 未登录态：真实账号密码登录与注册界面 -->
    <AuthView v-if="!currentUser" @authenticated="handleAuthenticated" @toast="showToast" />

    <!-- 已登录态：完整应用视图 -->
    <template v-else>
      <!-- 2. 左上角硬朗双格导航条 + 深色亚克力垂直抽拉轨 -->
      <TopLeftNavCapsule
        ref="navRef"
        :active-view="activeView"
        :search-query="searchQuery"
        @navigate="handleNavigate"
        @compose="openNewPostModal"
        @update:search-query="searchQuery = $event"
        @refresh="handleManualRefresh"
      />

    <!-- 3. 右上角 MT-6/MT-7 关卡签式扁长果冻条 -->
    <RightTaskPopup
      v-if="activeView === 'channel' && !selectedPost"
      :visible="taskPopupVisible"
      :deadlines="deadlines"
      :exams="exams"
      @dismiss="taskPopupVisible = false"
      @reopen="taskPopupVisible = true"
      @toggle-ddl="handleToggleDdl"
      @open-schedule="activeView = 'schedule'"
    />

    <!-- 4. 主页面：MT 平面构成分享频道（Connected 衔接展开 + Touch Reveal 微光） -->
    <main class="channel-viewport" @scroll.passive="onChannelScroll">
      <div v-if="searchQuery.trim()" class="channel-search-banner">
        <span>SEARCH // "{{ searchQuery.trim() }}" · {{ displayedPosts.length }} 条匹配</span>
        <button type="button" class="ddl-pill-btn" @click="searchQuery = ''">清除筛选</button>
      </div>

      <div v-if="displayedPosts.length === 0" style="max-width:420px;margin:80px auto;text-align:center">
        <div class="up-card" style="padding:26px 20px">
          <div style="font-size:15px;font-weight:800;margin-bottom:6px">当前筛选暂无帖子</div>
          <div style="font-size:12.5px;color:var(--up-ink-sub);margin-bottom:14px">
            可点击左下角斜切铭牌切回「全部动态」，或发布一条新记录。
          </div>
          <button type="button" class="up-btn up-btn-primary" @click="feedFilter = 'all'">查看全部动态</button>
        </div>
      </div>

      <!-- 视图 A：非对称高低错落瀑布流卡片 -->
      <div v-if="viewMode === 'card'" class="masonry-columns">
        <div v-for="(colPosts, colIdx) in masonryColumns" :key="colIdx" class="masonry-col">
          <article
            v-for="item in colPosts"
            :key="item.post.id"
            class="post-card"
            :class="{ 'has-cover': Boolean(item.post.image_data) }"
            @click="openPostDetail(item.post, $event)"
          >
            <!-- MT-6 / MT-7 标志性顶部窄黑横冠条 -->
            <div class="post-card-crown">
              <span class="post-card-crown-code">
                <span class="crown-hex-dot"></span>
                <span>{{ (item.post.tag_label || 'PIC').replace('.', '').toUpperCase() }} // {{ String(item.globalIdx + 1).padStart(2, '0') }}</span>
              </span>
              <span>{{ formatRelativeTime(item.post.created_at) }}</span>
            </div>

            <div v-if="item.post.image_data" class="post-card-cover-wrap">
              <img class="post-card-cover" :src="item.post.image_data" :alt="item.post.title" loading="lazy" />
              <div class="post-card-author-overlay">
                <span class="avatar-dot" :style="{ background: item.post.author_color || '#1A5CFF' }">
                  {{ item.post.author_avatar || '友' }}
                </span>
                <span>{{ item.post.author_name }}</span>
              </div>
            </div>

            <div v-else style="padding:8px 11px 0;display:flex;align-items:center;gap:7px">
              <span class="avatar-dot" :style="{ background: item.post.author_color || '#1A5CFF' }">{{ item.post.author_avatar || '友' }}</span>
              <span style="font-size:12px;font-weight:700;color:var(--up-ink-sub)">{{ item.post.author_name }}</span>
            </div>

            <div class="post-card-body">
              <h3 class="post-card-title">{{ item.post.title }}</h3>
              <p class="post-card-excerpt">{{ item.post.content }}</p>
            </div>

            <div class="post-card-footer">
              <button
                type="button"
                class="ricc-like-btn"
                :class="{ liked: item.post.liked_by_me }"
                @click.stop="handleToggleLike(item.post)"
              >
                <span class="ricc-like-circle">
                  <svg width="12" height="12" viewBox="0 0 24 24" :fill="item.post.liked_by_me ? '#1A5CFF' : 'none'" :stroke="item.post.liked_by_me ? '#1A5CFF' : '#545e6b'" stroke-width="2">
                    <path d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.7 5.2 6.3 4.5c2.2-.4 4.3.6 5.7 2.3 1.4-1.7 3.5-2.7 5.7-2.3 3.6.7 5.2 4.6 3.5 7.8C19 16.4 12 21 12 21z" />
                  </svg>
                </span>
                <span class="like-word">{{ item.post.liked_by_me ? 'LIKED' : 'LIKE' }}<template v-if="item.post.like_count"> · {{ item.post.like_count }}</template></span>
                <span class="like-count-mobile">{{ item.post.like_count || 0 }}</span>
              </button>

              <span class="post-card-meta-mini">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>{{ String(item.post.comment_count || 0).padStart(2, '0') }}</span>
              </span>
            </div>
          </article>
        </div>
      </div>

      <!-- 视图 B：NODE 航线节点视图（复刻 MT-6 / MT-7 坐标关卡牌，释放 85%+ 背景） -->
      <div v-else class="node-trail">
        <article
          v-for="(post, idx) in displayedPosts"
          :key="post.id"
          class="post-node-plaque"
          :style="{ '--node-offset': nodeOffset(idx), animationDelay: `${Math.min(idx, 8) * 35}ms` }"
          @click="openPostDetail(post, $event)"
        >
          <div class="post-node-box">
            <div class="post-node-crown">
              <span>{{ (post.tag_label || 'PIC').replace('.', '').toUpperCase() }}-{{ String(idx + 1).padStart(2, '0') }} · {{ post.author_name }}</span>
              <span>{{ formatRelativeTime(post.created_at) }}</span>
            </div>
            <div class="post-node-main">
              <span class="post-node-title">{{ post.title }}</span>
              <div class="post-node-stats">
                <button
                  type="button"
                  class="post-node-like-btn"
                  :class="{ liked: post.liked_by_me }"
                  @click.stop="handleToggleLike(post)"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" :fill="post.liked_by_me ? '#1A5CFF' : 'none'" :stroke="post.liked_by_me ? '#1A5CFF' : '#545e6b'" stroke-width="2">
                    <path d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.7 5.2 6.3 4.5c2.2-.4 4.3.6 5.7 2.3 1.4-1.7 3.5-2.7 5.7-2.3 3.6.7 5.2 4.6 3.5 7.8C19 16.4 12 21 12 21z" />
                  </svg>
                  <span>{{ post.like_count || 0 }}</span>
                </button>
                <span>/ {{ String(post.comment_count || 0).padStart(2, '0') }}</span>
              </div>
            </div>
          </div>

          <!-- 左侧双环六边形节点锚标 -->
          <span class="mt-hex-node" style="pointer-events:none">
            <svg width="22" height="24" viewBox="0 0 24 26" fill="none">
              <polygon
                points="12,1 22.5,7 22.5,19 12,25 1.5,19 1.5,7"
                :fill="post.category === 'study' ? '#1a5cff' : '#181b20'"
                stroke="#ffffff"
                stroke-width="1.5"
              />
              <polygon
                points="12,4.5 19.2,8.7 19.2,17.3 12,21.5 4.8,17.3 4.8,8.7"
                fill="none"
                stroke="rgba(255,255,255,0.48)"
                stroke-width="0.9"
              />
            </svg>
          </span>
        </article>
      </div>
    </main>

    <!-- 5. 左下角斜切平行四边形铭牌 + 一键 CARD / NODE 视图切换 -->
    <BottomLeftFilterOrb
      v-if="activeView === 'channel' && !selectedPost"
      v-model="feedFilter"
      v-model:view-mode="viewMode"
      :counts="filterCounts"
    />

    <!-- 6. 帖子详情平滑展开毛玻璃窗口（含关注、点赞、Twitter/GitHub 竖线层级评论） -->
    <PostDetailModal
      :post="selectedPost"
      :origin-rect="selectedOriginRect"
      :comments="selectedComments"
      :comment-submitting="commentSubmitting"
      :current-user="currentUser"
      :courses="courses"
      @close="closePostDetail"
      @toggle-like="handleToggleLike"
      @toggle-follow="handleToggleFollow"
      @submit-comment="handleSubmitComment"
      @like-comment="handleLikeComment"
      @delete-comment="handleDeleteComment"
      @edit-post="openEditPostModal"
      @delete-post="handleDeletePost"
      @preview-image="openLightbox"
    />

    <!-- 发布 / 编辑动态模态框 -->
    <ComposePostModal
      :open="composeOpen"
      :courses="courses"
      :user-name="currentUser.name"
      :editing-post="editingPost"
      @close="closeComposeModal"
      @publish="handlePublishPost"
      @toast="showToast"
    />

    <!-- 7. 四大功能浮窗面板（从左上抽拉导航进入） -->
    <SchedulePanel
      v-if="activeView === 'schedule'"
      :courses="courses"
      :deadlines="deadlines"
      :exams="exams"
      :notes="notes"
      @close="activeView = 'channel'"
      @add-course="handleSaveCourse"
      @add-ddl="handleAddDdl"
      @toggle-ddl="handleToggleDdl"
      @delete-ddl="handleDeleteDdl"
      @add-exam="handleAddExam"
      @delete-exam="handleDeleteExam"
      @share-ddl-checkin="handleShareDdlCheckin"
      @jump-courseware="jumpToCourseware"
    />

    <CoursewarePanel
      v-if="activeView === 'courseware'"
      :courses="courses"
      :notes="notes"
      :initial-course-id="coursewareCourseId"
      @close="activeView = 'channel'"
      @add-course="handleSaveCourse"
      @delete-course="handleDeleteCourse"
      @save-note="handleSaveNote"
      @delete-note="handleDeleteNote"
      @share-note-to-group="handleShareNoteToGroup"
      @share-note-to-feed="handleShareNoteToFeed"
      @preview-image="openLightbox"
      @toast="showToast"
    />

    <StudyGroupPanel
      v-if="activeView === 'groups'"
      ref="studyGroupRef"
      :current-user="currentUser"
      :courses="courses"
      :ws-connected="wsConnected"
      @close="activeView = 'channel'"
      @sync-ddl-local="handleSyncGroupDdl"
      @collect-outline-note="handleCollectOutlineNote"
      @queue-updated="refreshQueueCount"
      @preview-image="openLightbox"
      @toast="showToast"
    />

    <ProfilePanel
      v-if="activeView === 'profile'"
      :current-user="currentUser"
      :courses="courses"
      :liked-count="filterCounts.liked"
      :following-count="followingIds.size"
      :pending-ddl-count="deadlines.filter(d => !d.completed).length"
      :sync-queue-count="syncQueueCount"
      :ws-connected="wsConnected"
      @close="activeView = 'channel'"
      @logout="handleLogout"
      @update-profile="handleUpdateProfile"
      @save-course="handleSaveCourse"
      @delete-course="handleDeleteCourse"
      @toggle-user-course="handleToggleUserCourse"
      @update-server-url="handleServerUrlUpdated"
      @flush-sync="handleFlushSync"
      @export-backup="handleExportBackup"
      @import-backup="handleImportBackup"
      @toast="showToast"
    />

    <!-- 全局图片放大预览灯箱 -->
    <ImageLightbox :src="lightbox.src" :title="lightbox.title" @close="closeLightbox" />
    </template>

    <!-- 全局轻量 Toast -->
    <div v-if="toastMsg" class="up-toast">{{ toastMsg }}</div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import AuthView from './components/AuthView.vue';
import BottomLeftFilterOrb from './components/BottomLeftFilterOrb.vue';
import ComposePostModal from './components/ComposePostModal.vue';
import CoursewarePanel from './components/CoursewarePanel.vue';
import ImageLightbox from './components/ImageLightbox.vue';
import PostDetailModal from './components/PostDetailModal.vue';
import ProfilePanel from './components/ProfilePanel.vue';
import RightTaskPopup from './components/RightTaskPopup.vue';
import SchedulePanel from './components/SchedulePanel.vue';
import SpatialCanvasBg from './components/SpatialCanvasBg.vue';
import StudyGroupPanel from './components/StudyGroupPanel.vue';
import TopLeftNavCapsule from './components/TopLeftNavCapsule.vue';
import { apiRequest, apiWithOfflineQueue, connectRealtimeSocket, flushSyncQueue, onServerUrlResolved } from './services/api.js';
import {
  cancelNativeNotification,
  exportTextFile,
  nativeConfirm,
  scheduleNativeNotification,
  sendNativeNotification,
  waitForDeviceReady
} from './services/nativeBridge.js';
import {
  cachePosts,
  deleteCourse,
  deleteCourseNote,
  deleteDeadline,
  deleteExam,
  getCachedPosts,
  getGroupCache,
  initLocalStorage,
  listCourseNotes,
  listCourses,
  listDeadlines,
  listExams,
  listSyncQueue,
  readFastSnapshot,
  restoreBackupData,
  saveCourse,
  saveCourseNote,
  saveDeadline,
  saveExam,
  setActiveStorageUser,
  setGroupCache,
  upsertLocalAccount,
  writeFastSnapshot
} from './services/storage.js';
import { formatRelativeTime } from './utils/time.js';

const AUTH_SESSION_KEY = 'unipulse_auth_session_v2';

function loadInitialUser() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

// 内置同构离线保底帖子，确保纯单机首屏同样惊艳
function buildOfflineFallbackPosts(userId) {
  const now = Date.now();
  const h = 3600 * 1000;
  return [
    {
      id: 'post_1', author_id: 'u_linxi', author_name: '林汐', author_avatar: '汐', author_color: '#3B82F6',
      tag_label: 'Note.', category: 'study', course_code: 'OS_SYS',
      title: '操作系统第14周板书｜银行家算法 & LRU 期末必考',
      content: '今天老师把进程调度周转时间计算、银行家算法安全序列以及页面置换算法全串讲了一遍！重点全在图里，还没记的同学可以直接拿去复习～',
      image_data: 'covers/cover-os-board.png', created_at: now - 5 * h,
      like_count: 2, comment_count: 4, liked_by_me: true, author_followed: true
    },
    {
      id: 'post_2', author_id: 'u_chenmo', author_name: '陈默', author_avatar: '默', author_color: '#F59E0B',
      tag_label: 'Life.', category: 'life', course_code: '',
      title: '格物楼前傍晚五点四十五的晚霞，期末周也要好好抬头看天',
      content: '刚从机房调试完 Cordova 插件出来，一抬头看到图书馆西门整片橘粉色云霞。祝大家这周 DDL 全部顺利通关！',
      image_data: 'covers/cover-campus-dusk.png', created_at: now - 9 * h,
      like_count: 1, comment_count: 2, liked_by_me: true, author_followed: true
    },
    {
      id: 'post_3', author_id: 'u_zhouye', author_name: '周也', author_avatar: '也', author_color: '#EC4899',
      tag_label: 'Pic.', category: 'life', course_code: '',
      title: '楠苑二楼豚骨拉面真香！加一颗溏心蛋才 15 块',
      content: '复习《数据结构》红黑树把脑子烧干了，下楼干一碗热呼呼的豚骨拉面直接满血复活。',
      image_data: 'covers/cover-canteen-ramen.png', created_at: now - 16 * h,
      like_count: 1, comment_count: 1, liked_by_me: false, author_followed: false
    },
    {
      id: 'post_4', author_id: 'u_linxi', author_name: '林汐', author_avatar: '汐', author_color: '#3B82F6',
      tag_label: 'Note.', category: 'study', course_code: 'NET_COMP',
      title: '计算机网络 TCP 三次握手与拥塞控制一图速览',
      content: '整理了 TIME_WAIT 为什么要等 2MSL 以及快重传/快恢复对比，已同步到学习组复习大纲区。',
      image_data: 'covers/cover-net-notes.png', created_at: now - 22 * h,
      like_count: 0, comment_count: 1, liked_by_me: false, author_followed: true
    },
    {
      id: 'post_5', author_id: 'u_chenmo', author_name: '陈默', author_avatar: '默', author_color: '#F59E0B',
      tag_label: 'Life.', category: 'life', course_code: '',
      title: '图书馆三楼靠窗续命位，冰美式 + 笔记本开工！',
      content: '今天清单上还有两个 DDL：操作系统实验报告和计网抓包分析。先专注两小时，晚上组里对一遍答案。',
      image_data: 'covers/cover-study-desk.png', created_at: now - 28 * h,
      like_count: 0, comment_count: 0, liked_by_me: false, author_followed: true
    },
    {
      id: 'post_6', author_id: 'u_zhouye', author_name: '周也', author_avatar: '也', author_color: '#EC4899',
      tag_label: 'Pic.', category: 'life', course_code: '',
      title: '信息楼草坪上的橘猫学长今天也在监工',
      content: '刚路过信息楼下看到它四仰八叉晒太阳，摸两把确实解压！',
      image_data: 'covers/cover-campus-cat.png', created_at: now - 36 * h,
      like_count: 0, comment_count: 0, liked_by_me: false, author_followed: false
    }
  ].map((p) => ({ ...p, author_followed: p.author_id === userId ? false : p.author_followed }));
}

const currentUser = ref(loadInitialUser());
const initialSnap = currentUser.value?.id ? readFastSnapshot(currentUser.value.id) : null;
const activeView = ref('channel');
const feedFilter = ref('all');
const viewMode = ref(localStorage.getItem('unipulse_view_mode') || 'card');
const taskPopupVisible = ref(true); // 每次打开 App 自动弹出右侧任务提示框

function calcCols() {
  if (window.innerWidth >= 1120) return 4;
  if (window.innerWidth >= 720) return 3;
  return 2;
}
const columnCount = ref(calcCols());
function onWindowResize() {
  columnCount.value = calcCols();
}

watch(viewMode, (v) => {
  localStorage.setItem('unipulse_view_mode', v);
});

function nodeOffset(idx) {
  const compact = columnCount.value <= 2;
  const offsets = compact
    ? ['0px', '26px', '10px', '42px', '16px', '32px']
    : ['0px', '42px', '18px', '68px', '28px', '52px'];
  return offsets[idx % offsets.length];
}
const composeOpen = ref(false);
const editingPost = ref(null);
const coursewareCourseId = ref('');
const searchQuery = ref('');
const lightbox = reactive({ src: '', title: '' });

const courses = ref(initialSnap?.courses || []);
const deadlines = ref(initialSnap?.deadlines || []);
const exams = ref(initialSnap?.exams || []);
const notes = ref([]);
const posts = ref(
  initialSnap?.posts?.length
    ? initialSnap.posts
    : (currentUser.value?.id ? buildOfflineFallbackPosts(currentUser.value.id) : [])
);
const followingIds = ref(new Set());

const selectedPost = ref(null);
const selectedOriginRect = ref(null);
const selectedComments = ref([]);
const commentSubmitting = ref(false);

const syncQueueCount = ref(0);
const wsConnected = ref(false);
const toastMsg = ref('');
const studyGroupRef = ref(null);
const bgRef = ref(null);
const navRef = ref(null);

function openLightbox(payload) {
  if (!payload || !payload.src) return;
  lightbox.src = payload.src;
  lightbox.title = payload.title || '图片预览';
}

function closeLightbox() {
  lightbox.src = '';
  lightbox.title = '';
}

function openNewPostModal() {
  editingPost.value = null;
  composeOpen.value = true;
}

function openEditPostModal(post) {
  editingPost.value = { ...post };
  composeOpen.value = true;
}

function closeComposeModal() {
  composeOpen.value = false;
  editingPost.value = null;
}

function onChannelScroll(e) {
  if (bgRef.value && e.target) {
    bgRef.value.updateByScroll(e.target.scrollTop);
  }
}

let toastTimer = null;
let wsClient = null;

function showToast(msg) {
  toastMsg.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg.value = '';
  }, 2800);
}

const filterCounts = computed(() => ({
  all: posts.value.length,
  liked: posts.value.filter((p) => p.liked_by_me).length,
  following: posts.value.filter((p) => p.author_followed || p.author_id === currentUser.value?.id).length,
  study: posts.value.filter((p) => p.category === 'study').length
}));

const displayedPosts = computed(() => {
  let list = posts.value;
  if (feedFilter.value === 'liked') list = list.filter((p) => p.liked_by_me);
  else if (feedFilter.value === 'following') list = list.filter((p) => p.author_followed || p.author_id === currentUser.value?.id);
  else if (feedFilter.value === 'study') list = list.filter((p) => p.category === 'study');

  const kw = searchQuery.value.trim().toLowerCase();
  if (!kw) return list;
  return list.filter((p) => {
    const course = courses.value.find((c) => c.id === p.course_code || c.code === p.course_code);
    const haystack = [p.title, p.content, p.author_name, p.tag_label, course?.name]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(kw);
  });
});

async function handleManualRefresh() {
  await fetchPosts();
  if (activeView.value === 'groups') {
    await studyGroupRef.value?.reload?.();
  }
  showToast('频道与数据已刷新');
}

const masonryColumns = computed(() => {
  const n = Math.max(1, columnCount.value);
  const cols = Array.from({ length: n }, () => []);
  displayedPosts.value.forEach((post, idx) => {
    cols[idx % n].push({ post, globalIdx: idx });
  });
  return cols;
});

function handleNavigate(viewKey) {
  activeView.value = viewKey;
  if (viewKey === 'courseware') coursewareCourseId.value = '';
}

function jumpToCourseware(courseId) {
  coursewareCourseId.value = courseId;
  activeView.value = 'courseware';
}

async function loadLocalState() {
  const [c, d, e, n, q] = await Promise.all([
    listCourses(),
    listDeadlines(),
    listExams(),
    listCourseNotes(),
    listSyncQueue()
  ]);
  courses.value = c;
  deadlines.value = d;
  exams.value = e;
  notes.value = n;
  syncQueueCount.value = q.length;
  if (currentUser.value?.id) {
    writeFastSnapshot(currentUser.value.id, { courses: c, deadlines: d, exams: e });
  }
}

async function fetchPosts() {
  if (!currentUser.value) return;
  if (posts.value.length === 0) {
    const cached = await getCachedPosts();
    posts.value = cached && cached.length > 0 ? cached : buildOfflineFallbackPosts(currentUser.value.id);
  }
  try {
    const res = await apiRequest(`/api/posts?userId=${encodeURIComponent(currentUser.value.id)}&filter=all`);
    posts.value = res.posts || [];
    const fSet = new Set();
    posts.value.forEach((p) => {
      if (p.author_followed) fSet.add(p.author_id);
    });
    followingIds.value = fSet;
    await cachePosts(posts.value);
  } catch {
    if (posts.value.length === 0) {
      const cached = await getCachedPosts();
      posts.value = cached && cached.length > 0 ? cached : buildOfflineFallbackPosts(currentUser.value.id);
    }
  }
}

// 打开帖子详情并记录来源矩形用于 FLIP 平滑放大动画（缓存优先秒开 + 静默刷新）
async function openPostDetail(post, ev) {
  const cardEl = ev?.currentTarget;
  selectedOriginRect.value = cardEl ? cardEl.getBoundingClientRect() : null;
  selectedPost.value = post;
  const cacheKey = `comments_${post.id}`;
  const cached = await getGroupCache(cacheKey, null);
  selectedComments.value = Array.isArray(cached) ? cached : [];

  try {
    const res = await apiRequest(`/api/posts/${encodeURIComponent(post.id)}/comments`);
    if (selectedPost.value?.id !== post.id) return;
    selectedComments.value = res.comments || [];
    await setGroupCache(cacheKey, selectedComments.value);
  } catch {
    if (selectedPost.value?.id !== post.id) return;
    if (selectedComments.value.length === 0) {
      selectedComments.value = [
        {
          id: 'off_c1', post_id: post.id, parent_id: '', reply_to_user: '',
          author_id: 'u_chenmo', author_name: '陈默', author_avatar: '默', author_color: '#F59E0B',
          content: '这份分享很实用，已经同步收藏！', likes: 2, created_at: Date.now() - 3600000
        },
        {
          id: 'off_c2', post_id: post.id, parent_id: 'off_c1', reply_to_user: '陈默',
          author_id: 'u_linxi', author_name: '林汐', author_avatar: '汐', author_color: '#3B82F6',
          content: '互相监督，期末一起稳稳上岸～', likes: 1, created_at: Date.now() - 1800000
        }
      ];
    }
  }
}

function closePostDetail() {
  selectedPost.value = null;
  selectedOriginRect.value = null;
}

async function handleToggleLike(post) {
  post.liked_by_me = !post.liked_by_me;
  post.like_count = Math.max(0, (post.like_count || 0) + (post.liked_by_me ? 1 : -1));
  if (selectedPost.value && selectedPost.value.id === post.id) {
    selectedPost.value.liked_by_me = post.liked_by_me;
    selectedPost.value.like_count = post.like_count;
  }
  cachePosts(posts.value);
  apiWithOfflineQueue('like_post', `/api/posts/${encodeURIComponent(post.id)}/like`, 'POST', {
    userId: currentUser.value.id
  }).then((res) => {
    if (res.synced && res.data) {
      post.liked_by_me = res.data.liked;
      post.like_count = res.data.likeCount;
    } else {
      refreshQueueCount();
    }
  });
}

async function handleToggleFollow(authorId) {
  const nowFollowed = !followingIds.value.has(authorId);
  if (nowFollowed) followingIds.value.add(authorId);
  else followingIds.value.delete(authorId);
  posts.value.forEach((p) => {
    if (p.author_id === authorId) p.author_followed = nowFollowed;
  });
  if (selectedPost.value && selectedPost.value.author_id === authorId) {
    selectedPost.value.author_followed = nowFollowed;
  }
  showToast(nowFollowed ? '已关注该同学，可在左下角「已关注」筛选' : '已取消关注');
  cachePosts(posts.value);
  apiWithOfflineQueue('toggle_follow', '/api/follows/toggle', 'POST', {
    followerId: currentUser.value.id,
    followeeId: authorId
  }).then(() => refreshQueueCount());
}

async function handleSubmitComment(payload) {
  if (!selectedPost.value) return;
  const targetPost = selectedPost.value;
  const body = {
    parentId: payload.parentId || '',
    replyToUser: payload.replyToUser || '',
    authorId: currentUser.value.id,
    authorName: currentUser.value.name,
    authorAvatar: currentUser.value.avatar_text,
    authorColor: currentUser.value.avatar_color,
    content: payload.content
  };
  const tempId = `c_local_${Date.now()}`;
  const optimistic = {
    id: tempId,
    post_id: targetPost.id,
    parent_id: body.parentId,
    reply_to_user: body.replyToUser,
    author_id: body.authorId,
    author_name: body.authorName,
    author_avatar: body.authorAvatar,
    author_color: body.authorColor,
    content: body.content,
    likes: 0,
    created_at: Date.now()
  };
  selectedComments.value.push(optimistic);
  targetPost.comment_count = (targetPost.comment_count || 0) + 1;
  setGroupCache(`comments_${targetPost.id}`, selectedComments.value);

  apiWithOfflineQueue(
    'add_comment',
    `/api/posts/${encodeURIComponent(targetPost.id)}/comments`,
    'POST',
    body
  ).then((res) => {
    if (res.synced && res.data?.comment) {
      const idx = selectedComments.value.findIndex((c) => c.id === tempId);
      if (idx >= 0) selectedComments.value[idx] = res.data.comment;
      setGroupCache(`comments_${targetPost.id}`, selectedComments.value);
    }
    refreshQueueCount();
  });
}

async function handleLikeComment(comment) {
  comment.likes = (comment.likes || 0) + 1;
  apiRequest(`/api/comments/${encodeURIComponent(comment.id)}/like`, { method: 'POST' }).catch(() => {});
}

async function handleDeleteComment(comment) {
  if (!selectedPost.value || !comment) return;
  const ok = await nativeConfirm('删除评论', '确认删除这条评论吗？');
  if (!ok) return;
  const postId = selectedPost.value.id;
  selectedComments.value = selectedComments.value.filter(
    (c) => c.id !== comment.id && c.parent_id !== comment.id
  );
  selectedPost.value.comment_count = selectedComments.value.length;
  setGroupCache(`comments_${postId}`, selectedComments.value);
  showToast('已删除评论');
  apiWithOfflineQueue('delete_comment', `/api/comments/${encodeURIComponent(comment.id)}`, 'DELETE', {}).then(() => {
    refreshQueueCount();
  });
}

async function handleDeletePost(postId) {
  const ok = await nativeConfirm('删除动态', '确认删除这条分享吗？');
  if (!ok) return;
  posts.value = posts.value.filter((p) => p.id !== postId);
  closePostDetail();
  showToast('已删除动态');
  cachePosts(posts.value);
  apiWithOfflineQueue('delete_post', `/api/posts/${encodeURIComponent(postId)}`, 'DELETE', {}).then(() => {
    refreshQueueCount();
  });
}

async function handlePublishPost(formPayload) {
  if (formPayload.id) {
    const idx = posts.value.findIndex((p) => p.id === formPayload.id);
    if (idx >= 0) {
      posts.value[idx] = {
        ...posts.value[idx],
        category: formPayload.category,
        tag_label: formPayload.tagLabel,
        course_code: formPayload.courseCode,
        title: formPayload.title,
        content: formPayload.content,
        image_data: formPayload.imageData
      };
      if (selectedPost.value && selectedPost.value.id === formPayload.id) {
        selectedPost.value = posts.value[idx];
      }
    }
    closeComposeModal();
    showToast('动态修改已保存！');
    cachePosts(posts.value);
    apiWithOfflineQueue(
      'edit_post',
      `/api/posts/${encodeURIComponent(formPayload.id)}`,
      'PUT',
      {
        category: formPayload.category,
        tagLabel: formPayload.tagLabel,
        courseCode: formPayload.courseCode,
        title: formPayload.title,
        content: formPayload.content,
        imageData: formPayload.imageData
      }
    ).then(() => refreshQueueCount());
    return;
  }

  const postId = `post_${Date.now()}`;
  const newPost = {
    id: postId,
    authorId: currentUser.value.id,
    authorName: currentUser.value.name,
    authorAvatar: currentUser.value.avatar_text,
    authorColor: currentUser.value.avatar_color,
    ...formPayload
  };
  const optimistic = {
    id: postId,
    author_id: newPost.authorId,
    author_name: newPost.authorName,
    author_avatar: newPost.authorAvatar,
    author_color: newPost.authorColor,
    tag_label: formPayload.tagLabel,
    category: formPayload.category,
    course_code: formPayload.courseCode,
    title: formPayload.title,
    content: formPayload.content,
    image_data: formPayload.imageData,
    created_at: Date.now(),
    like_count: 0,
    comment_count: 0,
    liked_by_me: false,
    author_followed: false
  };
  posts.value.unshift(optimistic);
  closeComposeModal();
  showToast('已发布到共享频道！');
  cachePosts(posts.value);

  apiWithOfflineQueue('create_post', '/api/posts', 'POST', newPost).then((res) => {
    if (res.synced && res.data?.post) {
      const idx = posts.value.findIndex((p) => p.id === postId);
      if (idx >= 0) posts.value[idx] = res.data.post;
      cachePosts(posts.value);
    }
    refreshQueueCount();
  });
}

// ==================== 原生定时提醒 & 日程 DDL 与考试 ====================
const REMINDED_LOG_KEY = 'unipulse_reminded_v1';

async function syncDeadlineAlarm(ddl) {
  const leadMin = Number(ddl.remind_before_min ?? 60);
  if (ddl.completed || leadMin <= 0) {
    await cancelNativeNotification(`ddl_${ddl.id}`);
    return;
  }
  const triggerAt = Number(ddl.due_at) - leadMin * 60000;
  if (triggerAt > Date.now()) {
    await scheduleNativeNotification(
      `ddl_${ddl.id}`,
      'DDL 即将截止提醒',
      `${ddl.title}（将在 ${leadMin >= 60 ? Math.round(leadMin / 60) + ' 小时' : leadMin + ' 分钟'}后截止）`,
      triggerAt,
      'urgent'
    );
  } else {
    await cancelNativeNotification(`ddl_${ddl.id}`);
  }
}

async function syncExamAlarm(exam) {
  const diff = Number(exam.exam_at) - Date.now();
  if (diff <= 0) {
    await cancelNativeNotification(`exam_${exam.id}`);
    return;
  }
  const leadMs = diff > 24 * 3600000 ? 24 * 3600000 : 2 * 3600000;
  const triggerAt = Number(exam.exam_at) - leadMs;
  if (triggerAt > Date.now()) {
    await scheduleNativeNotification(
      `exam_${exam.id}`,
      `考试临近提醒 · ${exam.title}`,
      `考场：${exam.room || '待定'}${exam.seat ? ' 座位 ' + exam.seat : ''}`,
      triggerAt,
      'urgent'
    );
  }
}

async function checkUpcomingReminders() {
  const now = Date.now();
  let log = {};
  try {
    log = JSON.parse(localStorage.getItem(REMINDED_LOG_KEY) || '{}');
  } catch {
    log = {};
  }
  let changed = false;

  for (const d of deadlines.value) {
    if (d.completed) continue;
    const diff = d.due_at - now;
    if (diff <= 0 || diff > 24 * 3600000) continue;
    const bucket = diff <= 2 * 3600000 ? '2h' : '24h';
    const key = `ddl_${d.id}_${bucket}`;
    if (!log[key]) {
      log[key] = now;
      changed = true;
      const hint = bucket === '2h' ? '不足 2 小时截止' : '24 小时内截止';
      showToast(`DDL 提醒：${d.title}（${hint}）`);
      await sendNativeNotification(`DDL 提醒 · ${hint}`, d.title, 'urgent');
    }
  }

  for (const ex of exams.value) {
    const diff = ex.exam_at - now;
    if (diff <= 0 || diff > 24 * 3600000) continue;
    const key = `exam_${ex.id}_24h`;
    if (!log[key]) {
      log[key] = now;
      changed = true;
      showToast(`明日考试：${ex.title}（${ex.room || '考场待定'}）`);
      await sendNativeNotification(`考试临近 · ${ex.title}`, `考场：${ex.room || '待定'}`, 'urgent');
    }
  }

  if (changed) {
    localStorage.setItem(REMINDED_LOG_KEY, JSON.stringify(log));
  }
}

async function handleAddDdl(ddl) {
  const idx = deadlines.value.findIndex((d) => d.id === ddl.id);
  const exists = idx >= 0;
  if (exists) deadlines.value[idx] = ddl;
  else deadlines.value.unshift(ddl);
  writeFastSnapshot(currentUser.value?.id, { deadlines: deadlines.value });
  showToast(exists ? '已更新 DDL 日程与提醒' : '已添加 DDL 倒计时');
  saveDeadline(ddl).then(() => syncDeadlineAlarm(ddl));
}

async function handleToggleDdl(ddl) {
  const nextCompleted = ddl.completed ? 0 : 1;
  const updated = {
    ...ddl,
    completed: nextCompleted,
    completed_at: nextCompleted ? Date.now() : 0
  };
  const idx = deadlines.value.findIndex((d) => d.id === ddl.id);
  if (idx >= 0) deadlines.value[idx] = updated;
  writeFastSnapshot(currentUser.value?.id, { deadlines: deadlines.value });
  showToast(nextCompleted ? '任务已完成' : '已恢复为进行中');

  saveDeadline(updated).then(() => syncDeadlineAlarm(updated));
  if (ddl.shared_id) {
    apiWithOfflineQueue('toggle_shared_ddl', `/api/shared-ddls/${encodeURIComponent(ddl.shared_id)}/toggle`, 'POST', {
      userId: currentUser.value.id,
      userName: currentUser.value.name,
      completed: Boolean(nextCompleted)
    }).then(() => refreshQueueCount());
  }
}

async function handleDeleteDdl(id) {
  const ok = await nativeConfirm('删除任务', '确定删除该 DDL 倒计时吗？');
  if (!ok) return;
  deadlines.value = deadlines.value.filter((d) => d.id !== id);
  writeFastSnapshot(currentUser.value?.id, { deadlines: deadlines.value });
  showToast('已删除 DDL');
  deleteDeadline(id).then(() => cancelNativeNotification(`ddl_${id}`));
}

async function handleAddExam(exam) {
  const idx = exams.value.findIndex((e) => e.id === exam.id);
  const exists = idx >= 0;
  if (exists) exams.value[idx] = exam;
  else exams.value.push(exam);
  writeFastSnapshot(currentUser.value?.id, { exams: exams.value });
  showToast(exists ? '已更新考试安排' : '已添加考试倒计时');
  saveExam(exam).then(() => syncExamAlarm(exam));
}

async function handleDeleteExam(id) {
  const ok = await nativeConfirm('删除考试', '确定删除该场考试安排吗？');
  if (!ok) return;
  exams.value = exams.value.filter((e) => e.id !== id);
  writeFastSnapshot(currentUser.value?.id, { exams: exams.value });
  showToast('已删除考试');
  deleteExam(id).then(() => cancelNativeNotification(`exam_${id}`));
}

async function handleShareDdlCheckin(ddl) {
  await handlePublishPost({
    category: 'study',
    tagLabel: 'Note.',
    courseCode: ddl.course_id,
    title: `DDL 打卡｜终于搞定了「${ddl.title}」`,
    content: `刚刚在《课伴 UniPulse》里勾选完成了这项任务！${ddl.note ? '\n备注：' + ddl.note : ''}\n期末冲刺大家一起加油！`,
    imageData: ''
  });
  activeView.value = 'channel';
}

// ==================== 课程管理、课件整理与 OCR ====================
async function syncUserProfileToCloud(userObj, queueAction = 'update_courses') {
  if (!userObj) return { synced: false };
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(userObj));
  await upsertLocalAccount(userObj);
  const res = await apiWithOfflineQueue(queueAction, '/api/auth/login', 'POST', {
    id: userObj.id,
    name: userObj.name,
    studentNo: userObj.student_no,
    avatarColor: userObj.avatar_color,
    avatarText: userObj.avatar_text,
    bio: userObj.bio,
    courses: userObj.courses || []
  });
  await refreshQueueCount();
  return res;
}

async function handleSaveCourse(course) {
  const cleanName = String(course?.name || '').trim();
  if (!cleanName) return;
  const idx = courses.value.findIndex((c) => c.id === course.id);
  const existed = idx >= 0;
  const newId = course.id || `COURSE_${Date.now().toString(36).toUpperCase()}`;
  const fullCourse = {
    id: newId,
    code: course.code || newId,
    name: cleanName,
    teacher: String(course.teacher || '').trim(),
    color: course.color || '#1A5CFF',
    location: String(course.location || '').trim(),
    user_id: currentUser.value?.id || 'u_wangkai'
  };
  if (existed) courses.value[idx] = fullCourse;
  else courses.value.push(fullCourse);
  writeFastSnapshot(currentUser.value?.id, { courses: courses.value });
  showToast(existed ? `已更新课程「${cleanName}」` : `已添加课程「${cleanName}」`);

  saveCourse(fullCourse);
  if (!existed && currentUser.value) {
    const curCourses = new Set(currentUser.value.courses || []);
    const key = fullCourse.code || fullCourse.id;
    if (!curCourses.has(key)) {
      curCourses.add(key);
      currentUser.value = { ...currentUser.value, courses: Array.from(curCourses) };
      syncUserProfileToCloud(currentUser.value, 'update_courses');
    }
  }
}

async function handleDeleteCourse(courseId) {
  const target = courses.value.find((c) => c.id === courseId);
  const ok = await nativeConfirm('删除课程', `确定删除「${target?.name || '该课程'}」吗？（已记录的日程或笔记不会丢失）`);
  if (!ok) return;
  courses.value = courses.value.filter((c) => c.id !== courseId);
  writeFastSnapshot(currentUser.value?.id, { courses: courses.value });
  showToast('已移除课程');
  deleteCourse(courseId);
  if (currentUser.value) {
    const curCourses = new Set(currentUser.value.courses || []);
    curCourses.delete(target?.code || courseId);
    curCourses.delete(courseId);
    currentUser.value = { ...currentUser.value, courses: Array.from(curCourses) };
    syncUserProfileToCloud(currentUser.value, 'update_courses');
  }
}

async function handleSaveNote(note) {
  await saveCourseNote(note);
  notes.value = await listCourseNotes();
}

async function handleDeleteNote(id) {
  const ok = await nativeConfirm('删除课件', '确认从本课程移除该课件笔记吗？');
  if (!ok) return;
  await deleteCourseNote(id);
  notes.value = await listCourseNotes();
  showToast('已删除课件');
}

async function handleShareNoteToGroup(note, groupCode) {
  const targetCode = (groupCode || localStorage.getItem('unipulse_active_group') || 'CS2026').toUpperCase();
  const course = courses.value.find((c) => c.id === note.course_id);
  const res = await apiWithOfflineQueue(
    'share_note_outline',
    `/api/groups/${encodeURIComponent(targetCode)}/outlines`,
    'POST',
    {
      courseCode: note.course_id,
      courseName: course?.name || note.course_id,
      title: note.title,
      summary: '来自课件整理的一键 OCR 笔记分享',
      contentMd: note.ocr_text || note.title,
      imageData: note.image_data || '',
      authorId: currentUser.value.id,
      authorName: currentUser.value.name
    }
  );
  await refreshQueueCount();
  showToast(res.synced ? `已分享到学习组「${targetCode}」复习区！` : `已加入离线同步队列，联网后分享至「${targetCode}」`);
}

async function handleShareNoteToFeed(note) {
  await handlePublishPost({
    category: 'study',
    tagLabel: 'Note.',
    courseCode: note.course_id,
    title: note.title,
    content: note.ocr_text ? `【OCR 提取重点】\n${note.ocr_text}` : '分享一份课堂板书整理～',
    imageData: note.image_data || ''
  });
  activeView.value = 'channel';
}

// ==================== 学习组同步 ====================
async function handleSyncGroupDdl(localDdl) {
  await saveDeadline(localDdl);
  deadlines.value = await listDeadlines();
  showToast('已同步至你的个人日程 DDL 看板！');
}

async function handleCollectOutlineNote(note) {
  await saveCourseNote(note);
  notes.value = await listCourseNotes();
  showToast('已收藏到「课件整理」对应课程下！');
}

async function scheduleUserAlarms() {
  await Promise.all([
    ...deadlines.value.map((d) => syncDeadlineAlarm(d)),
    ...exams.value.map((ex) => syncExamAlarm(ex)),
    checkUpcomingReminders()
  ]);
}

// ==================== 登录、注册、注销与个人中心 ====================
async function handleAuthenticated(user) {
  currentUser.value = { ...user };
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(currentUser.value));
  setActiveStorageUser(user.id);
  activeView.value = 'channel';
  feedFilter.value = 'all';
  selectedPost.value = null;
  searchQuery.value = '';
  const snap = readFastSnapshot(user.id);
  courses.value = snap?.courses || [];
  deadlines.value = snap?.deadlines || [];
  exams.value = snap?.exams || [];
  posts.value = snap?.posts?.length ? snap.posts : buildOfflineFallbackPosts(user.id);
  showToast(`欢迎回来，${user.name}`);
  if (!wsClient) {
    setupSocket();
  } else {
    wsClient.reconnect();
  }
  fetchPosts();
  loadLocalState().then(() => scheduleUserAlarms());
}

async function handleLogout() {
  const ok = await nativeConfirm('退出登录', '确定退出当前账号吗？本地课程、日程与笔记数据将按账号安全保留。');
  if (!ok) return;
  localStorage.removeItem(AUTH_SESSION_KEY);
  currentUser.value = null;
  activeView.value = 'channel';
  selectedPost.value = null;
  composeOpen.value = false;
  closeLightbox();
  courses.value = [];
  deadlines.value = [];
  exams.value = [];
  notes.value = [];
  posts.value = [];
  showToast('已退出登录');
}

async function handleUpdateProfile(updated) {
  if (!currentUser.value) return;
  const merged = {
    ...currentUser.value,
    ...updated,
    avatar_text: (updated.avatar_text || updated.name || '友').trim().slice(-1)
  };
  currentUser.value = merged;
  showToast('个人资料已保存');
  syncUserProfileToCloud(merged, 'update_profile');
}

async function handleToggleUserCourse(courseCode) {
  if (!currentUser.value) return;
  const cur = new Set(currentUser.value.courses || []);
  if (cur.has(courseCode)) cur.delete(courseCode);
  else cur.add(courseCode);
  currentUser.value = { ...currentUser.value, courses: Array.from(cur) };
  showToast('已更新同课提醒配置');
  syncUserProfileToCloud(currentUser.value, 'update_courses');
}

function handleServerUrlUpdated(url) {
  wsClient?.reconnect();
  fetchPosts();
  showToast(`后端地址已切换至 ${url}`);
}

async function refreshQueueCount() {
  syncQueueCount.value = (await listSyncQueue()).length;
}

async function handleFlushSync() {
  const res = await flushSyncQueue();
  syncQueueCount.value = res.remainingCount;
  await fetchPosts();
  showToast(`同步完成：成功 ${res.successCount} 条，剩余 ${res.remainingCount} 条`);
}

async function handleExportBackup() {
  const backup = {
    version: '1.1.0',
    exportedAt: new Date().toISOString(),
    user: currentUser.value,
    courses: courses.value,
    deadlines: deadlines.value,
    exams: exams.value,
    notes: notes.value
  };
  try {
    const res = await exportTextFile(`UniPulse_Backup_${Date.now()}.json`, JSON.stringify(backup, null, 2));
    showToast(`完整备份导出成功：${res.path}`);
  } catch (err) {
    showToast(`导出失败：${err.message}`);
  }
}

async function handleImportBackup(backup) {
  try {
    const counts = await restoreBackupData(backup);
    if (backup.user && backup.user.id && backup.user.name) {
      currentUser.value = { ...backup.user };
      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(currentUser.value));
      setActiveStorageUser(currentUser.value.id);
    }
    await loadLocalState();
    for (const d of deadlines.value) {
      await syncDeadlineAlarm(d);
    }
    for (const e of exams.value) {
      await syncExamAlarm(e);
    }
    showToast(`已恢复备份：${counts.courses}门课 / ${counts.deadlines}个DDL / ${counts.exams}场考试 / ${counts.notes}份课件`);
  } catch (err) {
    showToast(`恢复失败：${err.message}`);
  }
}

// ==================== 实时 WebSocket 同课 DDL 原生提醒 ====================
function setupSocket() {
  wsClient = connectRealtimeSocket(
    async (msg) => {
      if (msg.type === 'shared_ddl_remind' || msg.type === 'shared_ddl_created') {
        if (!currentUser.value) return;
        const p = msg.payload || {};
        const myCourses = currentUser.value.courses || [];
        const matchSameCourse = myCourses.includes(p.course_code || p.courseCode);
        const senderName = p.senderName || p.author_name || '同学';
        const courseName = p.courseName || p.course_name || '共同课程';
        if (matchSameCourse && p.senderId !== currentUser.value.id && p.author_id !== currentUser.value.id) {
          const notifTitle = `同课 DDL 提醒 · ${courseName}`;
          const notifBody = `${senderName} 提醒你关注：${p.title}`;
          showToast(`${notifTitle}：${p.title}`);
          sendNativeNotification(notifTitle, notifBody, 'urgent');
        }
        if (p.senderId !== currentUser.value.id && p.author_id !== currentUser.value.id) {
          studyGroupRef.value?.reloadDebounced?.();
        }
      } else if (msg.type === 'post_created' || msg.type === 'post_updated' || msg.type === 'post_deleted') {
        if (msg.payload?.author_id !== currentUser.value?.id) {
          fetchPosts();
        }
        if (msg.type === 'post_deleted' && selectedPost.value?.id === msg.payload?.id) {
          closePostDetail();
        }
      } else if (msg.type === 'post_liked') {
        const { postId, likeCount } = msg.payload || {};
        const target = posts.value.find((p) => p.id === postId);
        if (target && typeof likeCount === 'number') {
          target.like_count = likeCount;
        }
      } else if (msg.type === 'comment_created') {
        const c = msg.payload;
        if (selectedPost.value && c && c.post_id === selectedPost.value.id) {
          if (!selectedComments.value.some((item) => item.id === c.id)) {
            selectedComments.value.push(c);
          }
          selectedPost.value.comment_count = selectedComments.value.length;
        }
      } else if (msg.type === 'comment_deleted') {
        const { id, postId } = msg.payload || {};
        if (selectedPost.value && selectedPost.value.id === postId) {
          selectedComments.value = selectedComments.value.filter((c) => c.id !== id && c.parent_id !== id);
          selectedPost.value.comment_count = selectedComments.value.length;
        }
      } else if (
        msg.type === 'shared_ddl_toggled' ||
        msg.type === 'shared_ddl_deleted' ||
        msg.type === 'outline_created' ||
        msg.type === 'outline_deleted'
      ) {
        if (msg.payload?.userId !== currentUser.value?.id && msg.payload?.author_id !== currentUser.value?.id) {
          studyGroupRef.value?.reloadDebounced?.();
        }
      } else if (msg.type === 'group_message_created') {
        const m = msg.payload;
        if (m && currentUser.value && m.sender_id !== currentUser.value.id) {
          studyGroupRef.value?.appendIncomingMessage?.(m);
          if (activeView.value !== 'groups') {
            showToast(`[#${m.group_code} 群聊] ${m.sender_name}：${String(m.content || '').slice(0, 22)}`);
          }
          if (m.reply_to_name === currentUser.value.name) {
            sendNativeNotification(`学习组新回复 · #${m.group_code}`, `${m.sender_name}：${m.content}`, 'study');
          }
        }
      } else if (msg.type === 'group_message_deleted') {
        studyGroupRef.value?.removeIncomingMessage?.(msg.payload?.id, msg.payload?.groupCode);
      }
    },
    (connected) => {
      wsConnected.value = connected;
      if (connected) {
        flushSyncQueue().then((r) => {
          syncQueueCount.value = r.remainingCount;
        });
      }
    }
  );
}

let reminderTimer = null;
let lastBackPressTs = 0;
let unsubUrlResolved = null;

function onAndroidBackButton(e) {
  e.preventDefault();
  if (!currentUser.value) {
    const now = Date.now();
    if (now - lastBackPressTs < 2000) navigator.app?.exitApp?.();
    else {
      lastBackPressTs = now;
      showToast('再按一次返回键退出 课伴 UniPulse');
    }
    return;
  }
  if (lightbox.src) {
    closeLightbox();
    return;
  }
  if (composeOpen.value) {
    closeComposeModal();
    return;
  }
  if (selectedPost.value) {
    closePostDetail();
    return;
  }
  if (navRef.value?.isOpen?.()) {
    navRef.value.closeDrawer();
    return;
  }
  if (activeView.value !== 'channel') {
    activeView.value = 'channel';
    return;
  }
  if (searchQuery.value.trim()) {
    searchQuery.value = '';
    return;
  }
  const now = Date.now();
  if (now - lastBackPressTs < 2000) {
    navigator.app?.exitApp?.();
  } else {
    lastBackPressTs = now;
    showToast('再按一次返回键退出 课伴 UniPulse');
  }
}

onMounted(() => {
  if (currentUser.value?.id) {
    setActiveStorageUser(currentUser.value.id);
    setupSocket();
    fetchPosts();
  }

  (async () => {
    await waitForDeviceReady();
    await initLocalStorage();
    if (currentUser.value?.id) {
      setActiveStorageUser(currentUser.value.id);
      await loadLocalState();
      scheduleUserAlarms();
    }
  })();

  unsubUrlResolved = onServerUrlResolved(() => {
    wsClient?.reconnect();
  });

  reminderTimer = setInterval(() => {
    if (currentUser.value) {
      checkUpcomingReminders();
    }
  }, 60000);

  document.addEventListener('backbutton', onAndroidBackButton, false);
  window.addEventListener('online', handleFlushSync);
  window.addEventListener('resize', onWindowResize);
});

onUnmounted(() => {
  if (toastTimer) clearTimeout(toastTimer);
  if (reminderTimer) clearInterval(reminderTimer);
  if (unsubUrlResolved) unsubUrlResolved();
  wsClient?.close();
  document.removeEventListener('backbutton', onAndroidBackButton, false);
  window.removeEventListener('online', handleFlushSync);
  window.removeEventListener('resize', onWindowResize);
});
</script>
