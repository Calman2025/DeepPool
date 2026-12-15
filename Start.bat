@echo off
chcp 65001 >nul
setlocal
title Deep Pool - 3800 + 3801
pushd "%~dp0"
set "NODE=node"
if exist "%~dp0node.exe" set "NODE=%~dp0node.exe"
"%NODE%" -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)" >nul 2>&1
if errorlevel 1 (
  echo 请安装 Node.js 18 或更高版本，然后重新运行 Start.bat。
  echo https://nodejs.org/
  pause
  popd
  exit /b 1
)
"%NODE%" server.js --open
if errorlevel 1 pause
popd
endlocal
