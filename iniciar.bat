@echo off
setlocal EnableExtensions DisableDelayedExpansion
title CLONDRIVE
pushd "%~dp0"
if errorlevel 1 exit /b 1

echo Iniciando CLONDRIVE...
if not exist "compose.yaml" (
  echo Extrae la carpeta completa del proyecto antes de ejecutar este archivo.
  goto error
)
where docker >nul 2>&1
if errorlevel 1 (
  echo Instala Docker Desktop antes de iniciar la aplicacion.
  goto error
)
docker compose version >nul 2>&1
if errorlevel 1 (
  echo Se necesita Docker Compose v2. Actualiza Docker Desktop.
  goto error
)

docker info >nul 2>&1
if not errorlevel 1 goto preparado
echo Abriendo Docker Desktop...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else if exist "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe" (
  start "" "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe"
) else (
  docker desktop start --detach >nul 2>&1
  if errorlevel 1 (
    echo No se pudo abrir Docker Desktop. Abrelo y vuelve a ejecutar iniciar.bat.
    goto error
  )
)
set /a CLONDRIVE_INTENTOS=0
:esperar
docker info >nul 2>&1
if not errorlevel 1 goto preparado
set /a CLONDRIVE_INTENTOS+=1 >nul
if %CLONDRIVE_INTENTOS% GEQ 90 (
  echo Docker no estuvo disponible a tiempo. Revisa Docker Desktop.
  goto error
)
timeout /t 2 /nobreak >nul
goto esperar

:preparado
set "CLONDRIVE_UID=1000"
set "CLONDRIVE_GID=1000"
echo Preparando el entorno local...
docker run --rm --user "%CLONDRIVE_UID%:%CLONDRIVE_GID%" -v "%CD%:/workspace" -w /workspace node:24.24.0-bookworm-slim node scripts/preparar-entorno.cjs
if errorlevel 1 goto error
docker compose config --quiet
if errorlevel 1 goto error

echo Construyendo las imagenes. La primera ejecucion puede tardar varios minutos...
docker compose build api frontend
if errorlevel 1 goto error
echo Levantando los cinco servicios...
docker compose up -d --wait --wait-timeout 240
if errorlevel 1 (
  docker compose ps
  docker compose logs --tail 40 api worker frontend
  goto error
)

echo.
echo CLONDRIVE esta listo en http://localhost:8080
start "" "http://localhost:8080"
popd
pause
exit /b 0

:error
echo.
echo El arranque se detuvo. Revisa el mensaje anterior y vuelve a intentarlo.
popd
pause
exit /b 1