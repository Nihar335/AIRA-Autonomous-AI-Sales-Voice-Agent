@echo off
title Aira launcher
cd /d "%~dp0aria-voice-agent"

set "URL=http://localhost:8000"

rem If the server is already running, just open the site.
curl -s -o nul "%URL%/api/health" && goto open

if not exist ".venv\Scripts\python.exe" (
    echo Could not find .venv\Scripts\python.exe in aria-voice-agent.
    pause
    exit /b 1
)

echo Starting Aira server on %URL% ...
start "Aira server (close this window to stop)" cmd /k ".venv\Scripts\python -m uvicorn main:app --port 8000"

echo Waiting for the server to come up...
set /a tries=0
:wait
ping -n 2 127.0.0.1 >nul
curl -s -o nul "%URL%/api/health" && goto open
set /a tries+=1
if %tries% lss 60 goto wait
echo Server did not respond after 60 seconds. Check the "Aira server" window for errors.
pause
exit /b 1

:open
start "" "%URL%"
exit /b 0
