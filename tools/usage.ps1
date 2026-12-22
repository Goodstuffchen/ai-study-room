param([int]$Seconds = 60)
# 量書房程式的 CPU 和記憶體。CPU 是占整台電腦的百分比。
$root = Split-Path $PSScriptRoot
$ids = @(Get-CimInstance Win32_Process -Filter "Name='electron.exe'" | Where-Object { $_.ExecutablePath -like "$root*" } | ForEach-Object ProcessId)
if (-not $ids) { 'electron not running'; exit 1 }
function CpuSec { $t=0; foreach($p in Get-Process -Id $ids -ErrorAction SilentlyContinue){ $t+=$p.TotalProcessorTime.TotalSeconds }; $t }
$a = CpuSec; Start-Sleep $Seconds; $b = CpuSec
$n = [Environment]::ProcessorCount
$priv = (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $ids -contains $_.IDProcess } | Measure-Object WorkingSetPrivate -Sum).Sum/1MB
$ws = (Get-Process -Id $ids | Measure-Object WorkingSet64 -Sum).Sum/1MB
$com = (Get-Process -Id $ids | Measure-Object PrivateMemorySize64 -Sum).Sum/1MB
"processes={0} cpu_total={1:N3}% one_core={2:N2}% private_ws={3:N0}MB sum_ws={4:N0}MB commit={5:N0}MB" -f $ids.Count, (($b-$a)/$Seconds/$n*100), (($b-$a)/$Seconds*100), $priv, $ws, $com
