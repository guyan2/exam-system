/**
 * 管理员路由
 * 包含：管理员登录、题库管理、组卷管理、记录查看、管理员管理
 */

const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { adminAuth, superAdminAuth } = require('../middleware/adminAuth');
const { loginLimiter } = require('../middleware/rateLimit');
const adminService = require('../services/adminService');
const questionBankService = require('../services/questionBankService');
const examService = require('../services/examService');

// 配置文件上传（multer 内存存储，限制文件大小 1MB）
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1 * 1024 * 1024 } // 1MB
});

// ==================== 管理员登录 ====================

/**
 * POST /api/admin/login
 * 管理员登录
 */
router.post('/login', loginLimiter, (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '请提供用户名和密码'
      });
    }

    const result = adminService.login(username, password);
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(401).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 题库管理 ====================

/**
 * GET /api/admin/categories
 * 获取所有大类及题目数量统计
 */
router.get('/categories', adminAuth, (req, res) => {
  try {
    const categories = questionBankService.getCategories();
    res.json({
      success: true,
      data: { categories }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/admin/categories
 * 添加新大类
 */
router.post('/categories', adminAuth, (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({
        success: false,
        message: '请提供大类名称'
      });
    }
    const result = questionBankService.addCategory(name);
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/categories/:id
 * 删除大类
 */
router.delete('/categories/:id', adminAuth, (req, res) => {
  try {
    questionBankService.deleteCategory(req.params.id);
    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * GET /api/admin/categories/:id/questions
 * 获取某大类下所有题目（含答案）
 */
router.get('/categories/:id/questions', adminAuth, (req, res) => {
  try {
    const questions = questionBankService.getQuestions(req.params.id);
    res.json({
      success: true,
      data: { questions }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/admin/categories/:id/questions
 * 向某大类添加题目
 */
router.post('/categories/:id/questions', adminAuth, (req, res) => {
  try {
    const { type, content, options, answer, explanation } = req.body;
    if (!type || !content || !options || answer === undefined) {
      return res.status(400).json({
        success: false,
        message: '请提供完整的题目信息（type, content, options, answer）'
      });
    }
    const result = questionBankService.addQuestion(req.params.id, type, {
      content, options, answer, explanation
    });
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * PUT /api/admin/categories/:id/questions/:qid
 * 编辑题目
 */
router.put('/categories/:id/questions/:qid', adminAuth, (req, res) => {
  try {
    const { content, options, answer, explanation } = req.body;
    const result = questionBankService.updateQuestion(
      req.params.id,
      req.params.qid,
      { content, options, answer, explanation }
    );
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * 清洗字符串中的潜在 XSS 风险字符
 */
function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, '&#x27;');
}

/**
 * 验证单道题目的完整性和安全性
 * @returns {string|null} 错误信息，null 表示通过
 */
function validateQuestion(q, index) {
  const prefix = `第 ${index + 1} 题`;

  // 必填字段检查
  if (!q || typeof q !== 'object') return `${prefix}: 无效的题目数据`;
  if (!q.type || !q.content) return `${prefix}: 缺少题型或内容`;
  if (!['single', 'multi', 'judge'].includes(q.type)) return `${prefix}: 无效题型 "${q.type}"`;

  // 内容长度限制
  if (q.content.length > 500) return `${prefix}: 题目内容过长（最多500字符）`;

  // 判断题特殊处理
  if (q.type === 'judge') {
    q.options = ['正确', '错误'];
  }

  // 选项验证
  if (!Array.isArray(q.options) || q.options.length < 2) return `${prefix}: 选项不足（至少2个）`;
  if (q.options.length > 10) return `${prefix}: 选项过多（最多10个）`;
  for (let i = 0; i < q.options.length; i++) {
    if (typeof q.options[i] !== 'string' || q.options[i].trim().length === 0) {
      return `${prefix}: 选项 ${String.fromCharCode(65 + i)} 不能为空`;
    }
    if (q.options[i].length > 200) return `${prefix}: 选项 ${String.fromCharCode(65 + i)} 过长（最多200字符）`;
  }

  // 答案验证
  if (q.answer === undefined || q.answer === null) return `${prefix}: 缺少答案`;
  if (q.type === 'single') {
    if (typeof q.answer !== 'string') return `${prefix}: 单选题答案必须为字母`;
    const idx = q.answer.charCodeAt(0) - 65;
    if (idx < 0 || idx >= q.options.length) return `${prefix}: 答案 "${q.answer}" 超出选项范围`;
  } else if (q.type === 'multi') {
    if (!Array.isArray(q.answer)) return `${prefix}: 多选题答案必须为数组`;
    if (q.answer.length === 0) return `${prefix}: 多选题至少选一个答案`;
    if (q.answer.length > q.options.length) return `${prefix}: 多选题答案数量超过选项数`;
    for (const a of q.answer) {
      if (typeof a !== 'string') return `${prefix}: 多选题答案包含无效值`;
      const idx = a.charCodeAt(0) - 65;
      if (idx < 0 || idx >= q.options.length) return `${prefix}: 答案 "${a}" 超出选项范围`;
    }
  } else if (q.type === 'judge') {
    if (q.answer !== 'A' && q.answer !== 'B' && q.answer !== 'true' && q.answer !== 'false') {
      return `${prefix}: 判断题答案必须为 A(正确) 或 B(错误)`;
    }
    // 标准化判断题答案
    q.answer = q.answer === 'true' ? 'A' : q.answer === 'false' ? 'B' : q.answer;
  }

  // 解析长度限制
  if (q.explanation && q.explanation.length > 1000) return `${prefix}: 解析过长（最多1000字符）`;

  // 清洗 XSS
  console.log('[DEBUG] Before sanitize - content:', JSON.stringify(q.content));
  q.content = sanitize(q.content);
  q.options = q.options.map(o => sanitize(o));
  if (q.explanation) q.explanation = sanitize(q.explanation);
  console.log('[DEBUG] After sanitize - content:', JSON.stringify(q.content));

  return null; // 通过
}

/**
 * POST /api/admin/categories/:id/questions/import
 * 批量导入题目
 * 支持两种方式：
 *   1. JSON body: { questions: [...] }
 *   2. multipart/form-data: file (TXT 模板文件)
 */
router.post('/categories/:id/questions/import', adminAuth, upload.single('file'), (req, res) => {
  try {
    let questions = [];
    const errors = [];

    // 方式1: JSON body - 直接接收解析好的题目数组
    if (req.body && Array.isArray(req.body.questions)) {
      questions = req.body.questions;
    }
    // 方式2: 文件上传 - 解析 TXT 模板
    else if (req.file) {
      const content = req.file.buffer.toString('utf-8');
      const blocks = content.split(/\n\s*\n/);

      for (let bi = 0; bi < blocks.length; bi++) {
        const block = blocks[bi].trim();
        if (!block) continue;

        const lines = block.split('\n').map(l => l.trim());
        const question = {};

        for (const line of lines) {
          if (line.startsWith('【题型】')) {
            question.type = line.replace('【题型】', '').trim();
          } else if (line.startsWith('【内容】')) {
            question.content = line.replace('【内容】', '').trim();
          } else if (line.startsWith('【选项】')) {
            const optStr = line.replace('【选项】', '').trim();
            question.options = optStr.split('|').map(o => o.trim()).filter(o => o);
          } else if (line.startsWith('【答案】')) {
            const ansStr = line.replace('【答案】', '').trim();
            question.answer = ansStr.includes(',') ? ansStr.split(',').map(a => a.trim()) : ansStr;
          } else if (line.startsWith('【解析】')) {
            question.explanation = line.replace('【解析】', '').trim();
          }
        }

        if (!question.explanation) question.explanation = '';
        questions.push(question);
      }
    } else {
      return res.status(400).json({
        success: false,
        message: '请提供题目数据（JSON body 的 questions 数组或上传 TXT 文件）'
      });
    }

    // 导入数量限制
    if (questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: '未解析到有效题目',
        errors: errors.length > 0 ? errors : undefined
      });
    }
    if (questions.length > 500) {
      return res.status(400).json({
        success: false,
        message: '单次导入不能超过500道题'
      });
    }

    // 逐题安全验证
    const validQuestions = [];
    for (let i = 0; i < questions.length; i++) {
      const errMsg = validateQuestion(questions[i], i);
      if (errMsg) {
        errors.push(errMsg);
      } else {
        validQuestions.push(questions[i]);
      }
    }

    if (validQuestions.length === 0) {
      return res.status(400).json({
        success: false,
        message: '所有题目均未通过验证',
        errors
      });
    }

    // 执行导入
    let success = 0;
    let fail = 0;
    for (const q of validQuestions) {
      try {
        questionBankService.addQuestion(req.params.id, q.type, {
          content: q.content,
          options: q.options,
          answer: q.answer,
          explanation: q.explanation || ''
        });
        success++;
      } catch (err) {
        fail++;
      }
    }

    res.json({
      success: true,
      data: {
        total: validQuestions.length,
        imported: success,
        failed: fail,
        errors: errors.length > 0 ? errors : undefined
      },
      message: `成功导入 ${success} 题${fail > 0 ? `，${fail} 题失败` : ''}${errors.length > 0 ? `，${errors.length} 题格式错误已跳过` : ''}`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/categories/:id/questions/:qid
 * 删除题目
 */
router.delete('/categories/:id/questions/:qid', adminAuth, (req, res) => {
  try {
    questionBankService.deleteQuestion(req.params.id, req.params.qid);
    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 组卷管理 ====================

/**
 * POST /api/admin/exam/create
 * 创建试卷
 */
router.post('/exam/create', adminAuth, (req, res) => {
  try {
    const { title, timeLimit, sections } = req.body;
    if (!title || !sections || !Array.isArray(sections) || sections.length === 0) {
      return res.status(400).json({
        success: false,
        message: '请提供完整的试卷信息（title, sections）'
      });
    }
    const result = examService.createExam({ title, timeLimit, sections });
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * GET /api/admin/exams
 * 获取所有试卷配置
 */
router.get('/exams', adminAuth, (req, res) => {
  try {
    const exams = examService.getExams();
    res.json({
      success: true,
      data: { exams }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * PUT /api/admin/exams/:id
 * 更新试卷配置
 */
router.put('/exams/:id', adminAuth, (req, res) => {
  try {
    const { title, timeLimit, sections, status } = req.body;
    const result = examService.updateExam(req.params.id, {
      title, timeLimit, sections, status
    });
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/exams/:id
 * 删除试卷
 */
router.delete('/exams/:id', adminAuth, (req, res) => {
  try {
    examService.deleteExam(req.params.id);
    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 记录管理 ====================

/**
 * GET /api/admin/records
 * 查看所有考试记录
 */
router.get('/records', adminAuth, (req, res) => {
  try {
    const { examId, startDate, endDate, name } = req.query;
    const records = examService.queryRecords(name, { examId, startDate, endDate });
    res.json({
      success: true,
      data: { records }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * GET /api/admin/records/export
 * 导出记录为 CSV
 */
router.get('/records/export', adminAuth, (req, res) => {
  try {
    const { examId, startDate, endDate } = req.query;
    const csv = examService.exportRecordsToCSV({ examId, startDate, endDate });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=exam-records.csv');
    res.send('\uFEFF' + csv); // 添加 BOM 处理 Excel 中文乱码
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 管理员管理 ====================

/**
 * GET /api/admin/admins
 * 获取管理员列表
 */
router.get('/admins', adminAuth, (req, res) => {
  try {
    const admins = adminService.getAdmins();
    res.json({
      success: true,
      data: { admins }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/admin/admins
 * 添加管理员（仅 super 角色）
 */
router.post('/admins', adminAuth, superAdminAuth, (req, res) => {
  try {
    const { username, password, role } = req.body;
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '请提供用户名和密码'
      });
    }
    const result = adminService.addAdmin(username, password, role, req.admin.role);
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/admins/:id
 * 删除管理员（仅 super 角色）
 */
router.delete('/admins/:id', adminAuth, superAdminAuth, (req, res) => {
  try {
    // 不能删除自己
    if (req.admin.id === req.params.id) {
      return res.status(400).json({
        success: false,
        message: '不能删除自己'
      });
    }
    adminService.deleteAdmin(req.params.id, req.admin.role);
    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 考试人名单管理 ====================

/**
 * GET /api/admin/examinees
 * 获取所有考试人名单
 */
router.get('/examinees', adminAuth, (req, res) => {
  try {
    const { examId } = req.query;
    let examinees = examService.getExaminees();
    if (examId) {
      examinees = examinees.filter(e => e.examId === examId);
    }
    res.json({
      success: true,
      data: { examinees }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/admin/examinees
 * 添加考试人
 */
router.post('/examinees', adminAuth, (req, res) => {
  try {
    const { name, examId } = req.body;
    if (!name || !examId) {
      return res.status(400).json({
        success: false,
        message: '请提供考生姓名和试卷ID'
      });
    }
    const result = examService.addExaminee(name.trim(), examId);
    res.json({
      success: true,
      data: result,
      message: `考生"${name}"已添加到考试名单`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/admin/examinees/batch
 * 批量添加考试人
 */
router.post('/examinees/batch', adminAuth, (req, res) => {
  try {
    const { names, examId } = req.body;
    if (!names || !Array.isArray(names) || names.length === 0 || !examId) {
      return res.status(400).json({
        success: false,
        message: '请提供考生姓名列表和试卷ID'
      });
    }
    const result = examService.batchAddExaminees(names, examId);
    res.json({
      success: true,
      data: result,
      message: `成功添加 ${result.success} 人${result.failed.length > 0 ? `，${result.failed.length} 人失败` : ''}`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/examinees
 * 删除考试人
 */
router.delete('/examinees', adminAuth, (req, res) => {
  try {
    const { name, examId } = req.body;
    if (!name || !examId) {
      return res.status(400).json({
        success: false,
        message: '请提供考生姓名和试卷ID'
      });
    }
    examService.removeExaminee(name, examId);
    res.json({
      success: true,
      message: `考生"${name}"已从考试名单中移除`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/examinees/clear
 * 清空某试卷的所有考试人
 */
router.delete('/examinees/clear', adminAuth, (req, res) => {
  try {
    const { examId } = req.body;
    if (!examId) {
      return res.status(400).json({
        success: false,
        message: '请提供试卷ID'
      });
    }
    examService.clearExamineesByExam(examId);
    res.json({
      success: true,
      message: '考试名单已清空'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/admin/examinees/generate-sessions
 * 为指定试卷的所有考试人生成考试会话（抽题）
 */
router.post('/examinees/generate-sessions', adminAuth, (req, res) => {
  try {
    const { examId } = req.body;
    if (!examId) {
      return res.status(400).json({
        success: false,
        message: '请提供试卷ID'
      });
    }
    const questionBank = questionBankService.loadQuestionBank();
    const result = examService.batchGenerateSessions(examId, questionBank);
    res.json({
      success: true,
      data: result,
      message: `成功生成 ${result.success} 份试卷${result.failed.length > 0 ? `，${result.failed.length} 人失败` : ''}`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 会话管理（解除设备绑定） ====================

/**
 * GET /api/admin/sessions
 * 获取所有活跃会话
 */
router.get('/sessions', adminAuth, (req, res) => {
  try {
    const sessions = examService.getAllSessions();
    const sessionList = Object.values(sessions);
    res.json({
      success: true,
      data: { sessions: sessionList }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/sessions/device
 * 解除设备绑定（删除指定设备的会话）
 */
router.delete('/sessions/device', adminAuth, (req, res) => {
  try {
    const { deviceFingerprint, examId } = req.body;
    if (!deviceFingerprint) {
      return res.status(400).json({
        success: false,
        message: '请提供设备指纹'
      });
    }
    examService.clearSessionsByDevice(deviceFingerprint, examId || undefined);
    res.json({
      success: true,
      message: '设备绑定已解除，该设备可以重新考试'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * DELETE /api/admin/sessions/name
 * 解除考生会话（删除指定考生的所有会话）
 */
router.delete('/sessions/name', adminAuth, (req, res) => {
  try {
    const { name, examId } = req.body;
    if (!name) {
      return res.status(400).json({
        success: false,
        message: '请提供考生姓名'
      });
    }
    examService.clearSessionsByName(name, examId || undefined);
    res.json({
      success: true,
      message: `考生"${name}"的会话已清除`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ==================== 设备绑定开关 ====================

/**
 * GET /api/admin/settings/device-binding
 * 获取设备绑定开关状态
 */
router.get('/settings/device-binding', adminAuth, (req, res) => {
  try {
    const enabled = examService.isDeviceBindingEnabled();
    res.json({
      success: true,
      data: { enabled }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * PUT /api/admin/settings/device-binding
 * 设置设备绑定开关
 */
router.put('/settings/device-binding', adminAuth, (req, res) => {
  try {
    const { enabled } = req.body;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'enabled 必须是布尔值'
      });
    }
    examService.setDeviceBindingEnabled(enabled);
    res.json({
      success: true,
      data: { enabled },
      message: enabled ? '设备绑定已开启' : '设备绑定已关闭，允许一台电脑多人考试'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

module.exports = router;
