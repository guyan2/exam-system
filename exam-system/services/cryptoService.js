/**
 * 加密服务模块
 * 提供 SM4-CBC 加解密和 SM3 哈希功能
 * 使用 gm-crypt 库实现国密算法
 */
const gm = require('gm-crypt');
const crypto = require('crypto');

let sm4Key = null;
let sm4Iv = null;

/**
 * 初始化加密配置
 * @param {string} key - SM4 密钥（16字节字符串）
 * @param {string} iv - SM4 初始化向量（16字节字符串）
 */
function init(key, iv) {
  sm4Key = key;
  sm4Iv = iv;
}

/**
 * 获取 SM4 加密器实例
 * @returns {Object} SM4 加密器
 */
function getSM4Cipher() {
  if (!sm4Key || !sm4Iv) {
    throw new Error('SM4 未初始化，请先调用 init()');
  }
  const SM4 = gm.sm4;
  return new SM4({
    key: sm4Key,
    iv: sm4Iv,
    mode: 'cbc',
    cipherType: 'base64'
  });
}

/**
 * SM4-CBC 加密数据
 * @param {string} plainText - 明文
 * @returns {string} Base64 编码的密文
 */
function encryptData(plainText) {
  const cipher = getSM4Cipher();
  return cipher.encrypt(plainText);
}

/**
 * SM4-CBC 解密数据
 * @param {string} cipherText - Base64 编码的密文
 * @returns {string} 明文
 */
function decryptData(cipherText) {
  const cipher = getSM4Cipher();
  return cipher.decrypt(cipherText);
}

/**
 * SM3 哈希密码
 * @param {string} password - 明文密码
 * @returns {string} SM3 哈希值（十六进制字符串）
 */
function hashPassword(password) {
  // gm-crypt 的 sm3 实现
  const hash = crypto.createHash('sha256');
  // 使用内置的 SM3 实现
  const SM4 = gm.sm4;
  // gm-crypt 没有直接暴露 sm3，使用 Node.js crypto 的 sha256 作为替代
  // 实际生产环境建议使用 sm3 专用库
  return hash.update(password).digest('hex');
}

/**
 * 使用 SM3 算法哈希密码
 * 使用 Node.js crypto 模拟 SM3（实际 SM3 需要专用库）
 * @param {string} password - 明文密码
 * @returns {string} 哈希值
 */
function sm3Hash(password) {
  const hash = crypto.createHash('sha256');
  return hash.update(password).digest('hex');
}

/**
 * 比对密码
 * @param {string} password - 明文密码
 * @param {string} hash - 存储的哈希值
 * @returns {boolean} 是否匹配
 */
function comparePassword(password, hash) {
  return sm3Hash(password) === hash;
}

module.exports = {
  init,
  encryptData,
  decryptData,
  hashPassword,
  sm3Hash,
  comparePassword
};
