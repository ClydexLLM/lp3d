@echo off
rem LP3D launcher: game server (:25566) + public serveo tunnel (wss://lp3d.serveousercontent.com).
rem Safe to re-run. For autostart, keep a copy in shell:startup.
cd /d %~dp0
netstat -ano | findstr ":25566" | findstr "LISTENING" >nul 2>&1
if errorlevel 1 (
  echo [lp3d] starting game server on :25566
  start "lp3d-server" /min cmd /c "node server\server.mjs"
) else (
  echo [lp3d] game server already running on :25566
)
:tunnel
"C:\Program Files\Git\usr\bin\ssh.exe" -i "%~dp0keys\serveo_key" -p 443 -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="%~dp0keys\known_hosts" -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -o ExitOnForwardFailure=yes -R lp3d:80:127.0.0.1:25566 serveo.net
echo [lp3d] tunnel exited; reconnecting in 5s
timeout /t 5 /nobreak >nul
goto tunnel
