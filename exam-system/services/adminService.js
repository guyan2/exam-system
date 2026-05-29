/**
 * 管理员服务模块
 * 负责管理员登录、鉴权、管理
 */

const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const cryptoService = require('./cryptoService');

const ADMINS_FILE = path.join(__dirname, '..', 'data', 'admins.json');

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
    throw new Error(`读取管理员文件失败: ${err.message}`);
  }
}

/**
 * 写入管理员列表
 */
function writeAdmins(admins) {
  fs.writeFileSync(ADMINS_FILE, JSON.stringify(admins, null, 2), 'utf-8');
}

/**
 * 管理员登录
 * @param {string} username - 用户名
 * @param {string} password - 密码
 * @returns {Object} { token, admin: { id, username, role } }
 */
function login(username, password) {
  const admins = readAdmins();
  const admin = admins.find(a => a.username === username);

  if (!admin) {
    throw new Error('用户名或密码错误');
  }

  if (!cryptoService.comparePassword(password, admin.passwordHash)) {
    throw new Error('用户名或密码错误');
  }

  // 生成 JWT token
  const jwtSecret = process.env.JWT_SECRET || 'default-jwt-secret';
  const token = jwt.sign(
    {
      id: admin.id,
      username: admin.username,
      role: admin.role
    },
    jwtSecret,
    { expiresIn: '24h' }
  );

  return {
    token,
    admin: {
      id: admin.id,
      username: admin.username,
      role: admin.role
    }
  };
}

/**
 * 验证 JWT token
 * @param {string} token - JWT token
 * @returns {Object} 解码后的管理员信息
 */
function verifyToken(token) {
  const jwtSecret = process.env.JWT_SECRET || 'default-jwt-secret';
  try {
    return jwt.verify(token, jwtSecret);
  } catch (err) {
    throw new Error('Token 无效或已过期');
  }
}

/**
 * 获取所有管理员列表
 * @returns {Array} 管理员列表（不含密码哈希）
 */
function getAdmins() {
  const admins = readAdmins();
  return admins.map(a => ({
    id: a.id,
    username: a.username,
    role: a.role,
    createdAt: a.createdAt
  }));
}

/**
 * 添加管理员
 * @param {string} username - 用户名
 * @param {string} password - 密码
 * @param {string} role - 角色（super | admin）
 * @param {string} operatorRole - 操作者角色
 * @returns {Object} 新管理员信息
 */
function addAdmin(username, password, role = 'admin', operatorRole) {
  // 只有 super 角色才能添加管理员
  if (operatorRole !== 'super') {
    throw new Error('只有超级管理员才能添加管理员');
  }

  const admins = readAdmins();
  
  if (admins.find(a => a.username === username)) {
    throw new Error(`管理员 "${username}" 已存在`);
  }

  const newAdmin = {
    id: 'admin_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4),
    username,
    passwordHash: cryptoService.sm3Hash(password),
    role: ['super', 'admin'].includes(role) ? role : 'admin',
    createdAt: new Date().toISOString()
  };

  admins.push(newAdmin);
  writeAdmins(admins);

  return {
    id: newAdmin.id,
    username: newAdmin.username,
    role: newAdmin.role,
    createdAt: newAdmin.createdAt
  };
}

/**
 * 删除管理员
 * @param {string} adminId - 管理员 ID
 * @param {string} operatorRole - 操作者角色
 */
function deleteAdmin(adminId, operatorRole) {
  if (operatorRole !== 'super') {
    throw new Error('只有超级管理员才能删除管理员');
  }

  const admins = readAdmins();
  const index = admins.findIndex(a => a.id === adminId);
  
  if (index === -1) {
    throw new Error('管理员不存在');
  }

  // 不能删除自己
  if (admins[index].id === adminId) {
    // 这个检查在路由层做
  }

  admins.splice(index, 1);
  writeAdmins(admins);
}

module.exports = {
  login,
  verifyToken,
  getAdmins,
  addAdmin,
  deleteAdmin
};
