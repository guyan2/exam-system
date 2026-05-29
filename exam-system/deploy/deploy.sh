#!/bin/bash
# ============================================
# 在线考试系统 - Ubuntu 部署脚本
# ============================================

set -e

echo "============================================"
echo "  在线考试系统 - Ubuntu 部署脚本"
echo "============================================"
echo ""

# 进入脚本所在目录的上级目录（项目根目录）
cd "$(dirname "$0")/.."
PROJECT_DIR=$(pwd)
echo "[*] 项目目录: $PROJECT_DIR"

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "[*] 正在安装 Node.js..."
    curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi
echo "[✓] Node.js: $(node -v)"

# 检查 npm
if ! command -v npm &> /dev/null; then
    echo "[*] 正在安装 npm..."
    sudo apt-get install -y npm
fi
echo "[✓] npm: $(npm -v)"

# 安装依赖
echo ""
echo "[*] 正在安装依赖..."
npm install
echo "[✓] 依赖安装完成"

# 创建 .env（如不存在）
if [ ! -f ".env" ]; then
    echo "[*] 创建 .env 配置文件..."
    cat > .env << 'EOF'
# SM4 加密密钥（必须为16位字符串）
SM4_KEY=0123456789abcdef
# SM4 初始化向量（必须为16位字符串）
SM4_IV=0123456789abcdef
# JWT 密钥（请修改为随机字符串）
JWT_SECRET=exam-system-jwt-secret-key-2026
# 服务器端口
PORT=3000
EOF
    echo "[✓] .env 文件已创建"
else
    echo "[✓] .env 配置文件已存在"
fi

# 初始化数据
echo ""
echo "[*] 正在初始化数据..."
node tools/initData.js
echo "[✓] 数据初始化完成"

# 使用 PM2 或直接后台启动
if command -v pm2 &> /dev/null; then
    echo ""
    echo "[*] 使用 PM2 启动服务..."
    pm2 start server.js --name "exam-system"
    pm2 save
    echo "[✓] PM2 启动完成"
else
    echo ""
    echo "[*] 使用 nohup 后台启动服务..."
    # 先停止已有进程
    pkill -f "node server.js" 2>/dev/null || true
    nohup node server.js > server.log 2>&1 &
    echo "[✓] 服务已后台启动 (PID: $!)"
    echo "    日志文件: $PROJECT_DIR/server.log"
fi

# 输出访问信息
echo ""
echo "============================================"
echo "  部署完成！"
echo "============================================"
echo ""
echo "  考生端: http://localhost:3000/student/login.html"
echo "  管理端: http://localhost:3000/admin/login.html"
echo "  默认管理员: admin / admin123"
echo ""

# 显示本机 IP
IP=$(hostname -I | awk '{print $1}')
if [ -n "$IP" ]; then
    echo "  局域网访问:"
    echo "  考生端: http://$IP:3000/student/login.html"
    echo "  管理端: http://$IP:3000/admin/login.html"
fi
echo ""

# 如果使用 PM2，显示管理命令
if command -v pm2 &> /dev/null; then
    echo "  PM2 管理命令:"
    echo "  查看状态: pm2 status"
    echo "  查看日志: pm2 logs exam-system"
    echo "  重启服务: pm2 restart exam-system"
    echo "  停止服务: pm2 stop exam-system"
else
    echo "  管理命令:"
    echo "  查看日志: tail -f server.log"
    echo "  停止服务: pkill -f 'node server.js'"
fi
echo ""
