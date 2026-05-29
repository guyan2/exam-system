/**
 * 题目批量导入工具
 * 
 * 从 TXT 模板文件批量导入题目到指定大类
 * 
 * 用法：
 *   node tools/importQuestions.js <大类ID> [模板文件路径]
 * 
 * 示例：
 *   node tools/importQuestions.js cat_admin
 *   node tools/importQuestions.js cat_admin ./tools/question-template.txt
 * 
 * 模板格式（详见 question-template.txt）：
 *   【题型】single | multi | judge
 *   【内容】题目的文字内容
 *   【选项】选项A|选项B|选项C|选项D
 *   【答案】正确答案
 *   【解析】题目解析（可选）
 *   
 *   每个题目之间用空行分隔
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

// 加载环境变量
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const cryptoService = require('../services/cryptoService');
const questionBankService = require('../services/questionBankService');

// 初始化加密服务
cryptoService.init(process.env.SM4_KEY, process.env.SM4_IV);

// 默认模板文件路径
const DEFAULT_TEMPLATE = path.join(__dirname, 'question-template.txt');

/**
 * 解析 TXT 模板，提取题目列表
 * @param {string} filePath - 模板文件路径
 * @returns {Array} 题目数组
 */
function parseTemplate(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const blocks = content.split(/\n\s*\n/); // 按空行分隔
  const questions = [];

  for (const block of blocks) {
    const lines = block.trim().split('\n').map(l => l.trim());
    if (lines.length < 3) continue;

    const question = {};
    let currentField = null;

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
        // 判断是否为多选题答案（包含逗号）
        if (ansStr.includes(',')) {
          question.answer = ansStr.split(',').map(a => a.trim());
        } else {
          question.answer = ansStr;
        }
      } else if (line.startsWith('【解析】')) {
        question.explanation = line.replace('【解析】', '').trim();
      }
    }

    // 验证必填字段
    if (!question.type || !question.content) continue;
    if (!['single', 'multi', 'judge'].includes(question.type)) continue;

    // 判断题自动设置选项
    if (question.type === 'judge') {
      question.options = ['正确', '错误'];
    }

    if (!question.options || question.options.length < 2) continue;
    if (question.answer === undefined || question.answer === null) continue;

    // 补充空解析
    if (!question.explanation) question.explanation = '';

    questions.push(question);
  }

  return questions;
}

/**
 * 显示题目预览
 */
function showPreview(questions) {
  console.log(`\n共解析到 ${questions.length} 道题目：\n`);
  questions.forEach((q, i) => {
    const typeLabel = { single: '单选题', multi: '多选题', judge: '判断题' }[q.type] || q.type;
    console.log(`  ${i + 1}. [${typeLabel}] ${q.content}`);
    console.log(`     选项: ${q.options.join(' | ')}`);
    const ansDisplay = Array.isArray(q.answer) ? q.answer.join(', ') : q.answer;
    console.log(`     答案: ${ansDisplay}`);
    if (q.explanation) console.log(`     解析: ${q.explanation}`);
    console.log('');
  });
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2);
  let categoryId = args[0];
  let templateFile = args[1] || DEFAULT_TEMPLATE;

  // 如果没有提供大类ID，列出可选大类
  if (!categoryId) {
    console.log('=== 在线考试系统 - 题目批量导入工具 ===\n');
    
    const categories = questionBankService.getCategories();
    console.log('可用的题库大类：\n');
    categories.forEach((c, i) => {
      console.log(`  ${i + 1}. ${c.name} (ID: ${c.id}) - ${c.questionCount.total}题`);
    });
    
    console.log('\n用法: node tools/importQuestions.js <大类ID> [模板文件路径]');
    console.log('示例: node tools/importQuestions.js cat_admin');
    console.log('      node tools/importQuestions.js cat_admin ./tools/my-questions.txt\n');
    
    // 交互式选择
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const answer = await new Promise(resolve => {
      rl.question('请输入要导入的大类编号或ID: ', resolve);
    });
    rl.close();

    const num = parseInt(answer);
    if (!isNaN(num) && num >= 1 && num <= categories.length) {
      categoryId = categories[num - 1].id;
    } else {
      categoryId = answer.trim();
    }
  }

  // 检查模板文件
  if (!fs.existsSync(templateFile)) {
    console.error(`[错误] 模板文件不存在: ${templateFile}`);
    console.error('请使用默认模板: node tools/importQuestions.js <大类ID>');
    process.exit(1);
  }

  // 检查大类是否存在
  let categories;
  try {
    categories = questionBankService.getCategories();
    const cat = categories.find(c => c.id === categoryId);
    if (!cat) {
      console.error(`[错误] 大类 "${categoryId}" 不存在`);
      console.log('可用大类:');
      categories.forEach(c => console.log(`  ${c.name} (ID: ${c.id})`));
      process.exit(1);
    }
    console.log(`\n目标大类: ${cat.name} (ID: ${cat.id}) - 当前 ${cat.questionCount.total} 题\n`);
  } catch (err) {
    console.error(`[错误] ${err.message}`);
    process.exit(1);
  }

  // 解析模板
  console.log(`正在解析模板文件: ${templateFile}`);
  const questions = parseTemplate(templateFile);

  if (questions.length === 0) {
    console.error('[错误] 未解析到有效题目，请检查模板格式');
    process.exit(1);
  }

  // 预览
  showPreview(questions);

  // 确认导入
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const confirm = await new Promise(resolve => {
    rl.question(`确认将以上 ${questions.length} 道题导入到该大类？(y/n): `, resolve);
  });
  rl.close();

  if (confirm.toLowerCase() !== 'y') {
    console.log('已取消导入');
    process.exit(0);
  }

  // 执行导入
  console.log('\n正在导入...');
  let success = 0;
  let failed = 0;

  for (const q of questions) {
    try {
      questionBankService.addQuestion(categoryId, q.type, {
        content: q.content,
        options: q.options,
        answer: q.answer,
        explanation: q.explanation
      });
      success++;
      process.stdout.write('.');
    } catch (err) {
      failed++;
      process.stdout.write('x');
    }
  }

  console.log('\n');
  console.log('=== 导入完成 ===');
  console.log(`  成功: ${success} 题`);
  console.log(`  失败: ${failed} 题`);

  // 显示导入后的大类统计
  const updatedCategories = questionBankService.getCategories();
  const updatedCat = updatedCategories.find(c => c.id === categoryId);
  if (updatedCat) {
    console.log(`  大类 "${updatedCat.name}" 现有: ${updatedCat.questionCount.total} 题`);
  }
}

main().catch(err => {
  console.error(`[错误] ${err.message}`);
  process.exit(1);
});
