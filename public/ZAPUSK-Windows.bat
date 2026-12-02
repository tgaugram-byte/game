@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Запуск The Last Resident на http://localhost:8000
start "" http://localhost:8000
where py >nul 2>nul && (py -m http.server 8000 & goto :eof)
where python >nul 2>nul && (python -m http.server 8000 & goto :eof)
echo Не найден Python. Установите его с https://www.python.org (галочка "Add to PATH") и запустите этот файл снова.
pause
