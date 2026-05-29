/**
 * 管理员 JWT 验证中间件
 * 从 Authorization 头提取 JWT token 并验证
 */

const adminService = require('../services/adminService');

function adminAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: '未提供认证信息'
    });
  }

  // 支持 Bearer token 格式
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : authHeader;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Token 为空'
    });
  }

  try {
    const decoded = adminService.verifyToken(token);
    req.admin = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Token 无效或已过期'
    });
  }
}

/**
 * 超级管理员权限中间件
 * 必须在 adminAuth 之后使用
 */
function superAdminAuth(req, res, next) {
  if (!req.admin || req.admin.role !== 'super') {
    return res.status(403).json({
      success: false,
      message: '需要超级管理员权限'
    });
  }
  next();
}

module.exports = { adminAuth, superAdminAuth };
