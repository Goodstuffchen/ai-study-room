param([string]$Out)
# 用真的滑鼠檢查窄條：點擊不搶焦點、選單會關、可以拖曳、全螢幕時隱藏。等閒置 15 秒才開始，結束後放回游標。
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public class W {
  public struct R { public int L,T,Rt,B; } public struct LI { public uint s; public uint t; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f,int x,int y,uint d,IntPtr e);
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LI i);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c,string t);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
  public delegate bool CB(IntPtr h, IntPtr l); [DllImport("user32.dll")] public static extern bool EnumWindows(CB c, IntPtr l);
  public static IntPtr Strip(uint pid){ IntPtr f=IntPtr.Zero; EnumWindows((h,l)=>{ uint p; GetWindowThreadProcessId(h,out p); R r; GetWindowRect(h,out r); if(p==pid && (IsWindowVisible(h)) && r.Rt-r.L>50 && r.B-r.T>=55 && r.B-r.T<=65) f=h; return true; }, IntPtr.Zero); return f; }
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h,StringBuilder b,int n);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h,int i);
  public static string Info(IntPtr h){ var b=new StringBuilder(200); GetClassName(h,b,200); uint p; GetWindowThreadProcessId(h,out p); R r; GetWindowRect(h,out r); return b+" pid="+p+" rect="+r.L+","+r.T+","+r.Rt+","+r.B+" ex="+GetWindowLong(h,-20).ToString("X"); }
  public static string All(uint pid){ var s=""; EnumWindows((h,l)=>{ uint p; GetWindowThreadProcessId(h,out p); if(p==pid && IsWindowVisible(h)) s+="\n   "+h+" "+Info(h); return true; }, IntPtr.Zero); return s; }
  public static uint Idle(){ LI i=new LI(); i.s=8; GetLastInputInfo(ref i); return (uint)Environment.TickCount-i.t; }
}
'@
[void][W]::SetProcessDPIAware()
$appPid = [uint32](Get-Content "$Out\pid.txt")
for ($i=0; $i -lt 90 -and [W]::Idle() -lt 15000; $i++) { Start-Sleep 1 }
if ([W]::Idle() -lt 15000) { "SKIP: 使用者正在用電腦"; exit }
$old = [System.Windows.Forms.Cursor]::Position; $prev = [W]::GetForegroundWindow()
function Pump($ms) { $e=(Get-Date).AddMilliseconds($ms); while((Get-Date) -lt $e){ [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 } }
function Click($x,$y,$right) { [void][W]::SetCursorPos($x,$y); Pump 150; if($right){[W]::mouse_event(8,0,0,0,[IntPtr]::Zero);Pump 60;[W]::mouse_event(16,0,0,0,[IntPtr]::Zero)}else{[W]::mouse_event(2,0,0,0,[IntPtr]::Zero);Pump 60;[W]::mouse_event(4,0,0,0,[IntPtr]::Zero)}; Pump 700 }
$f = New-Object System.Windows.Forms.Form -Property @{ Text='AI 書房測試，請稍候幾秒'; Width=500; Height=260; StartPosition='CenterScreen'; TopMost=$true }
$f.Show(); $f.Activate(); [void][W]::SetForegroundWindow($f.Handle); Pump 800
$s = [W]::Strip($appPid); $r = New-Object W+R; [void][W]::GetWindowRect($s,[ref]$r)
"strip rect $($r.L),$($r.T),$($r.Rt),$($r.B); form is foreground: $([W]::GetForegroundWindow() -eq $f.Handle)"
$mx=[int]($r.L+60); $my=[int](($r.T+$r.B)/2)
foreach($n in 1..14){ Pump 1000; if([W]::GetForegroundWindow() -ne $f.Handle){ "focus left the form WITHOUT any click at second $n"; $f.Activate(); [void][W]::SetForegroundWindow($f.Handle) } }
"before:$([W]::All($appPid))"; Click $mx $my $false; "fg after click: $([W]::Info([W]::GetForegroundWindow()))"; "click urgent -> form keeps focus: $([W]::GetForegroundWindow() -eq $f.Handle)"
Click $mx $my $true; "after right click:$([W]::All($appPid))"; "fg: $([W]::Info([W]::GetForegroundWindow()))"; $m=[W]::FindWindow('#32768',[NullString]::Value); "right click -> menu open: $($m -ne [IntPtr]::Zero -and [W]::IsWindowVisible($m))"
Click ($f.Left+250) ($f.Top+150) $false; "after outside:$([W]::All($appPid))"; $m=[W]::FindWindow('#32768',[NullString]::Value); "click outside -> menu closed: $(-not ($m -ne [IntPtr]::Zero -and [W]::IsWindowVisible($m)))"
[void][W]::SetCursorPos($mx,$my); Pump 100; [W]::mouse_event(2,0,0,0,[IntPtr]::Zero); for($k=1;$k -le 10;$k++){ [void][W]::SetCursorPos($mx-30*$k,$my-20*$k); Pump 25 }; [W]::mouse_event(4,0,0,0,[IntPtr]::Zero); Pump 500
$q = New-Object W+R; [void][W]::GetWindowRect($s,[ref]$q); "drag moved by $($q.L-$r.L),$($q.T-$r.T) size $($q.Rt-$q.L)x$($q.B-$q.T); form focus: $([W]::GetForegroundWindow() -eq $f.Handle)"
$f.FormBorderStyle='None'; $f.Bounds=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $f.Activate(); Pump 2500; "fullscreen -> strip hidden: $(-not [W]::IsWindowVisible($s))"
$f.Close(); Pump 2500; "after -> strip visible: $([W]::IsWindowVisible($s))"
[void][W]::SetCursorPos($old.X,$old.Y); [void][W]::SetForegroundWindow($prev)
