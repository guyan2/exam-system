@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo   在线考试系统 - 安全测试脚本
echo ========================================
echo.

:: 先登录获取 token
echo [步骤 0] 登录获取 Token...
for /f "tokens=*" %%a in ('curl -s -X POST http://localhost:3000/api/admin/login -H "Content-Type: application/json" -d "{\"username\":\"admin\",\"password\":\"admin123\"}"') do set LOGIN_RESP=%%a

:: 提取 token (简单方式 - 用 findstr 找 token 字段)
echo %LOGIN_RESP% > login_resp.txt
:: 用 PowerShell 提取 token
powershell -Command "$json = Get-Content login_resp.txt | ConvertFrom-Json; $token = $json.data.token; Write-Host $token" > token_clean.txt
set /p TOKEN=<token_clean.txt

if "%TOKEN%"=="" (
    echo [失败] 无法获取 Token，请确保服务器已启动
    pause
    exit /b 1
)
echo [成功] 已获取 Token
echo.

:: Test 1: 无 Token
echo ========== Test 1: 无 Token (期望 401) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -d "{\"questions\":[]}"
echo.

:: Test 2: 无效 Token
echo ========== Test 2: 无效 Token (期望 401) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer invalidtoken123" -d "{\"questions\":[]}"
echo.

:: Test 3: 空题目数组 (期望 400)
echo ========== Test 3: 空题目数组 (期望 400) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d "{\"questions\":[]}"
echo.

:: Test 4: 有效导入 (期望 200)
echo ========== Test 4: 有效导入 (期望 200) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d "{\"questions\":[{\"type\":\"single\",\"content\":\"安全测试题-地球是圆的吗？\",\"options\":[\"是\",\"不是\"],\"answer\":\"A\",\"explanation\":\"测试\"}]}"
echo.

:: Test 5: XSS 注入 (期望 200, 内容被转义)
echo ========== Test 5: XSS 注入 (期望 200, 内容被转义) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d "{\"questions\":[{\"type\":\"single\",\"content\":\"<script>alert('xss')</script>\",\"options\":[\"A选项\",\"B选项\"],\"answer\":\"A\",\"explanation\":\"<img src=x onerror=alert(1)>\"}]}"
echo.

:: Test 6: 内容过长 (期望 400)
echo ========== Test 6: 内容过长 (期望 400) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d "{\"questions\":[{\"type\":\"single\",\"content\":\"$(python -c \"print('A'*600)\")\",\"options\":[\"A\",\"B\"],\"answer\":\"A\"}]}"
echo.

:: Test 7: 超过500题 (期望 400)
echo ========== Test 7: 超过500题 (期望 400) ==========
:: 生成 501 道题
python -c "
import json
q = [{'type':'single','content':f'测试题{i}','options':['A','B'],'answer':'A'} for i in range(501)]
print(json.dumps({'questions': q}))
" > too_many.json
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d @too_many.json
echo.

:: Test 8: 无效答案字母 (期望 400)
echo ========== Test 8: 无效答案字母 (期望 400) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d "{\"questions\":[{\"type\":\"single\",\"content\":\"测试题\",\"options\":[\"A\",\"B\"],\"answer\":\"Z\"}]}"
echo.

:: Test 9: 选项超过10个 (期望 400)
echo ========== Test 9: 选项超过10个 (期望 400) ==========
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Content-Type: application/json" -H "Authorization: Bearer %TOKEN%" -d "{\"questions\":[{\"type\":\"single\",\"content\":\"测试题\",\"options\":[\"A\",\"B\",\"C\",\"D\",\"E\",\"F\",\"G\",\"H\",\"I\",\"J\",\"K\"],\"answer\":\"A\"}]}"
echo.

:: Test 10: 文件上传过大 (期望 400 或 413)
echo ========== Test 10: 文件上传过大 (期望 413) ==========
python -c "
import os
# 创建 2MB 的测试文件
data = b'【题型】single\n【内容】测试\n【选项】A|B\n【答案】A\n【解析】测试\n' * 5000
with open('big_file.txt', 'wb') as f:
    f.write(data)
print(f'文件大小: {os.path.getsize(\"big_file.txt\")} bytes')
"
curl -s -w "\nHTTP_CODE: %%{http_code}\n" -X POST http://localhost:3000/api/admin/categories/cat1/questions/import -H "Authorization: Bearer %TOKEN%" -F "file=@big_file.txt"
echo.

echo ========================================
echo   安全测试完成
echo ========================================
pause
