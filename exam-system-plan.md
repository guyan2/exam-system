# 在线考试系统 - 架构设计文档

## 1. 系统概述

一个轻量级在线考试系统，部署于内网服务器。支持选择题考试、考生姓名验证、多管理员登录、SM4 加密题库存储、考试记录查询、错题解析查看、批量导入题目。

### 核心需求

| 需求 | 说明 |
|------|------|
| 前端 | 纯 HTML/CSS/JS，无框架依赖 |
| 后端 | Node.js + Express |
| 加密 | 国密 SM4-CBC 加密题库文件 |
| 部署 | 支持 Windows / Ubuntu |
| 安全 | 前端不可见答案，数据加密存储，XSS 消毒，频率限制 |
| 题库 | 按大类组织（行政、财务等），支持 TXT/JSON 批量导入 |
| 组卷 | 管理员从各大类中按题型随机选题组卷 |
| 管理 | 多管理员，JWT 登录，super/admin 角色 |
| 题型 | 单选题、多选题、判断题 |
| 解析 | 每道题含解析，交卷后可查看错题解析 |

---

## 2. 系统架构

### 2.1 整体架构

```mermaid
flowchart TB
    subgraph 考生端 Browser
        A1[考生登录 - 输入姓名] --> A2[试卷选择]
        A2 --> A3[答题页 - 倒计时/防作弊]
        A3 --> A4[交卷 - 显示成绩]
    end

    subgraph 管理员端 Browser
        B1[管理员登录 - 账号密码] --> B2[管理后台]
        B2 --> B3[题库管理 - 按大类管理题目]
        B2 --> B4[组卷管理 - 从大类随机选题]
        B2 --> B5[考试记录查看]
        B2 --> B6[管理员管理]
    end

    subgraph 服务端 Server
        C[Express 服务]
        C --> D[SM4 解密题库]
        C --> E[随机组卷引擎]
        C --> F[答案校验与计分]
        C --> G[管理员鉴权 JWT]
    end

    subgraph 数据层
        D --> H[questions.enc 加密题库文件]
        C --> I[records.json 考试记录]
        C --> J[exams.json 试卷配置]
        G --> K[admins.json 管理员账号]
    end

    style H fill:#f96,stroke:#333
    style I fill:#9cf,stroke:#333
    style J fill:#9cf,stroke:#333
    style K fill:#9cf,stroke:#333
```

### 2.2 核心流程

```mermaid
sequenceDiagram
    participant U as 考生浏览器
    participant A as 管理员浏览器
    participant S as Express 后端
    participant Q as 加密题库文件
    participant E as 试卷配置
    participant R as 记录文件

    %% 管理员：管理题库
    A->>S: POST /api/admin/login
    S-->>A: JWT token

    A->>S: GET /api/admin/categories
    S->>Q: 解密题库
    S-->>A: 返回所有大类列表

    A->>S: POST /api/admin/categories/:id/questions 添加题目
    S->>Q: 解密 -> 添加 -> 加密写入
    S-->>A: 成功

    A->>S: POST /api/admin/categories/:id/questions/import 批量导入
    Note over A,S: 支持 TXT 文件上传或 JSON body
    S->>Q: 解密 -> 批量添加 -> 加密写入
    S-->>A: 导入结果

    %% 管理员：创建试卷
    A->>S: POST /api/admin/exam/create
    Note over A,S: 选择大类 + 各题型数量 + 分值
    S->>Q: 解密题库
    S->>S: 从指定大类随机选题
    S->>E: 保存试卷配置
    S-->>A: 试卷创建成功

    %% 考生：考试
    U->>S: POST /api/student/login
    S-->>U: 可用试卷列表

    U->>S: GET /api/exam/:id
    S->>E: 读取试卷配置
    S->>Q: 解密题库
    S->>S: 按配置随机选题 + 剥离答案
    S-->>U: 返回题目无答案

    U->>S: POST /api/submit
    S->>E: 读取试卷配置
    S->>Q: 解密题库
    S->>S: 比对答案计分
    S->>R: 写入记录
    S-->>U: 返回成绩
```

---

## 3. 项目目录结构

```
exam-system/
├── server.js                  # Express 主入口
├── package.json               # 项目依赖
├── .env                       # 环境变量（密钥等）
├── .gitignore                 # Git 忽略规则
├── test_security.bat          # 安全测试脚本
├── middleware/
│   ├── studentAuth.js         # 考生 JWT 令牌验证中间件
│   ├── adminAuth.js           # 管理员 token 验证中间件
│   └── rateLimit.js           # 请求频率限制
├── routes/
│   ├── student.js             # 考生相关路由
│   ├── admin.js               # 管理员路由（含题库管理、组卷、批量导入）
│   ├── exam.js                # 试卷相关路由
│   └── record.js              # 考试记录路由
├── services/
│   ├── cryptoService.js       # SM4 加解密 + SHA256 哈希
│   ├── questionBankService.js # 题库管理业务逻辑
│   ├── examService.js         # 组卷 + 随机选题 + 计分
│   └── adminService.js        # 管理员业务逻辑
├── data/
│   ├── questions.enc          # 加密的题库文件（按大类组织）
│   ├── exams.json             # 试卷配置（组卷规则）
│   ├── records.json           # 考试记录文件
│   ├── admins.json            # 管理员账号文件
│   └── sessions.json          # 考试会话（服务端存储 pickedIds，防篡改）
├── tools/
│   ├── initData.js            # 初始化题库和示例数据
│   ├── manageAdmins.js        # 管理员管理工具
│   ├── importQuestions.js     # 命令行批量导入工具
│   └── question-template.txt  # TXT 导入模板文件
├── public/
│   ├── student/
│   │   ├── login.html         # 考生登录页
│   │   ├── exam.html          # 答题页
│   │   └── records.html       # 记录页
│   ├── admin/
│   │   ├── login.html         # 管理员登录页
│   │   ├── dashboard.html     # 管理后台首页
│   │   ├── questions.html     # 题库管理页（含批量导入弹窗）
│   │   ├── exam-create.html   # 组卷页（选择大类+题型配置）
│   │   ├── exams.html         # 试卷列表页
│   │   ├── records.html       # 考试记录查看页
│   │   └── admins.html        # 管理员管理页
│   └── css/
│       └── style.css          # 样式文件
└── deploy/
    ├── deploy.sh              # Ubuntu 部署脚本
    ├── deploy.bat             # Windows 部署脚本
    └── sync_to_ubuntu.bat     # Windows 同步到 Ubuntu 脚本
```

---

## 4. 数据存储设计

### 4.1 加密题库文件 `data/questions.enc`

**核心设计：** 题库按"大类"组织。每个大类下题目按题型分类存放，形成题目池。每道题包含 `explanation` 解析字段，用于交卷后展示错题解析。

**原始 JSON 结构（加密前）：**

```json
{
  "categories": [
    {
      "id": "cat_admin",
      "name": "行政",
      "questions": {
        "single": [
          {
            "id": "admin_s_001",
            "content": "公司考勤制度中，迟到多少分钟以上记为旷工？",
            "options": ["A. 15分钟", "B. 30分钟", "C. 60分钟", "D. 90分钟"],
            "answer": "B",
            "explanation": "根据公司考勤制度第5条，迟到超过30分钟按旷工处理。"
          }
        ],
        "multi": [],
        "judge": []
      }
    }
  ]
}
```

**字段说明：**

| 字段 | 说明 |
|------|------|
| `categories[].id` | 大类唯一标识 |
| `categories[].name` | 大类名称（如"行政"、"财务"） |
| `categories[].questions.single` | 该大类下的单选题池 |
| `categories[].questions.multi` | 该大类下的多选题池 |
| `categories[].questions.judge` | 该大类下的判断题池 |
| `questions[].id` | 题目唯一标识（自动生成） |
| `questions[].answer` | 答案：单选/判断为字符串，多选为数组 |
| `questions[].explanation` | 题目解析，交卷后错题查看时展示 |

**加密方式：** 整个 JSON 使用 SM4-CBC 模式加密，Base64 编码后写入 `.enc` 文件。

### 4.2 试卷配置文件 `data/exams.json`

管理员创建的试卷配置，定义了从哪些大类选题、选多少题、每题分值。

```json
[
  {
    "id": "exam_001",
    "title": "2026年度行政财务综合考核",
    "timeLimit": 45,
    "status": "active",
    "createdAt": "2026-05-27T10:00:00Z",
    "sections": [
      {
        "categoryId": "cat_admin",
        "categoryName": "行政",
        "single": { "count": 3, "scorePerQuestion": 8 },
        "multi": { "count": 1, "scorePerQuestion": 15 },
        "judge": { "count": 2, "scorePerQuestion": 10 }
      }
    ]
  }
]
```

**字段说明：**

| 字段 | 说明 |
|------|------|
| `sections[]` | 试卷节，每节对应一个大类 |
| `sections[].categoryId` | 引用题库中的大类 ID |
| `sections[].single.count` | 从该大类中随机抽取的单选题数量 |
| `sections[].single.scorePerQuestion` | 该大类单选题的每题分值 |
| `sections[].multi` / `judge` | 同上，多选和判断 |

### 4.3 考试记录文件 `data/records.json`

```json
[
  {
    "id": "rec_1712345678",
    "name": "张三",
    "examId": "exam_001",
    "examTitle": "2026年度行政财务综合考核",
    "score": 80,
    "total": 100,
    "details": {
      "cat_admin": {
        "single": { "correct": 2, "total": 3, "score": 16 },
        "multi": { "correct": 1, "total": 1, "score": 15 },
        "judge": { "correct": 2, "total": 2, "score": 20 }
      }
    },
    "pickedQuestionIds": ["admin_s_001", "admin_s_002", ...],
    "answers": { "admin_s_001": "B", "admin_s_002": "A", ... },
    "wrongQuestions": [
      {
        "id": "admin_s_002",
        "type": "single",
        "content": "以下哪项不属于行政办公费用？",
        "options": ["A. 办公用品", "B. 差旅费", "C. 研发设备", "D. 水电费"],
        "userAnswer": "A",
        "correctAnswer": "C",
        "explanation": "研发设备属于固定资产投入，不计入行政办公费用。"
      }
    ],
    "startTime": "2026-05-27T10:00:00Z",
    "endTime": "2026-05-27T10:25:00Z"
  }
]
```

### 4.4 管理员账号文件 `data/admins.json`

```json
[
  {
    "id": "admin_001",
    "username": "admin",
    "passwordHash": "SHA256哈希值...",
    "role": "super",
    "createdAt": "2026-05-27T08:00:00Z"
  }
]
```

> 密码使用 SHA256 哈希存储（作为 SM3 替代），不存明文。

---

## 5. 核心业务流程

### 5.1 管理员管理题库

```mermaid
flowchart TB
    A[管理员登录后台] --> B[进入题库管理页]
    B --> C{操作选择}
    C --> D[查看所有大类]
    C --> E[添加新大类]
    C --> F[向大类中添加题目]
    C --> G[编辑/删除题目]
    C --> H[批量导入题目]

    D --> I[展示大类列表]
    I --> J[点击某大类展开]
    J --> K[按题型查看题目池]

    E --> L[输入大类名称]
    L --> M[保存到题库]

    F --> N[选择题型 单选/多选/判断]
    N --> O[填写题目内容/选项/答案]
    O --> P[保存到该大类对应题型池]

    H --> Q[选择 TXT 模板文件 或 JSON body]
    Q --> R[预览解析结果]
    R --> S[确认导入]

    style A fill:#cfc
    style M fill:#f96
    style P fill:#f96
    style S fill:#f96
```

### 5.2 管理员组卷

```mermaid
flowchart TB
    A[管理员进入组卷页] --> B[填写试卷名称/时限]
    B --> C[选择参与的大类]
    C --> D[对每个大类配置题型数量与分值]

    subgraph 配置示例
        E[行政大类]
        E1[单选: 3题 x 8分]
        E2[多选: 1题 x 15分]
        E3[判断: 2题 x 10分]
    end

    D --> F[预览试卷配置]
    F --> G{确认?}
    G -->|是| H[保存试卷配置到 exams.json]
    G -->|否| C

    H --> I[试卷状态设为 active]
    I --> J[考生端可见此试卷]

    style H fill:#f96
```

### 5.3 考生考试（随机选题 + 按题型排序 + 错题解析）

```mermaid
sequenceDiagram
    participant U as 考生
    participant S as 后端
    participant Q as 题库
    participant E as 试卷配置

    U->>S: 选择试卷 exam_001
    S->>E: 读取试卷配置
    S->>Q: 解密题库

    Note over S: 按配置从各大类随机选题
    Note over S: 按题型排序: 先单选 -> 再多选 -> 最后判断
    Note over S: 同题型内打乱顺序
    S->>S: 剥离 answer 和 explanation 字段
    S-->>U: 返回排序后的题目列表

    Note over U: 考生按顺序作答...

    U->>S: 提交答案
    S->>E: 读取试卷配置
    S->>Q: 解密题库
    S->>S: 按配置逐题比对计分
    S->>S: 收集错题详情含解析
    S->>R: 写入记录含 wrongQuestions
    S-->>U: 返回成绩 + wrongQuestions含解析
```

**题目排序规则：**

1. 所有单选题排在最前（同题型内随机打乱）
2. 所有多选题排在中间（同题型内随机打乱）
3. 所有判断题排在最后（同题型内随机打乱）

---

## 6. 前端页面设计

### 6.1 页面流程

```mermaid
flowchart LR
    subgraph 考生端
        SL[考生登录 /student/login.html] --> SP[试卷选择]
        SP --> EP[答题页 /student/exam.html]
        EP --> RES[成绩展示]
        RES --> SR[记录页 /student/records.html]
        SR --> SP
    end

    subgraph 管理员端
        AL[管理员登录 /admin/login.html] --> AD[管理后台 /admin/dashboard.html]
        AD --> QM[题库管理 /admin/questions.html]
        AD --> EC[组卷管理 /admin/exam-create.html]
        AD --> EL[试卷列表 /admin/exams.html]
        AD --> RR[记录查看 /admin/records.html]
        AD --> AM[管理员管理 /admin/admins.html]
    end
```

### 6.2 页面详细说明

| 页面 | 路径 | 功能 |
|------|------|------|
| **考生登录** | `/student/login.html` | 输入姓名进入考试 |
| **答题页** | `/student/exam.html` | 逐题作答，倒计时，防作弊（防复制+切屏检测） |
| **考生记录** | `/student/records.html` | 查看本人考试记录和错题解析 |
| **管理员登录** | `/admin/login.html` | 账号密码登录，返回 JWT |
| **管理后台** | `/admin/dashboard.html` | 概览统计数据 |
| **题库管理** | `/admin/questions.html` | 按大类管理题目（增删改）+ 批量导入 |
| **组卷管理** | `/admin/exam-create.html` | 选择大类+配置题型数量分值 |
| **试卷列表** | `/admin/exams.html` | 查看/启用/禁用试卷 |
| **记录查看** | `/admin/records.html` | 查看所有考试记录，导出 CSV |
| **管理员管理** | `/admin/admins.html` | 添加/删除管理员 |

---

## 7. 后端 API 接口设计

### 7.1 考生接口

| 方法 | 路径 | 功能 | 请求体/参数 | 返回 |
|------|------|------|-------------|------|
| POST | `/api/student/login` | 考生登录（返回 JWT 令牌） | `{ name, deviceFingerprint }` | `{ success, token, exams[] }` |
| GET | `/api/student/verify` | 验证考生令牌有效性 | Header: `X-Student-Token` | `{ success, name }` |
| GET | `/api/exams` | 获取可用试卷列表 | - | `{ exams: [{id, title, timeLimit}] }` |
| GET | `/api/exam/:id` | 获取试卷题目（需令牌，创建服务端会话） | Header: `X-Student-Token` | `{ exam: {title, timeLimit, questions[]}, sessionId }` |
| POST | `/api/submit` | 提交答案（需令牌，服务端验证会话+时间） | Header: `X-Student-Token`, body: `{ examId, answers, sessionId }` | `{ score, total, details, wrongQuestions[] }` |
| GET | `/api/records` | 查询本人考试记录（需令牌） | Header: `X-Student-Token` | `{ records[] }` |

### 7.2 管理员接口

| 方法 | 路径 | 功能 | 请求体/参数 |
|------|------|------|-------------|
| POST | `/api/admin/login` | 管理员登录 | `{ username, password }` |
| **题库管理** | | | |
| GET | `/api/admin/categories` | 获取所有大类及题目数量统计 | Header: token |
| POST | `/api/admin/categories` | 添加新大类 | `{ name }` |
| DELETE | `/api/admin/categories/:id` | 删除大类 | Header: token |
| GET | `/api/admin/categories/:id/questions` | 获取某大类下所有题目（含答案） | Header: token |
| POST | `/api/admin/categories/:id/questions` | 向某大类添加题目 | `{ type, content, options, answer }` |
| PUT | `/api/admin/categories/:id/questions/:qid` | 编辑题目 | `{ content, options, answer }` |
| DELETE | `/api/admin/categories/:id/questions/:qid` | 删除题目 | Header: token |
| POST | `/api/admin/categories/:id/questions/import` | 批量导入题目 | multipart file 或 JSON `{ questions[] }` |
| **组卷管理** | | | |
| POST | `/api/admin/exam/create` | 创建试卷 | `{ title, timeLimit, sections[] }` |
| GET | `/api/admin/exams` | 获取所有试卷配置 | Header: token |
| PUT | `/api/admin/exams/:id` | 更新试卷配置 | `{ title, timeLimit, sections, status }` |
| DELETE | `/api/admin/exams/:id` | 删除试卷 | Header: token |
| **记录管理** | | | |
| GET | `/api/admin/records` | 查看所有考试记录 | Header: token, query: filters |
| GET | `/api/admin/records/export` | 导出记录为 CSV | Header: token |
| **管理员管理** | | | |
| GET | `/api/admin/admins` | 获取管理员列表 | Header: token |
| POST | `/api/admin/admins` | 添加管理员 | `{ username, password, role }` |
| DELETE | `/api/admin/admins/:id` | 删除管理员 | Header: token |
| **模板下载** | | | |
| GET | `/api/template/question-import.txt` | 下载批量导入模板 | - |

### 7.3 随机选题、排序与计分逻辑

```javascript
// 随机选题 + 按题型排序
function pickAndSortQuestions(questionBank, examConfig) {
  const grouped = { single: [], multi: [], judge: [] };

  for (const section of examConfig.sections) {
    const category = questionBank.categories.find(c => c.id === section.categoryId);
    if (!category) continue;

    for (const type of ['single', 'multi', 'judge']) {
      const pool = category.questions[type] || [];
      const count = section[type].count;
      const picked = shuffleArray(pool).slice(0, count);
      grouped[type].push(...picked.map(q => ({
        id: q.id, type: q.type, content: q.content, options: q.options
        // answer 和 explanation 均不返回
      })));
    }
  }

  return [
    ...shuffleArray(grouped.single),
    ...shuffleArray(grouped.multi),
    ...shuffleArray(grouped.judge)
  ];
}

// 计分 + 错题收集（含解析）
function calculateScoreWithWrongQuestions(questionBank, examConfig, answers, pickedIds) {
  let totalScore = 0;
  const details = {};
  const wrongQuestions = [];

  for (const section of examConfig.sections) {
    const category = questionBank.categories.find(c => c.id === section.categoryId);
    const catDetail = { single: {correct:0, total:0, score:0},
                        multi: {correct:0, total:0, score:0},
                        judge: {correct:0, total:0, score:0} };

    for (const type of ['single', 'multi', 'judge']) {
      const pool = category.questions[type] || [];
      const config = section[type];

      for (const q of pool) {
        if (!pickedIds.includes(q.id)) continue;
        if (answers[q.id] === undefined) continue;

        const userAnswer = answers[q.id];
        let isCorrect = false;

        if (type === 'single' || type === 'judge') {
          isCorrect = (userAnswer === q.answer);
        } else {
          // 多选题：全对才得分
          const ua = Array.isArray(userAnswer) ? [...userAnswer].sort() : [];
          const ca = [...q.answer].sort();
          isCorrect = ua.length === ca.length && ua.every((v,i) => v === ca[i]);
        }

        if (isCorrect) {
          catDetail[type].correct++;
          catDetail[type].score += config.scorePerQuestion;
          totalScore += config.scorePerQuestion;
        } else {
          wrongQuestions.push({
            id: q.id, type: q.type, content: q.content,
            options: q.options, userAnswer: userAnswer,
            correctAnswer: q.answer,
            explanation: q.explanation || '无解析'
          });
        }
        catDetail[type].total++;
      }
    }
    details[section.categoryId] = catDetail;
  }

  return { totalScore, details, wrongQuestions };
}
```

### 7.4 关键安全设计

- `GET /api/exam/:id` 返回的题目**剥离了 answer 和 explanation 字段**
- `POST /api/submit` 在后端重新解密题库进行比对
- 随机选题在服务端完成，前端无法预知题目
- 多选题全对才得分，防止猜答案
- 管理员接口全部使用 JWT token 鉴权
- 密码使用 SHA256 哈希存储
- **解析仅在交卷时返回**，且不缓存到前端
- 批量导入 API 有完整安全验证：XSS 消毒、内容长度限制、答案格式校验、文件大小限制

---

## 8. 加密方案（国密 SM4）

### 8.1 技术选型

| 用途 | 算法 | npm 包 |
|------|------|--------|
| 题库文件加密 | SM4-CBC | `gm-crypt@0.0.2` |
| 密码哈希 | SHA256 | Node.js 内置 `crypto` |
| 管理员 Token | JWT + HS256 | `jsonwebtoken` |

### 8.2 加密流程

```mermaid
flowchart TB
    subgraph 管理员操作
        A[在后台网页管理题库] --> B[添加/编辑题目]
        B --> C[服务端更新内存题库]
        C --> D[SM4-CBC 加密]
        D --> E[写入 questions.enc]
    end

    subgraph 运行时
        F[服务器启动] --> G[读取 questions.enc]
        G --> H[SM4-CBC 解密]
        H --> I[内存中的明文题库]
        I --> J[考生接口: 随机选题+剥离答案]
        I --> K[管理员接口: 含答案管理]
    end

    subgraph 密码管理
        L[创建管理员] --> M[SHA256 哈希密码]
        M --> N[存入 admins.json]
        O[管理员登录] --> P[SHA256 哈希比对]
        P --> Q[生成 JWT token]
    end

    style A fill:#cfc
    style E fill:#f96
```

### 8.3 密钥管理

- 密钥存储在 `.env` 文件中，**不提交到 Git**
- `.env` 文件内容示例：
  ```
  SM4_KEY=0123456789abcdef
  SM4_IV=0123456789abcdef
  JWT_SECRET=your-jwt-secret-key-here
  PORT=3000
  ```
- 部署时手动将 `.env` 复制到服务器

---

## 9. 安全防护措施

| 类别 | 措施 | 实现方式 |
|------|------|---------|
| **数据安全** | 题库加密存储 | SM4 加密 `.enc` 文件 |
| **答案隔离** | 前端不返回答案 | 后端剥离 answer 字段 |
| **随机组卷** | 每次考试随机选题 | 服务端随机抽取，前端不可预知 |
| **密码安全** | 密码不存明文 | SHA256 哈希存储 |
| **身份认证** | 管理员鉴权 | JWT token，过期时间 24h |
| **身份认证** | 考生鉴权 | JWT token，绑定 name + deviceFingerprint + IP，过期时间 4h |
| **防作弊** | 禁止复制粘贴 | 前端 JS 监听 copy/paste 事件 |
| **防作弊** | 切屏检测 | 页面可见性 API，记录切屏次数 |
| **防作弊** | 防提交篡改 | 后端独立校验答案 |
| **防作弊** | 多选题全对才得分 | 防止猜答案 |
| **防作弊** | 考生身份绑定 | JWT 令牌验证，不从 URL/请求体读取 name |
| **防作弊** | 服务端会话管理 | `sessions.json` 存储 pickedIds，客户端无法篡改 |
| **防作弊** | 设备绑定 | 同一设备指纹+同一试卷只能被一个考生使用 |
| **防作弊** | 防重复提交 | 提交前检查 records 中是否已有该考生该试卷记录 |
| **防作弊** | 服务端时间验证 | 提交时校验用时是否超过时限（30s 缓冲） |
| **防作弊** | 防页面刷新 | F5/Ctrl+R 禁止、beforeunload 确认提示 |
| **防作弊** | 防浏览器后退 | popstate 事件阻止后退导航 |
| **接口安全** | 请求频率限制 | express-rate-limit 中间件 |
| **接口安全** | 输入过滤 | XSS 消毒（HTML 实体编码） |
| **接口安全** | 同源策略 | 仅允许同域访问 |
| **接口安全** | 无 Cookie 会话 | 无状态设计，使用 token |
| **文件安全** | 禁止直接访问数据文件 | 数据文件放在 public 之外 |
| **管理安全** | 角色权限 | super 角色才能管理管理员 |
| **批量导入** | 安全验证 | 题型白名单、内容长度限制、答案格式校验、文件大小 1MB 限制 |

---

## 10. 部署方案

### 10.1 环境要求

| 组件 | 版本 |
|------|------|
| Node.js | v18 LTS 或 v20 LTS（推荐） |
| npm | 随 Node.js 自带 |
| 操作系统 | Windows 10+ / Ubuntu 20.04+ |

### 10.2 Windows 部署

```bash
# 1. 进入项目目录
cd exam-system

# 2. 安装依赖
npm install

# 3. 配置环境变量
# 编辑 .env 文件，写入 SM4_KEY, SM4_IV, JWT_SECRET, PORT

# 4. 初始化管理员账号和示例数据
node tools/manageAdmins.js add admin 密码123 super
node tools/initData.js

# 5. 启动服务
node server.js
```

### 10.3 Ubuntu 部署

```bash
# 1. 安装 Node.js
# 2. 上传项目到服务器
scp -r exam-system/ user@server:/opt/exam-system/

# 3. 安装依赖
cd /opt/exam-system
npm install

# 4. 配置环境变量
nano .env

# 5. 初始化数据
node tools/manageAdmins.js add admin 密码123 super
node tools/initData.js

# 6. 使用 PM2 启动
npm install -g pm2
pm2 start server.js --name exam-system
pm2 save
pm2 startup
```

---

## 11. 依赖清单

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

## 12. 实施状态（已完成）

### ✅ 第一阶段：项目初始化
- [x] 创建项目目录结构
- [x] 初始化 `package.json` 并安装依赖
- [x] 创建 `.env` 模板文件
- [x] 创建 `.gitignore`

### ✅ 第二阶段：加密与工具
- [x] 实现 `services/cryptoService.js`（SM4 加解密 + SHA256 哈希）
- [x] 实现 `tools/manageAdmins.js`（管理员管理工具）
- [x] 实现 `tools/initData.js`（初始化示例题库和示例试卷）
- [x] 实现 `tools/importQuestions.js`（命令行批量导入工具）
- [x] 创建 `tools/question-template.txt`（TXT 导入模板）

### ✅ 第三阶段：后端核心
- [x] 实现 `server.js` 主入口
- [x] 实现 `services/questionBankService.js`（题库 CRUD + XSS 消毒）
- [x] 实现 `services/examService.js`（随机选题 + 计分）
- [x] 实现 `services/adminService.js`（管理员业务）
- [x] 实现 `routes/student.js` 考生登录
- [x] 实现 `routes/admin.js` 管理员路由（题库管理 + 组卷管理 + 批量导入）
- [x] 实现 `routes/exam.js` 试卷路由（随机选题 + 剥离答案）
- [x] 实现 `routes/record.js` 考试记录路由
- [x] 实现 `middleware/studentAuth.js` 考生验证
- [x] 实现 `middleware/adminAuth.js` 管理员 JWT 验证
- [x] 实现 `middleware/rateLimit.js` 频率限制

### ✅ 第四阶段：前端页面
- [x] 实现 `public/student/login.html` 考生登录页
- [x] 实现 `public/student/exam.html` 答题页（倒计时、切屏检测、三种题型）
- [x] 实现 `public/student/records.html` 考生记录页
- [x] 实现 `public/admin/login.html` 管理员登录页
- [x] 实现 `public/admin/dashboard.html` 管理后台
- [x] 实现 `public/admin/questions.html` 题库管理页（含批量导入弹窗）
- [x] 实现 `public/admin/exam-create.html` 组卷页
- [x] 实现 `public/admin/exams.html` 试卷列表页
- [x] 实现 `public/admin/records.html` 记录查看页
- [x] 实现 `public/admin/admins.html` 管理员管理页
- [x] 实现 `public/css/style.css` 样式文件

### ✅ 第五阶段：安全加固
- [x] 添加防复制/粘贴功能
- [x] 添加切屏检测和记录
- [x] 添加请求频率限制（4 级限流）
- [x] 添加输入过滤和 XSS 防护（HTML 实体编码）
- [x] 添加 JWT token 过期验证
- [x] 批量导入 API 安全验证（题型白名单、长度限制、答案格式校验、文件大小限制）

### ✅ 第六阶段：部署
- [x] 编写 `deploy/deploy.sh` Ubuntu 部署脚本
- [x] 编写 `deploy/deploy.bat` Windows 部署脚本
- [x] 编写 `deploy/sync_to_ubuntu.bat` 同步脚本
- [x] 编写 `test_security.bat` 安全测试脚本
- [x] 测试完整流程并通过 10 项安全测试

### ✅ 第七阶段：防作弊加固
- [x] 考生登录生成 JWT 令牌，绑定 name + deviceFingerprint + IP
- [x] 添加 `/api/student/verify` 令牌验证接口
- [x] 重写 `middleware/studentAuth.js`：从 JWT 令牌提取考生身份
- [x] 重写 `routes/student.js`：登录返回 JWT 令牌
- [x] 重写 `routes/exam.js`：所有接口需令牌验证，创建服务端会话
- [x] 重写 `routes/record.js`：从令牌提取 name，不从 URL 读取
- [x] 添加 `examService.createSession()` 服务端会话管理
- [x] 添加 `examService.hasSubmitted()` 防重复提交检查
- [x] 添加 `examService.checkDeviceBinding()` 设备绑定检查
- [x] 添加 `examService.validateExamTime()` 服务端时间验证
- [x] 重写 `public/student/login.html`：生成设备指纹，存储令牌
- [x] 重写 `public/student/exam.html`：从令牌获取身份，防 F5/后退
- [x] 更新 `public/student/records.html`：使用令牌认证
- [x] 更新 `server.js`：CORS 允许 X-Student-Token 头
- [x] 更新 `.gitignore`：忽略 `data/sessions.json`
- [x] 测试 5 项防作弊 API 全部通过

### ✅ 第八阶段：考试人名单与会话管理
- [x] 实现 `examService.readExaminees()` / `writeExaminees()` 考试人数据文件 I/O
- [x] 实现 `examService.getExaminees()` 获取考试人列表
- [x] 实现 `examService.isInExamineeList()` 白名单检查
- [x] 实现 `examService.addExaminee()` / `batchAddExaminees()` 添加考试人
- [x] 实现 `examService.removeExaminee()` / `clearExamineesByExam()` 移除考试人
- [x] 实现 `examService.getAllSessions()` 获取所有活跃会话
- [x] 实现 `examService.clearSessionsByDevice()` / `clearSessionsByName()` 解除绑定
- [x] 修改 `pickAndSortQuestions()` 添加 `globalPickedSet` 跨 section 去重
- [x] 修改 `routes/student.js` 登录接口添加白名单检查（403 不在名单中）
- [x] 添加 `routes/admin.js` 考试人管理 API（5 个端点）
- [x] 添加 `routes/admin.js` 会话管理 API（3 个端点）
- [x] 创建 `public/admin/examinees.html` 考试人管理页面
- [x] 创建 `public/admin/sessions.html` 会话管理页面
- [x] 更新所有管理员页面侧边栏，添加"考试人管理"和"会话管理"导航
- [x] 更新 `plans/implementation-plan.md` 文档
- [x] 测试所有新 API 通过（考试人 CRUD、会话查询、设备解绑）

### ✅ 第九阶段：批量生成试卷
- [x] 实现 `examService.batchGenerateSessions()` 为所有考试人批量生成独立试卷
- [x] 添加 `POST /api/admin/examinees/generate-sessions` API 端点
- [x] 在 `examinees.html` 列表页添加"🎯 生成试卷"按钮
- [x] 生成试卷时自动跳过已有会话的考生
- [x] 每个考生独立随机抽题，互不影响
- [x] 返回生成结果（成功数 + 失败详情）
- [x] API 测试通过（成功生成试卷、跳过已有会话）

### ✅ 第十阶段：Bug 修复与功能增强
- [x] 修复 `sessions.html` 数据解析错误：`data.data` → `data.data.sessions`
- [x] 添加设备绑定开关（`data/settings.json` 持久化存储）
- [x] 实现 `examService.isDeviceBindingEnabled()` / `setDeviceBindingEnabled()` 开关函数
- [x] 添加 `GET/PUT /api/admin/settings/device-binding` API 端点
- [x] 修改 `routes/exam.js`：根据开关决定是否检查设备绑定
- [x] 在 `sessions.html` 页面顶部添加设备绑定开关 UI（Toggle 开关）
- [x] 关闭设备绑定时，同一台电脑可多人同时考试互不影响
- [x] 所有 API 测试通过
