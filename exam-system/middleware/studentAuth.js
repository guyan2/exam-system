/**
 * 考生身份验证中间件
 * 
 * 使用 JWT 令牌验证考生身份，防止通过修改 URL 参数或请求体中的 name 字段作弊。
 * 令牌在登录时生成，绑定考生姓名、设备指纹和 IP 地址。
 * 所有后续请求必须携带此令牌。
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'student-jwt-secret-key-2024';

function studentAuth(req, res, next) {
  // 从 Authorization 头或 X-Student-Token 头中获取令牌
  let token = null;
  
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }
  
  if (!token) {
    token = req.headers['x-student-token'];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: '请先登录（缺少考生令牌）'
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // 验证令牌中的必要字段
    if (!decoded.name || !decoded.sessionId) {
      return res.status(401).json({
        success: false,
        message: '无效的考生令牌'
      });
    }

    // 将考生信息注入请求对象
    req.studentName = decoded.name;
    req.studentSessionId = decoded.sessionId;
    req.studentDeviceFingerprint = decoded.deviceFingerprint || '';
    req.studentIp = decoded.ip || '';
    
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: '登录已过期，请重新登录'
      });
    }
    
    return res.status(401).json({
      success: false,
      message: '无效的考生令牌'
    });
  }
}

module.exports = studentAuth;
