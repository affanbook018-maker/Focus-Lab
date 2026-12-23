@echo off
rem Compiles Focus Lab (needs g++ from MinGW / MSYS2)
cd /d "%~dp0"
g++ -std=c++17 -Wall -o focuslab.exe main.cpp files.cpp questionnaire.cpp games.cpp
if errorlevel 1 (echo Build FAILED) else (echo Build OK - run focuslab.exe from this folder)
pause
