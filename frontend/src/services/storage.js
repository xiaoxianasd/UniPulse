// 端侧 Offline-First 数据存储引擎：
// Cordova 环境优先使用 cordova-sqlite-storage 7 张关系表；浏览器 H5 自动降级至 localStorage 同构存储。

const LS_PREFIX = 'unipulse_db_v1_';
let sqliteDb = null;
let useSqlite = false;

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
        course_id: 'MOBILE_DEV',
        shared_id: 'sddl_1',
        title: '提交《课伴 UniPulse》期末报告与源码打包',
        due_at: now + 6 * day + 8 * hour,
        priority: 'high',
        completed: 0,
        completed_at: 0,
        note: '含 Word 纸质版双面打印 + 雨课堂电子版'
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
        title: '移动应用软件开发实训项目答辩',
        exam_at: now + 7 * day + 2 * hour,
        room: '格物楼 B204 机房',
        seat: '第1组-06',
        exam_type: '现场演示答辩',
        memo: '携带 APK 模拟器与节点同步演示环境'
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

      const ddls = [
        `CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, code TEXT, name TEXT, teacher TEXT, color TEXT, location TEXT)`,
        `CREATE TABLE IF NOT EXISTS deadlines (id TEXT PRIMARY KEY, course_id TEXT, shared_id TEXT, title TEXT, due_at INTEGER, priority TEXT, completed INTEGER, completed_at INTEGER, note TEXT, remind_before_min INTEGER DEFAULT 60)`,
        `CREATE TABLE IF NOT EXISTS exams (id TEXT PRIMARY KEY, course_id TEXT, title TEXT, exam_at INTEGER, room TEXT, seat TEXT, exam_type TEXT, memo TEXT)`,
        `CREATE TABLE IF NOT EXISTS course_notes (id TEXT PRIMARY KEY, course_id TEXT, title TEXT, image_path TEXT, image_data TEXT, ocr_text TEXT, tags TEXT, created_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS posts_cache (id TEXT PRIMARY KEY, payload_json TEXT, updated_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS group_cache (key TEXT PRIMARY KEY, payload_json TEXT, updated_at INTEGER)`,
        `CREATE TABLE IF NOT EXISTS sync_queue (id TEXT PRIMARY KEY, action TEXT, endpoint TEXT, method TEXT, payload_json TEXT, created_at INTEGER)`
      ];
      for (const sql of ddls) {
        await execSql(sql);
      }
      try {
        await execSql('ALTER TABLE deadlines ADD COLUMN remind_before_min INTEGER DEFAULT 60');
      } catch {
        // column already exists
      }

      const cntRes = await execSql('SELECT COUNT(*) as cnt FROM courses');
      const cnt = cntRes.rows.item(0).cnt;
      if (cnt === 0) {
        const seed = getDefaultData();
        for (const c of seed.courses) {
          await execSql('INSERT OR REPLACE INTO courses (id, code, name, teacher, color, location) VALUES (?, ?, ?, ?, ?, ?)', [c.id, c.code, c.name, c.teacher, c.color, c.location]);
        }
        for (const d of seed.deadlines) {
          await execSql('INSERT OR REPLACE INTO deadlines (id, course_id, shared_id, title, due_at, priority, completed, completed_at, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [d.id, d.course_id, d.shared_id, d.title, d.due_at, d.priority, d.completed, d.completed_at, d.note]);
        }
        for (const e of seed.exams) {
          await execSql('INSERT OR REPLACE INTO exams (id, course_id, title, exam_at, room, seat, exam_type, memo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [e.id, e.course_id, e.title, e.exam_at, e.room, e.seat, e.exam_type, e.memo]);
        }
        for (const n of seed.course_notes) {
          await execSql('INSERT OR REPLACE INTO course_notes (id, course_id, title, image_path, image_data, ocr_text, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [n.id, n.course_id, n.title, n.image_path, n.image_data, n.ocr_text, n.tags, n.created_at]);
        }
      }
      return { engine: 'sqlite' };
    } catch (err) {
      console.warn('SQLite init failed, falling back to localStorage:', err);
      useSqlite = false;
    }
  }

  // Web H5 / 降级初始化 localStorage 种子数据
  const seed = getDefaultData();
  if (!localStorage.getItem(LS_PREFIX + 'courses')) lsSet('courses', seed.courses);
  if (!localStorage.getItem(LS_PREFIX + 'deadlines')) lsSet('deadlines', seed.deadlines);
  if (!localStorage.getItem(LS_PREFIX + 'exams')) lsSet('exams', seed.exams);
  if (!localStorage.getItem(LS_PREFIX + 'course_notes')) lsSet('course_notes', seed.course_notes);
  if (!localStorage.getItem(LS_PREFIX + 'posts_cache')) lsSet('posts_cache', []);
  if (!localStorage.getItem(LS_PREFIX + 'group_cache')) lsSet('group_cache', {});
  if (!localStorage.getItem(LS_PREFIX + 'sync_queue')) lsSet('sync_queue', []);
  return { engine: 'localStorage' };
}

export function getStorageEngineName() {
  return useSqlite ? 'SQLite (cordova-sqlite-storage)' : 'Web localStorage (同构降级)';
}

// ==================== Courses ====================
export async function listCourses() {
  if (useSqlite) {
    return rowsToArray(await execSql('SELECT * FROM courses'));
  }
  return lsGet('courses', []);
}

export async function saveCourse(course) {
  if (useSqlite) {
    await execSql('INSERT OR REPLACE INTO courses (id, code, name, teacher, color, location) VALUES (?, ?, ?, ?, ?, ?)', [
      course.id, course.code || course.id, course.name, course.teacher || '', course.color || '#25C7C1', course.location || ''
    ]);
    return;
  }
  const list = lsGet('courses', []);
  const idx = list.findIndex((c) => c.id === course.id);
  if (idx >= 0) list[idx] = course;
  else list.push(course);
  lsSet('courses', list);
}

export async function deleteCourse(id) {
  if (useSqlite) {
    await execSql('DELETE FROM courses WHERE id = ?', [id]);
    return;
  }
  lsSet('courses', lsGet('courses', []).filter((c) => c.id !== id));
}

// ==================== Deadlines ====================
export async function listDeadlines() {
  if (useSqlite) {
    return rowsToArray(await execSql('SELECT * FROM deadlines ORDER BY completed ASC, due_at ASC'));
  }
  return lsGet('deadlines', []).sort((a, b) => (a.completed - b.completed) || (a.due_at - b.due_at));
}

export async function saveDeadline(d) {
  if (useSqlite) {
    await execSql(
      'INSERT OR REPLACE INTO deadlines (id, course_id, shared_id, title, due_at, priority, completed, completed_at, note, remind_before_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        d.id, d.course_id || '', d.shared_id || '', d.title, d.due_at,
        d.priority || 'high', d.completed ? 1 : 0, d.completed_at || 0,
        d.note || '', Number(d.remind_before_min ?? 60)
      ]
    );
    return;
  }
  const list = lsGet('deadlines', []);
  const idx = list.findIndex((item) => item.id === d.id);
  if (idx >= 0) list[idx] = d;
  else list.unshift(d);
  lsSet('deadlines', list);
}

export async function deleteDeadline(id) {
  if (useSqlite) {
    await execSql('DELETE FROM deadlines WHERE id = ?', [id]);
    return;
  }
  lsSet('deadlines', lsGet('deadlines', []).filter((d) => d.id !== id));
}

// ==================== Exams ====================
export async function listExams() {
  if (useSqlite) {
    return rowsToArray(await execSql('SELECT * FROM exams ORDER BY exam_at ASC'));
  }
  return lsGet('exams', []).sort((a, b) => a.exam_at - b.exam_at);
}

export async function saveExam(e) {
  if (useSqlite) {
    await execSql(
      'INSERT OR REPLACE INTO exams (id, course_id, title, exam_at, room, seat, exam_type, memo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [e.id, e.course_id || '', e.title, e.exam_at, e.room || '', e.seat || '', e.exam_type || '闭卷笔试', e.memo || '']
    );
    return;
  }
  const list = lsGet('exams', []);
  const idx = list.findIndex((item) => item.id === e.id);
  if (idx >= 0) list[idx] = e;
  else list.push(e);
  lsSet('exams', list);
}

export async function deleteExam(id) {
  if (useSqlite) {
    await execSql('DELETE FROM exams WHERE id = ?', [id]);
    return;
  }
  lsSet('exams', lsGet('exams', []).filter((e) => e.id !== id));
}

// ==================== Course Notes & OCR ====================
export async function listCourseNotes() {
  if (useSqlite) {
    return rowsToArray(await execSql('SELECT * FROM course_notes ORDER BY created_at DESC'));
  }
  return lsGet('course_notes', []).sort((a, b) => b.created_at - a.created_at);
}

export async function saveCourseNote(n) {
  if (useSqlite) {
    await execSql(
      'INSERT OR REPLACE INTO course_notes (id, course_id, title, image_path, image_data, ocr_text, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [n.id, n.course_id, n.title, n.image_path || '', n.image_data || '', n.ocr_text || '', n.tags || '', n.created_at || Date.now()]
    );
    return;
  }
  const list = lsGet('course_notes', []);
  const idx = list.findIndex((item) => item.id === n.id);
  if (idx >= 0) list[idx] = n;
  else list.unshift(n);
  lsSet('course_notes', list);
}

export async function deleteCourseNote(id) {
  if (useSqlite) {
    await execSql('DELETE FROM course_notes WHERE id = ?', [id]);
    return;
  }
  lsSet('course_notes', lsGet('course_notes', []).filter((n) => n.id !== id));
}

// ==================== Posts & Group Cache ====================
export async function cachePosts(posts) {
  if (useSqlite) {
    await execSql('DELETE FROM posts_cache');
    const now = Date.now();
    for (const p of posts) {
      await execSql('INSERT OR REPLACE INTO posts_cache (id, payload_json, updated_at) VALUES (?, ?, ?)', [p.id, JSON.stringify(p), now]);
    }
    return;
  }
  lsSet('posts_cache', posts);
}

export async function getCachedPosts() {
  if (useSqlite) {
    const rows = rowsToArray(await execSql('SELECT payload_json FROM posts_cache ORDER BY updated_at DESC'));
    return rows.map((r) => JSON.parse(r.payload_json));
  }
  return lsGet('posts_cache', []);
}

export async function setGroupCache(key, value) {
  if (useSqlite) {
    await execSql('INSERT OR REPLACE INTO group_cache (key, payload_json, updated_at) VALUES (?, ?, ?)', [key, JSON.stringify(value), Date.now()]);
    return;
  }
  const map = lsGet('group_cache', {});
  map[key] = value;
  lsSet('group_cache', map);
}

export async function getGroupCache(key, fallback = null) {
  if (useSqlite) {
    const res = await execSql('SELECT payload_json FROM group_cache WHERE key = ?', [key]);
    if (res.rows.length > 0) return JSON.parse(res.rows.item(0).payload_json);
    return fallback;
  }
  const map = lsGet('group_cache', {});
  return map[key] !== undefined ? map[key] : fallback;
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
