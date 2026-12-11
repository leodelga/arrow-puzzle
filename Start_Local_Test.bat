@echo off
cd /d "%~dp0"
echo Open http://localhost:8080/ in your browser.
echo Close this window to stop the local server.
py -3 -m http.server 8080 --bind 127.0.0.1
if errorlevel 1 pause
