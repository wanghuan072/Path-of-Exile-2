$ErrorActionPreference = 'Stop'

$taskName = 'Exile AI Data Updates'
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$updater = Join-Path $root 'tools\update-data.mjs'
$powershell = (Get-Command powershell.exe -CommandType Application | Select-Object -First 1).Source

$nodeLiteral = "'" + $node.Replace("'", "''") + "'"
$updaterLiteral = "'" + $updater.Replace("'", "''") + "'"
$command = "& $nodeLiteral $updaterLiteral" + [Environment]::NewLine + 'exit $LASTEXITCODE'
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
$action = New-ScheduledTaskAction -Execute $powershell -WorkingDirectory $root -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand $encoded"
$next = (Get-Date).AddMinutes(15)
$trigger = New-ScheduledTaskTrigger -Once -At $next -RepetitionInterval (New-TimeSpan -Minutes 15)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)

$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($existing -and $existing.Actions.WorkingDirectory -ne $root) {
    throw "The task name is already registered for another workspace."
}
$registration = @{
    TaskName = $taskName
    Action = $action
    Trigger = $trigger
    Principal = $principal
    Settings = $settings
    Description = 'Refreshes validated local Exile AI game datasets without starting the website.'
}
Register-ScheduledTask @registration -Force | Out-Null
$info = Get-ScheduledTaskInfo -TaskName $taskName
[pscustomobject]@{ Task = $taskName; NextRun = $info.NextRunTime; WorkingDirectory = $root }
