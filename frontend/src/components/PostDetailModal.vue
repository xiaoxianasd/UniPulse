<template>
  <div v-if="post" ref="backdropRef" class="glass-backdrop" @click.self="closeSmoothly">
    <div ref="winRef" class="glass-window">
      <!-- 顶部栏：极简等宽标签 + 右上角招牌青色圆关闭钮 -->
      <div class="glass-window-bar">
        <div class="glass-window-label">
          <span>{{ (post.tag_label || 'PIC').replace('.', '').toUpperCase() }} // DETAIL</span>
          <span v-if="post.course_code" style="padding:1px 7px;border-radius:2px;background:#1a5cff;color:#ffffff;font-weight:700">
            {{ courseNameOf(post.course_code) }}
          </span>
        </div>
        <button type="button" class="cyan-close-btn" @click="closeSmoothly" title="关闭详情">×</button>
      </div>

      <div class="glass-window-body">
        <div class="post-detail-layout">
          <!-- 左侧/上方大图区 -->
          <div v-if="post.image_data" class="post-detail-media" @click="$emit('preview-image', { src: post.image_data, title: post.title })">
            <img :src="post.image_data" :alt="post.title" style="cursor:zoom-in" />
          </div>

          <!-- 右侧/下方正文 + 关注 + 点赞 + 竖线评论区 -->
          <div class="post-detail-content" :style="!post.image_data ? 'width:100%' : ''">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="avatar-dot lg" :style="{ background: post.author_color || '#25C7C1' }">
                  {{ post.author_avatar || '友' }}
                </span>
                <div>
                  <div style="font-size:14px;font-weight:700;color:var(--up-ink)">{{ post.author_name }}</div>
                  <div style="font-family:var(--up-mono);font-size:11px;color:var(--up-ink-mute)">
                    {{ formatRelativeTime(post.created_at) }}
                  </div>
                </div>
              </div>

              <button
                v-if="post.author_id !== currentUser.id"
                type="button"
                class="follow-chip"
                :class="{ following: post.author_followed }"
                @click="$emit('toggle-follow', post.author_id)"
              >
                {{ post.author_followed ? '已关注' : '+ 关注' }}
              </button>
            </div>

            <h2 style="margin:0 0 8px;font-size:17px;line-height:1.4;color:var(--up-ink)">
              {{ post.title }}
            </h2>

            <p style="margin:0 0 14px;font-size:13.5px;line-height:1.68;color:#2c3540;white-space:pre-wrap">
              {{ post.content }}
            </p>

            <!-- 经典圆形线框点赞按钮 -->
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
              <button
                type="button"
                class="ricc-like-btn"
                :class="{ liked: post.liked_by_me }"
                @click="$emit('toggle-like', post)"
              >
                <span class="ricc-like-circle">
                  <svg width="14" height="14" viewBox="0 0 24 24" :fill="post.liked_by_me ? '#1A5CFF' : 'none'" :stroke="post.liked_by_me ? '#1A5CFF' : '#545e6b'" stroke-width="2">
                    <path d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.7 5.2 6.3 4.5c2.2-.4 4.3.6 5.7 2.3 1.4-1.7 3.5-2.7 5.7-2.3 3.6.7 5.2 4.6 3.5 7.8C19 16.4 12 21 12 21z" />
                  </svg>
                </span>
                <span>{{ post.liked_by_me ? '已点赞' : '点赞' }} ({{ post.like_count || 0 }})</span>
              </button>

              <div v-if="post.author_id === currentUser.id" style="display:flex;align-items:center;gap:12px">
                <button
                  type="button"
                  class="comment-op-btn"
                  style="color:var(--up-blue)"
                  @click="$emit('edit-post', post)"
                >
                  编辑动态
                </button>
                <button
                  type="button"
                  class="comment-op-btn"
                  style="color:#ef4444"
                  @click="$emit('delete-post', post.id)"
                >
                  删除帖子
                </button>
              </div>
            </div>

            <CommentThread
              :comments="comments"
              :submitting="commentSubmitting"
              :current-user="currentUser"
              @submit-comment="(payload) => $emit('submit-comment', payload)"
              @like-comment="(c) => $emit('like-comment', c)"
              @delete-comment="(c) => $emit('delete-comment', c)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue';
import CommentThread from './CommentThread.vue';
import { formatRelativeTime } from '../utils/time.js';

const props = defineProps({
  post: { type: Object, default: null },
  originRect: { type: Object, default: null },
  comments: { type: Array, default: () => [] },
  commentSubmitting: { type: Boolean, default: false },
  currentUser: { type: Object, required: true },
  courses: { type: Array, default: () => [] }
});

const emit = defineEmits(['close', 'toggle-like', 'toggle-follow', 'submit-comment', 'like-comment', 'delete-comment', 'edit-post', 'delete-post', 'preview-image']);

const winRef = ref(null);
const backdropRef = ref(null);
let closing = false;

function courseNameOf(code) {
  const found = props.courses.find((c) => c.id === code || c.code === code);
  return found ? found.name : code;
}

// GPU 合成线程 Web Animations API 60fps FLIP 平滑放大展开
watch(
  () => props.post,
  async (val) => {
    if (!val) return;
    closing = false;
    await nextTick();
    const el = winRef.value;
    const bg = backdropRef.value;
    if (!el) return;

    if (bg && bg.animate) {
      bg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out', fill: 'both' });
    }

    if (props.originRect && el.animate) {
      const target = el.getBoundingClientRect();
      const dx = props.originRect.left + props.originRect.width / 2 - (target.left + target.width / 2);
      const dy = props.originRect.top + props.originRect.height / 2 - (target.top + target.height / 2);
      const sx = Math.max(0.26, Math.min(0.9, props.originRect.width / Math.max(1, target.width)));
      const sy = Math.max(0.26, Math.min(0.9, props.originRect.height / Math.max(1, target.height)));

      el.animate(
        [
          { opacity: 0.45, transform: `translate3d(${dx}px, ${dy}px, 0) scale3d(${sx}, ${sy}, 1)` },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)' }
        ],
        {
          duration: 270,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both'
        }
      );
    } else if (el.animate) {
      el.animate(
        [
          { opacity: 0, transform: 'scale3d(0.92, 0.92, 1)' },
          { opacity: 1, transform: 'scale3d(1, 1, 1)' }
        ],
        {
          duration: 220,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both'
        }
      );
    }
  },
  { immediate: true }
);

function closeSmoothly() {
  if (closing) return;
  closing = true;
  const el = winRef.value;
  const bg = backdropRef.value;
  if (bg && bg.animate) {
    bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
  }
  if (el && el.animate) {
    const anim = el.animate(
      [
        { opacity: 1, transform: 'scale3d(1, 1, 1)' },
        { opacity: 0, transform: 'scale3d(0.91, 0.91, 1)' }
      ],
      { duration: 180, easing: 'ease-in', fill: 'forwards' }
    );
    anim.onfinish = () => emit('close');
  } else {
    emit('close');
  }
}
</script>
