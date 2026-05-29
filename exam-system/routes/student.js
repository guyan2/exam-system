/**
 * 考生路由
 * 考生登录（生成JWT令牌）、获取可用试卷列表
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const studentAuth = require('../middleware/studentAuth');
const examService = require('../services/examService');

const JWT_SECRET = process.env.JWT_SECRET || 'student-jwt-secret-key-2024';
const JWT_EXPIRES_IN = '4h'; // 令牌有效期4小时

/**
 * POST /api/student/login
 * 考生登录，返回JWT令牌和可用试卷列表
 * Body: { name: string, deviceFingerprint?: string }
 */
router.post('/login', (req, res) => {
  try {
    const { name, deviceFingerprint } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: '请提供考生姓名'
      });
    }

    if (name.trim().length > 50) {
      return res.status(400).json({
        success: false,
        message: '姓名长度不能超过50个字符'
      });
    }

    // XSS 过滤
    const sanitizedName = name.trim().replace(/<[^>]*>/g, '');

    // 检查是否在考试人名单中（必须有至少一个考试资格）
    if (!examService.isInExamineeList(sanitizedName)) {
      return res.status(403).json({
        success: false,
        message: '您不在本次考试的考生名单中，请联系管理员'
      });
    }

    // 获取客户端IP
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';

    // 生成会话ID（用于考试会话管理，但登录时先不创建考试会话）
    const sessionId = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);

    // 生成JWT令牌，绑定姓名、会话ID、设备指纹、IP
    const token = jwt.sign(
      {
        name: sanitizedName,
        sessionId,
        deviceFingerprint: deviceFingerprint || '',
        ip,
        type: 'student'
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const exams = examService.getExams(true);

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token,
        name: sanitizedName,
        exams: exams.map(e => ({
          id: e.id,
          title: e.title,
          timeLimit: e.timeLimit
        }))
      }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: '服务器错误: ' + err.message
    });
  }
});

/**
 * GET /api/student/verify
 * 验证令牌是否有效
 * Headers: Authorization: Bearer <token> 或 X-Student-Token: <token>
 */
router.get('/verify', studentAuth, (req, res) => {
  res.json({
    success: true,
    data: {
      name: req.studentName
    }
  });
});

module.exports = router;
