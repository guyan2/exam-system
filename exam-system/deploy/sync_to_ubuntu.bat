@echo off
chcp 65001 >nul
title 在线考试系统 - 同步到 Ubuntu 服务器
echo ============================================
echo   在线考试系统 - 同步到 Ubuntu 服务器
echo ============================================
echo.

:: ===== 请修改以下配置 =====
set SERVER_IP=192.168.x.x
set SSH_USER=root
set REMOTE_PATH=/root/exam-system
set SSH_PORT=22
:: ===========================

if "%SERVER_IP%"=="192.168.x.x" (
    echo [错误] 请先修改脚本中的服务器配置信息！
    echo   文件: deploy\sync_to_ubuntu.bat
    echo   修改变量: SERVER_IP, SSH_USER, REMOTE_PATH
    echo.
    pause
    exit /b 1
)

echo [*] 服务器: %SSH_USER%@%SERVER_IP%:%SSH_PORT%
echo [*] 远程路径: %REMOTE_PATH%
echo.

:: 检查 SSH 是否可用
where ssh >nul 2>nul
if %errorlevel% neq 0 (
    echo [错误] 未找到 SSH 命令，请安装 OpenSSH Client
    echo    Windows 10/11: 设置 ^> 应用 ^> 可选功能 ^> 添加 OpenSSH 客户端
    pause
    exit /b 1
)

:: 进入项目目录
cd /d "%~dp0.."
set PROJECT_DIR=%CD%
echo [*] 本地项目目录: %PROJECT_DIR%
echo.

:: 第一步：在服务器上创建目录结构
echo [1/4] 在服务器上创建目录结构...
ssh -p %SSH_PORT% %SSH_USER%@%SERVER_IP% "mkdir -p %REMOTE_PATH%/services %REMOTE_PATH%/routes %REMOTE_PATH%/middleware %REMOTE_PATH%/public/student %REMOTE_PATH%/public/admin %REMOTE_PATH%/public/css %REMOTE_PATH%/tools %REMOTE_PATH%/data %REMOTE_PATH%/deploy"
if %errorlevel% neq 0 (
    echo [错误] SSH 连接失败，请检查服务器地址和认证方式
    pause
    exit /b 1
)
echo [✓] 目录结构创建完成
echo.

:: 第二步：使用 scp 同步核心代码文件
echo [2/4] 同步核心代码文件...

:: 服务层
scp -P %SSH_PORT% services\*.js %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/services/
:: 路由层
scp -P %SSH_PORT% routes\*.js %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/routes/
:: 中间件
scp -P %SSH_PORT% middleware\*.js %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/middleware/
:: 工具
scp -P %SSH_PORT% tools\*.js %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/tools/
scp -P %SSH_PORT% tools\*.txt %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/tools/
:: 根目录文件
scp -P %SSH_PORT% server.js package.json %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/
:: 部署脚本
scp -P %SSH_PORT% deploy\deploy.sh %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/deploy/
echo [✓] 核心代码同步完成
echo.

:: 第三步：同步前端页面
echo [3/4] 同步前端页面...
scp -P %SSH_PORT% public\css\style.css %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/public/css/
scp -P %SSH_PORT% public\student\*.html %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/public/student/
scp -P %SSH_PORT% public\admin\*.html %SSH_USER%@%SERVER_IP%:%REMOTE_PATH%/public/admin/
echo [✓] 前端页面同步完成
echo.

:: 第四步：在服务器上安装依赖并重启
echo [4/4] 在服务器上安装依赖并重启服务...
ssh -p %SSH_PORT% %SSH_USER%@%SERVER_IP% "cd %REMOTE_PATH% && npm install --production 2>&1 && echo '[✓] 依赖安装完成'"
ssh -p %SSH_PORT% %SSH_USER%@%SERVER_IP% "cd %REMOTE_PATH% && if command -v pm2 >/dev/null 2>&1; then pm2 restart exam-system 2>/dev/null || pm2 start server.js --name 'exam-system'; else pkill -f 'node server.js' 2>/dev/null; nohup node server.js > server.log 2>&1 & echo '服务已重启'; fi"
echo [✓] 服务已重启
echo.

echo ============================================
echo   同步完成！
echo ============================================
echo.
echo  考生端: http://%SERVER_IP%:3000/student/login.html
echo  管理端: http://%SERVER_IP%:3000/admin/login.html
echo  默认管理员: admin / admin123
echo.
echo  如果使用密码认证，请在弹出的 SSH 窗口中输入密码。
echo  建议配置 SSH 密钥认证以避免每次输入密码。
echo.

pause
