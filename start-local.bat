@echo off
set "ROOT=%~dp0"
start "BloodLink Backend" cmd /k "cd /d ""%ROOT%backend"" && npm run dev"
start "BloodLink Frontend" cmd /k "cd /d ""%ROOT%frontend"" && npm run dev"
