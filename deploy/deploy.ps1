# Builds FFIL on this computer, sends it to your server over SSH and runs server.sh there.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path $here -Parent
$targetFile = Join-Path $here 'target.txt'

function Step($t) { Write-Host "`n==> $t" -ForegroundColor Green }
function Check($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed." } }

try {
    foreach ($c in 'node', 'npm', 'ssh', 'scp') { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { throw "'$c' is not installed on this computer." } }

    # Windows' own tar: the one that comes with Git misreads paths such as C:\...
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (-not (Test-Path $tar)) { throw 'tar.exe was not found. Windows 10 (1803) or newer is needed.' }

    # Server address and admin email are asked once and remembered in target.txt (not committed to git).
    if (Test-Path $targetFile) {
        $saved = @(Get-Content $targetFile)
        $target = $saved[0]; $admin = $saved[1]
    } else {
        $target = (Read-Host 'Server login, for example root@1.2.3.4').Trim()
        $admin = (Read-Host 'Your email for the first admin account').Trim()
        if ($target -notmatch '^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+(:\d+)?$') { throw 'The server login should look like root@1.2.3.4 (add :2222 for another SSH port).' }
        if ($admin -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$') { throw 'That does not look like an email address.' }
        Set-Content -Path $targetFile -Value $target, $admin -Encoding Ascii
    }
    if ($target -notmatch '^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+(:\d+)?$' -or $admin -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$') { throw "target.txt is not valid. Delete $targetFile and try again." }
    $login, $sshPort = $target -split ':'
    if (-not $sshPort) { $sshPort = '22' }

    foreach ($p in 'backend', 'frontend') {
        if (-not (Test-Path "$root\$p\node_modules")) { Step "Installing $p packages"; Push-Location "$root\$p"; try { npm ci; Check 'npm ci' } finally { Pop-Location } }
    }
    Step 'Checking the backend'
    Push-Location "$root\backend"; try { npm run typecheck; Check 'The backend type check'; npm test; Check 'The backend tests' } finally { Pop-Location }
    Step 'Building the website'
    Push-Location "$root\frontend"; try { npm run build; Check 'The website build' } finally { Pop-Location }

    Step 'Packing'
    $work = Join-Path $env:TEMP ('ffil-deploy-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory "$work\pkg\backend" -Force | Out-Null
    Copy-Item "$root\backend\src" "$work\pkg\backend\src" -Recurse
    Copy-Item "$root\backend\package.json", "$root\backend\package-lock.json" "$work\pkg\backend"
    Copy-Item "$root\frontend\dist" "$work\pkg\web" -Recurse
    # Windows line endings would break the script on Linux.
    $sh = [IO.File]::ReadAllText("$here\server.sh") -replace "`r`n", "`n"
    [IO.File]::WriteAllText("$work\server.sh", $sh, (New-Object Text.UTF8Encoding $false))
    & $tar -czf "$work\package.tar.gz" -C "$work\pkg" backend web; Check 'Packing'

    Step "Sending to $login"
    $remote = '/tmp/ffil-' + [guid]::NewGuid().ToString('N')
    ssh -p $sshPort $login "umask 077 && mkdir $remote"; Check 'Connecting to the server'
    scp -q -P $sshPort "$work\package.tar.gz" "$work\server.sh" "${login}:$remote/"; Check 'Sending the files'

    Step 'Installing on the server'
    $run = "if [ `$(id -u) = 0 ]; then S=; else S=sudo; fi; `$S bash $remote/server.sh $remote/package.tar.gz $admin; code=`$?; rm -rf $remote; exit `$code"
    ssh -t -p $sshPort $login $run; Check 'The installation'

    Write-Host "`nDone: https://ffil.teamerror.net" -ForegroundColor Green
    Write-Host 'If it does not open yet, add the DNS record in Cloudflare (see deploy\README.md).'
    $exit = 0
} catch {
    Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Nothing else on the server was changed.' -ForegroundColor Yellow
    $exit = 1
} finally {
    if ($work -and (Test-Path $work)) { Remove-Item $work -Recurse -Force -Confirm:$false }
}
exit $exit
