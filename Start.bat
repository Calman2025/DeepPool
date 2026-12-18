@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Deep Pool 1.8.0
set "MODE="
if /I "%~1"=="--bamboo" set "MODE=--bamboo"
echo Deep Pool 1.8.0
pushd "%~dp0" || goto folder_error
if not exist "server.js" goto incomplete
if not exist "package.json" goto incomplete
if not exist "public\index.html" goto incomplete
if not exist "vendor\ws\wrapper.mjs" goto incomplete
set "RUNTIME=node.exe"
if exist ".\node.exe" set "RUNTIME=.\node.exe"
"%RUNTIME%" -e "console.log('Node.js ' + process.version); process.exit(Number(parseInt(process.versions.node, 10) < 18))"
if errorlevel 1 goto node_error
echo 正在启动深池，请保持本窗口开启。
"%RUNTIME%" server.js --open %MODE%
set "RESULT=%ERRORLEVEL%"
echo.
echo 游戏服务已退出，退出码 %RESULT%。如果启动失败，请查看上面的提示。
popd
pause
exit /b %RESULT%

:incomplete
echo 缺少游戏文件。请先把整个 ZIP 解压到新文件夹，再从文件夹中运行 Start.bat。
goto failed

:node_error
echo 无法运行 Node.js 18 或以上版本。请确认已完整解压，且 node.exe 和 Start.bat 在同一目录。
echo 如果使用的是 Git 源码，请安装 Node.js 18 或以上版本。
goto failed

:failed
popd
pause
exit /b 1

:folder_error
echo 无法进入游戏目录，请把整个 ZIP 解压到可以写入的文件夹后重试。
pause
exit /b 1
