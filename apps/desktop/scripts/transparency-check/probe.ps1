# Asks the window itself what a mouse at its edges would do (WM_NCHITTEST), reads
# its styles and one screen pixel. Nothing moves the user's mouse.
param([long]$Hwnd, [int]$X, [int]$Y, [int]$W, [int]$H)
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Win {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
}
'@
[void][Win]::SetProcessDPIAware()
$window = [IntPtr]$Hwnd

function Get-Hit([int]$px, [int]$py) {
  $lparam = [IntPtr][long](($py -shl 16) -bor ($px -band 0xFFFF))
  [int][Win]::SendMessage($window, 0x84, [IntPtr]::Zero, $lparam)
}

$style = [long][Win]::GetWindowLongPtr($window, -16)
$exstyle = [long][Win]::GetWindowLongPtr($window, -20)
$bitmap = New-Object System.Drawing.Bitmap 1, 1
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen($X + [int]($W / 2), $Y + [int]($H / 2), 0, 0, $bitmap.Size)
$color = $bitmap.GetPixel(0, 0)

# HT codes: 1 client, 2 caption, 10 left, 11 right, 12 top, 15 bottom, 17 bottom-right.
[ordered]@{
  pixel      = '#{0:x2}{1:x2}{2:x2}' -f $color.R, $color.G, $color.B
  thickFrame = ($style -band 0x40000) -ne 0
  maximizeBox = ($style -band 0x10000) -ne 0
  layered    = ($exstyle -band 0x80000) -ne 0
  noRedirectionBitmap = ($exstyle -band 0x200000) -ne 0
  hitLeft    = Get-Hit ($X + 2) ($Y + [int]($H / 2))
  hitRight   = Get-Hit ($X + $W - 3) ($Y + [int]($H / 2))
  hitBottom  = Get-Hit ($X + [int]($W / 2)) ($Y + $H - 3)
  hitCorner  = Get-Hit ($X + $W - 3) ($Y + $H - 3)
  hitTitle   = Get-Hit ($X + 200) ($Y + 20)
} | ConvertTo-Json -Compress
