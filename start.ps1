# SafeSphere launcher — finds a free port, starts the site server
# in a minimized terminal, then opens it in the default browser.
$ErrorActionPreference = 'SilentlyContinue'
Set-Location $PSScriptRoot

$port = 8000
while ($port -lt 8020) {
    $listener = $null
    try {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
        $listener.Start(); $listener.Stop(); break
    } catch { $port++ }
}

$py = Get-Command python -ErrorAction SilentlyContinue
if ($py) { $exe = $py.Source; $argList = @('-m', 'http.server', "$port", '--bind', '127.0.0.1') }
elseif (Get-Command py -ErrorAction SilentlyContinue) { $exe = 'py'; $argList = @('-3', '-m', 'http.server', "$port", '--bind', '127.0.0.1') }
else {
    Write-Host 'Python was not found. Install Python 3 from https://www.python.org and try again.' -ForegroundColor Red
    Read-Host 'Press Enter to close'
    exit 1
}

Write-Host "Starting SafeSphere on http://localhost:$port ..." -ForegroundColor Green
Start-Process -FilePath $exe -ArgumentList $argList -WindowStyle Minimized -WorkingDirectory $PSScriptRoot
Start-Sleep -Seconds 1.4
Start-Process "http://localhost:$port"
Write-Host 'Opened in your default browser. The server runs in the minimized terminal window — close that window to stop it.'
