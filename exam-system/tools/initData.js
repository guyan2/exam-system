/**
 * 数据初始化工具
 * 
 * 初始化示例数据：
 * 1. 创建加密题库文件 data/questions.enc
 * 2. 创建示例试卷配置 data/exams.json
 * 3. 创建空考试记录 data/records.json
 * 4. 如果 admins.json 不存在，创建默认管理员
 * 
 * 用法：node tools/initData.js
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// 加载加密服务
const cryptoService = require('../services/cryptoService');

// 加载 .env 配置
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DATA_DIR = path.join(__dirname, '..', 'data');

// 初始化加密服务
cryptoService.init(process.env.SM4_KEY, process.env.SM4_IV);

/**
 * 确保数据目录存在
 */
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/**
 * 创建示例题库
 */
function createSampleQuestionBank() {
  const questionBank = {
    categories: [
      {
        id: 'cat_admin',
        name: '行政',
        questions: {
          single: [
            {
              id: 'admin_s_001',
              type: 'single',
              content: '公司考勤制度中，迟到多少分钟以上记为旷工？',
              options: ['A. 15分钟', 'B. 30分钟', 'C. 60分钟', 'D. 90分钟'],
              answer: 'B',
              explanation: '根据公司考勤制度第5条，迟到超过30分钟按旷工处理。'
            },
            {
              id: 'admin_s_002',
              type: 'single',
              content: '以下哪项不属于行政办公费用？',
              options: ['A. 办公用品', 'B. 差旅费', 'C. 研发设备', 'D. 水电费'],
              answer: 'C',
              explanation: '研发设备属于固定资产投入，不计入行政办公费用。'
            },
            {
              id: 'admin_s_003',
              type: 'single',
              content: '公司文件归档时，以下哪种文件需要永久保存？',
              options: ['A. 日常通知', 'B. 会议纪要', 'C. 公司营业执照', 'D. 请假单'],
              answer: 'C',
              explanation: '公司营业执照、章程等法定文件需要永久保存。'
            },
            {
              id: 'admin_s_004',
              type: 'single',
              content: '行政人员接待来访客人时，首先应该做什么？',
              options: ['A. 直接带入会议室', 'B. 询问来访目的并登记', 'C. 倒茶', 'D. 通知被访人'],
              answer: 'B',
              explanation: '来访客人应先登记并确认来访目的，确保安全规范。'
            },
            {
              id: 'admin_s_005',
              type: 'single',
              content: '公司印章使用必须经过什么程序？',
              options: ['A. 直接使用', 'B. 部门经理口头同意', 'C. 审批登记流程', 'D. 事后补登记'],
              answer: 'C',
              explanation: '印章使用必须经过严格的审批登记流程，确保用印安全。'
            }
          ],
          multi: [
            {
              id: 'admin_m_001',
              type: 'multi',
              content: '以下哪些属于行政档案管理的内容？',
              options: ['A. 文件归档', 'B. 档案借阅', 'C. 档案销毁', 'D. 财务审计', 'E. 档案数字化'],
              answer: ['A', 'B', 'C', 'E'],
              explanation: '行政档案管理包括归档、借阅、销毁和数字化，财务审计不属于行政档案管理范畴。'
            },
            {
              id: 'admin_m_002',
              type: 'multi',
              content: '以下哪些属于行政办公用品的采购原则？',
              options: ['A. 按需采购', 'B. 批量采购', 'C. 比价采购', 'D. 随意采购', 'E. 定点采购'],
              answer: ['A', 'B', 'C', 'E'],
              explanation: '行政办公用品应遵循按需、批量、比价、定点采购原则，不能随意采购。'
            }
          ],
          judge: [
            {
              id: 'admin_j_001',
              type: 'judge',
              content: '行政人员可以随意查阅公司所有员工的档案。',
              options: ['A. 正确', 'B. 错误'],
              answer: 'B',
              explanation: '员工档案查阅需经过授权，行政人员不能随意查阅。'
            },
            {
              id: 'admin_j_002',
              type: 'judge',
              content: '公司会议纪要只需要记录讨论内容，不需要记录决议事项。',
              options: ['A. 正确', 'B. 错误'],
              answer: 'B',
              explanation: '会议纪要应完整记录讨论内容和决议事项，决议事项是重要执行依据。'
            },
            {
              id: 'admin_j_003',
              type: 'judge',
              content: '行政采购中，金额较大的采购项目需要进行招标。',
              options: ['A. 正确', 'B. 错误'],
              answer: 'A',
              explanation: '根据采购管理制度，大额采购必须通过招标程序进行。'
            }
          ]
        }
      },
      {
        id: 'cat_finance',
        name: '财务',
        questions: {
          single: [
            {
              id: 'fin_s_001',
              type: 'single',
              content: '增值税一般纳税人的税率是多少？',
              options: ['A. 3%', 'B. 6%', 'C. 13%', 'D. 25%'],
              answer: 'C',
              explanation: '根据增值税暂行条例，一般纳税人销售货物税率为13%。'
            },
            {
              id: 'fin_s_002',
              type: 'single',
              content: '公司年度财务报表的编制周期是？',
              options: ['A. 每月', 'B. 每季度', 'C. 每半年', 'D. 每年'],
              answer: 'D',
              explanation: '年度财务报表按年度编制，反映企业一个会计年度的财务状况。'
            },
            {
              id: 'fin_s_003',
              type: 'single',
              content: '以下哪项属于企业的流动资产？',
              options: ['A. 固定资产', 'B. 无形资产', 'C. 应收账款', 'D. 长期投资'],
              answer: 'C',
              explanation: '应收账款属于流动资产，可在一年内变现。'
            }
          ],
          multi: [
            {
              id: 'fin_m_001',
              type: 'multi',
              content: '以下哪些属于企业成本费用的构成？',
              options: ['A. 直接材料', 'B. 直接人工', 'C. 制造费用', 'D. 营业外收入', 'E. 管理费用'],
              answer: ['A', 'B', 'C', 'E'],
              explanation: '企业成本费用包括直接材料、直接人工、制造费用和管理费用，营业外收入不属于费用。'
            }
          ],
          judge: [
            {
              id: 'fin_j_001',
              type: 'judge',
              content: '公司可以随意挪用员工社保资金。',
              options: ['A. 正确', 'B. 错误'],
              answer: 'B',
              explanation: '社保资金专款专用，挪用属于违法行为。'
            },
            {
              id: 'fin_j_002',
              type: 'judge',
              content: '企业可以在没有实际交易的情况下开具发票。',
              options: ['A. 正确', 'B. 错误'],
              answer: 'B',
              explanation: '虚开发票属于违法行为，发票必须基于真实交易开具。'
            }
          ]
        }
      }
    ]
  };

  // 加密并写入文件
  const jsonStr = JSON.stringify(questionBank, null, 2);
  const encrypted = cryptoService.encryptData(jsonStr);
  fs.writeFileSync(path.join(DATA_DIR, 'questions.enc'), encrypted, 'utf-8');
  console.log('✓ 题库文件已创建: data/questions.enc');
}

/**
 * 创建示例试卷配置
 */
function createSampleExams() {
  const exams = [
    {
      id: 'exam_001',
      title: '2026年度行政财务综合考核',
      timeLimit: 45,
      status: 'active',
      createdAt: new Date().toISOString(),
      sections: [
        {
          categoryId: 'cat_admin',
          categoryName: '行政',
          single: { count: 3, scorePerQuestion: 8 },
          multi: { count: 1, scorePerQuestion: 15 },
          judge: { count: 2, scorePerQuestion: 10 }
        },
        {
          categoryId: 'cat_finance',
          categoryName: '财务',
          single: { count: 2, scorePerQuestion: 8 },
          multi: { count: 1, scorePerQuestion: 15 },
          judge: { count: 1, scorePerQuestion: 10 }
        }
      ]
    }
  ];

  fs.writeFileSync(path.join(DATA_DIR, 'exams.json'), JSON.stringify(exams, null, 2), 'utf-8');
  console.log('✓ 试卷配置已创建: data/exams.json');
}

/**
 * 创建空考试记录
 */
function createEmptyRecords() {
  fs.writeFileSync(path.join(DATA_DIR, 'records.json'), JSON.stringify([], null, 2), 'utf-8');
  console.log('✓ 考试记录已创建: data/records.json');
}

/**
 * 创建默认管理员
 */
function createDefaultAdmin() {
  const adminsFile = path.join(DATA_DIR, 'admins.json');
  if (fs.existsSync(adminsFile)) {
    console.log('→ 管理员文件已存在，跳过');
    return;
  }

  const crypto = require('crypto');
  function sm3Hash(pwd) {
    return crypto.createHash('sha256').update(pwd).digest('hex');
  }

  const admins = [
    {
      id: 'admin_001',
      username: 'admin',
      passwordHash: sm3Hash('admin123'),
      role: 'super',
      createdAt: new Date().toISOString()
    }
  ];

  fs.writeFileSync(adminsFile, JSON.stringify(admins, null, 2), 'utf-8');
  console.log('✓ 默认管理员已创建: admin / admin123（角色: super）');
}

/**
 * 主函数
 */
function main() {
  console.log('=== 在线考试系统 - 数据初始化 ===\n');
  
  ensureDataDir();
  
  // 初始化加密服务
  cryptoService.init(process.env.SM4_KEY, process.env.SM4_IV);
  console.log('✓ 加密服务已初始化\n');

  createSampleQuestionBank();
  createSampleExams();
  createEmptyRecords();
  createDefaultAdmin();

  console.log('\n=== 初始化完成 ===');
  console.log('管理员账号: admin / admin123');
  console.log('启动服务: npm start');
}

main();
