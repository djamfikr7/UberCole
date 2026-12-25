@echo off
REM Mirror the project to the T: backup drive (incremental).
REM Excludes dependencies, build caches and .git (history lives on GitHub).
REM Usage: scripts\copy-to-t.cmd
if not exist T:\ (
  echo T: NOT AVAILABLE - reconnect the drive
  exit /b 1
)
robocopy "%~dp0.." "T:\UberCole" /E /MT:16 /R:1 /W:2 /XD node_modules .next dist .expo coverage .turbo .git .metro-cache .metro-file-map test-results playwright-report .cache /XF *.log /NFL /NDL /NJH /NP /LOG:%TEMP%\robocopy-t.log
set CODE=%ERRORLEVEL%
if %CODE% LEQ 7 (
  echo COPY OK ^(robocopy %CODE%^)
) else (
  echo COPY FAILED ^(robocopy %CODE%^)
)
exit /b %CODE%
