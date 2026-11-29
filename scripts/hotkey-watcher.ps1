param(
    [int]$KeyCode = 32,
    [int]$Alt = 1,
    [int]$Ctrl = 0,
    [int]$Shift = 0,
    [int]$OnlyPremiere = 1,
    [int]$ParentPid = 0
)

$code = @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public class QuickFXHotkeyWatcher {
    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    private const int VK_SHIFT = 0x10;
    private const int VK_CONTROL = 0x11;
    private const int VK_MENU = 0x12;

    private static bool IsDown(int vk) {
        return (GetAsyncKeyState(vk) & 0x8000) != 0;
    }

    private static bool IsPremiereFocused() {
        try {
            IntPtr hwnd = GetForegroundWindow();
            if (hwnd == IntPtr.Zero) return false;
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid == 0) return false;
            using (Process p = Process.GetProcessById((int)pid)) {
                string name = (p.ProcessName ?? "").ToLowerInvariant();
                return name.Contains("premiere") || name.Contains("cephtmlengine");
            }
        } catch {
            return false;
        }
    }

    private static bool IsParentAlive(int parentPid) {
        if (parentPid <= 0) return true;
        try {
            using (Process p = Process.GetProcessById(parentPid)) {
                return !p.HasExited;
            }
        } catch {
            return false;
        }
    }

    public static void Run(int vk, bool reqAlt, bool reqCtrl, bool reqShift, bool onlyPremiere, int parentPid) {
        bool wasPressed = false;
        int tickCount = 0;

        Console.WriteLine("READY");
        Console.Out.Flush();

        while (true) {
            bool altDown = IsDown(VK_MENU);
            bool ctrlDown = IsDown(VK_CONTROL);
            bool shiftDown = IsDown(VK_SHIFT);
            bool keyDown = IsDown(vk);

            bool match = keyDown &&
                         (altDown == reqAlt) &&
                         (ctrlDown == reqCtrl) &&
                         (shiftDown == reqShift);

            if (match && !wasPressed) {
                if (!onlyPremiere || IsPremiereFocused()) {
                    Console.WriteLine("TRIGGER");
                    Console.Out.Flush();
                }
            }
            wasPressed = match;

            tickCount++;
            if (tickCount >= 50) {
                tickCount = 0;
                if (!IsParentAlive(parentPid)) {
                    break;
                }
            }
            Thread.Sleep(18);
        }
    }
}
"@

Add-Type -TypeDefinition $code -Language CSharp
[QuickFXHotkeyWatcher]::Run($KeyCode, ($Alt -eq 1), ($Ctrl -eq 1), ($Shift -eq 1), ($OnlyPremiere -eq 1), $ParentPid)
