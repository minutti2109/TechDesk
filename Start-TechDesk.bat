@echo off
chcp 65001 >nul
title TechDesk - Launcher
echo ================================================================
echo   Iniciando TechDesk (Backend API + Frontend React)
echo ================================================================
echo.

start "TechDesk Backend (4000)" cmd /k "cd /d M:\TechDesk\backend && npm start"
timeout /t 2 /nobreak >nul
start "TechDesk Frontend (5173)" cmd /k "cd /d M:\TechDesk\frontend && npm run dev"
timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"

echo Listo. Abriendo http://localhost:5173 en tu navegador...
echo.
pause
