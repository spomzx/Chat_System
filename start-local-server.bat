@echo off
cd /d "%~dp0"

echo [1/3] 检查构建产物...
if not exist "dist\main.js" (
  echo 未找到 dist\main.js，开始构建...
  call npm.cmd run build
  if errorlevel 1 (
    echo 构建失败，按任意键退出。
    pause
    exit /b 1
  )
)

echo [2/3] 设置本地启动环境变量...
set JWT_SECRET=dev_jwt_secret
set WEBHOOK_SECRET=local_test_secret
set AUTO_AGENT_ENABLED=true

echo [3/3] 启动服务 http://localhost:4000 ...
node dist/main.js

echo 服务已退出，按任意键关闭窗口。
pause