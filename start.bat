@echo off
title WhatsApp Chatbot & Bulk Dashboard Launcher
echo =================================================================
echo Iniciando WhatsApp Chatbot & Bulk Dashboard...
echo =================================================================

:: Iniciar el backend en una nueva ventana de comandos
echo Levantando servidor Backend...
start "WhatsApp Chatbot - Backend" cmd /c "pnpm --filter whatsapp-chatbot-backend dev"

:: Iniciar el frontend en otra nueva ventana de comandos
echo Levantando servidor Frontend...
start "WhatsApp Chatbot - Frontend" cmd /c "pnpm --filter frontend dev"

:: Esperar 3 segundos para que carguen los servidores y abrir el navegador
echo Abriendo aplicacion en el navegador...
timeout /t 3 /nobreak > NUL
start http://localhost:5173

echo =================================================================
echo ¡Todo listo! Puedes cerrar esta ventana. Deja las otras abiertas.
echo =================================================================
timeout /t 5 > NUL
