@echo off
rem Company Workbench launcher - starts the local server and opens the Edge app window.
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0launcher\start.ps1"
exit /b %errorlevel%
