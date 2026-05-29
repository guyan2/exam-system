@echo off
chcp 65001 >nul
title 在线考试系统

:: 进入项目目录（脚本在 deploy/ 下，上级目录是项目根目录）
cd /d "%~dp0.."

:: 初始化数据
echo [*] 正在初始化数据...
node tools/initData.js

:: 启动服务
echo.
echo ============================================
echo  在线考试系统
echo ============================================
echo  考生端: http://localhost:3000/student/login.html
echo  管理端: http://localhost:3000/admin/login.html
echo  默认管理员: admin / admin123
echo ============================================
echo.
start "在线考试系统" /MIN cmd /c "node server.js & pause"
echo 服务已启动，请访问上述地址
timeout /t 2 >nul
