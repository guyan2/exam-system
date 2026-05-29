/**
 * 考试记录路由
 * 考生查询本人考试记录（需携带考生令牌）
 */

const express = require('express');
const router = express.Router();
const studentAuth = require('../middleware/studentAuth');
const examService = require('../services/examService');

/**
 * GET /api/records
 * 查询本人考试记录（需要考生令牌）
 * 从令牌中提取考生姓名，不再依赖 URL 参数
 */
router.get('/records', studentAuth, (req, res) => {
  try {
    const name = req.studentName;

    const records = examService.queryRecords(name);

    // 返回简要信息
    const result = records.map(r => ({
      id: r.id,
      examTitle: r.examTitle,
      score: r.score,
      total: r.total,
      startTime: r.startTime,
      endTime: r.endTime,
      details: r.details,
      wrongQuestions: r.wrongQuestions || []
    }));

    res.json({
      success: true,
      data: {
        records: result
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
