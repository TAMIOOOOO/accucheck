@echo off
rem Starts the Accucheck server (restarts it automatically if it stops).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-accucheck.ps1"
