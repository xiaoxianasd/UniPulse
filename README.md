# 《课伴UniPulse》—— 大学生学业协同与校园生活共享频道App

2026秋季《移动应用软件开发实训》期末考核项目（基于Apache Cordova 13 + cordova-android 15.1.0混合移动应用架构）。详细环境配置、复现步骤与AI用量说明见[开发说明.md](./开发说明.md)，成品安装包见[UniPulse-debug.apk](./UniPulse-debug.apk)。

## 目录结构

```text
UniPulse/
├── frontend/                              # Vue 3 + Vite 6 前端工程
│   ├── public/covers/                     # 本地预置校园生活与中英文课程板书封面图
│   └── src/
│       ├── components/                    # SpatialCanvasBg / TopLeftNavCapsule / RightTaskPopup / BottomLeftFilterOrb / PostDetailModal / CommentThread / SchedulePanel / CoursewarePanel / StudyGroupPanel / ProfilePanel / ImageLightbox
│       ├── services/                      # nativeBridge.js / storage.js (SQLite 7表) / api.js (REST + WebSocket)
│       └── styles/unipulse.css            # 空间制图画布与移动端60fps流畅适配样式
├── plugins/cordova-plugin-unipulse-native/# 自研Java原生插件 (v1.1.0)
│   └── src/android/
│       ├── UniPulseNative.java            # Google ML Kit离线中文OCR + Canvas压缩水印 + AlarmManager定时闹钟 + 存储诊断
│       └── UniPulseAlarmReceiver.java     # 后台定时系统通知广播接收器
├── server/                                # Node.js + Express + WebSocket + sql.js 协作后端
│   ├── db.js                              # 服务端SQLite持久化(10表)与种子数据
│   ├── index.js                           # REST API + WebSocket实时同步与聊天广播 + H5托管 + OCR接口
│   └── ocr_worker.py                      # 常驻Python RapidOCR (PP-OCRv4 ONNX) 离线OCR工作进程
├── cordova-app/                           # Cordova Android工程目录
├── start-backend.ps1                      # 一键启动后端
├── build-android.ps1                      # 一键打包并输出 UniPulse-debug.apk
├── 开发说明.md                            # 环境依赖、复现指南与AI辅助开发Token统计
├── ai_token_usage.png                     # AI辅助开发Token消耗统计图
└── UniPulse-debug.apk                     # 可直接安装的Android Debug安装包
```

## 快速复现步骤

### 1. 启动后端协作服务（端口3001）
> 若需在电脑/Web浏览器端体验图片OCR文字识别，请先安装Python依赖：`pip install rapidocr-onnxruntime opencv-python`（Android APK端侧使用原生ML Kit离线识别，无需Python环境）。

```powershell
cd UniPulse
.\start-backend.ps1
```
- 电脑浏览器直接访问 `http://localhost:3001` 即可打开H5同学端，与Android模拟器/真机进行双端实时联调演示。
- 模拟器访问宿主机支持 `http://10.0.2.2:3001` 与 `127.0.0.1:3001`（配合 `adb reverse tcp:3001 tcp:3001`）自动切换；真机可在App左上抽拉菜单 ->「我的」中输入电脑局域网IP并测速重连。

### 2. 构建Android APK
```powershell
cd UniPulse
.\build-android.ps1
```
产物输出：[UniPulse-debug.apk](./UniPulse-debug.apk)。

## 主要特性与技术亮点

1. **Laterano × Fluent 空间动态分享频道**：`<canvas>` 实时绘制低负载等高线空间背景；主频道采用轻量高低错落图文卡片流，支持 `CARD / NODE` 一键视图切换与全屏灯箱预览；评论区采用连续竖线连接楼中楼回复，作者可编辑/删除动态及删除评论。
2. **非传统紧凑交互框架**：取消底部导航栏，改为**左上角胶囊极简下拉抽拉栏**（集成模块切换、搜索与刷新）；**每次启动右上角自动弹出最近两项紧急任务框**（支持一键 `HIDE` 收起为右上小标签并随时重新展开）；**左下角悬浮筛选球**快速切换「全部 / 已点赞 / 已关注 / 学习干货」。
3. **Camera一键归档 + 双端离线OCR**：在「课件整理」中通过 `cordova-plugin-camera` 拍照/选图，经自研Java插件 `UniPulseNative.processImage` EXIF校正、等比压缩并绘制课程日期/胶片水印后保存；随后优先调用端侧 **Google ML Kit中文离线识别引擎**提取文字（Web预览端由常驻 `ocr_worker.py` RapidOCR PP-OCRv4离线引擎承接），支持480ms防抖自动保存、分享至学习组/主频道及 `cordova-plugin-file` 导出 `.md` 手册。
4. **学习组实时聊天室、同课DDL提醒与离线优先**：加入邀请码 `CS2026` 学习组后，可在「聊天室」通过WebSocket实时收发文字、带水印图片、引用回复、撤回本人消息与点击跳转DDL/大纲卡片；「同课DDL」支持后台 `AlarmManager.setAndAllowWhileIdle` + `UniPulseAlarmReceiver` 定时系统通知与同课一键提醒；端侧由 `cordova-sqlite-storage`（7张表）+ `sync_queue` 队列保障断网完整可用。
