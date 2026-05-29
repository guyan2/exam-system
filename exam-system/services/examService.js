/**
 * 考试服务模块
 * 负责组卷、随机选题、计分、错题收集
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const questionBankService = require('./questionBankService');

const EXAMS_FILE = path.join(__dirname, '..', 'data', 'exams.json');
const RECORDS_FILE = path.join(__dirname, '..', 'data', 'records.json');
const SESSIONS_FILE = path.join(__dirname, '..', 'data', 'sessions.json');
const EXAMINEES_FILE = path.join(__dirname, '..', 'data', 'examinees.json');
const SETTINGS_FILE = path.join(__dirname, '..', 'data', 'settings.json');

/**
 * 读取试卷配置
 */
function readExams() {
  try {
    if (!fs.existsSync(EXAMS_FILE)) {
      return [];
    }
    const data = fs.readFileSync(EXAMS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    throw new Error(`读取试卷配置失败: ${err.message}`);
  }
}

/**
 * 写入试卷配置
 */
function writeExams(exams) {
  fs.writeFileSync(EXAMS_FILE, JSON.stringify(exams, null, 2), 'utf-8');
}

/**
 * 读取考试记录
 */
function readRecords() {
  try {
    if (!fs.existsSync(RECORDS_FILE)) {
      return [];
    }
    const data = fs.readFileSync(RECORDS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    throw new Error(`读取考试记录失败: ${err.message}`);
  }
}

/**
 * 写入考试记录
 */
function writeRecords(records) {
  fs.writeFileSync(RECORDS_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

// ==================== 考试会话管理 ====================

/**
 * 读取考试会话
 */
function readSessions() {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) {
      return {};
    }
    const data = fs.readFileSync(SESSIONS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    return {};
  }
}

/**
 * 写入考试会话
 */
function writeSessions(sessions) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2), 'utf-8');
}

/**
 * 创建考试会话
 * @param {string} name - 考生姓名
 * @param {string} examId - 试卷ID
 * @param {string} deviceFingerprint - 设备指纹
 * @param {string} ip - 客户端IP
 * @returns {Object} 会话对象 { sessionId, name, examId, pickedIds, startTime, deviceFingerprint, ip }
 */
function createSession(name, examId, pickedIds, deviceFingerprint, ip) {
  const sessions = readSessions();
  const sessionId = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);
  
  sessions[sessionId] = {
    sessionId,
    name,
    examId,
    pickedIds,
    deviceFingerprint: deviceFingerprint || '',
    ip: ip || '',
    startTime: new Date().toISOString(),
    createdAt: Date.now()
  };
  
  writeSessions(sessions);
  return sessions[sessionId];
}

/**
 * 获取考试会话
 * @param {string} sessionId - 会话ID
 * @returns {Object|null} 会话对象
 */
function getSession(sessionId) {
  const sessions = readSessions();
  return sessions[sessionId] || null;
}

/**
 * 删除考试会话
 * @param {string} sessionId - 会话ID
 */
function deleteSession(sessionId) {
  const sessions = readSessions();
  delete sessions[sessionId];
  writeSessions(sessions);
}

/**
 * 检查是否重复提交
 * @param {string} name - 考生姓名
 * @param {string} examId - 试卷ID
 * @returns {boolean} 是否已提交过
 */
function hasSubmitted(name, examId) {
  const records = readRecords();
  return records.some(r => r.name === name && r.examId === examId);
}

/**
 * 检查设备是否已绑定到其他考生
 * @param {string} deviceFingerprint - 设备指纹
 * @param {string} examId - 试卷ID
 * @param {string} currentName - 当前考生姓名
 * @returns {Object|null} 返回已绑定的会话信息，如果没有冲突则返回null
 */
function checkDeviceBinding(deviceFingerprint, examId, currentName) {
  if (!deviceFingerprint) return null;
  const sessions = readSessions();
  for (const sess of Object.values(sessions)) {
    if (sess.examId === examId && sess.deviceFingerprint === deviceFingerprint && sess.name !== currentName) {
      return sess;
    }
  }
  return null;
}

/**
 * 验证考试时间是否有效
 * @param {string} sessionId - 会话ID
 * @param {number} timeLimit - 考试时限（分钟）
 * @returns {Object} { valid: boolean, elapsed: number }
 */
function validateExamTime(sessionId, timeLimit) {
  const session = getSession(sessionId);
  if (!session) {
    return { valid: false, elapsed: 0 };
  }
  
  const startTime = new Date(session.startTime).getTime();
  const now = Date.now();
  const elapsed = Math.floor((now - startTime) / 1000); // 已过秒数
  const maxSeconds = timeLimit * 60;
  
  return {
    valid: elapsed <= maxSeconds + 30, // 允许30秒缓冲
    elapsed
  };
}

// ==================== 考试人名单管理 ====================

/**
 * 读取考试人名单
 */
function readExaminees() {
  try {
    if (!fs.existsSync(EXAMINEES_FILE)) {
      return [];
    }
    const data = fs.readFileSync(EXAMINEES_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    return [];
  }
}

/**
 * 写入考试人名单
 */
function writeExaminees(examinees) {
  fs.writeFileSync(EXAMINEES_FILE, JSON.stringify(examinees, null, 2), 'utf-8');
}

/**
 * 获取所有考试人名单
 * @returns {Array} [{ name, examId, createdAt }]
 */
function getExaminees() {
  return readExaminees();
}

/**
 * 检查考生是否在考试名单中
 * @param {string} name - 考生姓名
 * @param {string} examId - 试卷ID（可选，不传则检查是否有任何考试资格）
 * @returns {boolean}
 */
function isInExamineeList(name, examId) {
  const examinees = readExaminees();
  if (examId) {
    return examinees.some(e => e.name === name && e.examId === examId);
  }
  return examinees.some(e => e.name === name);
}

/**
 * 添加考试人
 * @param {string} name - 考生姓名
 * @param {string} examId - 试卷ID
 * @returns {Object} 添加的记录
 */
function addExaminee(name, examId) {
  const examinees = readExaminees();
  // 检查是否已存在
  if (examinees.some(e => e.name === name && e.examId === examId)) {
    throw new Error(`考生"${name}"已在试卷的考试名单中`);
  }
  const record = {
    name,
    examId,
    createdAt: new Date().toISOString()
  };
  examinees.push(record);
  writeExaminees(examinees);
  return record;
}

/**
 * 批量添加考试人
 * @param {Array} names - 考生姓名数组
 * @param {string} examId - 试卷ID
 * @returns {Object} { success: number, failed: Array }
 */
function batchAddExaminees(names, examId) {
  const examinees = readExaminees();
  let success = 0;
  const failed = [];
  
  for (const name of names) {
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      failed.push({ name, reason: '姓名为空' });
      continue;
    }
    const trimmed = name.trim();
    if (examinees.some(e => e.name === trimmed && e.examId === examId)) {
      failed.push({ name: trimmed, reason: '已在名单中' });
      continue;
    }
    examinees.push({
      name: trimmed,
      examId,
      createdAt: new Date().toISOString()
    });
    success++;
  }
  
  writeExaminees(examinees);
  return { success, failed };
}

/**
 * 删除考试人
 * @param {string} name - 考生姓名
 * @param {string} examId - 试卷ID
 */
function removeExaminee(name, examId) {
  const examinees = readExaminees();
  const index = examinees.findIndex(e => e.name === name && e.examId === examId);
  if (index === -1) {
    throw new Error(`考生"${name}"不在考试名单中`);
  }
  examinees.splice(index, 1);
  writeExaminees(examinees);
}

/**
 * 删除某试卷的所有考试人
 * @param {string} examId - 试卷ID
 */
function clearExamineesByExam(examId) {
  const examinees = readExaminees();
  const filtered = examinees.filter(e => e.examId !== examId);
  writeExaminees(filtered);
}

// ==================== 会话管理增强 ====================

/**
 * 删除指定设备的所有会话（解除设备绑定）
 * @param {string} deviceFingerprint - 设备指纹
 * @param {string} examId - 试卷ID（可选）
 */
function clearSessionsByDevice(deviceFingerprint, examId) {
  const sessions = readSessions();
  for (const [sid, sess] of Object.entries(sessions)) {
    if (sess.deviceFingerprint === deviceFingerprint) {
      if (!examId || sess.examId === examId) {
        delete sessions[sid];
      }
    }
  }
  writeSessions(sessions);
}

/**
 * 删除指定考生的所有会话
 * @param {string} name - 考生姓名
 * @param {string} examId - 试卷ID（可选）
 */
function clearSessionsByName(name, examId) {
  const sessions = readSessions();
  for (const [sid, sess] of Object.entries(sessions)) {
    if (sess.name === name) {
      if (!examId || sess.examId === examId) {
        delete sessions[sid];
      }
    }
  }
  writeSessions(sessions);
}

/**
 * 获取所有活跃会话
 */
function getAllSessions() {
  return readSessions();
}

/**
 * Fisher-Yates 洗牌算法
 * @param {Array} array - 要打乱的数组
 * @returns {Array} 打乱后的新数组
 */
function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * 创建试卷
 * @param {Object} config - 试卷配置 { title, timeLimit, sections[] }
 * @returns {Object} 创建的试卷
 */
function createExam(config) {
  const exams = readExams();
  
  const newExam = {
    id: 'exam_' + Date.now().toString(36),
    title: config.title,
    timeLimit: config.timeLimit || 45,
    status: 'active',
    createdAt: new Date().toISOString(),
    sections: config.sections
  };

  exams.push(newExam);
  writeExams(exams);
  return newExam;
}

/**
 * 获取所有试卷
 * @param {boolean} activeOnly - 是否只返回激活状态的试卷
 * @returns {Array} 试卷列表
 */
function getExams(activeOnly = false) {
  const exams = readExams();
  if (activeOnly) {
    return exams.filter(e => e.status === 'active');
  }
  return exams;
}

/**
 * 更新试卷
 * @param {string} examId - 试卷 ID
 * @param {Object} updates - 更新字段
 * @returns {Object} 更新后的试卷
 */
function updateExam(examId, updates) {
  const exams = readExams();
  const exam = exams.find(e => e.id === examId);
  if (!exam) {
    throw new Error(`试卷 "${examId}" 不存在`);
  }

  if (updates.title !== undefined) exam.title = updates.title;
  if (updates.timeLimit !== undefined) exam.timeLimit = updates.timeLimit;
  if (updates.status !== undefined) exam.status = updates.status;
  if (updates.sections !== undefined) exam.sections = updates.sections;

  writeExams(exams);
  return exam;
}

/**
 * 删除试卷
 * @param {string} examId - 试卷 ID
 */
function deleteExam(examId) {
  const exams = readExams();
  const index = exams.findIndex(e => e.id === examId);
  if (index === -1) {
    throw new Error(`试卷 "${examId}" 不存在`);
  }
  exams.splice(index, 1);
  writeExams(exams);
}

/**
 * 随机选题 + 按题型排序（剥离答案和解析）
 * 
 * 排序规则：
 * 1. 所有单选题排在最前（同题型内随机打乱）
 * 2. 所有多选题排在中间（同题型内随机打乱）
 * 3. 所有判断题排在最后（同题型内随机打乱）
 * 
 * @param {Object} questionBank - 题库数据
 * @param {Object} examConfig - 试卷配置
 * @returns {Object} { questions: 排序后的题目数组, pickedIds: 选中的题目ID数组 }
 */
function pickAndSortQuestions(questionBank, examConfig) {
  const grouped = { single: [], multi: [], judge: [] };
  const pickedIds = [];
  // 全局已选ID集合，确保不同大类也不重复
  const globalPickedSet = new Set();

  for (const section of examConfig.sections) {
    const category = questionBank.categories.find(c => c.id === section.categoryId);
    if (!category) continue;

    for (const type of ['single', 'multi', 'judge']) {
      const pool = category.questions[type] || [];
      const count = section[type].count;
      if (count <= 0) continue;

      // 过滤掉已经在其他section中被选中的题目
      const availablePool = pool.filter(q => !globalPickedSet.has(q.id));
      
      // 如果可用题目不足，记录警告但继续
      if (availablePool.length < count) {
        console.warn(`[WARN] 大类"${category.name}"${type}题可用数量不足：需要${count}题，可用${availablePool.length}题（已去重）`);
      }

      // 从可用池中随机选取
      const picked = shuffleArray(availablePool).slice(0, count);
      
      // 剥离答案和解析字段，记录 ID
      picked.forEach(q => {
        globalPickedSet.add(q.id);
        pickedIds.push(q.id);
        grouped[type].push({
          id: q.id,
          type: q.type,
          content: q.content,
          options: q.options
          // answer 和 explanation 均不返回
        });
      });
    }
  }

  // 按题型排序: 先单选 -> 再多选 -> 最后判断
  // 同题型内随机打乱
  return {
    questions: [
      ...shuffleArray(grouped.single),
      ...shuffleArray(grouped.multi),
      ...shuffleArray(grouped.judge)
    ],
    pickedIds
  };
}

/**
 * 计算总分（根据试卷配置）
 * @param {Object} examConfig - 试卷配置
 * @returns {number} 总分
 */
function calculateTotalScore(examConfig) {
  let total = 0;
  for (const section of examConfig.sections) {
    total += (section.single.count || 0) * (section.single.scorePerQuestion || 0);
    total += (section.multi.count || 0) * (section.multi.scorePerQuestion || 0);
    total += (section.judge.count || 0) * (section.judge.scorePerQuestion || 0);
  }
  return total;
}

/**
 * 计分 + 错题收集（含解析）
 * 
 * @param {Object} questionBank - 题库数据
 * @param {Object} examConfig - 试卷配置
 * @param {Object} answers - 考生答案 { questionId: answer }
 * @param {Array} pickedIds - 本次抽到的题目 ID 列表
 * @returns {Object} { totalScore, details, wrongQuestions }
 */
function calculateScoreWithWrongQuestions(questionBank, examConfig, answers, pickedIds) {
  let totalScore = 0;
  const details = {};
  const wrongQuestions = [];

  for (const section of examConfig.sections) {
    const category = questionBank.categories.find(c => c.id === section.categoryId);
    if (!category) continue;

    const catDetail = {
      single: { correct: 0, total: 0, score: 0 },
      multi: { correct: 0, total: 0, score: 0 },
      judge: { correct: 0, total: 0, score: 0 }
    };

    for (const type of ['single', 'multi', 'judge']) {
      const pool = category.questions[type] || [];
      const config = section[type];
      if (!config || config.count <= 0) continue;

      // 只遍历本次抽到的题目
      for (const q of pool) {
        if (!pickedIds.includes(q.id)) continue;
        if (answers[q.id] === undefined || answers[q.id] === null) continue;

        const userAnswer = answers[q.id];
        let isCorrect = false;

        if (type === 'single' || type === 'judge') {
          // 单选题/判断题：完全匹配
          isCorrect = String(userAnswer) === String(q.answer);
        } else {
          // 多选题：全对才得分
          const ua = Array.isArray(userAnswer) ? [...userAnswer].sort() : [];
          const ca = Array.isArray(q.answer) ? [...q.answer].sort() : [];
          isCorrect = ua.length === ca.length && ua.every((v, i) => v === ca[i]);
        }

        if (isCorrect) {
          catDetail[type].correct++;
          catDetail[type].score += config.scorePerQuestion;
          totalScore += config.scorePerQuestion;
        } else {
          // 收集错题详情（含解析）
          wrongQuestions.push({
            id: q.id,
            type: q.type,
            content: q.content,
            options: q.options,
            userAnswer: userAnswer,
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

/**
 * 保存考试记录
 * @param {Object} record - 考试记录
 * @returns {Object} 保存后的记录
 */
function saveRecord(record) {
  const records = readRecords();
  const newRecord = {
    id: 'rec_' + Date.now(),
    ...record,
    startTime: record.startTime || new Date().toISOString(),
    endTime: new Date().toISOString()
  };
  records.push(newRecord);
  writeRecords(records);
  return newRecord;
}

/**
 * 查询考试记录
 * @param {string} name - 考生姓名（可选，不传则返回所有）
 * @param {Object} filters - 过滤条件 { examId, startDate, endDate }
 * @returns {Array} 考试记录列表
 */
function queryRecords(name, filters = {}) {
  let records = readRecords();

  if (name) {
    records = records.filter(r => r.name === name);
  }
  if (filters.examId) {
    records = records.filter(r => r.examId === filters.examId);
  }
  if (filters.startDate) {
    records = records.filter(r => new Date(r.endTime) >= new Date(filters.startDate));
  }
  if (filters.endDate) {
    records = records.filter(r => new Date(r.endTime) <= new Date(filters.endDate));
  }

  // 按时间倒序排列
  return records.sort((a, b) => new Date(b.endTime) - new Date(a.endTime));
}

/**
 * 导出记录为 CSV
 * @param {Object} filters - 过滤条件
 * @returns {string} CSV 字符串
 */
function exportRecordsToCSV(filters = {}) {
  const records = queryRecords(null, filters);
  
  const headers = '姓名,试卷,得分,总分,开始时间,结束时间,用时(分钟)';
  const rows = records.map(r => {
    const start = new Date(r.startTime);
    const end = new Date(r.endTime);
    const duration = ((end - start) / 1000 / 60).toFixed(1);
    return `${r.name},${r.examTitle},${r.score},${r.total},${r.startTime},${r.endTime},${duration}`;
  });

  return [headers, ...rows].join('\n');
}

/**
 * 批量生成考试会话（为指定试卷的所有考试人抽题）
 * @param {string} examId - 试卷ID
 * @param {Object} questionBank - 题库对象（由调用方传入）
 * @returns {Object} { success: number, failed: Array<{name, reason}>, sessions: Array }
 */
function batchGenerateSessions(examId, questionBank) {
  const exams = readExams();
  const examConfig = exams.find(e => e.id === examId);
  if (!examConfig) {
    throw new Error('试卷不存在');
  }

  const examinees = readExaminees().filter(e => e.examId === examId);
  if (examinees.length === 0) {
    throw new Error('该试卷暂无考试人，请先添加考试人');
  }

  const sessions = readSessions();
  const results = { success: 0, failed: [], sessions: [] };

  for (const ex of examinees) {
    try {
      // 检查是否已有会话
      const existingSession = Object.values(sessions).find(
        s => s.name === ex.name && s.examId === examId
      );
      if (existingSession) {
        results.failed.push({ name: ex.name, reason: '已有考试会话' });
        continue;
      }

      // 抽题
      const { pickedIds } = pickAndSortQuestions(questionBank, examConfig);
      
      // 创建会话
      const sessionId = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);
      sessions[sessionId] = {
        sessionId,
        name: ex.name,
        examId,
        pickedIds,
        deviceFingerprint: '',
        ip: '',
        startTime: new Date().toISOString(),
        createdAt: Date.now()
      };
      
      results.success++;
      results.sessions.push({ name: ex.name, sessionId });
    } catch (err) {
      results.failed.push({ name: ex.name, reason: err.message });
    }
  }

  writeSessions(sessions);
  return results;
}

// ==================== 设备绑定开关 ====================

/**
 * 读取设置
 */
function readSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) {
      const defaults = { deviceBindingEnabled: true };
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaults, null, 2), 'utf-8');
      return defaults;
    }
    const data = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    return { deviceBindingEnabled: true };
  }
}

/**
 * 写入设置
 */
function writeSettings(settings) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
}

/**
 * 获取设备绑定开关状态
 * @returns {boolean}
 */
function isDeviceBindingEnabled() {
  const settings = readSettings();
  return settings.deviceBindingEnabled !== false; // 默认开启
}

/**
 * 设置设备绑定开关
 * @param {boolean} enabled
 */
function setDeviceBindingEnabled(enabled) {
  const settings = readSettings();
  settings.deviceBindingEnabled = enabled;
  writeSettings(settings);
}

module.exports = {
  createExam,
  getExams,
  updateExam,
  deleteExam,
  pickAndSortQuestions,
  calculateTotalScore,
  calculateScoreWithWrongQuestions,
  saveRecord,
  queryRecords,
  exportRecordsToCSV,
  shuffleArray,
  // 防作弊功能
  createSession,
  getSession,
  deleteSession,
  hasSubmitted,
  checkDeviceBinding,
  validateExamTime,
  clearSessionsByDevice,
  clearSessionsByName,
  getAllSessions,
  // 考试人名单管理
  getExaminees,
  isInExamineeList,
  addExaminee,
  batchAddExaminees,
  removeExaminee,
  clearExamineesByExam,
  // 批量生成会话
  batchGenerateSessions,
  // 设备绑定开关
  isDeviceBindingEnabled,
  setDeviceBindingEnabled
};
