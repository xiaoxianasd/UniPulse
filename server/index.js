const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const express = require('express');
const cors = require('cors');
const { WebSocketServer } = require('ws');
const { initDatabase, queryAll, queryOne, runSql, hashPassword } = require('./db');

const PORT = process.env.PORT || 3001;
const app = express();

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 静态托管前端构建产物或 cordova-app/www，支持电脑浏览器打开同一地址充当“同学端”实时演示
const wwwDir = path.join(__dirname, '..', 'cordova-app', 'www');
const distDir = path.join(__dirname, '..', 'frontend', 'dist');
const staticOpts = {
  setHeaders(res, filePath) {
    if (path.basename(filePath) === 'index.html') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
  }
};
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, staticOpts));
} else if (fs.existsSync(wwwDir)) {
  app.use(express.static(wwwDir, staticOpts));
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const wsClients = new Set();

wss.on('connection', (ws) => {
  wsClients.add(ws);
  ws.send(JSON.stringify({ type: 'connected', ts: Date.now() }));
  ws.on('close', () => wsClients.delete(ws));
});

function broadcast(eventType, payload) {
  const msg = JSON.stringify({ type: eventType, payload, ts: Date.now() });
  for (const client of wsClients) {
    if (client.readyState === 1) {
      client.send(msg);
    }
  }
}

function uid(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getLocalIpv4List() {
  const ifaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'UniPulse Server',
    ts: Date.now(),
    wsClients: wsClients.size,
    localIps: getLocalIpv4List()
  });
});

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return {
    ...rest,
    courses: JSON.parse(u.courses_json || '[]')
  };
}

// 真实注册（学号/账号 + 密码）
app.post('/api/auth/register', (req, res) => {
  const { account, password, name, bio, avatarColor, courses } = req.body || {};
  const cleanAccount = String(account || '').trim();
  const cleanName = String(name || '').trim();
  const cleanPwd = String(password || '');
  if (cleanAccount.length < 3) {
    return res.status(400).json({ error: '学号或登录账号至少 3 个字符' });
  }
  if (!cleanName) {
    return res.status(400).json({ error: '请填写姓名或昵称' });
  }
  if (cleanPwd.length < 6) {
    return res.status(400).json({ error: '密码长度至少需要 6 位' });
  }
  const dup = queryOne('SELECT id FROM users WHERE student_no = ?', [cleanAccount]);
  if (dup) {
    return res.status(409).json({ error: '该学号/账号已注册，请直接登录' });
  }

  const userId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const color = avatarColor || '#25C7C1';
  const avatarText = cleanName.slice(-1);
  const coursesJson = JSON.stringify(Array.isArray(courses) ? courses : []);
  runSql(
    `INSERT INTO users (id, name, student_no, password_hash, avatar_color, avatar_text, bio, courses_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, cleanName, cleanAccount, hashPassword(cleanPwd), color, avatarText, String(bio || '').trim() || 'UniPulse 校园用户', coursesJson, Date.now()]
  );

  const created = queryOne('SELECT * FROM users WHERE id = ?', [userId]);
  res.json({ user: sanitizeUser(created) });
});

// 账号密码登录
app.post('/api/auth/signin', (req, res) => {
  const { account, password } = req.body || {};
  const cleanAccount = String(account || '').trim();
  const cleanPwd = String(password || '');
  if (!cleanAccount || !cleanPwd) {
    return res.status(400).json({ error: '请输入账号和密码' });
  }
  const user = queryOne('SELECT * FROM users WHERE student_no = ? OR name = ? LIMIT 1', [cleanAccount, cleanAccount]);
  if (!user) {
    return res.status(401).json({ error: '账号不存在，请先注册' });
  }
  if (user.password_hash !== hashPassword(cleanPwd)) {
    return res.status(401).json({ error: '密码错误，请重新输入' });
  }
  res.json({ user: sanitizeUser(user) });
});

// 修改密码
app.post('/api/auth/change-password', (req, res) => {
  const { userId, oldPassword, newPassword } = req.body || {};
  const cleanOld = String(oldPassword || '');
  const cleanNew = String(newPassword || '');
  if (!userId || !cleanOld || cleanNew.length < 6) {
    return res.status(400).json({ error: '请输入当前密码，且新密码至少 6 位' });
  }
  const user = queryOne('SELECT * FROM users WHERE id = ?', [String(userId)]);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }
  if (user.password_hash !== hashPassword(cleanOld)) {
    return res.status(400).json({ error: '当前密码不正确' });
  }
  runSql('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(cleanNew), user.id]);
  res.json({ ok: true });
});

// 用户资料与已选课程同步（支持离线注册后补同步）
app.post('/api/auth/login', (req, res) => {
  const { id, name, studentNo, passwordHash, avatarColor, avatarText, bio, courses } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: '昵称不能为空' });
  }
  const userId = id && String(id).trim() ? String(id).trim() : uid('u');
  const existing = queryOne('SELECT * FROM users WHERE id = ?', [userId]);
  const cleanName = String(name).trim();
  const textAvatar = (avatarText && String(avatarText).trim()) || cleanName.slice(-1);
  const color = avatarColor || (existing ? existing.avatar_color : '#25C7C1');
  const coursesJson = JSON.stringify(Array.isArray(courses) ? courses : (existing ? JSON.parse(existing.courses_json || '[]') : []));

  if (existing) {
    runSql(
      'UPDATE users SET name = ?, student_no = ?, avatar_color = ?, avatar_text = ?, bio = ?, courses_json = ? WHERE id = ?',
      [cleanName, studentNo ?? existing.student_no, color, textAvatar, bio ?? existing.bio, coursesJson, userId]
    );
  } else {
    runSql(
      'INSERT INTO users (id, name, student_no, password_hash, avatar_color, avatar_text, bio, courses_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [userId, cleanName, studentNo || '', passwordHash || hashPassword('123456'), color, textAvatar, bio || 'UniPulse 校园用户', coursesJson, Date.now()]
    );
  }

  const user = queryOne('SELECT * FROM users WHERE id = ?', [userId]);
  res.json({ user: sanitizeUser(user) });
});

// 获取用户列表
app.get('/api/users', (req, res) => {
  const users = queryAll('SELECT * FROM users ORDER BY created_at ASC').map(sanitizeUser);
  res.json({ users });
});

// 获取帖子流（支持 filter=all|liked|following|study|life）
app.get('/api/posts', (req, res) => {
  const userId = req.query.userId || 'u_wangkai';
  const filter = req.query.filter || 'all';

  let rows = queryAll('SELECT * FROM posts ORDER BY created_at DESC');
  const likedRows = queryAll('SELECT post_id FROM post_likes WHERE user_id = ?', [userId]);
  const likedSet = new Set(likedRows.map((r) => r.post_id));

  const followRows = queryAll('SELECT followee_id FROM follows WHERE follower_id = ?', [userId]);
  const followSet = new Set(followRows.map((r) => r.followee_id));

  const enriched = rows.map((p) => {
    const likeCnt = queryOne('SELECT COUNT(*) as cnt FROM post_likes WHERE post_id = ?', [p.id]);
    const cmtCnt = queryOne('SELECT COUNT(*) as cnt FROM comments WHERE post_id = ?', [p.id]);
    return {
      ...p,
      like_count: likeCnt ? likeCnt.cnt : 0,
      comment_count: cmtCnt ? cmtCnt.cnt : 0,
      liked_by_me: likedSet.has(p.id),
      author_followed: followSet.has(p.author_id)
    };
  });

  const filtered = enriched.filter((p) => {
    if (filter === 'liked') return p.liked_by_me;
    if (filter === 'following') return p.author_followed || p.author_id === userId;
    if (filter === 'study') return p.category === 'study';
    if (filter === 'life') return p.category === 'life';
    return true;
  });

  res.json({ posts: filtered, total: enriched.length });
});

// 发布新帖子
app.post('/api/posts', (req, res) => {
  const {
    id, authorId, authorName, authorAvatar, authorColor,
    tagLabel, category, courseCode, title, content, imageData
  } = req.body || {};

  if (!title || !content) {
    return res.status(400).json({ error: '标题和正文不能为空' });
  }

  const postId = id || uid('post');
  const createdAt = Date.now();
  runSql(
    `INSERT OR REPLACE INTO posts
     (id, author_id, author_name, author_avatar, author_color, tag_label, category, course_code, title, content, image_data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      postId,
      authorId || 'u_wangkai',
      authorName || '王凯',
      authorAvatar || '凯',
      authorColor || '#25C7C1',
      tagLabel || (category === 'study' ? 'Note.' : 'Pic.'),
      category || 'life',
      courseCode || '',
      title,
      content,
      imageData || '',
      createdAt
    ]
  );

  const created = queryOne('SELECT * FROM posts WHERE id = ?', [postId]);
  const full = { ...created, like_count: 0, comment_count: 0, liked_by_me: false, author_followed: false };
  broadcast('post_created', full);
  res.json({ post: full });
});

// 编辑帖子
app.put('/api/posts/:id', (req, res) => {
  const { id } = req.params;
  const { category, tagLabel, courseCode, title, content, imageData } = req.body || {};
  const existing = queryOne('SELECT * FROM posts WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: '动态不存在' });
  }
  if (!title || !content) {
    return res.status(400).json({ error: '标题和正文不能为空' });
  }
  runSql(
    `UPDATE posts SET tag_label = ?, category = ?, course_code = ?, title = ?, content = ?, image_data = ? WHERE id = ?`,
    [
      tagLabel || existing.tag_label,
      category || existing.category,
      courseCode ?? existing.course_code,
      String(title).trim(),
      String(content).trim(),
      imageData ?? existing.image_data,
      id
    ]
  );
  const updated = queryOne('SELECT * FROM posts WHERE id = ?', [id]);
  const likeCnt = queryOne('SELECT COUNT(*) as cnt FROM post_likes WHERE post_id = ?', [id]);
  const cmtCnt = queryOne('SELECT COUNT(*) as cnt FROM comments WHERE post_id = ?', [id]);
  const full = {
    ...updated,
    like_count: likeCnt ? likeCnt.cnt : 0,
    comment_count: cmtCnt ? cmtCnt.cnt : 0
  };
  broadcast('post_updated', full);
  res.json({ post: full });
});

// 删除帖子
app.delete('/api/posts/:id', (req, res) => {
  const { id } = req.params;
  runSql('DELETE FROM posts WHERE id = ?', [id]);
  runSql('DELETE FROM comments WHERE post_id = ?', [id]);
  runSql('DELETE FROM post_likes WHERE post_id = ?', [id]);
  broadcast('post_deleted', { id });
  res.json({ ok: true });
});

// 点赞/取消点赞帖子
app.post('/api/posts/:id/like', (req, res) => {
  const { id } = req.params;
  const userId = (req.body && req.body.userId) || 'u_wangkai';
  const existing = queryOne('SELECT * FROM post_likes WHERE post_id = ? AND user_id = ?', [id, userId]);
  let liked = false;
  if (existing) {
    runSql('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?', [id, userId]);
    liked = false;
  } else {
    runSql('INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', [id, userId, Date.now()]);
    liked = true;
  }
  const cnt = queryOne('SELECT COUNT(*) as cnt FROM post_likes WHERE post_id = ?', [id]);
  const likeCount = cnt ? cnt.cnt : 0;
  broadcast('post_liked', { postId: id, likeCount });
  res.json({ postId: id, liked, likeCount });
});

// 获取某篇帖子下的评论（前端与后端均按平铺+树形返回）
app.get('/api/posts/:id/comments', (req, res) => {
  const { id } = req.params;
  const comments = queryAll('SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC', [id]);
  res.json({ comments });
});

// 发表评论或楼中楼回复
app.post('/api/posts/:id/comments', (req, res) => {
  const { id } = req.params;
  const { parentId, replyToUser, authorId, authorName, authorAvatar, authorColor, content } = req.body || {};
  if (!content || !String(content).trim()) {
    return res.status(400).json({ error: '评论内容不能为空' });
  }
  const commentId = uid('c');
  const createdAt = Date.now();
  runSql(
    `INSERT INTO comments
     (id, post_id, parent_id, reply_to_user, author_id, author_name, author_avatar, author_color, content, likes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      commentId,
      id,
      parentId || '',
      replyToUser || '',
      authorId || 'u_wangkai',
      authorName || '王凯',
      authorAvatar || '凯',
      authorColor || '#25C7C1',
      String(content).trim(),
      createdAt
    ]
  );
  const created = queryOne('SELECT * FROM comments WHERE id = ?', [commentId]);
  broadcast('comment_created', created);
  res.json({ comment: created });
});

// 评论点赞
app.post('/api/comments/:id/like', (req, res) => {
  const { id } = req.params;
  runSql('UPDATE comments SET likes = likes + 1 WHERE id = ?', [id]);
  const updated = queryOne('SELECT * FROM comments WHERE id = ?', [id]);
  res.json({ comment: updated });
});

// 删除评论（含其子回复）
app.delete('/api/comments/:id', (req, res) => {
  const { id } = req.params;
  const existing = queryOne('SELECT * FROM comments WHERE id = ?', [id]);
  runSql('DELETE FROM comments WHERE id = ? OR parent_id = ?', [id, id]);
  broadcast('comment_deleted', { id, postId: existing ? existing.post_id : '' });
  res.json({ ok: true });
});

// 关注/取消关注作者
app.get('/api/follows', (req, res) => {
  const userId = req.query.userId || 'u_wangkai';
  const rows = queryAll(
    `SELECT f.followee_id, u.name, u.avatar_text, u.avatar_color, u.bio
     FROM follows f LEFT JOIN users u ON f.followee_id = u.id
     WHERE f.follower_id = ?`,
    [userId]
  );
  res.json({ follows: rows });
});

app.post('/api/follows/toggle', (req, res) => {
  const { followerId, followeeId } = req.body || {};
  if (!followerId || !followeeId || followerId === followeeId) {
    return res.status(400).json({ error: '关注参数无效' });
  }
  const existing = queryOne('SELECT * FROM follows WHERE follower_id = ? AND followee_id = ?', [followerId, followeeId]);
  let following = false;
  if (existing) {
    runSql('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?', [followerId, followeeId]);
    following = false;
  } else {
    runSql('INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)', [followerId, followeeId, Date.now()]);
    following = true;
  }
  res.json({ followeeId, following });
});

// ==================== 学习小组 & 同课 DDL 联动 ====================

app.get('/api/groups', (req, res) => {
  const userId = req.query.userId || 'u_wangkai';
  const groups = queryAll('SELECT * FROM study_groups ORDER BY created_at DESC').map((g) => {
    const members = queryAll('SELECT * FROM group_members WHERE group_code = ?', [g.code]).map((m) => ({
      ...m,
      courses: JSON.parse(m.courses_json || '[]')
    }));
    const joined = members.some((m) => m.user_id === userId);
    const ddlCount = queryOne('SELECT COUNT(*) as cnt FROM shared_ddls WHERE group_code = ?', [g.code]);
    const outlineCount = queryOne('SELECT COUNT(*) as cnt FROM study_outlines WHERE group_code = ?', [g.code]);
    const msgCount = queryOne('SELECT COUNT(*) as cnt FROM group_messages WHERE group_code = ?', [g.code]);
    return {
      ...g,
      joined,
      memberCount: members.length,
      members,
      ddlCount: ddlCount ? ddlCount.cnt : 0,
      outlineCount: outlineCount ? outlineCount.cnt : 0,
      messageCount: msgCount ? msgCount.cnt : 0
    };
  });
  res.json({ groups });
});

app.post('/api/groups', (req, res) => {
  const { name, description, ownerId, ownerName, avatarText, avatarColor, courses } = req.body || {};
  if (!name) return res.status(400).json({ error: '小组名称不能为空' });
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const now = Date.now();
  runSql('INSERT INTO study_groups (code, name, description, owner_id, created_at) VALUES (?, ?, ?, ?, ?)', [
    code, name.trim(), description || '同课共学与复习资料共享组', ownerId || 'u_wangkai', now
  ]);
  runSql(
    'INSERT OR REPLACE INTO group_members (group_code, user_id, user_name, avatar_text, avatar_color, courses_json, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [code, ownerId || 'u_wangkai', ownerName || '王凯', avatarText || '凯', avatarColor || '#25C7C1', JSON.stringify(courses || []), now]
  );
  res.json({ code, name });
});

app.post('/api/groups/join', (req, res) => {
  const { code, userId, userName, avatarText, avatarColor, courses } = req.body || {};
  const cleanCode = String(code || '').trim().toUpperCase();
  const group = queryOne('SELECT * FROM study_groups WHERE code = ?', [cleanCode]);
  if (!group) {
    return res.status(404).json({ error: `未找到邀请码为 ${cleanCode} 的学习小组` });
  }
  runSql(
    'INSERT OR REPLACE INTO group_members (group_code, user_id, user_name, avatar_text, avatar_color, courses_json, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [cleanCode, userId || 'u_wangkai', userName || '王凯', avatarText || '凯', avatarColor || '#25C7C1', JSON.stringify(courses || ['MOBILE_DEV', 'OS_SYS']), Date.now()]
  );
  res.json({ group });
});

app.post('/api/groups/:code/leave', (req, res) => {
  const cleanCode = String(req.params.code || '').trim().toUpperCase();
  const { userId } = req.body || {};
  if (!userId) return res.status(400).json({ error: '缺少 userId' });
  runSql('DELETE FROM group_members WHERE group_code = ? AND user_id = ?', [cleanCode, userId]);
  res.json({ ok: true, code: cleanCode });
});

// 获取群内同课 DDL 列表及组内成员完成率
app.get('/api/groups/:code/ddls', (req, res) => {
  const { code } = req.params;
  const userId = req.query.userId || 'u_wangkai';
  const members = queryAll('SELECT * FROM group_members WHERE group_code = ?', [code]).map((m) => ({
    ...m,
    courses: JSON.parse(m.courses_json || '[]')
  }));

  const ddls = queryAll('SELECT * FROM shared_ddls WHERE group_code = ? ORDER BY due_at ASC', [code]).map((d) => {
    const sameCourseMembers = members.filter((m) => m.courses.includes(d.course_code));
    const targetTotal = Math.max(sameCourseMembers.length, 1);
    const completions = queryAll('SELECT * FROM shared_ddl_completions WHERE ddl_id = ?', [d.id]);
    const completedByMe = completions.some((c) => c.user_id === userId);
    return {
      ...d,
      sameCourseMembers: sameCourseMembers.map((m) => m.user_name),
      targetTotal,
      completedCount: completions.length,
      completions,
      completedByMe
    };
  });
  res.json({ ddls });
});

// 发布一条同课公共 DDL，并向群内选了该课的成员实时推送
app.post('/api/groups/:code/ddls', (req, res) => {
  const { code } = req.params;
  const { courseCode, courseName, title, dueAt, priority, note, authorId, authorName } = req.body || {};
  if (!title || !dueAt) return res.status(400).json({ error: '任务标题和截止时间不能为空' });
  const id = uid('sddl');
  const now = Date.now();
  runSql(
    `INSERT INTO shared_ddls (id, group_code, course_code, course_name, title, due_at, priority, note, author_id, author_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, code, courseCode || 'MOBILE_DEV', courseName || '移动应用开发实训', title.trim(), Number(dueAt), priority || 'high', note || '', authorId || 'u_wangkai', authorName || '王凯', now]
  );
  const created = queryOne('SELECT * FROM shared_ddls WHERE id = ?', [id]);
  broadcast('shared_ddl_created', created);
  res.json({ ddl: created });
});

// 组员勾选/取消完成同课 DDL
app.post('/api/shared-ddls/:id/toggle', (req, res) => {
  const { id } = req.params;
  const { userId, userName, completed } = req.body || {};
  const uidVal = userId || 'u_wangkai';
  const existing = queryOne('SELECT * FROM shared_ddl_completions WHERE ddl_id = ? AND user_id = ?', [id, uidVal]);
  let isCompleted = false;
  if (typeof completed === 'boolean') {
    if (completed && !existing) {
      runSql('INSERT INTO shared_ddl_completions (ddl_id, user_id, user_name, completed_at) VALUES (?, ?, ?, ?)', [id, uidVal, userName || '同学', Date.now()]);
    } else if (!completed && existing) {
      runSql('DELETE FROM shared_ddl_completions WHERE ddl_id = ? AND user_id = ?', [id, uidVal]);
    }
    isCompleted = completed;
  } else if (existing) {
    runSql('DELETE FROM shared_ddl_completions WHERE ddl_id = ? AND user_id = ?', [id, uidVal]);
    isCompleted = false;
  } else {
    runSql('INSERT INTO shared_ddl_completions (ddl_id, user_id, user_name, completed_at) VALUES (?, ?, ?, ?)', [id, uidVal, userName || '同学', Date.now()]);
    isCompleted = true;
  }
  broadcast('shared_ddl_toggled', { ddlId: id, userId: uidVal, userName, completed: isCompleted });
  res.json({ ddlId: id, completed: isCompleted });
});

// 一键提醒同课同学（触发 WebSocket 实时广播 + Android 原生系统通知栏提醒）
app.post('/api/shared-ddls/:id/remind', (req, res) => {
  const { id } = req.params;
  const { senderId, senderName } = req.body || {};
  const ddl = queryOne('SELECT * FROM shared_ddls WHERE id = ?', [id]);
  if (!ddl) return res.status(404).json({ error: '未找到该同课 DDL' });

  const payload = {
    ddlId: ddl.id,
    groupCode: ddl.group_code,
    courseCode: ddl.course_code,
    courseName: ddl.course_name,
    title: ddl.title,
    dueAt: ddl.due_at,
    senderId: senderId || 'u_linxi',
    senderName: senderName || '同课同学'
  };
  broadcast('shared_ddl_remind', payload);
  res.json({ ok: true, payload });
});

// 删除同课共享 DDL
app.delete('/api/shared-ddls/:id', (req, res) => {
  const { id } = req.params;
  const existing = queryOne('SELECT * FROM shared_ddls WHERE id = ?', [id]);
  runSql('DELETE FROM shared_ddls WHERE id = ?', [id]);
  runSql('DELETE FROM shared_ddl_completions WHERE ddl_id = ?', [id]);
  broadcast('shared_ddl_deleted', { id, groupCode: existing ? existing.group_code : '' });
  res.json({ ok: true });
});

// 获取复习大纲与知识点分享
app.get('/api/groups/:code/outlines', (req, res) => {
  const { code } = req.params;
  const courseCode = req.query.courseCode || '';
  let rows;
  if (courseCode) {
    rows = queryAll('SELECT * FROM study_outlines WHERE group_code = ? AND course_code = ? ORDER BY created_at DESC', [code, courseCode]);
  } else {
    rows = queryAll('SELECT * FROM study_outlines WHERE group_code = ? ORDER BY created_at DESC', [code]);
  }
  res.json({ outlines: rows });
});

// 发布复习大纲/知识点
app.post('/api/groups/:code/outlines', (req, res) => {
  const { code } = req.params;
  const { courseCode, courseName, title, summary, contentMd, imageData, authorId, authorName } = req.body || {};
  if (!title || !contentMd) return res.status(400).json({ error: '大纲标题和正文不能为空' });
  const id = uid('out');
  const now = Date.now();
  runSql(
    `INSERT INTO study_outlines (id, group_code, course_code, course_name, title, summary, content_md, image_data, author_id, author_name, likes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [id, code, courseCode || 'OS_SYS', courseName || '操作系统', title.trim(), summary || '', contentMd, imageData || '', authorId || 'u_wangkai', authorName || '王凯', now]
  );
  const created = queryOne('SELECT * FROM study_outlines WHERE id = ?', [id]);
  broadcast('outline_created', created);
  res.json({ outline: created });
});

app.post('/api/outlines/:id/like', (req, res) => {
  const { id } = req.params;
  runSql('UPDATE study_outlines SET likes = likes + 1 WHERE id = ?', [id]);
  const updated = queryOne('SELECT * FROM study_outlines WHERE id = ?', [id]);
  res.json({ outline: updated });
});

app.delete('/api/outlines/:id', (req, res) => {
  const { id } = req.params;
  const existing = queryOne('SELECT * FROM study_outlines WHERE id = ?', [id]);
  runSql('DELETE FROM study_outlines WHERE id = ?', [id]);
  broadcast('outline_deleted', { id, groupCode: existing ? existing.group_code : '' });
  res.json({ ok: true });
});

// ==================== 学习小组聊天室消息 ====================

app.get('/api/groups/:code/messages', (req, res) => {
  const { code } = req.params;
  const cleanCode = String(code || '').trim().toUpperCase();
  const messages = queryAll(
    'SELECT * FROM group_messages WHERE group_code = ? ORDER BY created_at ASC LIMIT 150',
    [cleanCode]
  );
  res.json({ messages });
});

app.post('/api/groups/:code/messages', (req, res) => {
  const { code } = req.params;
  const cleanCode = String(code || '').trim().toUpperCase();
  const {
    id, senderId, senderName, avatarText, avatarColor,
    courseCode, courseName, msgType, refTitle, content,
    replyToId, replyToName, replyPreview, imageData
  } = req.body || {};

  const trimmedContent = content ? String(content).trim() : '';
  const safeImageData = imageData ? String(imageData) : '';
  if (!trimmedContent && !safeImageData) {
    return res.status(400).json({ error: '消息内容不能为空' });
  }

  const msgId = id && String(id).trim() ? String(id).trim() : uid('gmsg');
  const now = Date.now();
  runSql(
    `INSERT OR REPLACE INTO group_messages
     (id, group_code, sender_id, sender_name, avatar_text, avatar_color, course_code, course_name, msg_type, ref_title, content, reply_to_id, reply_to_name, reply_preview, image_data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      msgId,
      cleanCode,
      senderId || 'u_wangkai',
      senderName || '王凯',
      avatarText || '凯',
      avatarColor || '#25C7C1',
      courseCode || '',
      courseName || '',
      msgType || (safeImageData ? 'image' : 'text'),
      refTitle || '',
      trimmedContent || '[图片]',
      replyToId || '',
      replyToName || '',
      replyPreview || '',
      safeImageData,
      now
    ]
  );

  const created = queryOne('SELECT * FROM group_messages WHERE id = ?', [msgId]);
  broadcast('group_message_created', created);
  res.json({ message: created });
});

app.delete('/api/groups/:code/messages/:id', (req, res) => {
  const cleanCode = String(req.params.code || '').trim().toUpperCase();
  const { id } = req.params;
  runSql('DELETE FROM group_messages WHERE id = ? AND group_code = ?', [id, cleanCode]);
  broadcast('group_message_deleted', { id, groupCode: cleanCode });
  res.json({ ok: true });
});

// ==================== 真实离线 RapidOCR (PP-OCRv4) 识别服务 ====================
let ocrProc = null;
let ocrBuf = '';
let ocrReqSeq = 0;
const ocrPending = new Map();

function ensureOcrWorker() {
  if (ocrProc && !ocrProc.killed && ocrProc.exitCode === null) {
    return ocrProc;
  }
  const workerPath = path.join(__dirname, 'ocr_worker.py');
  ocrProc = spawn('python', ['-u', workerPath], {
    cwd: __dirname,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  ocrBuf = '';

  ocrProc.stdout.on('data', (chunk) => {
    ocrBuf += chunk.toString('utf8');
    let nl;
    while ((nl = ocrBuf.indexOf('\n')) >= 0) {
      const line = ocrBuf.slice(0, nl).trim();
      ocrBuf = ocrBuf.slice(nl + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.ready) {
          console.log('[UniPulse OCR] RapidOCR PP-OCRv4 worker ready');
          continue;
        }
        const entry = ocrPending.get(msg.id);
        if (entry) {
          clearTimeout(entry.timer);
          ocrPending.delete(msg.id);
          if (msg.ok) entry.resolve(msg);
          else entry.reject(new Error(msg.error || 'OCR 识别失败'));
        }
      } catch {
        // ignore non-json stdout
      }
    }
  });

  ocrProc.stderr.on('data', (chunk) => {
    const text = chunk.toString('utf8').trim();
    if (text) console.warn('[UniPulse OCR stderr]', text.slice(0, 240));
  });

  ocrProc.on('exit', () => {
    for (const [id, entry] of ocrPending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('OCR 进程意外退出，请重试'));
      ocrPending.delete(id);
    }
    ocrProc = null;
  });

  return ocrProc;
}

function runPythonOcr({ imageData, hintPath }) {
  return new Promise((resolve, reject) => {
    const proc = ensureOcrWorker();
    const id = `ocr_${++ocrReqSeq}_${Date.now()}`;
    const timer = setTimeout(() => {
      ocrPending.delete(id);
      reject(new Error('OCR 识别超时'));
    }, 25000);
    ocrPending.set(id, { resolve, reject, timer });
    proc.stdin.write(`${JSON.stringify({ id, imageData: imageData || '', hintPath: hintPath || '' })}\n`);
  });
}

async function handleOcrRequest(req, res) {
  const { imageData, hintPath, hintName } = req.body || {};
  let imgInput = imageData || '';
  const pathHint = hintPath || hintName || '';
  if (!imgInput && String(pathHint).startsWith('data:')) {
    imgInput = pathHint;
  }
  if (!imgInput && !pathHint) {
    return res.status(400).json({ error: '缺少待识别的图片数据' });
  }
  try {
    const result = await runPythonOcr({
      imageData: imgInput,
      hintPath: pathHint
    });
    res.json({
      text: result.text || '',
      blocks: result.blocks || [],
      blockCount: result.blockCount || 0,
      engine: result.engine || 'rapidocr-ppocrv4',
      elapsedMs: result.elapsedMs || 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'OCR 识别失败' });
  }
}

app.post('/api/ocr/recognize', handleOcrRequest);
app.post('/api/ocr/fallback', handleOcrRequest);

initDatabase()
  .then(() => {
    ensureOcrWorker();
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`[UniPulse Server] listening on http://0.0.0.0:${PORT} (WebSocket ws://0.0.0.0:${PORT}/ws)`);
    });
  })
  .catch((err) => {
    console.error('Failed to init database:', err);
    process.exit(1);
  });
