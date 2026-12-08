const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, 'data', 'unipulse_server.sqlite');

let db = null;

function hashPassword(pwd) {
  return crypto
    .createHash('sha256')
    .update('unipulse_salt_v1::' + String(pwd ?? ''))
    .digest('hex');
}

async function initDatabase() {
  const SQL = await initSqlJs();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    PRAGMA foreign_keys = OFF;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      student_no TEXT DEFAULT '',
      password_hash TEXT DEFAULT '',
      avatar_color TEXT DEFAULT '#25C7C1',
      avatar_text TEXT DEFAULT '同学',
      bio TEXT DEFAULT '',
      courses_json TEXT DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id TEXT NOT NULL,
      followee_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (follower_id, followee_id)
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_avatar TEXT NOT NULL,
      author_color TEXT DEFAULT '#25C7C1',
      tag_label TEXT DEFAULT 'Pic.',
      category TEXT DEFAULT 'life',
      course_code TEXT DEFAULT '',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      image_data TEXT DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      parent_id TEXT DEFAULT '',
      reply_to_user TEXT DEFAULT '',
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_avatar TEXT NOT NULL,
      author_color TEXT DEFAULT '#25C7C1',
      content TEXT NOT NULL,
      likes INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_groups (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      owner_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_members (
      group_code TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      avatar_text TEXT DEFAULT '友',
      avatar_color TEXT DEFAULT '#25C7C1',
      courses_json TEXT DEFAULT '[]',
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (group_code, user_id)
    );

    CREATE TABLE IF NOT EXISTS shared_ddls (
      id TEXT PRIMARY KEY,
      group_code TEXT NOT NULL,
      course_code TEXT NOT NULL,
      course_name TEXT NOT NULL,
      title TEXT NOT NULL,
      due_at INTEGER NOT NULL,
      priority TEXT DEFAULT 'high',
      note TEXT DEFAULT '',
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shared_ddl_completions (
      ddl_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      completed_at INTEGER NOT NULL,
      PRIMARY KEY (ddl_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS study_outlines (
      id TEXT PRIMARY KEY,
      group_code TEXT NOT NULL,
      course_code TEXT NOT NULL,
      course_name TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT DEFAULT '',
      content_md TEXT NOT NULL,
      image_data TEXT DEFAULT '',
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      likes INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_messages (
      id TEXT PRIMARY KEY,
      group_code TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      avatar_text TEXT DEFAULT '友',
      avatar_color TEXT DEFAULT '#1A5CFF',
      course_code TEXT DEFAULT '',
      course_name TEXT DEFAULT '',
      msg_type TEXT DEFAULT 'text',
      ref_title TEXT DEFAULT '',
      content TEXT NOT NULL,
      reply_to_id TEXT DEFAULT '',
      reply_to_name TEXT DEFAULT '',
      reply_preview TEXT DEFAULT '',
      image_data TEXT DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `);

  try {
    db.run("ALTER TABLE group_messages ADD COLUMN image_data TEXT DEFAULT ''");
  } catch {
    // column already exists
  }
  try {
    db.run("ALTER TABLE users ADD COLUMN password_hash TEXT DEFAULT ''");
  } catch {
    // column already exists
  }

  const countRes = queryAll('SELECT COUNT(*) as cnt FROM posts');
  if (!countRes[0] || countRes[0].cnt === 0) {
    seedInitialData();
  }
  const msgCountRes = queryAll('SELECT COUNT(*) as cnt FROM group_messages');
  if (!msgCountRes[0] || msgCountRes[0].cnt === 0) {
    seedGroupMessages();
  }

  // 回填旧账户默认密码哈希，并清理残留测试文案
  const defaultPwdHash = hashPassword('123456');
  db.run("UPDATE users SET password_hash = ? WHERE password_hash IS NULL OR password_hash = ''", [defaultPwdHash]);
  db.run("UPDATE users SET bio = '计算机科学与技术 2024级' WHERE id = 'u_wangkai' AND bio LIKE '%移动开发期末%'");
  db.run("UPDATE posts SET content = '刚从实验室写完代码出来，一抬头看到图书馆西门整片橘粉色云霞。祝大家这周 DDL 全部顺利通关！' WHERE id = 'post_2' AND content LIKE '%Cordova 插件%'");
  db.run("UPDATE comments SET content = '二楼最里面那家吗？今晚晚自习结束去炫一碗。' WHERE id = 'c_7' AND content LIKE '%移动实训报告%'");
  db.run(
    "UPDATE shared_ddls SET course_code = 'DATA_STRUCT', course_name = '数据结构与算法', title = '红黑树与B+树综合实验代码提交', note = '附复杂度分析与边界测试报告' WHERE id = 'sddl_1' AND title LIKE '%期末报告%'"
  );
  db.run(
    "UPDATE group_messages SET course_code = 'DATA_STRUCT', course_name = '数据结构与算法', ref_title = '红黑树与B+树综合实验代码提交', content = '大家记得检查红黑树删除节点的双黑调整边界条件，测试集第三组很容易挂。' WHERE id = 'gmsg_3' AND (ref_title LIKE '%期末报告%' OR content LIKE '%build-android%')"
  );

  saveDatabase();
  return db;
}

function saveDatabase() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function runSql(sql, params = []) {
  db.run(sql, params);
  saveDatabase();
}

function seedInitialData() {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;

  const defaultHash = hashPassword('123456');
  const users = [
    ['u_wangkai', '王凯', '20241060210', defaultHash, '#25C7C1', '凯', '计算机科学与技术 2024级', ['MOBILE_DEV', 'OS_SYS', 'NET_COMP', 'DATA_STRUCT']],
    ['u_linxi', '林汐', '20241060218', defaultHash, '#3B82F6', '汐', '熬夜画思维导图选手 / 图书馆常驻', ['MOBILE_DEV', 'OS_SYS', 'NET_COMP']],
    ['u_chenmo', '陈默', '20241060205', defaultHash, '#F59E0B', '默', '食堂测评员 & 后端踩坑实录', ['OS_SYS', 'NET_COMP', 'DATA_STRUCT']],
    ['u_zhouye', '周也', '20241060226', defaultHash, '#EC4899', '也', '计科早八幸存者 · 橘猫头号粉丝', ['MOBILE_DEV', 'DATA_STRUCT']]
  ];

  for (const u of users) {
    db.run(
      'INSERT OR REPLACE INTO users (id, name, student_no, password_hash, avatar_color, avatar_text, bio, courses_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [u[0], u[1], u[2], u[3], u[4], u[5], u[6], JSON.stringify(u[7]), now - 7 * day]
    );
  }

  // 默认关注关系：王凯关注林汐与陈默
  db.run('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)', ['u_wangkai', 'u_linxi', now - 5 * day]);
  db.run('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)', ['u_wangkai', 'u_chenmo', now - 4 * day]);

  // 预置 6 篇高质量生活 + 学习分享帖（配合本地 covers/ 图像）
  const posts = [
    [
      'post_1', 'u_linxi', '林汐', '汐', '#3B82F6', 'Note.', 'study', 'OS_SYS',
      '操作系统第14周板书｜银行家算法 & LRU 期末必考',
      '今天老师把进程调度周转时间计算、银行家算法安全序列以及页面置换算法全串讲了一遍！我用《课伴》拍照导入课件库直接 OCR 提取成笔记了，重点全在图里，还没记的同学可以直接拿去复习～',
      'covers/cover-os-board.png', now - 5 * hour
    ],
    [
      'post_2', 'u_chenmo', '陈默', '默', '#F59E0B', 'Life.', 'life', '',
      '格物楼前傍晚五点四十五的晚霞，期末周也要好好抬头看天',
      '刚从实验室写完代码出来，一抬头看到图书馆西门整片橘粉色云霞。顺手拍了一张发到共享频道，祝大家这周 DDL 全部顺利通关！',
      'covers/cover-campus-dusk.png', now - 9 * hour
    ],
    [
      'post_3', 'u_zhouye', '周也', '也', '#EC4899', 'Pic.', 'life', '',
      '楠苑二楼豚骨拉面真香！加一颗溏心蛋才 15 块',
      '复习《数据结构》红黑树把脑子烧干了，下楼干一碗热呼呼的豚骨拉面直接满血复活。汤头很浓、叉烧给得也扎实，强烈建议晚自习后冲一波。',
      'covers/cover-canteen-ramen.png', now - 16 * hour
    ],
    [
      'post_4', 'u_linxi', '林汐', '汐', '#3B82F6', 'Note.', 'study', 'NET_COMP',
      '计算机网络 TCP 三次握手与拥塞控制一图速览',
      '整理了 TIME_WAIT 为什么要等 2MSL 以及快重传/快恢复的对比，已经同步到「计科24级期末冲刺组」的复习大纲区啦，需要 Markdown 原文的可以去学习组直接导出。',
      'covers/cover-net-notes.png', now - 22 * hour
    ],
    [
      'post_5', 'u_chenmo', '陈默', '默', '#F59E0B', 'Life.', 'life', '',
      '图书馆三楼靠窗续命位，冰美式 + 笔记本开工！',
      '今天清单上还有两个 DDL：一个是《操作系统》实验报告，一个是《计网》抓包分析。先把手机放一边专注两小时，晚上组里对一遍答案。',
      'covers/cover-study-desk.png', now - 28 * hour
    ],
    [
      'post_6', 'u_zhouye', '周也', '也', '#EC4899', 'Pic.', 'life', '',
      '信息楼草坪上的橘猫学长今天也在监工',
      '刚路过信息楼下看到它四仰八叉晒太阳，完全不理我手上拿着的复习提纲……不过摸两把确实解压！',
      'covers/cover-campus-cat.png', now - 36 * hour
    ]
  ];

  for (const p of posts) {
    db.run(
      'INSERT OR REPLACE INTO posts (id, author_id, author_name, author_avatar, author_color, tag_label, category, course_code, title, content, image_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      p
    );
  }

  // 预置点赞：王凯默认赞过 post_1 和 post_2（方便一进入直接测试左下角「已点赞」筛选球）
  db.run('INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', ['post_1', 'u_wangkai', now - 4 * hour]);
  db.run('INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', ['post_1', 'u_chenmo', now - 3 * hour]);
  db.run('INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', ['post_2', 'u_wangkai', now - 8 * hour]);
  db.run('INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', ['post_3', 'u_linxi', now - 10 * hour]);

  // 预置推特/GitHub 竖线层级评论（含主评论与多条子回复）
  const comments = [
    ['c_1', 'post_1', '', '', 'u_chenmo', '陈默', '默', '#F59E0B', '太及时了！银行家算法那个 Need = Max - Allocation 每次写表我总算错行。', 4, now - 4 * hour],
    ['c_2', 'post_1', 'c_1', '陈默', 'u_linxi', '林汐', '汐', '#3B82F6', '对！记住每分配完一个进程就把 Available 累加回去，我在大纲区写了步进例题。', 3, now - 3.5 * hour],
    ['c_3', 'post_1', 'c_1', '林汐', 'u_wangkai', '王凯', '凯', '#25C7C1', '刚用课件整理功能提取了这张图的文字，识别超准，已经直接导出成复习笔记了！', 2, now - 3 * hour],
    ['c_4', 'post_1', '', '', 'u_zhouye', '周也', '也', '#EC4899', 'Belady 异常那个选择题上次小测考过，FIFO 会有，LRU 不会！', 5, now - 2.5 * hour],
    ['c_5', 'post_2', '', '', 'u_zhouye', '周也', '也', '#EC4899', '这构图也太绝了，今天五点半我也去天台蹲一下～', 2, now - 7 * hour],
    ['c_6', 'post_2', 'c_5', '周也', 'u_chenmo', '陈默', '默', '#F59E0B', '建议带件外套，楼顶风还是有点凉哈哈', 1, now - 6 * hour],
    ['c_7', 'post_3', '', '', 'u_wangkai', '王凯', '凯', '#25C7C1', '二楼最里面那家吗？今晚晚自习结束去炫一碗。', 2, now - 12 * hour],
    ['c_8', 'post_4', '', '', 'u_wangkai', '王凯', '凯', '#25C7C1', '收藏了！TIME_WAIT 等待 2MSL 这块老师说大概率出简答题。', 3, now - 18 * hour]
  ];

  for (const c of comments) {
    db.run(
      'INSERT OR REPLACE INTO comments (id, post_id, parent_id, reply_to_user, author_id, author_name, author_avatar, author_color, content, likes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      c
    );
  }

  // 预置学习小组
  db.run(
    'INSERT OR REPLACE INTO study_groups (code, name, description, owner_id, created_at) VALUES (?, ?, ?, ?, ?)',
    ['CS2026', '计科24级期末冲刺组', '同课 DDL 实时互相提醒 · 板书 OCR 与复习大纲共享区', 'u_linxi', now - 10 * day]
  );
  db.run(
    'INSERT OR REPLACE INTO study_groups (code, name, description, owner_id, created_at) VALUES (?, ?, ?, ?, ?)',
    ['NET404', '计网与OS夜校分队', '专注四大件刷题与实验排错交流', 'u_chenmo', now - 6 * day]
  );

  const members = [
    ['CS2026', 'u_wangkai', '王凯', '凯', '#25C7C1', ['MOBILE_DEV', 'OS_SYS', 'NET_COMP', 'DATA_STRUCT']],
    ['CS2026', 'u_linxi', '林汐', '汐', '#3B82F6', ['MOBILE_DEV', 'OS_SYS', 'NET_COMP']],
    ['CS2026', 'u_chenmo', '陈默', '默', '#F59E0B', ['OS_SYS', 'NET_COMP', 'DATA_STRUCT']],
    ['CS2026', 'u_zhouye', '周也', '也', '#EC4899', ['MOBILE_DEV', 'DATA_STRUCT']],
    ['NET404', 'u_chenmo', '陈默', '默', '#F59E0B', ['OS_SYS', 'NET_COMP']],
    ['NET404', 'u_wangkai', '王凯', '凯', '#25C7C1', ['OS_SYS', 'NET_COMP']]
  ];

  for (const m of members) {
    db.run(
      'INSERT OR REPLACE INTO group_members (group_code, user_id, user_name, avatar_text, avatar_color, courses_json, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [m[0], m[1], m[2], m[3], m[4], JSON.stringify(m[5]), now - 5 * day]
    );
  }

  // 预置同课共享 DDL
  const sharedDdls = [
    ['sddl_1', 'CS2026', 'DATA_STRUCT', '数据结构与算法', '红黑树与B+树综合实验代码提交', now + 6 * day + 9 * hour, 'high', '附复杂度分析与边界测试报告', 'u_linxi'],
    ['sddl_2', 'CS2026', 'OS_SYS', '操作系统', '实验四：银行家算法模拟与进程调度对比报告', now + 18 * hour, 'urgent', '要求附测试用例截图并上传实验平台', 'u_chenmo'],
    ['sddl_3', 'CS2026', 'NET_COMP', '计算机网络', 'Wireshark TCP 三次握手抓包分析作业', now + 2 * day + 6 * hour, 'high', '标注 SEQ/ACK 序号变化与窗口大小', 'u_linxi'],
    ['sddl_4', 'CS2026', 'DATA_STRUCT', '数据结构', '期末综合设计：图最短路径 Dijkstra 演示', now + 4 * day, 'normal', 'PTA 提交通过全部测试点即可', 'u_zhouye']
  ];

  for (const d of sharedDdls) {
    db.run(
      'INSERT OR REPLACE INTO shared_ddls (id, group_code, course_code, course_name, title, due_at, priority, note, author_id, author_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[8] === 'u_linxi' ? '林汐' : d[8] === 'u_chenmo' ? '陈默' : '周也', now - 2 * day]
    );
  }

  // 默认完成状态
  db.run('INSERT OR IGNORE INTO shared_ddl_completions (ddl_id, user_id, user_name, completed_at) VALUES (?, ?, ?, ?)', ['sddl_2', 'u_linxi', '林汐', now - 2 * hour]);
  db.run('INSERT OR IGNORE INTO shared_ddl_completions (ddl_id, user_id, user_name, completed_at) VALUES (?, ?, ?, ?)', ['sddl_3', 'u_chenmo', '陈默', now - 5 * hour]);

  // 预置共享复习大纲 & 知识点
  const outlines = [
    [
      'out_1', 'CS2026', 'OS_SYS', '操作系统',
      '操作系统期末高频大纲（调度算法 + 银行家 + 页面置换）',
      '覆盖计算大题 80% 分值，含公式速查与 Belady 异常辨析。',
      `# 操作系统期末冲刺复习大纲

## 一、进程调度核心指标
- **周转时间** = 完成时间 - 到达时间
- **带权周转时间** = 周转时间 / 服务时间
- **短作业优先 (SJF)**：平均等待时间最短，但可能引起长作业饥饿。
- **时间片轮转 (RR)**：适合分时系统，关键在于时间片 $q$ 的大小权衡。

## 二、死锁与银行家算法
1. 死锁四个必要条件：**互斥、占有并等待、非抢占、循环等待**。
2. 银行家算法核心公式：\`Need[i][j] = Max[i][j] - Allocation[i][j]\`。
3. 判定方法：尝试寻找 \`Need <= Work\` 的进程并释放 \`Work += Allocation\`，若所有进程均能完成则系统安全。

## 三、虚拟内存与页面置换
- **OPT（最佳）**：理论下限，用于评估基准。
- **FIFO**：可能产生 **Belady 异常**（分配物理块变多但缺页次数反而上升）。
- **LRU（最近最久未使用）**：栈算法，无 Belady 异常，期末大题必考！`,
      'covers/cover-os-board.png', 'u_linxi', '林汐', 12, now - 14 * hour
    ],
    [
      'out_2', 'CS2026', 'NET_COMP', '计算机网络',
      '计算机网络简答题与抓包知识点速记手册',
      '三次握手、四次挥手 TIME_WAIT、TCP 拥塞控制全曲线拆解。',
      `# 计算机网络核心复习大纲

## 一、TCP 连接管理（必考）
1. **三次握手**：防止已失效的连接请求报文段突然传送到服务端导致资源浪费。
2. **四次挥手为何等待 2MSL**：
   - 保证客户端发送的最后一个 \`ACK\` 报文能够到达服务端；
   - 使本连接持续时间内产生的所有旧报文段从网络中消失。

## 二、TCP 拥塞控制四阶段
- **慢开始**：\`cwnd\` 每轮指数翻倍（1 → 2 → 4 → 8...）直至达到门限 \`ssthresh\`。
- **拥塞避免**：每轮线性 \`cwnd += 1\`。
- **超时处理**：\`ssthresh = cwnd / 2\`，\`cwnd = 1\` 重新慢开始。
- **快重传与快恢复**：收到 3 个冗余 \`ACK\` 时立即重传，\`ssthresh = cwnd / 2\`，\`cwnd = ssthresh\` 进入拥塞避免。`,
      'covers/cover-net-notes.png', 'u_chenmo', '陈默', 9, now - 20 * hour
    ],
    [
      'out_3', 'CS2026', 'MOBILE_DEV', '移动应用开发实训',
      'Cordova 混合架构核心知识点与自定义插件桥接流程',
      '梳理 CordovaPlugin.execute、CallbackContext 与 SQLite 离线存储关键点。',
      `# 移动应用开发实训核心复习卡片

## 一、Cordova 分层架构
- **WebView HTML5/Vue UI 层**：负责界面渲染、路由与交互动画。
- **Cordova.js 桥接层**：通过 \`cordova.exec(success, error, service, action, args)\` 跨越 JS 与原生边界。
- **Java 原生插件层**：继承 \`CordovaPlugin\`，重写 \`execute()\` 并在后台线程池处理相机、文件、OCR、系统通知等原生能力。

## 二、离线优先（Offline-First）存储
- 利用 \`cordova-sqlite-storage\` 存储结构化数据；
- 通过 \`network-information\` 监听 \`online/offline\` 状态，断网写入同步队列，联网自动补发。`,
      '', 'u_wangkai', '王凯', 7, now - 8 * hour
    ]
  ];

  for (const o of outlines) {
    db.run(
      'INSERT OR REPLACE INTO study_outlines (id, group_code, course_code, course_name, title, summary, content_md, image_data, author_id, author_name, likes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      o
    );
  }
}

function seedGroupMessages() {
  const now = Date.now();
  const min = 60 * 1000;
  const rows = [
    [
      'gmsg_1', 'CS2026', 'u_linxi', '林汐', '汐', '#3B82F6',
      'OS_SYS', '操作系统', 'outline_card', '操作系统期末高频大纲（调度算法 + 银行家 + 页面置换）',
      '大家晚上好，我把第14周操作系统银行家算法和 LRU 板书大纲整理好了，有错漏欢迎在群里补充。',
      '', '', '', now - 95 * min
    ],
    [
      'gmsg_2', 'CS2026', 'u_chenmo', '陈默', '默', '#F59E0B',
      'OS_SYS', '操作系统', 'text', '',
      '收到！我刚跑通实验四的死锁检测代码，提醒一下大家测试矩阵里 Need 别和 Allocation 写反了。',
      'gmsg_1', '林汐', '大家晚上好，我把第14周操作系统银行家算法和 LRU 板书大纲整理好了...', now - 72 * min
    ],
    [
      'gmsg_3', 'CS2026', 'u_zhouye', '周也', '也', '#EC4899',
      'DATA_STRUCT', '数据结构与算法', 'ddl_card', '红黑树与B+树综合实验代码提交',
      '大家记得检查红黑树删除节点的双黑调整边界条件，测试集第三组很容易挂。',
      '', '', '', now - 48 * min
    ],
    [
      'gmsg_4', 'CS2026', 'u_wangkai', '王凯', '凯', '#25C7C1',
      'NET_COMP', '计算机网络', 'text', '',
      'Wireshark 抓包那份我今晚做完就同步完成状态，2MSL 简答题我参考了陈默的大纲，很清晰。',
      '', '', '', now - 26 * min
    ],
    [
      'gmsg_5', 'CS2026', 'u_linxi', '林汐', '汐', '#3B82F6',
      'NET_COMP', '计算机网络', 'text', '',
      '太稳了！有需要核对子网划分题答案的同学可以直接在群里发题号，我在线答疑。',
      'gmsg_4', '王凯', 'Wireshark 抓包那份我今晚做完就同步完成状态...', now - 11 * min
    ],
    [
      'gmsg_6', 'NET404', 'u_chenmo', '陈默', '默', '#F59E0B',
      'NET_COMP', '计算机网络', 'text', '',
      '夜校分队今晚九点半刷计网路由协议和拥塞控制大题，要上的扣 1。',
      '', '', '', now - 54 * min
    ],
    [
      'gmsg_7', 'NET404', 'u_wangkai', '王凯', '凯', '#25C7C1',
      'OS_SYS', '操作系统', 'text', '',
      '1，刚好把页面置换和快重传一起过一遍。',
      'gmsg_6', '陈默', '夜校分队今晚九点半刷计网路由协议和拥塞控制大题...', now - 32 * min
    ]
  ];

  for (const r of rows) {
    db.run(
      `INSERT OR REPLACE INTO group_messages
       (id, group_code, sender_id, sender_name, avatar_text, avatar_color, course_code, course_name, msg_type, ref_title, content, reply_to_id, reply_to_name, reply_preview, image_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`,
      r
    );
  }
}

module.exports = {
  initDatabase,
  queryAll,
  queryOne,
  runSql,
  saveDatabase,
  hashPassword
};
