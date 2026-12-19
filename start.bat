@echo off
title Android Guvenli Uygulama Kaldirici
cd /d "%~dp0"
echo Android Guvenli Uygulama Kaldirici baslatiliyor...
echo Tarayici aciliyor: http://127.0.0.1:3847
start "" "http://127.0.0.1:3847"
node server.js
pause
