# 在线考试系统 - 实施计划

> 基于 [`plans/exam-system-plan.md`](plans/exam-system-plan.md) 架构设计文档

## 项目概述

实现一个轻量级在线考试系统，部署于内网服务器。支持选择题考试、考生姓名验证、多管理员登录、SM4 加密题库存储、考试记录查询、错题解析查看、批量导入题目。

**技术栈：** Node.js + Express + 纯前端 HTML/CSS/JS + SM4 加密 + JWT 鉴权

---

## 实施阶段（全部完成 ✅）

### 第一阶段：项目初始化 ✅

**目标：** 创建项目骨架，安装依赖

| 步骤 | 文件/操作 | 说明 | 状态 |
|------|-----------|------|------|
| 1.1 | 创建目录结构 | 按架构文档创建所有目录 | ✅ |
| 1.2 | `package.json` | 初始化 npm 项目，添加依赖 | ✅ |
| 1.3 | `.env` | 创建环境变量模板 | ✅ |
| 1.4 | `.gitignore` | 创建 Git 忽略规则 | ✅ |

**目录结构：**
```
exam-system/
├── server.js
├── package.json
├── .env
├── .gitignore
├── test_security.bat
├── middleware/
│   ├── studentAuth.js
│   ├── adminAuth.js
│   └── rateLimit.js
├── routes/
│   ├── student.js
│   ├── admin.js
│   ├── exam.js
│   └── record.js
├── services/
│   ├── cryptoService.js
│   ├── questionBankService.js
│   ├── examService.js
│   └── adminService.js
├── data/
├── tools/
│   ├── initData.js
│   ├── manageAdmins.js
│   ├── importQuestions.js
│   └── question-template.txt
├── public/
│   ├── student/
│   ├── admin/
│   └── css/
└── deploy/
    ├── deploy.sh
    ├── deploy.bat
    └── sync_to_ubuntu.bat
```

**依赖清单：**
```json
{
  "dependencies": {
    "express": "^4.18.0",
    "gm-crypt": "0.0.2",
    "jsonwebtoken": "^9.0.0",
    "express-rate-limit": "^7.0.0",
    "dotenv": "^16.0.0",
    "cors": "^2.8.0",
    "multer": "^1.4.5-lts.1"
  }
}
```

---

### 第二阶段：加密与工具模块 ✅

**目标：** 实现国密 SM4 加密工具和管理员/数据初始化工具

#### 2.1 `services/cryptoService.js` ✅

**功能：**
- `encryptData(plainText)` — SM4-CBC 加密，返回 Base64 字符串
- `decryptData(cipherText)` — SM4-CBC 解密，返回明文字符串
- `hashPassword(password)` — SHA256 哈希密码（作为 SM3 替代）
- `init(key, iv)` — 初始化 SM4 密钥

**密钥来源：** `.env` 文件中的 `SM4_KEY`（16字节）、`SM4_IV`（16字节）

#### 2.2 `tools/manageAdmins.js` ✅

**功能：** 命令行工具，支持：
- `node tools/manageAdmins.js add <username> <password> <role>` — 添加管理员
- `node tools/manageAdmins.js list` — 列出所有管理员
- `node tools/manageAdmins.js delete <username>` — 删除管理员
- `node tools/manageAdmins.js reset-password <username> <newPassword>` — 重置密码

#### 2.3 `tools/initData.js` ✅

**功能：** 初始化示例数据
- 创建加密题库文件 `data/questions.enc`（含行政、财务两个大类，示例题目）
- 创建示例试卷配置 `data/exams.json`
- 创建空考试记录 `data/records.json`
- 创建默认管理员（如果 `data/admins.json` 不存在）

#### 2.4 `tools/importQuestions.js` ✅

**功能：** 命令行批量导入工具
- 解析 TXT 模板文件
- 支持单选、多选、判断三种题型
- 预览解析结果后确认导入

#### 2.5 `tools/question-template.txt` ✅

**功能：** TXT 导入模板文件
- 格式：`【题型】` / `【内容】` / `【选项】` / `【答案】` / `【解析】`
- 题目之间用空行分隔

---

### 第三阶段：后端核心服务 ✅

**目标：** 实现业务逻辑层

#### 3.1 `services/questionBankService.js` ✅

**功能：**
- `loadQuestionBank()` — 从加密文件加载题库到内存
- `saveQuestionBank(data)` — 将内存题库加密写入文件
- `getCategories()` — 获取所有大类及题目数量统计
- `addCategory(name)` — 添加新大类
- `deleteCategory(categoryId)` — 删除大类
- `getQuestions(categoryId)` — 获取某大类下所有题目（含答案）
- `addQuestion(categoryId, type, question)` — 向某大类添加题目（含 XSS 消毒）
- `updateQuestion(categoryId, questionId, updates)` — 编辑题目
- `deleteQuestion(categoryId, questionId)` — 删除题目
- `sanitize(str)` — XSS 消毒函数（HTML 实体编码）

**数据流：**
```
启动时加载 → 解密 → 内存中操作 → 修改后加密写入文件
```

#### 3.2 `services/examService.js` ✅

**功能：**
- `createExam(config)` — 创建试卷配置
- `getExams()` — 获取所有试卷
- `updateExam(examId, updates)` — 更新试卷
- `deleteExam(examId)` — 删除试卷
- `pickAndSortQuestions(questionBank, examConfig)` — 随机选题 + 按题型排序（剥离答案和解析）
- `calculateScoreWithWrongQuestions(questionBank, examConfig, answers, pickedIds)` — 计分 + 收集错题解析
- `saveRecord(record)` — 保存考试记录
- `queryRecords(name, filters)` — 查询考试记录
- `exportRecordsToCSV(filters)` — 导出记录为 CSV

**随机选题逻辑：**
1. 按试卷配置从各大类各题型池中随机抽取指定数量题目
2. 按题型排序：单选 → 多选 → 判断
3. 同题型内随机打乱顺序
4. 剥离 `answer` 和 `explanation` 字段返回给前端

**计分逻辑：**
- 单选题/判断题：答案完全匹配即得分
- 多选题：全对才得分，部分对得 0 分
- 收集错题详情（含解析）写入考试记录

#### 3.3 `services/adminService.js` ✅

**功能：**
- `login(username, password)` — 管理员登录验证，返回 JWT
- `verifyToken(token)` — 验证 JWT token
- `getAdmins()` — 获取所有管理员列表
- `addAdmin(username, password, role, operatorRole)` — 添加管理员
- `deleteAdmin(adminId, operatorRole)` — 删除管理员

---

### 第四阶段：中间件 ✅

**目标：** 实现请求处理中间件

#### 4.1 `middleware/studentAuth.js` ✅

- 从 `X-Student-Name` 请求头中提取考生姓名
- 验证姓名非空（2-50 字符）
- 将姓名注入 `req.studentName`

#### 4.2 `middleware/adminAuth.js` ✅

- 从 `Authorization` 头提取 JWT token
- 验证 token 有效性（过期时间 24h）
- 将管理员信息注入 `req.admin`
- `superAdminAuth` — 仅 super 角色可访问

#### 4.3 `middleware/rateLimit.js` ✅

- 使用 `express-rate-limit` 配置 4 级频率限制
- 通用接口：每分钟 100 次
- 考生接口：每分钟 30 次
- 管理员接口：每分钟 60 次
- 登录接口：每分钟 10 次（防暴力破解）

---

### 第五阶段：路由层 ✅

**目标：** 实现 API 路由

#### 5.1 `routes/student.js` ✅

| 方法 | 路径 | 功能 |
|------|------|------|
| POST | `/api/student/login` | 考生登录，返回可用试卷列表 |

#### 5.2 `routes/exam.js` ✅

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/exams` | 获取可用试卷列表 |
| GET | `/api/exam/:id` | 获取试卷题目（随机选题 + 剥离答案） |
| POST | `/api/submit` | 提交答案，返回成绩 + 错题解析 |

#### 5.3 `routes/record.js` ✅

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/records` | 查询本人考试记录 |

#### 5.4 `routes/admin.js` ✅

| 方法 | 路径 | 功能 |
|------|------|------|
| POST | `/api/admin/login` | 管理员登录 |
| GET | `/api/admin/categories` | 获取所有大类及题目统计 |
| POST | `/api/admin/categories` | 添加新大类 |
| DELETE | `/api/admin/categories/:id` | 删除大类 |
| GET | `/api/admin/categories/:id/questions` | 获取某大类下所有题目 |
| POST | `/api/admin/categories/:id/questions` | 向某大类添加题目 |
| PUT | `/api/admin/categories/:id/questions/:qid` | 编辑题目 |
| DELETE | `/api/admin/categories/:id/questions/:qid` | 删除题目 |
| POST | `/api/admin/categories/:id/questions/import` | 批量导入题目（TXT 文件或 JSON body） |
| POST | `/api/admin/exam/create` | 创建试卷 |
| GET | `/api/admin/exams` | 获取所有试卷配置 |
| PUT | `/api/admin/exams/:id` | 更新试卷 |
| DELETE | `/api/admin/exams/:id` | 删除试卷 |
| GET | `/api/admin/records` | 查看所有考试记录 |
| GET | `/api/admin/records/export` | 导出记录为 CSV |
| GET | `/api/admin/admins` | 获取管理员列表 |
| POST | `/api/admin/admins` | 添加管理员 |
| DELETE | `/api/admin/admins/:id` | 删除管理员 |

---

### 第六阶段：主入口 server.js ✅

**目标：** 组装所有模块，启动 Express 服务

**功能：**
- 加载 `.env` 配置
- 初始化加密服务
- 预加载题库到内存
- 挂载中间件（CORS、JSON 解析、频率限制、静态文件、请求日志）
- 挂载路由（考生、试卷、记录、管理员）
- 模板文件下载路由
- 错误处理中间件（含 multer 文件大小限制错误处理）
- 监听端口（默认 3000）

---

### 第七阶段：前端页面 - 考生端 ✅

**目标：** 实现考生端三个页面

#### 7.1 `public/student/login.html` ✅

- 输入姓名进入考试
- 展示可用试卷列表
- 调用 `POST /api/student/login` 获取 token

#### 7.2 `public/student/exam.html` ✅

**核心功能：**
- 获取试卷题目（`GET /api/exam/:id`）
- 按题型分区展示（单选 → 多选 → 判断）
- 倒计时功能
- 切屏检测（Page Visibility API）
- 防复制/粘贴
- 提交答案（`POST /api/submit`）
- 成绩展示 + 错题解析查看

#### 7.3 `public/student/records.html` ✅

- 查询本人考试记录（`GET /api/records?name=xxx`）
- 展示历史成绩列表
- 点击可查看错题详情

---

### 第八阶段：前端页面 - 管理员端 ✅

**目标：** 实现管理员端 7 个页面

#### 8.1 `public/admin/login.html` ✅

- 账号密码登录
- 调用 `POST /api/admin/login`
- 存储 JWT token 到 localStorage

#### 8.2 `public/admin/dashboard.html` ✅

- 概览统计：总考生数、总考试次数、平均分
- 各试卷参与人数统计
- 各题型正确率统计

#### 8.3 `public/admin/questions.html` ✅

- 展示所有大类列表
- 点击大类展开查看各题型题目池
- 添加/编辑/删除题目
- 添加/删除大类
- **批量导入**：弹窗上传 TXT 文件，预览后确认导入

#### 8.4 `public/admin/exam-create.html` ✅

- 填写试卷名称、时限
- 选择参与的大类
- 对每个大类配置各题型数量与分值
- 预览试卷配置
- 保存试卷

#### 8.5 `public/admin/exams.html` ✅

- 展示所有试卷列表
- 启用/禁用试卷
- 编辑/删除试卷

#### 8.6 `public/admin/records.html` ✅

- 展示所有考试记录
- 按姓名/试卷/时间筛选
- 导出 CSV

#### 8.7 `public/admin/admins.html` ✅

- 展示管理员列表
- 添加管理员
- 删除管理员（super 角色专属）

#### 8.8 `public/css/style.css` ✅

- 全局样式
- 现代卡片式设计
- 移动端适配
- 主色 #2563eb（蓝）

---

### 第九阶段：安全加固 ✅

**目标：** 实现安全防护措施

| 措施 | 实现方式 | 状态 |
|------|---------|------|
| 防复制/粘贴 | 前端 JS 监听 copy/paste 事件，`e.preventDefault()` | ✅ |
| 切屏检测 | Page Visibility API，记录切屏次数和时间 | ✅ |
| XSS 防护 | 输入过滤，HTML 实体编码（hex 编码） | ✅ |
| JWT 过期验证 | token 有效期 24h，过期自动跳转登录页 | ✅ |
| 请求频率限制 | express-rate-limit 中间件（4 级限流） | ✅ |
| 批量导入安全 | 题型白名单、内容长度限制、答案格式校验、文件大小 1MB 限制 | ✅ |

---

### 第十阶段：部署脚本 ✅

**目标：** 编写部署脚本和文档

#### `deploy/deploy.sh` ✅

Ubuntu 部署脚本，包含：
1. 安装依赖
2. 初始化管理员账号
3. 初始化示例数据
4. 使用 PM2 启动服务

#### `deploy/deploy.bat` ✅

Windows 部署脚本，包含：
1. 安装依赖
2. 初始化管理员账号
3. 初始化示例数据
4. 启动服务

#### `deploy/sync_to_ubuntu.bat` ✅

Windows 到 Ubuntu 同步脚本，使用 scp/ssh：
1. 同步代码到远程服务器
2. 安装依赖
3. 重启服务

---

## 依赖关系图

```mermaid
flowchart TD
    subgraph 第一阶段 项目初始化
        A1[创建目录结构] --> A2[package.json + 安装依赖]
        A2 --> A3[.env 模板]
    end

    subgraph 第二阶段 加密与工具
        B1[cryptoService.js] --> B2[manageAdmins.js]
        B1 --> B3[initData.js]
        B1 --> B4[importQuestions.js + 模板]
    end

    subgraph 第三阶段 核心服务
        C1[questionBankService.js] --> C2[examService.js]
        C1 --> C3[adminService.js]
    end

    subgraph 第四阶段 中间件
        D1[studentAuth.js]
        D2[adminAuth.js]
        D3[rateLimit.js]
    end

    subgraph 第五阶段 路由
        E1[routes/student.js] --> E2[routes/exam.js]
        E1 --> E3[routes/record.js]
        E4[routes/admin.js + 批量导入]
    end

    subgraph 第六阶段 主入口
        F[server.js + 模板下载路由]
    end

    subgraph 第七八阶段 前端
        G[考生端 3个页面]
        H[管理员端 7个页面 + CSS + 批量导入弹窗]
    end

    subgraph 第九阶段 安全
        I[防作弊 + XSS + JWT + 频率限制 + 导入验证]
    end

    subgraph 第十阶段 部署
        J[deploy.sh + deploy.bat + sync_to_ubuntu.bat]
    end

    subgraph 第十一阶段 防作弊加固
        K[JWT考生令牌 + 服务端会话 + 设备绑定 + 防重复提交 + 服务端时间验证 + 前端防刷新]
    end

    A3 --> B1
    B1 --> C1
    C1 --> C2
    C1 --> C3
    C2 --> E2
    C3 --> E4
    D1 --> E1
    D2 --> E4
    D3 --> F
    E1 --> F
    E2 --> F
    E3 --> F
    E4 --> F
    F --> G
    F --> H
    G --> I
    H --> I
    I --> J
    J --> K
```

---

## 关键设计决策

1. **题库加载策略：** 服务启动时解密加载到内存，修改时即时加密写入文件。避免每次请求都解密文件，提高性能。

2. **随机选题时机：** 考生点击"开始考试"时服务端随机选题，每次考试题目不同。选题后记录 `pickedQuestionIds` 到考试记录，确保计分时使用同一套题目。

3. **答案隔离：** `GET /api/exam/:id` 返回的题目剥离 `answer` 和 `explanation` 字段，前端无法获取答案。提交时后端重新解密题库进行比对。

4. **错题解析：** 解析仅在交卷时返回，前端不缓存。`wrongQuestions` 写入考试记录，考生可在记录页查看。

5. **多选题计分：** 全对才得分，部分对得 0 分，防止猜答案。

6. **批量导入安全：** 服务端对导入的每道题进行完整验证（题型白名单、内容长度 ≤500、选项数量 2-10、答案格式校验、XSS 消毒），支持 TXT 文件上传和 JSON body 两种方式。

7. **gm-crypt 版本：** npm 上只有 `gm-crypt@0.0.2` 可用，`SM4` 是类构造函数，需要使用 `new SM4()` 实例化。

8. **考生身份绑定：** 考生登录时生成 JWT token，绑定 `name` + `sessionId` + `deviceFingerprint` + `IP`。所有后续请求通过 token 验证身份，不再从 URL 或请求体读取 `name`，防止篡改考生姓名。

9. **服务端会话管理：** 考生开始考试时，服务端创建会话（`sessions.json`），存储 `pickedIds`、`deviceFingerprint`、`IP`、`startTime`。提交答案时使用服务端存储的 `pickedIds`，而非客户端提交的，防止篡改选题。

10. **设备绑定：** 同一设备指纹 + 同一试卷只能被一个考生使用，防止多考生共用同一台机器作弊。

11. **防重复提交：** 提交前检查该考生是否已提交过该试卷，防止重复提交刷分。

12. **服务端时间验证：** 提交时服务端校验考试用时是否超过时限（含 30 秒缓冲），防止客户端篡改倒计时。

13. **前端防刷新：** 考试页面禁止 F5/Ctrl+R 刷新，禁止浏览器后退按钮，关闭页面时弹出确认提示。

---

### 第十一阶段：防作弊加固 ✅

**目标：** 实现全面的防作弊机制

| 措施 | 实现方式 | 状态 |
|------|---------|------|
| JWT 考生令牌 | 登录时生成 JWT，绑定 name + sessionId + deviceFingerprint + IP | ✅ |
| 服务端会话管理 | sessions.json 存储 pickedIds、设备指纹、IP、开始时间 | ✅ |
| 设备绑定 | 同一设备指纹 + 同一试卷只能被一个考生使用 | ✅ |
| 防重复提交 | 提交前检查该考生是否已提交过该试卷 | ✅ |
| 服务端时间验证 | 提交时校验考试用时是否超过时限（含 30 秒缓冲） | ✅ |
| 前端防刷新 | 禁止 F5/Ctrl+R 刷新，禁止后退按钮，关闭时弹出确认 | ✅ |
| 考生身份绑定 | 所有请求通过 token 验证身份，不从 URL 或请求体读取 name | ✅ |

---

### 第十二阶段：考试人名单与会话管理 ✅

**目标：** 实现后台考试人白名单管理、设备绑定解除、抽题去重功能

#### 12.1 考试人白名单管理

**功能描述：**
- 管理员可在后台为每份试卷维护一个"考试人白名单"
- 只有名单上的考生才能登录参加考试
- 支持单个添加、批量导入、移除、清空操作

**后端实现（`services/examService.js`）：**

| 函数 | 功能 |
|------|------|
| `readExaminees()` | 读取 `data/examinees.json` 文件 |
| `writeExaminees(data)` | 写入 `data/examinees.json` 文件 |
| `getExaminees()` | 获取所有考试人记录 |
| `isInExamineeList(name, examId?)` | 检查姓名是否在白名单中（可选按试卷过滤） |
| `addExaminee(name, examId)` | 添加单个考试人，重复则抛出异常 |
| `batchAddExaminees(names, examId)` | 批量添加，返回 `{ success, failed[] }` |
| `removeExaminee(name, examId)` | 从名单中移除考试人 |
| `clearExamineesByExam(examId)` | 清空某试卷的所有考试人 |

**数据文件：** `data/examinees.json`
```json
[
  { "name": "张三", "examId": "exam_001", "createdAt": "2026-05-28T03:00:00.000Z" }
]
```

**登录验证流程：**
```
考生登录 → 检查 isInExamineeList(name) → 不在名单中 → 返回 403 "您不在本次考试的考生名单中，请联系管理员"
```

#### 12.2 设备绑定解除（会话管理）

**功能描述：**
- 管理员可在后台查看所有活跃会话
- 可按设备指纹解除绑定（释放设备限制）
- 可按考生姓名清除会话
- 可删除单个会话

**后端实现（`services/examService.js`）：**

| 函数 | 功能 |
|------|------|
| `getAllSessions()` | 获取所有活跃会话 |
| `clearSessionsByDevice(deviceFingerprint, examId?)` | 按设备指纹删除会话（可选按试卷过滤） |
| `clearSessionsByName(name, examId?)` | 按考生姓名删除会话（可选按试卷过滤） |

**API 路由（`routes/admin.js`）：**

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/admin/examinees` | 获取考试人列表（可选 `?examId=xxx` 过滤） |
| POST | `/api/admin/examinees` | 添加单个考试人 `{ name, examId }` |
| POST | `/api/admin/examinees/batch` | 批量导入 `{ names: [...], examId }` |
| DELETE | `/api/admin/examinees` | 移除考试人 `{ name, examId }` |
| DELETE | `/api/admin/examinees/clear` | 清空某试卷所有考试人 `{ examId }` |
| GET | `/api/admin/sessions` | 获取所有活跃会话 |
| DELETE | `/api/admin/sessions/device` | 解除设备绑定 `{ deviceFingerprint, examId? }` |
| DELETE | `/api/admin/sessions/name` | 清除会话 `{ name, examId? }` |

#### 12.3 抽题去重

**功能描述：**
- 生成试卷时，不同大题（section）之间不会出现重复题目
- 即使同一道题存在于多个大类中，也只会被抽取一次

**实现方式（`services/examService.js` - `pickAndSortQuestions()`）：**
```javascript
// 全局已抽取题目 ID 集合，跨 section 去重
const globalPickedSet = new Set();

// 每个 section 从可用池中过滤掉已抽取的题目
const availablePool = pool.filter(q => !globalPickedSet.has(q.id));

// 抽取后加入全局集合
picked.forEach(q => {
  globalPickedSet.add(q.id);
  // ...
});
```

#### 12.4 前端页面

**新增管理员页面：**

| 页面 | 功能 |
|------|------|
| `public/admin/examinees.html` | 考试人管理：选择试卷 → 查看名单 / 添加单个 / 批量导入 |
| `public/admin/sessions.html` | 会话管理：查看活跃会话 / 解除设备绑定 / 按姓名清除会话 / 统计信息 |

**侧边栏更新：**
所有管理员页面侧边栏新增两个导航项：
- `👤 考试人管理` → `/admin/examinees.html`
- `🔐 会话管理` → `/admin/sessions.html`

---

## 实施顺序

1. ✅ **项目初始化** → 2. ✅ **加密工具** → 3. ✅ **题库服务** → 4. ✅ **考试服务** → 5. ✅ **管理员服务** → 6. ✅ **中间件** → 7. ✅ **路由** → 8. ✅ **server.js** → 9. ✅ **前端页面** → 10. ✅ **安全加固** → 11. ✅ **部署脚本** → 12. ✅ **批量导入功能** → 13. ✅ **安全测试** → 14. ✅ **防作弊加固** → 15. ✅ **考试人名单与会话管理**
