/**
 * 试卷路由
 * 获取试卷题目（随机选题 + 剥离答案）、提交答案
 * 
 * 防作弊设计：
 * 1. 获取试卷时创建服务端会话，记录 pickedIds、设备指纹、IP
 * 2. 提交时验证令牌中的 name 与会话一致
 * 3. 服务端验证考试时间（防止客户端篡改计时器）
 * 4. 防重复提交（同一考生同一试卷只能提交一次）
 * 5. 设备绑定（同一设备同一试卷只能一个考生使用）
 */

const express = require('express');
const router = express.Router();
const studentAuth = require('../middleware/studentAuth');
const questionBankService = require('../services/questionBankService');
const examService = require('../services/examService');

/**
 * GET /api/exams
 * 获取可用试卷列表（无需登录）
 */
router.get('/exams', (req, res) => {
  try {
    const exams = examService.getExams(true);
    res.json({
      success: true,
      data: {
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
 * GET /api/exam/:id
 * 获取试卷题目（需要考生令牌）
 * 创建服务端考试会话，记录 pickedIds 和设备信息
 */
router.get('/exam/:id', studentAuth, (req, res) => {
  try {
    const examId = req.params.id;
    const name = req.studentName;
    const deviceFingerprint = req.studentDeviceFingerprint;
    const ip = req.studentIp;

    const exams = examService.getExams();
    const examConfig = exams.find(e => e.id === examId);

    if (!examConfig) {
      return res.status(404).json({
        success: false,
        message: '试卷不存在'
      });
    }

    if (examConfig.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: '该试卷未激活'
      });
    }

    // 检查是否已提交过（防重复考试）
    if (examService.hasSubmitted(name, examId)) {
      return res.status(403).json({
        success: false,
        message: '您已经参加过此考试，不能重复参加'
      });
    }

    // 检查设备绑定（如果开关开启，同一设备同一试卷只能一个考生）
    if (examService.isDeviceBindingEnabled()) {
      const deviceConflict = examService.checkDeviceBinding(deviceFingerprint, examId, name);
      if (deviceConflict) {
        return res.status(403).json({
          success: false,
          message: `该设备已被考生"${deviceConflict.name}"用于此考试，每台设备仅限一名考生`
        });
      }
    }

    // 加载题库
    const questionBank = questionBankService.loadQuestionBank();

    // 随机选题 + 排序 + 剥离答案
    const { questions, pickedIds } = examService.pickAndSortQuestions(questionBank, examConfig);

    // 创建服务端考试会话（存储 pickedIds、设备信息等）
    const session = examService.createSession(name, examId, pickedIds, deviceFingerprint, ip);

    // 计算总分
    const totalScore = examService.calculateTotalScore(examConfig);

    res.json({
      success: true,
      data: {
        exam: {
          id: examConfig.id,
          title: examConfig.title,
          timeLimit: examConfig.timeLimit,
          totalScore,
          questions
        },
        // 返回会话ID，提交时需要带回
        sessionId: session.sessionId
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
 * POST /api/submit
 * 提交答案（需要考生令牌）
 * 
 * 防作弊验证：
 * 1. 令牌验证（studentAuth 中间件）
 * 2. 会话验证（sessionId 必须有效且匹配）
 * 3. 防重复提交（同一考生同一试卷只能提交一次）
 * 4. 服务端时间验证（防止客户端篡改计时器）
 * 5. pickedIds 从服务端会话获取（防止客户端篡改）
 */
router.post('/submit', studentAuth, (req, res) => {
  try {
    const { examId, answers, sessionId } = req.body;
    const name = req.studentName;

    if (!examId || !answers || !sessionId) {
      return res.status(400).json({
        success: false,
        message: '请提供完整的考试信息（examId, answers, sessionId）'
      });
    }

    // 验证会话
    const session = examService.getSession(sessionId);
    if (!session) {
      return res.status(400).json({
        success: false,
        message: '考试会话无效或已过期'
      });
    }

    // 验证会话中的姓名与令牌中的姓名一致
    if (session.name !== name) {
      return res.status(403).json({
        success: false,
        message: '考生身份不匹配'
      });
    }

    // 验证会话中的试卷ID与请求中的一致
    if (session.examId !== examId) {
      return res.status(400).json({
        success: false,
        message: '考试信息不匹配'
      });
    }

    // 读取试卷配置
    const exams = examService.getExams();
    const examConfig = exams.find(e => e.id === examId);
    if (!examConfig) {
      return res.status(404).json({
        success: false,
        message: '试卷不存在'
      });
    }

    // 防重复提交
    if (examService.hasSubmitted(name, examId)) {
      return res.status(403).json({
        success: false,
        message: '您已经提交过此试卷，不能重复提交'
      });
    }

    // 服务端时间验证（防止客户端篡改计时器）
    const timeCheck = examService.validateExamTime(sessionId, examConfig.timeLimit);
    if (!timeCheck.valid) {
      return res.status(400).json({
        success: false,
        message: `考试已超时（已用时 ${Math.floor(timeCheck.elapsed / 60)} 分 ${timeCheck.elapsed % 60} 秒，限时 ${examConfig.timeLimit} 分钟）`
      });
    }

    // 从服务端会话获取 pickedIds（防止客户端篡改）
    const pickedIds = session.pickedIds;

    // 加载题库
    const questionBank = questionBankService.loadQuestionBank();

    // 计分 + 收集错题
    const { totalScore, details, wrongQuestions } = examService.calculateScoreWithWrongQuestions(
      questionBank,
      examConfig,
      answers,
      pickedIds
    );

    const total = examService.calculateTotalScore(examConfig);

    // 保存考试记录
    const record = examService.saveRecord({
      name,
      examId,
      examTitle: examConfig.title,
      score: totalScore,
      total,
      details,
      pickedQuestionIds: pickedIds,
      answers,
      wrongQuestions,
      startTime: session.startTime || new Date().toISOString(),
      deviceFingerprint: session.deviceFingerprint || '',
      ip: session.ip || ''
    });

    // 删除考试会话
    examService.deleteSession(sessionId);

    res.json({
      success: true,
      data: {
        score: totalScore,
        total,
        details,
        wrongQuestions,
        recordId: record.id
      }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: '服务器错误: ' + err.message
    });
  }
});

module.exports = router;
