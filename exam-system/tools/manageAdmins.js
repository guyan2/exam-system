/**
 * 管理员管理命令行工具
 * 
 * 用法：
 *   node tools/manageAdmins.js add <username> <password> [role]
 *   node tools/manageAdmins.js list
 *   node tools/manageAdmins.js delete <username>
 *   node tools/manageAdmins.js reset-password <username> <newPassword>
 * 
 * role 可选值：super（超级管理员）, admin（普通管理员），默认 admin
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ADMINS_FILE = path.join(__dirname, '..', 'data', 'admins.json');

/**
 * SM3 哈希（使用 SHA256 模拟）
 */
function sm3Hash(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

/**
 * 读取管理员列表
 */
function readAdmins() {
  try {
    if (!fs.existsSync(ADMINS_FILE)) {
      return [];
    }
    const data = fs.readFileSync(ADMINS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error('读取管理员文件失败:', err.message);
    return [];
  }
}

/**
 * 写入管理员列表
 */
function writeAdmins(admins) {
  const dir = path.dirname(ADMINS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(ADMINS_FILE, JSON.stringify(admins, null, 2), 'utf-8');
}

/**
 * 生成唯一 ID
 */
function generateId() {
  return 'admin_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
}

/**
 * 添加管理员
 */
function addAdmin(username, password, role = 'admin') {
  const admins = readAdmins();
  
  // 检查用户名是否已存在
  if (admins.find(a => a.username === username)) {
    console.error(`错误：管理员 "${username}" 已存在`);
    process.exit(1);
  }

  const newAdmin = {
    id: generateId(),
    username,
    passwordHash: sm3Hash(password),
    role: ['super', 'admin'].includes(role) ? role : 'admin',
    createdAt: new Date().toISOString()
  };

  admins.push(newAdmin);
  writeAdmins(admins);
  console.log(`✓ 管理员 "${username}" 添加成功（角色: ${newAdmin.role}）`);
}

/**
 * 列出所有管理员
 */
function listAdmins() {
  const admins = readAdmins();
  if (admins.length === 0) {
    console.log('暂无管理员');
    return;
  }
  console.log('管理员列表:');
  console.log('─'.repeat(60));
  console.log('  ID\t\t用户名\t\t角色\t\t创建时间');
  console.log('─'.repeat(60));
  admins.forEach(a => {
    console.log(`  ${a.id}\t${a.username}\t\t${a.role}\t\t${a.createdAt}`);
  });
  console.log('─'.repeat(60));
  console.log(`共 ${admins.length} 个管理员`);
}

/**
 * 删除管理员
 */
function deleteAdmin(username) {
  const admins = readAdmins();
  const index = admins.findIndex(a => a.username === username);
  if (index === -1) {
    console.error(`错误：管理员 "${username}" 不存在`);
    process.exit(1);
  }
  admins.splice(index, 1);
  writeAdmins(admins);
  console.log(`✓ 管理员 "${username}" 已删除`);
}

/**
 * 重置密码
 */
function resetPassword(username, newPassword) {
  const admins = readAdmins();
  const admin = admins.find(a => a.username === username);
  if (!admin) {
    console.error(`错误：管理员 "${username}" 不存在`);
    process.exit(1);
  }
  admin.passwordHash = sm3Hash(newPassword);
  writeAdmins(admins);
  console.log(`✓ 管理员 "${username}" 密码已重置`);
}

// 主入口
function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command) {
    console.log('用法:');
    console.log('  node tools/manageAdmins.js add <username> <password> [role]');
    console.log('  node tools/manageAdmins.js list');
    console.log('  node tools/manageAdmins.js delete <username>');
    console.log('  node tools/manageAdmins.js reset-password <username> <newPassword>');
    console.log('');
    console.log('role: super（超级管理员）, admin（普通管理员），默认 admin');
    process.exit(0);
  }

  switch (command) {
    case 'add':
      if (!args[1] || !args[2]) {
        console.error('错误：请提供用户名和密码');
        process.exit(1);
      }
      addAdmin(args[1], args[2], args[3]);
      break;
    case 'list':
      listAdmins();
      break;
    case 'delete':
      if (!args[1]) {
        console.error('错误：请提供要删除的用户名');
        process.exit(1);
      }
      deleteAdmin(args[1]);
      break;
    case 'reset-password':
      if (!args[1] || !args[2]) {
        console.error('错误：请提供用户名和新密码');
        process.exit(1);
      }
      resetPassword(args[1], args[2]);
      break;
    default:
      console.error(`错误：未知命令 "${command}"`);
      process.exit(1);
  }
}

main();
