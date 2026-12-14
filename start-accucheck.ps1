# Accucheck server launcher.
# Starts server.py, writes its output to data\server.log, and starts it
# again automatically if it ever stops (crash, error). Close this window
# to stop the server for good.
#
# Started at Windows sign-in by the "Accucheck server" shortcut in the
# Startup folder (Win+R, shell:startup). Delete that shortcut to stop that.

Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONUNBUFFERED = '1'
$Host.UI.RawUI.WindowTitle = 'Accucheck server (close this window to stop it)'

$python = 'C:\Users\tamio\anaconda3\python.exe'
if (-not (Test-Path -LiteralPath $python)) { $python = 'python' }
$port = 8001
$log = Join-Path $PSScriptRoot 'data\server.log'

function Write-Log($message) {
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message
    Write-Host $line
    $line | Out-File -FilePath $log -Append
}

while ($true) {
    # Never start a second copy: if the port is already taken, wait.
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        Write-Host "Port $port is already in use (another copy running?). Checking again in 60 s..."
        Start-Sleep -Seconds 60
        continue
    }

    Write-Log 'Starting the Accucheck server'
    & $python server.py 2>&1 | ForEach-Object { $_.ToString() } | Tee-Object -FilePath $log -Append
    Write-Log ("The server stopped (exit code {0}); starting it again in 5 s" -f $LASTEXITCODE)
    Start-Sleep -Seconds 5
}
