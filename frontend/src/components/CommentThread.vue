<template>
  <div class="comments-section">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
      <span style="font-family:var(--up-mono);font-size:12px;font-weight:700;color:var(--up-ink)">
        THREAD COMMENTS ({{ comments.length }})
      </span>
      <span style="font-size:11px;color:var(--up-ink-mute)">竖线连接主评论与回复</span>
    </div>

    <div v-if="roots.length === 0" style="font-size:12.5px;color:var(--up-ink-mute);padding:10px 0">
      还没有讨论，发一条评论开启对话吧～
    </div>

    <!-- Twitter / GitHub 竖线层级评论流 -->
    <div v-for="root in roots" :key="root.id" class="thread-node">
      <div class="thread-row">
        <div class="thread-spine-col">
          <span class="avatar-dot" :style="{ background: root.author_color || '#25C7C1' }">
            {{ root.author_avatar || '友' }}
          </span>
          <div v-if="root.children.length > 0" class="thread-vertical-line"></div>
        </div>

        <div class="thread-body-col">
          <div class="comment-header">
            <span class="comment-author">{{ root.author_name }}</span>
            <span class="comment-time">{{ formatRelativeTime(root.created_at) }}</span>
          </div>
          <p class="comment-text">{{ root.content }}</p>
          <div class="comment-ops">
            <button type="button" class="comment-op-btn" @click="startReply(root, root.id)">
              回复
            </button>
            <button type="button" class="comment-op-btn" @click="$emit('like-comment', root)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.7 5.2 6.3 4.5c2.2-.4 4.3.6 5.7 2.3 1.4-1.7 3.5-2.7 5.7-2.3 3.6.7 5.2 4.6 3.5 7.8C19 16.4 12 21 12 21z" />
              </svg>
              <span>{{ root.likes || 0 }}</span>
            </button>
            <button
              v-if="currentUser && root.author_id === currentUser.id"
              type="button"
              class="comment-op-btn"
              style="color:#ef4444"
              @click="$emit('delete-comment', root)"
            >
              删除
            </button>
          </div>
        </div>
      </div>

      <!-- 挂载在主竖线上的子回复分支 -->
      <div v-if="root.children.length > 0" class="thread-children">
        <div v-for="child in root.children" :key="child.id" class="thread-child-item">
          <div class="comment-header">
            <span class="avatar-dot" style="width:20px;height:20px;font-size:10px" :style="{ background: child.author_color || '#3B82F6' }">
              {{ child.author_avatar || '友' }}
            </span>
            <span class="comment-author">{{ child.author_name }}</span>
            <span v-if="child.reply_to_user" class="comment-reply-badge">
              回复 @{{ child.reply_to_user }}
            </span>
            <span class="comment-time">{{ formatRelativeTime(child.created_at) }}</span>
          </div>
          <p class="comment-text">{{ child.content }}</p>
          <div class="comment-ops">
            <button type="button" class="comment-op-btn" @click="startReply(child, root.id)">
              回复
            </button>
            <button type="button" class="comment-op-btn" @click="$emit('like-comment', child)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.7 5.2 6.3 4.5c2.2-.4 4.3.6 5.7 2.3 1.4-1.7 3.5-2.7 5.7-2.3 3.6.7 5.2 4.6 3.5 7.8C19 16.4 12 21 12 21z" />
              </svg>
              <span>{{ child.likes || 0 }}</span>
            </button>
            <button
              v-if="currentUser && child.author_id === currentUser.id"
              type="button"
              class="comment-op-btn"
              style="color:#ef4444"
              @click="$emit('delete-comment', child)"
            >
              删除
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 评论输入区 -->
    <div class="comment-composer">
      <div v-if="replyState" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-size:11.5px;color:var(--up-cyan-dark);font-weight:600">
        <span>正在回复 @{{ replyState.targetUser }}</span>
        <button type="button" class="comment-op-btn" style="color:#ef4444" @click="replyState = null">取消</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <input
          v-model="draft"
          type="text"
          class="up-input"
          :placeholder="replyState ? `回复 @${replyState.targetUser}...` : '写下你的评论（支持竖线盖楼回复）...'"
          @keyup.enter="submit"
        />
        <button type="button" class="up-btn up-btn-primary" style="flex-shrink:0" :disabled="!draft.trim() || submitting" @click="submit">
          发送
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { formatRelativeTime } from '../utils/time.js';

const props = defineProps({
  comments: { type: Array, default: () => [] },
  submitting: { type: Boolean, default: false },
  currentUser: { type: Object, default: null }
});

const emit = defineEmits(['submit-comment', 'like-comment', 'delete-comment']);

const draft = ref('');
const replyState = ref(null);

// 把评论整理成根评论 + 所有子回复挂在对应根线程竖线下
const roots = computed(() => {
  const byId = new Map();
  props.comments.forEach((c) => byId.set(c.id, c));

  function findRootId(item) {
    let cur = item;
    let guard = 0;
    while (cur.parent_id && byId.has(cur.parent_id) && guard < 12) {
      cur = byId.get(cur.parent_id);
      guard++;
    }
    return cur.id;
  }

  const rootList = [];
  const childrenMap = new Map();

  for (const c of props.comments) {
    if (!c.parent_id || !byId.has(c.parent_id)) {
      rootList.push({ ...c, children: [] });
    } else {
      const rId = findRootId(c);
      if (!childrenMap.has(rId)) childrenMap.set(rId, []);
      childrenMap.get(rId).push(c);
    }
  }

  return rootList.map((r) => ({
    ...r,
    children: childrenMap.get(r.id) || []
  }));
});

function startReply(targetComment, rootId) {
  replyState.value = {
    parentId: rootId,
    replyToUser: targetComment.author_name,
    targetUser: targetComment.author_name
  };
}

function submit() {
  const text = draft.value.trim();
  if (!text) return;
  emit('submit-comment', {
    content: text,
    parentId: replyState.value ? replyState.value.parentId : '',
    replyToUser: replyState.value ? replyState.value.replyToUser : ''
  });
  draft.value = '';
  replyState.value = null;
}
</script>
