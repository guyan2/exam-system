/**
 * 在线考试系统 - Express 主入口
 * 
 * 启动流程：
 * 1. 加载 .env 配置
 * 2. 初始化加密服务
 * 3. 预加载题库到内存
 * 4. 挂载中间件（CORS、频率限制、静态文件）
 * 5. 挂载路由
 * 6. 错误处理
 * 7. 启动服务
 */

const express = require('express');
const path = require('path');
const cors = require('cors');
const dotenv = require('dotenv');

// 加载环境变量
dotenv.config();

const cryptoService = require('./services/cryptoService');
const questionBankService = require('./services/questionBankService');
const { generalLimiter } = require('./middleware/rateLimit');

// 路由
const studentRoutes = require('./routes/student');
const examRoutes = require('./routes/exam');
const recordRoutes = require('./routes/record');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

// ==================== 初始化 ====================

// 初始化加密服务
const sm4Key = process.env.SM4_KEY;
const sm4Iv = process.env.SM4_IV;

if (!sm4Key || !sm4Iv) {
  console.error('错误: 请在 .env 文件中配置 SM4_KEY 和 SM4_IV');
  process.exit(1);
}

cryptoService.init(sm4Key, sm4Iv);

// 预加载题库
try {
  questionBankService.loadQuestionBank();
  console.log('✓ 题库已加载到内存');
} catch (err) {
  console.warn('⚠ 题库加载失败，请先运行 node tools/initData.js 初始化数据');
  console.warn('  错误: ' + err.message);
}

// ==================== 中间件 ====================

// CORS
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Student-Name', 'X-Student-Token']
}));

// JSON 解析
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 通用频率限制
app.use(generalLimiter);

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));

// 模板文件下载路由
app.get('/api/template/question-import.txt', (req, res) => {
  const templatePath = path.join(__dirname, 'tools', 'question-template.txt');
  res.download(templatePath, 'question-import-template.txt');
});

// 请求日志
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// ==================== 路由挂载 ====================

// 考生路由
app.use('/api/student', studentRoutes);

// 试卷路由
app.use('/api', examRoutes);

// 记录路由
app.use('/api', recordRoutes);

// 管理员路由
app.use('/api/admin', adminRoutes);

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: '在线考试系统运行中',
    timestamp: new Date().toISOString()
  });
});

// ==================== 错误处理 ====================

// 404 处理
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: '接口不存在'
  });
});

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);

  // Multer 文件大小超限错误
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      message: '文件大小超过限制（最大 1MB）'
    });
  }

  // Multer 其他错误
  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: '文件上传错误: ' + err.message
    });
  }

  res.status(500).json({
    success: false,
    message: '服务器内部错误'
  });
});

// ==================== 启动服务 ====================

app.listen(PORT, () => {
  console.log('\n=== 在线考试系统已启动 ===');
  console.log(`地址: http://localhost:${PORT}`);
  console.log(`考生端: http://localhost:${PORT}/student/login.html`);
  console.log(`管理员端: http://localhost:${PORT}/admin/login.html`);
  console.log(`健康检查: http://localhost:${PORT}/api/health`);
  console.log('========================\n');
});
