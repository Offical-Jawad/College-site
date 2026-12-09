
@echo off
title ScholarOS - Full Project

echo ============================
echo Starting Backend First...
echo ============================

start "Backend Server" /D "%~dp0backend" cmd /k "npm run dev"

timeout /t 5 /nobreak >nul

echo ============================
echo Starting Frontend...
echo ============================

start "Frontend Server" /D "%~dp0frontend" cmd /k "npm run dev"

echo.
echo Both servers have been launched!
pause
