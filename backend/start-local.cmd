@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo Run uv sync --locked in backend to install the API dependencies.
    exit /b 1
)
set "SOUNDARYA_PRODUCTION=false"
set "SOUNDARYA_DEMO_CATALOG=false"
set "SOUNDARYA_MONGO_URI=mongodb://127.0.0.1:27017"
set "SOUNDARYA_MONGO_DATABASE=soundarya_local_demo"
set "SOUNDARYA_SITE_ORIGIN=http://localhost:3000"
set "SOUNDARYA_SECURE_COOKIES=false"
set "SOUNDARYA_LOCAL_PORT=%~1"
if not defined SOUNDARYA_LOCAL_PORT set "SOUNDARYA_LOCAL_PORT=8000"
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port "%SOUNDARYA_LOCAL_PORT%"
exit /b %errorlevel%
