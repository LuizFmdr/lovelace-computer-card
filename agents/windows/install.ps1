#Requires -RunAsAdministrator
# Installs LibreHardwareMonitor as an elevated logon task and lets only Home Assistant reach its web server.
# Safe to run again: it converges to the same state and sets the new password.
param(
    [Parameter(Mandatory)][ipaddress]$HomeAssistantIp,
    # The web server can also set fan speeds, so it always gets a login.
    [Parameter(Mandatory)][string]$PasswordFile,
    [string]$UserName = 'homeassistant',
    [int]$Port = 8085
)
$ErrorActionPreference = 'Stop'
$name = 'LibreHardwareMonitor'

$password = (Get-Content -Raw -LiteralPath $PasswordFile).Trim()
if ($password.Length -lt 16) { throw "The password in $PasswordFile must have at least 16 characters." }

# Program Files, because a program that starts elevated must not sit in a folder that normal programs can write to.
$packages = Join-Path $env:ProgramFiles 'WinGet\Packages'
function Find-Exe { Get-ChildItem "$packages\$name.*\$name.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 }
if (-not (Find-Exe)) {
    # Also installs PawnIO, the signed driver that reads the CPU temperature.
    winget install --id "$name.$name" --exact --scope machine --silent --accept-source-agreements --accept-package-agreements --disable-interactivity
}
$exe = Find-Exe
if (-not $exe) { throw "winget did not install $name in $packages." }

# shortcut: 0.9.6 hashes the saved password again on every start, so the login only works from a file with the plain
# password. The task restores this seed before each start, which also resets changes made in the program's menus.
# When a release fixes that, save the settings once and drop the copy action.
$config = Join-Path $exe.DirectoryName "$name.config"
$seed = Join-Path $exe.DirectoryName "$name.seed.config"
$settings = [ordered]@{
    runWebServerMenuItem   = 'true'
    listenerIp             = '+'
    listenerPort           = "$Port"
    authenticationEnabled  = 'true'
    authenticationUserName = $UserName
    authenticationPassword = $password
    startMinMenuItem       = 'true'
    minTrayMenuItem        = 'true'
    minCloseMenuItem       = 'true'
    # Network adapters and the mainboard chip add over 100 sensors that the card does not use.
    nicMenuItem            = 'false'
    mainboardMenuItem      = 'false'
}
$xml = [xml]'<configuration><appSettings /></configuration>'
foreach ($key in $settings.Keys) {
    $node = $xml.CreateElement('add')
    $node.SetAttribute('key', $key)
    $node.SetAttribute('value', $settings[$key])
    $xml.SelectSingleNode('/configuration/appSettings').AppendChild($node) | Out-Null
}
$xml.Save($seed)

$rule = "$name (Home Assistant)"
Remove-NetFirewallRule -DisplayName $rule -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName $rule -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -RemoteAddress "$HomeAssistantIp" | Out-Null

$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
Register-ScheduledTask -TaskName $name -Force `
    -Action @(
        (New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\cmd.exe" -Argument "/c copy /y `"$seed`" `"$config`""),
        (New-ScheduledTaskAction -Execute $exe.FullName -WorkingDirectory $exe.DirectoryName)
    ) `
    -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) `
    -Principal (New-ScheduledTaskPrincipal -UserId $user -RunLevel Highest -LogonType Interactive) `
    -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit 0 -Priority 4) | Out-Null
Get-Process $name -ErrorAction SilentlyContinue | Stop-Process -Force
while ((Get-ScheduledTask -TaskName $name).State -eq 'Running') { Start-Sleep -Milliseconds 200 }
Start-ScheduledTask -TaskName $name

$auth = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("${UserName}:$password"))
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    try {
        Invoke-RestMethod "http://localhost:$Port/data.json" -Headers @{ Authorization = $auth } -TimeoutSec 3 | Out-Null
        "Ready on port $Port."
        exit 0
    } catch { $last = $_ }
}
throw "The web server did not answer on port ${Port}: $last"
