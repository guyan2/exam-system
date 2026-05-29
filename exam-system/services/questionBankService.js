/**
 * 题库管理服务
 * 负责题库的加载、保存、CRUD 操作
 * 题库文件使用 SM4 加密存储
 */

const fs = require('fs');
const path = require('path');
const cryptoService = require('./cryptoService');

const QUESTIONS_FILE = path.join(__dirname, '..', 'data', 'questions.enc');

// 内存中的题库数据
let questionBank = null;

/**
 * 从加密文件加载题库到内存
 * @returns {Object} 题库数据
 */
function loadQuestionBank() {
  if (questionBank) {
    return questionBank;
  }

  try {
    if (!fs.existsSync(QUESTIONS_FILE)) {
      throw new Error('题库文件不存在，请先运行 node tools/initData.js 初始化数据');
    }

    const encrypted = fs.readFileSync(QUESTIONS_FILE, 'utf-8');
    const decrypted = cryptoService.decryptData(encrypted);
    questionBank = JSON.parse(decrypted);
    return questionBank;
  } catch (err) {
    throw new Error(`加载题库失败: ${err.message}`);
  }
}

/**
 * 将内存题库加密写入文件
 */
function saveQuestionBank() {
  if (!questionBank) {
    throw new Error('题库未加载');
  }

  const jsonStr = JSON.stringify(questionBank, null, 2);
  const encrypted = cryptoService.encryptData(jsonStr);
  fs.writeFileSync(QUESTIONS_FILE, encrypted, 'utf-8');
}

/**
 * 重新加载题库（从文件强制刷新）
 */
function reloadQuestionBank() {
  questionBank = null;
  return loadQuestionBank();
}

/**
 * 获取所有大类及题目数量统计
 * @returns {Array} 大类列表，每项包含 id, name, 各题型数量
 */
function getCategories() {
  const bank = loadQuestionBank();
  return bank.categories.map(cat => {
    const single = (cat.questions.single || []).length;
    const multi = (cat.questions.multi || []).length;
    const judge = (cat.questions.judge || []).length;
    return {
      id: cat.id,
      name: cat.name,
      questionCount: { single, multi, judge, total: single + multi + judge }
    };
  });
}

/**
 * 添加新大类
 * @param {string} name - 大类名称
 * @returns {Object} 新创建的大类信息
 */
function addCategory(name) {
  const bank = loadQuestionBank();
  
  const id = 'cat_' + name.toLowerCase().replace(/\s+/g, '_') + '_' + Date.now().toString(36);

  const newCategory = {
    id,
    name,
    questions: {
      single: [],
      multi: [],
      judge: []
    }
  };

  bank.categories.push(newCategory);
  saveQuestionBank();
  
  return { id, name, questionCount: { single: 0, multi: 0, judge: 0, total: 0 } };
}

/**
 * 删除大类
 * @param {string} categoryId - 大类 ID
 */
function deleteCategory(categoryId) {
  const bank = loadQuestionBank();
  const index = bank.categories.findIndex(c => c.id === categoryId);
  if (index === -1) {
    throw new Error(`大类 "${categoryId}" 不存在`);
  }
  bank.categories.splice(index, 1);
  saveQuestionBank();
}

/**
 * 获取某大类下所有题目（含答案）
 * @param {string} categoryId - 大类 ID
 * @returns {Object} 包含 single, multi, judge 三个题型数组
 */
function getQuestions(categoryId) {
  const bank = loadQuestionBank();
  const category = bank.categories.find(c => c.id === categoryId);
  if (!category) {
    throw new Error(`大类 "${categoryId}" 不存在`);
  }
  return category.questions;
}

/**
 * 向某大类添加题目
 * @param {string} categoryId - 大类 ID
 * @param {string} type - 题型：single | multi | judge
 * @param {Object} questionData - 题目数据 { content, options, answer, explanation }
 * @returns {Object} 新创建的题目
 */
function sanitize(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, '&#x27;');
}

function addQuestion(categoryId, type, questionData) {
  const bank = loadQuestionBank();
  const category = bank.categories.find(c => c.id === categoryId);
  if (!category) {
    throw new Error(`大类 "${categoryId}" 不存在`);
  }

  if (!['single', 'multi', 'judge'].includes(type)) {
    throw new Error(`题型 "${type}" 无效，有效值: single, multi, judge`);
  }

  // 生成题目 ID
  const prefix = categoryId.replace('cat_', '').substring(0, 3);
  const typePrefix = { single: 's', multi: 'm', judge: 'j' }[type];
  const count = (category.questions[type] || []).length;
  const id = `${prefix}_${typePrefix}_${String(count + 1).padStart(3, '0')}`;

  // 服务端 XSS 清洗（双重保障）
  const newQuestion = {
    id,
    type,
    content: sanitize(questionData.content),
    options: Array.isArray(questionData.options) ? questionData.options.map(o => sanitize(o)) : questionData.options,
    answer: questionData.answer,
    explanation: sanitize(questionData.explanation || '')
  };

  category.questions[type].push(newQuestion);
  saveQuestionBank();

  return newQuestion;
}

/**
 * 编辑题目
 * @param {string} categoryId - 大类 ID
 * @param {string} questionId - 题目 ID
 * @param {Object} updates - 更新字段 { content, options, answer, explanation }
 * @returns {Object} 更新后的题目
 */
function updateQuestion(categoryId, questionId, updates) {
  const bank = loadQuestionBank();
  const category = bank.categories.find(c => c.id === categoryId);
  if (!category) {
    throw new Error(`大类 "${categoryId}" 不存在`);
  }

  for (const type of ['single', 'multi', 'judge']) {
    const questions = category.questions[type] || [];
    const index = questions.findIndex(q => q.id === questionId);
    if (index !== -1) {
      const question = questions[index];
      if (updates.content !== undefined) question.content = updates.content;
      if (updates.options !== undefined) question.options = updates.options;
      if (updates.answer !== undefined) question.answer = updates.answer;
      if (updates.explanation !== undefined) question.explanation = updates.explanation;
      saveQuestionBank();
      return question;
    }
  }

  throw new Error(`题目 "${questionId}" 不存在`);
}

/**
 * 删除题目
 * @param {string} categoryId - 大类 ID
 * @param {string} questionId - 题目 ID
 */
function deleteQuestion(categoryId, questionId) {
  const bank = loadQuestionBank();
  const category = bank.categories.find(c => c.id === categoryId);
  if (!category) {
    throw new Error(`大类 "${categoryId}" 不存在`);
  }

  for (const type of ['single', 'multi', 'judge']) {
    const questions = category.questions[type] || [];
    const index = questions.findIndex(q => q.id === questionId);
    if (index !== -1) {
      questions.splice(index, 1);
      saveQuestionBank();
      return;
    }
  }

  throw new Error(`题目 "${questionId}" 不存在`);
}

/**
 * 根据题目 ID 查找题目（含答案和解析）
 * @param {string} questionId - 题目 ID
 * @returns {Object|null} 题目对象
 */
function findQuestionById(questionId) {
  const bank = loadQuestionBank();
  for (const category of bank.categories) {
    for (const type of ['single', 'multi', 'judge']) {
      const questions = category.questions[type] || [];
      const question = questions.find(q => q.id === questionId);
      if (question) {
        return { ...question, categoryId: category.id };
      }
    }
  }
  return null;
}

module.exports = {
  loadQuestionBank,
  saveQuestionBank,
  reloadQuestionBank,
  getCategories,
  addCategory,
  deleteCategory,
  getQuestions,
  addQuestion,
  updateQuestion,
  deleteQuestion,
  findQuestionById
};
