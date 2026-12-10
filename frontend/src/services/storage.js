// 端侧 Offline-First 数据存储引擎：
// Cordova 环境优先使用 cordova-sqlite-storage；浏览器 H5 自动降级至 localStorage 同构存储。

const LS_PREFIX = 'unipulse_db_v1_';
const FAST_SNAP_PREFIX = 'unipulse_fast_snap_v1_';
const SQLITE_SCHEMA_KEY = 'unipulse_sqlite_v3';
let sqliteDb = null;
let useSqlite = false;
let activeUserId = 'u_wangkai';
const memGroupCache = new Map();
const groupPersistTimers = new Map();
let memPostsCache = null;

export function readFastSnapshot(userId) {
  const uid = String(userId || activeUserId || 'u_wangkai').trim();
  try {
    const raw = localStorage.getItem(FAST_SNAP_PREFIX + uid);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeFastSnapshot(userId, partial) {
  const uid = String(userId || activeUserId || 'u_wangkai').trim();
  try {
    const prev = readFastSnapshot(uid) || {};
    const next = { ...prev, ...partial };
    localStorage.setItem(FAST_SNAP_PREFIX + uid, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

// 纯 JS UTF-8 SHA-256（避免非 HTTPS/旧 WebView 下 crypto.subtle 不可用，输出与服务端 Node crypto 完全一致）
function sha256Hex(str) {
  const bytes = new TextEncoder().encode(String(str ?? ''));
  const words = [];
  for (let i = 0; i < bytes.length; i++) {
    words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
  }
  const bitLen = bytes.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 16; t++) W[t] = words[i + t] | 0;
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export function hashPasswordLocal(pwd) {
  return sha256Hex('unipulse_salt_v1::' + String(pwd ?? ''));
}

export function setActiveStorageUser(userId) {
  activeUserId = String(userId || 'u_wangkai').trim() || 'u_wangkai';
}

function getDefaultData() {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;

  return {
    courses: [
      { id: 'MOBILE_DEV', code: 'MOBILE_DEV', name: '移动应用开发实训', teacher: '李教授', color: '#25C7C1', location: '格物楼 B204' },
      { id: 'OS_SYS', code: 'OS_SYS', name: '操作系统', teacher: '张老师', color: '#3B82F6', location: '明远楼 302' },
      { id: 'NET_COMP', code: 'NET_COMP', name: '计算机网络', teacher: '王老师', color: '#F59E0B', location: '信息楼 108' },
      { id: 'DATA_STRUCT', code: 'DATA_STRUCT', name: '数据结构与算法', teacher: '陈老师', color: '#EC4899', location: '力行楼 215' }
    ],
    deadlines: [
      {
        id: 'ddl_1',
        course_id: 'OS_SYS',
        shared_id: 'sddl_2',
        title: '实验四：银行家算法模拟与进程调度报告',
        due_at: now + 18 * hour,
        priority: 'urgent',
        completed: 0,
        completed_at: 0,
        note: '需附安全序列验证与测试截图'
      },
      {
        id: 'ddl_2',
        course_id: 'NET_COMP',
        shared_id: 'sddl_3',
        title: 'Wireshark TCP 三次握手抓包分析',
        due_at: now + 2 * day + 4 * hour,
        priority: 'high',
        completed: 0,
        completed_at: 0,
        note: '标注 SEQ/ACK 序号与窗口大小'
      },
      {
        id: 'ddl_3',
        course_id: 'DATA_STRUCT',
        shared_id: 'sddl_1',
        title: '红黑树与B+树综合实验代码提交',
        due_at: now + 6 * day + 8 * hour,
        priority: 'high',
        completed: 0,
        completed_at: 0,
        note: '附复杂度分析与边界测试报告'
      },
      {
        id: 'ddl_4',
        course_id: 'DATA_STRUCT',
        shared_id: 'sddl_4',
        title: '图最短路径 Dijkstra PTA 综合练习',
        due_at: now - 3 * hour,
        priority: 'normal',
        completed: 1,
        completed_at: now - 5 * hour,
        note: '已通过全部测试点'
      }
    ],
    exams: [
      {
        id: 'exam_1',
        course_id: 'OS_SYS',
        title: '操作系统原理期末闭卷考试',
        exam_at: now + 5 * day + 6 * hour,
        room: '明远楼 201',
        seat: 'B-18号',
        exam_type: '闭卷笔试',
        memo: '重点复习进程调度计算、银行家算法、LRU页面置换'
      },
      {
        id: 'exam_2',
        course_id: 'MOBILE_DEV',
        title: '移动应用软件开发综合答辩',
        exam_at: now + 7 * day + 2 * hour,
        room: '格物楼 B204 机房',
        seat: '第1组-06',
        exam_type: '课程答辩 / 汇报',
        memo: '准备课程项目运行环境与设计说明'
      },
      {
        id: 'exam_3',
        course_id: 'NET_COMP',
        title: '计算机网络期末统一考试',
        exam_at: now + 11 * day + 4 * hour,
        room: '文汇楼 305',
        seat: 'A-09号',
        exam_type: '闭卷笔试',
        memo: '子网划分、TCP 拥塞控制曲线、路由协议必考'
      }
    ],
    course_notes: [
      {
        id: 'note_1',
        course_id: 'OS_SYS',
        title: '第14周黑板重点：进程调度与银行家算法',
        image_path: 'covers/cover-os-board.png',
        image_data: 'covers/cover-os-board.png',
        ocr_text: '',
        tags: '重点板书,待OCR提取',
        created_at: now - 4 * hour
      },
      {
        id: 'note_2',
        course_id: 'NET_COMP',
        title: 'TCP 三次握手与拥塞控制思维导图',
        image_path: 'covers/cover-net-notes.png',
        image_data: 'covers/cover-net-notes.png',
        ocr_text: '计算机网络：TCP 可靠传输与拥塞控制\n1. 三次握手：SYN=1 -> SYN+ACK -> ACK\n2. 拥塞控制：慢开始、拥塞避免、快重传、快恢复\n3. TIME_WAIT 等待 2MSL 保证最后一个 ACK 可靠到达。',
        tags: '思维导图,高频简答',
        created_at: now - 12 * hour
      }
    ],
    posts_cache: [],
    group_cache: {},
    sync_queue: []
  };
}

function lsGet(table, fallback) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + table);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function lsSet(table, val) {
  localStorage.setItem(LS_PREFIX + table, JSON.stringify(val));
}

function execSql(sql, params = []) {
  return new Promise((resolve, reject) => {
    sqliteDb.executeSql(
      sql,
      params,
      (res) => resolve(res),
      (err) => reject(err)
    );
  });
}

function rowsToArray(res) {
  const arr = [];
  for (let i = 0; i < res.rows.length; i++) {
    arr.push(res.rows.item(i));
  }
  return arr;
}

export async function initLocalStorage() {
  if (window.sqlitePlugin && typeof window.sqlitePlugin.openDatabase === 'function') {
    try {
      sqliteDb = window.sqlitePlugin.openDatabase({ name: 'unipulse.db', location: 'default' });
      useSqlite = true;

      if (localStorage.getItem(SQLITE_SCHEMA_KEY) === '1') {
        return { engine: 'sqlite' };
      }

      const ddls = [
        `CREATE TABLE IF NOT EXISTS local_accounts (id TEXT PRIMARY KEY, student_no TEXT, name TEXT, password_hash TEXT, avatar_color TEXT, avatar_text TEXT, bio TEXT, courses_json TEXT, created_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, user_id TEXT DEFAULT 'u_wangkai', code TEXT, name TEXT, teacher TEXT, color TEXT, location TEXT)`,
        `CREATE TABLE IF NOT EXISTS deadlines (id TEXT PRIMARY KEY, user_id TEXT DEFAULT 'u_wangkai', course_id TEXT, shared_id TEXT, title TEXT, due_at INTEGER, priority TEXT, completed INTEGER, completed_at INTEGER, note TEXT, remind_before_min INTEGER DEFAULT 60)`,
        `CREATE TABLE IF NOT EXISTS exams (id TEXT PRIMARY KEY, user_id TEXT DEFAULT 'u_wangkai', course_id TEXT, title TEXT, exam_at INTEGER, room TEXT, seat TEXT, exam_type TEXT, memo TEXT)`,
        `CREATE TABLE IF NOT EXISTS course_notes (id TEXT PRIMARY KEY, user_id TEXT DEFAULT 'u_wangkai', course_id TEXT, title TEXT, image_path TEXT, image_data TEXT, ocr_text TEXT, tags TEXT, created_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS posts_cache (id TEXT PRIMARY KEY, payload_json TEXT, updated_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS group_cache (key TEXT PRIMARY KEY, payload_json TEXT, updated_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS sync_queue (id TEXT PRIMARY KEY, action TEXT, endpoint TEXT, method TEXT, payload_json TEXT, created_at INTEGER)`
      ];
      await Promise.all(ddls.map((sql) => execSql(sql)));
      for (const alterSql of [
        "ALTER TABLE deadlines ADD COLUMN remind_before_min INTEGER DEFAULT 60",
        "ALTER TABLE courses ADD COLUMN user_id TEXT DEFAULT 'u_wangkai'",
        "ALTER TABLE deadlines ADD COLUMN user_id TEXT DEFAULT 'u_wangkai'",
        "ALTER TABLE exams ADD COLUMN user_id TEXT DEFAULT 'u_wangkai'",
        "ALTER TABLE course_notes ADD COLUMN user_id TEXT DEFAULT 'u_wangkai'"
      ]) {
        try {
          await execSql(alterSql);
        } catch {
          // column already exists
        }
      }

      // 默认预置账号缓存，保障离线时也能校验密码登录
      const accCntRes = await execSql('SELECT COUNT(*) as cnt FROM local_accounts');
      if (accCntRes.rows.item(0).cnt === 0) {
        const defaultHash = hashPasswordLocal('123456');
        const initAccs = [
          ['u_wangkai', '20241060210', '王凯', defaultHash, '#25C7C1', '凯', '计算机科学与技术 2024级', ['MOBILE_DEV', 'OS_SYS', 'NET_COMP', 'DATA_STRUCT']],
          ['u_linxi', '20241060218', '林汐', defaultHash, '#3B82F6', '汐', '熬夜画思维导图选手 / 图书馆常驻', ['MOBILE_DEV', 'OS_SYS', 'NET_COMP']]
        ];
        for (const a of initAccs) {
          await execSql(
            'INSERT OR REPLACE INTO local_accounts (id, student_no, name, password_hash, avatar_color, avatar_text, bio, courses_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [a[0], a[1], a[2], a[3], a[4], a[5], a[6], JSON.stringify(a[7]), Date.now()]
          );
        }
      }

      const cntRes = await execSql('SELECT COUNT(*) as cnt FROM courses');
      const cnt = cntRes.rows.item(0).cnt;
      if (cnt === 0) {
        const seed = getDefaultData();
        for (const c of seed.courses) {
          await execSql('INSERT OR REPLACE INTO courses (id, user_id, code, name, teacher, color, location) VALUES (?, ?, ?, ?, ?, ?, ?)', [c.id, 'u_wangkai', c.code, c.name, c.teacher, c.color, c.location]);
        }
        for (const d of seed.deadlines) {
          await execSql('INSERT OR REPLACE INTO deadlines (id, user_id, course_id, shared_id, title, due_at, priority, completed, completed_at, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [d.id, 'u_wangkai', d.course_id, d.shared_id, d.title, d.due_at, d.priority, d.completed, d.completed_at, d.note]);
        }
        for (const e of seed.exams) {
          await execSql('INSERT OR REPLACE INTO exams (id, user_id, course_id, title, exam_at, room, seat, exam_type, memo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [e.id, 'u_wangkai', e.course_id, e.title, e.exam_at, e.room, e.seat, e.exam_type, e.memo]);
        }
        for (const n of seed.course_notes) {
          await execSql('INSERT OR REPLACE INTO course_notes (id, user_id, course_id, title, image_path, image_data, ocr_text, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [n.id, 'u_wangkai', n.course_id, n.title, n.image_path, n.image_data, n.ocr_text, n.tags, n.created_at]);
        }
      }
      localStorage.setItem(SQLITE_SCHEMA_KEY, '1');
      return { engine: 'sqlite' };
    } catch (err) {
      console.warn('SQLite init failed, falling back to localStorage:', err);
      useSqlite = false;
    }
  }

  // Web H5 / 降级初始化 localStorage 种子数据（归属默认账号 u_wangkai，新注册账号各自隔离空白起步）
  const seed = getDefaultData();
  if (!localStorage.getItem(LS_PREFIX + 'local_accounts')) {
    const defaultHash = hashPasswordLocal('123456');
    lsSet('local_accounts', [
      { id: 'u_wangkai', student_no: '20241060210', name: '王凯', password_hash: defaultHash, avatar_color: '#25C7C1', avatar_text: '凯', bio: '计算机科学与技术 2024级', courses: ['MOBILE_DEV', 'OS_SYS', 'NET_COMP', 'DATA_STRUCT'], created_at: Date.now() },
      { id: 'u_linxi', student_no: '20241060218', name: '林汐', password_hash: defaultHash, avatar_color: '#3B82F6', avatar_text: '汐', bio: '熬夜画思维导图选手 / 图书馆常驻', courses: ['MOBILE_DEV', 'OS_SYS', 'NET_COMP'], created_at: Date.now() }
    ]);
  }
  if (!localStorage.getItem(LS_PREFIX + 'courses')) lsSet('courses', seed.courses.map((c) => ({ ...c, user_id: 'u_wangkai' })));
  if (!localStorage.getItem(LS_PREFIX + 'deadlines')) lsSet('deadlines', seed.deadlines.map((d) => ({ ...d, user_id: 'u_wangkai' })));
  if (!localStorage.getItem(LS_PREFIX + 'exams')) lsSet('exams', seed.exams.map((e) => ({ ...e, user_id: 'u_wangkai' })));
  if (!localStorage.getItem(LS_PREFIX + 'course_notes')) lsSet('course_notes', seed.course_notes.map((n) => ({ ...n, user_id: 'u_wangkai' })));
  if (!localStorage.getItem(LS_PREFIX + 'posts_cache')) lsSet('posts_cache', []);
  if (!localStorage.getItem(LS_PREFIX + 'group_cache')) lsSet('group_cache', {});
  if (!localStorage.getItem(LS_PREFIX + 'sync_queue')) lsSet('sync_queue', []);
  return { engine: 'localStorage' };
}

export function getStorageEngineName() {
  return useSqlite ? 'SQLite (cordova-sqlite-storage)' : 'Web localStorage (同构降级)';
}

// ==================== Local Accounts (Offline Auth) ====================
function normalizeLocalAccRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    student_no: row.student_no || '',
    name: row.name,
    password_hash: row.password_hash || '',
    avatar_color: row.avatar_color || '#25C7C1',
    avatar_text: row.avatar_text || (row.name || '友').slice(-1),
    bio: row.bio || '',
    courses: Array.isArray(row.courses) ? row.courses : JSON.parse(row.courses_json || '[]'),
    created_at: row.created_at || Date.now()
  };
}

export async function upsertLocalAccount(acc) {
  if (!acc || !acc.id) return;
  const normalized = normalizeLocalAccRow(acc);
  if (useSqlite) {
    const res = await execSql('SELECT password_hash FROM local_accounts WHERE id = ?', [normalized.id]);
    const existingHash = res.rows.length > 0 ? res.rows.item(0).password_hash : '';
    const pwdHash = normalized.password_hash || existingHash || hashPasswordLocal('123456');
    await execSql(
      'INSERT OR REPLACE INTO local_accounts (id, student_no, name, password_hash, avatar_color, avatar_text, bio, courses_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        normalized.id, normalized.student_no, normalized.name, pwdHash,
        normalized.avatar_color, normalized.avatar_text, normalized.bio,
        JSON.stringify(normalized.courses || []), normalized.created_at
      ]
    );
    return;
  }
  const list = lsGet('local_accounts', []);
  const idx = list.findIndex((a) => a.id === normalized.id);
  const existingHash = idx >= 0 ? list[idx].password_hash : '';
  const merged = { ...normalized, password_hash: normalized.password_hash || existingHash || hashPasswordLocal('123456') };
  if (idx >= 0) list[idx] = merged;
  else list.push(merged);
  lsSet('local_accounts', list);
}

export async function registerLocalAccount({ account, password, name, bio, avatarColor, courses }) {
  const cleanAccount = String(account || '').trim();
  const cleanName = String(name || '').trim();
  const cleanPwd = String(password || '');
  if (cleanAccount.length < 3) throw new Error('学号或登录账号至少 3 个字符');
  if (!cleanName) throw new Error('请填写姓名或昵称');
  if (cleanPwd.length < 6) throw new Error('密码长度至少需要 6 位');

  if (useSqlite) {
    const dup = await execSql('SELECT id FROM local_accounts WHERE student_no = ?', [cleanAccount]);
    if (dup.rows.length > 0) throw new Error('该学号/账号已在本机注册，请直接登录');
  } else {
    const list = lsGet('local_accounts', []);
    if (list.some((a) => a.student_no === cleanAccount)) {
      throw new Error('该学号/账号已在本机注册，请直接登录');
    }
  }

  const acc = {
    id: `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    student_no: cleanAccount,
    name: cleanName,
    password_hash: hashPasswordLocal(cleanPwd),
    avatar_color: avatarColor || '#25C7C1',
    avatar_text: cleanName.slice(-1),
    bio: String(bio || '').trim() || 'UniPulse 校园用户',
    courses: Array.isArray(courses) ? courses : [],
    created_at: Date.now()
  };
  await upsertLocalAccount(acc);
  const { password_hash, ...safeUser } = acc;
  return { user: safeUser, passwordHash: password_hash };
}

export async function verifyLocalSignin(account, password) {
  const cleanAccount = String(account || '').trim();
  const cleanPwd = String(password || '');
  let found = null;
  if (useSqlite) {
    const res = await execSql('SELECT * FROM local_accounts WHERE student_no = ? OR name = ? LIMIT 1', [cleanAccount, cleanAccount]);
    if (res.rows.length > 0) found = normalizeLocalAccRow(res.rows.item(0));
  } else {
    const list = lsGet('local_accounts', []);
    const raw = list.find((a) => a.student_no === cleanAccount || a.name === cleanAccount);
    if (raw) found = normalizeLocalAccRow(raw);
  }
  if (!found) {
    throw new Error('离线缓存中未找到该账号，请联网登录或先注册');
  }
  if (found.password_hash !== hashPasswordLocal(cleanPwd)) {
    throw new Error('密码错误，请重新输入');
  }
  const { password_hash, ...safeUser } = found;
  return safeUser;
}

export async function changeLocalPassword(userId, oldPassword, newPassword) {
  const newHash = hashPasswordLocal(newPassword);
  const oldHash = hashPasswordLocal(oldPassword);
  if (useSqlite) {
    const res = await execSql('SELECT * FROM local_accounts WHERE id = ?', [userId]);
    if (res.rows.length > 0) {
      const row = res.rows.item(0);
      if (row.password_hash && row.password_hash !== oldHash) {
        throw new Error('当前密码不正确');
      }
      await execSql('UPDATE local_accounts SET password_hash = ? WHERE id = ?', [newHash, userId]);
    }
    return newHash;
  }
  const list = lsGet('local_accounts', []);
  const idx = list.findIndex((a) => a.id === userId);
  if (idx >= 0) {
    if (list[idx].password_hash && list[idx].password_hash !== oldHash) {
      throw new Error('当前密码不正确');
    }
    list[idx].password_hash = newHash;
    lsSet('local_accounts', list);
  }
  return newHash;
}

// ==================== Courses ====================
export async function listCourses() {
  if (useSqlite) {
    return rowsToArray(await execSql("SELECT * FROM courses WHERE COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ?", [activeUserId]));
  }
  return lsGet('courses', []).filter((c) => (c.user_id || 'u_wangkai') === activeUserId);
}

export async function saveCourse(course) {
  const uid = course.user_id || activeUserId;
  if (useSqlite) {
    await execSql('INSERT OR REPLACE INTO courses (id, user_id, code, name, teacher, color, location) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      course.id, uid, course.code || course.id, course.name, course.teacher || '', course.color || '#25C7C1', course.location || ''
    ]);
    return;
  }
  const row = { ...course, user_id: uid };
  const list = lsGet('courses', []);
  const idx = list.findIndex((c) => c.id === row.id);
  if (idx >= 0) list[idx] = row;
  else list.push(row);
  lsSet('courses', list);
}

export async function deleteCourse(id) {
  if (useSqlite) {
    await execSql("DELETE FROM courses WHERE id = ? AND COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ?", [id, activeUserId]);
    return;
  }
  lsSet('courses', lsGet('courses', []).filter((c) => !(c.id === id && (c.user_id || 'u_wangkai') === activeUserId)));
}

// ==================== Deadlines ====================
export async function listDeadlines() {
  if (useSqlite) {
    return rowsToArray(await execSql("SELECT * FROM deadlines WHERE COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ? ORDER BY completed ASC, due_at ASC", [activeUserId]));
  }
  return lsGet('deadlines', [])
    .filter((d) => (d.user_id || 'u_wangkai') === activeUserId)
    .sort((a, b) => (a.completed - b.completed) || (a.due_at - b.due_at));
}

export async function saveDeadline(d) {
  const uid = d.user_id || activeUserId;
  if (useSqlite) {
    await execSql(
      'INSERT OR REPLACE INTO deadlines (id, user_id, course_id, shared_id, title, due_at, priority, completed, completed_at, note, remind_before_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        d.id, uid, d.course_id || '', d.shared_id || '', d.title, d.due_at,
        d.priority || 'high', d.completed ? 1 : 0, d.completed_at || 0,
        d.note || '', Number(d.remind_before_min ?? 60)
      ]
    );
    return;
  }
  const row = { ...d, user_id: uid };
  const list = lsGet('deadlines', []);
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx >= 0) list[idx] = row;
  else list.unshift(row);
  lsSet('deadlines', list);
}

export async function deleteDeadline(id) {
  if (useSqlite) {
    await execSql("DELETE FROM deadlines WHERE id = ? AND COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ?", [id, activeUserId]);
    return;
  }
  lsSet('deadlines', lsGet('deadlines', []).filter((d) => !(d.id === id && (d.user_id || 'u_wangkai') === activeUserId)));
}

// ==================== Exams ====================
export async function listExams() {
  if (useSqlite) {
    return rowsToArray(await execSql("SELECT * FROM exams WHERE COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ? ORDER BY exam_at ASC", [activeUserId]));
  }
  return lsGet('exams', [])
    .filter((e) => (e.user_id || 'u_wangkai') === activeUserId)
    .sort((a, b) => a.exam_at - b.exam_at);
}

export async function saveExam(e) {
  const uid = e.user_id || activeUserId;
  if (useSqlite) {
    await execSql(
      'INSERT OR REPLACE INTO exams (id, user_id, course_id, title, exam_at, room, seat, exam_type, memo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [e.id, uid, e.course_id || '', e.title, e.exam_at, e.room || '', e.seat || '', e.exam_type || '闭卷笔试', e.memo || '']
    );
    return;
  }
  const row = { ...e, user_id: uid };
  const list = lsGet('exams', []);
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx >= 0) list[idx] = row;
  else list.push(row);
  lsSet('exams', list);
}

export async function deleteExam(id) {
  if (useSqlite) {
    await execSql("DELETE FROM exams WHERE id = ? AND COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ?", [id, activeUserId]);
    return;
  }
  lsSet('exams', lsGet('exams', []).filter((e) => !(e.id === id && (e.user_id || 'u_wangkai') === activeUserId)));
}

// ==================== Course Notes & OCR ====================
export async function listCourseNotes() {
  if (useSqlite) {
    return rowsToArray(await execSql("SELECT * FROM course_notes WHERE COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ? ORDER BY created_at DESC", [activeUserId]));
  }
  return lsGet('course_notes', [])
    .filter((n) => (n.user_id || 'u_wangkai') === activeUserId)
    .sort((a, b) => b.created_at - a.created_at);
}

export async function saveCourseNote(n) {
  const uid = n.user_id || activeUserId;
  if (useSqlite) {
    await execSql(
      'INSERT OR REPLACE INTO course_notes (id, user_id, course_id, title, image_path, image_data, ocr_text, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [n.id, uid, n.course_id, n.title, n.image_path || '', n.image_data || '', n.ocr_text || '', n.tags || '', n.created_at || Date.now()]
    );
    return;
  }
  const row = { ...n, user_id: uid };
  const list = lsGet('course_notes', []);
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx >= 0) list[idx] = row;
  else list.unshift(row);
  lsSet('course_notes', list);
}

export async function deleteCourseNote(id) {
  if (useSqlite) {
    await execSql("DELETE FROM course_notes WHERE id = ? AND COALESCE(NULLIF(user_id, ''), 'u_wangkai') = ?", [id, activeUserId]);
    return;
  }
  lsSet('course_notes', lsGet('course_notes', []).filter((n) => !(n.id === id && (n.user_id || 'u_wangkai') === activeUserId)));
}

// ==================== Posts & Group Cache (Write-Through Memory + Single-Tx Batch) ====================
export async function cachePosts(posts) {
  memPostsCache = posts;
  writeFastSnapshot(activeUserId, { posts: Array.isArray(posts) ? posts.slice(0, 24) : [] });
  if (useSqlite && sqliteDb) {
    const now = Date.now();
    return new Promise((resolve) => {
      sqliteDb.transaction(
        (tx) => {
          tx.executeSql('DELETE FROM posts_cache');
          for (const p of posts) {
            tx.executeSql('INSERT OR REPLACE INTO posts_cache (id, payload_json, updated_at) VALUES (?, ?, ?)', [
              p.id,
              JSON.stringify(p),
              now
            ]);
          }
        },
        () => resolve(),
        () => resolve()
      );
    });
  }
  lsSet('posts_cache', posts);
}

export async function getCachedPosts() {
  if (Array.isArray(memPostsCache) && memPostsCache.length > 0) {
    return memPostsCache;
  }
  if (useSqlite) {
    const rows = rowsToArray(await execSql('SELECT payload_json FROM posts_cache ORDER BY updated_at DESC'));
    memPostsCache = rows.map((r) => JSON.parse(r.payload_json));
    return memPostsCache;
  }
  memPostsCache = lsGet('posts_cache', []);
  return memPostsCache;
}

export async function setGroupCache(key, value) {
  memGroupCache.set(key, value);
  if (groupPersistTimers.has(key)) {
    clearTimeout(groupPersistTimers.get(key));
  }
  const timer = setTimeout(() => {
    groupPersistTimers.delete(key);
    const val = memGroupCache.get(key);
    if (useSqlite) {
      execSql('INSERT OR REPLACE INTO group_cache (key, payload_json, updated_at) VALUES (?, ?, ?)', [
        key,
        JSON.stringify(val),
        Date.now()
      ]).catch(() => {});
      return;
    }
    const map = lsGet('group_cache', {});
    map[key] = val;
    lsSet('group_cache', map);
  }, 180);
  groupPersistTimers.set(key, timer);
}

export async function getGroupCache(key, fallback = null) {
  if (memGroupCache.has(key)) {
    return memGroupCache.get(key);
  }
  if (useSqlite) {
    const res = await execSql('SELECT payload_json FROM group_cache WHERE key = ?', [key]);
    if (res.rows.length > 0) {
      const parsed = JSON.parse(res.rows.item(0).payload_json);
      memGroupCache.set(key, parsed);
      return parsed;
    }
    return fallback;
  }
  const map = lsGet('group_cache', {});
  if (map[key] !== undefined) {
    memGroupCache.set(key, map[key]);
    return map[key];
  }
  return fallback;
}

// ==================== Offline Sync Queue ====================
export async function enqueueSync(action, endpoint, method, payload) {
  const item = {
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    endpoint,
    method: method || 'POST',
    payload_json: JSON.stringify(payload || {}),
    created_at: Date.now()
  };
  if (useSqlite) {
    await execSql('INSERT INTO sync_queue (id, action, endpoint, method, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      item.id, item.action, item.endpoint, item.method, item.payload_json, item.created_at
    ]);
    return item;
  }
  const q = lsGet('sync_queue', []);
  q.push(item);
  lsSet('sync_queue', q);
  return item;
}

export async function listSyncQueue() {
  if (useSqlite) {
    return rowsToArray(await execSql('SELECT * FROM sync_queue ORDER BY created_at ASC'));
  }
  return lsGet('sync_queue', []);
}

export async function removeSyncItem(id) {
  if (useSqlite) {
    await execSql('DELETE FROM sync_queue WHERE id = ?', [id]);
    return;
  }
  lsSet('sync_queue', lsGet('sync_queue', []).filter((q) => q.id !== id));
}

export async function restoreBackupData(backup) {
  if (!backup || typeof backup !== 'object') {
    throw new Error('备份数据格式无效');
  }
  const counts = { courses: 0, deadlines: 0, exams: 0, notes: 0 };
  if (Array.isArray(backup.courses)) {
    for (const c of backup.courses) {
      if (c && c.id && c.name) {
        await saveCourse(c);
        counts.courses++;
      }
    }
  }
  if (Array.isArray(backup.deadlines)) {
    for (const d of backup.deadlines) {
      if (d && d.id && d.title) {
        await saveDeadline(d);
        counts.deadlines++;
      }
    }
  }
  if (Array.isArray(backup.exams)) {
    for (const e of backup.exams) {
      if (e && e.id && e.title) {
        await saveExam(e);
        counts.exams++;
      }
    }
  }
  const noteArr = Array.isArray(backup.notes) ? backup.notes : backup.course_notes;
  if (Array.isArray(noteArr)) {
    for (const n of noteArr) {
      if (n && n.id && n.title) {
        await saveCourseNote(n);
        counts.notes++;
      }
    }
  }
  return counts;
}
