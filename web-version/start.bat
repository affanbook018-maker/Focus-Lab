@echo off
cd /d "%~dp0"
if not exist "%~dp0focuslab.exe" (
  echo Building focuslab.exe ...
  g++ -std=c++17 -O2 server.cpp sqlite3.dll -o focuslab.exe -lws2_32 -lbcrypt -static -pthread
)
if not exist "%~dp0focuslab.exe" (
  echo Could not build focuslab.exe. Install g++ ^(MinGW^) or copy a built focuslab.exe here.
  pause
  exit /b 1
)
echo Focus Lab is starting at http://127.0.0.1:8787  ^(close this window to stop it^)
REM the program opens the browser by itself
"%~dp0focuslab.exe"
echo.
echo Focus Lab stopped. If this was unexpected, port 8787 may already be in use.
pause
