@echo off
echo =============================================================
echo   Govt. Graduate College of Commerce, Kamoke (GGCC) Portal
echo =============================================================
start "GGCC Kamoke Backend (:5478)" cmd /k "cd backend && npm start"
start "GGCC Kamoke Frontend (:5173)" cmd /k "cd frontend && npm run dev"
echo.
echo College Portal services started:
echo - Frontend URL: http://localhost:5173
echo - Backend API:  http://localhost:5478
echo.
pause
