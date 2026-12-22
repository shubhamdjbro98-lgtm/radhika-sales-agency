@echo off
cd /d "%~dp0"
echo ==========================================
echo   Radhika Sales Agency Website
echo ==========================================
echo.
echo Starting server...
echo.
echo Website:      http://localhost:3000
echo Admin Login:  http://localhost:3000/admin/login
echo.
echo Keep this window OPEN while using the website.
echo Press Ctrl+C to stop the server.
echo ------------------------------------------
echo.
node server.js
echo.
echo ------------------------------------------
echo Server stopped or there was an error.
echo If you see an error above, copy it and send it for help.
echo.
pause
