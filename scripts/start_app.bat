@echo off
cd /d "%~dp0\.."

if not exist "frontend\dist\index.html" (
    echo Building Meridian frontend...
    pushd frontend
    call npm run build
    popd
)

echo Starting Meridian Job Discovery at http://127.0.0.1:8765 ...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:8765"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8765
