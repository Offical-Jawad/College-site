@echo off
echo =============================================================
echo   Govt. Graduate College of Commerce, Kamoke (GGCC) Portal
echo   MySQL API + Frontend Launcher
echo =============================================================
start "GGCC MySQL API (:4000)" cmd /k "cd ggcc-portal-api && npm start"
start "GGCC Kamoke Frontend (:5173)" cmd /k "cd frontend && npm run dev"
echo.
echo Services started:
echo - Frontend URL:  http://localhost:5173
echo - MySQL API URL: http://localhost:4000
echo.
pause
