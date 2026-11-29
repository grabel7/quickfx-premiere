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
using System.Text;
using System.Threading;

public class QuickFXHotkeyWatcher {
    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref MSG lpMsg);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool PostThreadMessage(uint threadId, uint msg, UIntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern IntPtr GetAncestor(IntPtr hwnd, uint gaFlags);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool QueryFullProcessImageName(IntPtr hProcess, int dwFlags, StringBuilder lpExeName, ref int lpdwSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CloseHandle(IntPtr hObject);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG {
        public IntPtr hwnd;
        public uint message;
        public UIntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT {
        public uint type;
        public INPUTUNION u;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct INPUTUNION {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
        [FieldOffset(0)] public HARDWAREINPUT hi;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct HARDWAREINPUT {
        public uint uMsg;
        public ushort wParamL;
        public ushort wParamH;
    }

    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_SYSKEYUP = 0x0105;
    private const uint WM_QUIT = 0x0012;

    private const uint LLKHF_ALTDOWN = 0x20;
    private const uint GA_ROOT = 2;
    private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

    private const int VK_SHIFT = 0x10;
    private const int VK_CONTROL = 0x11;
    private const int VK_MENU = 0x12;
    private const int VK_LSHIFT = 0xA0;
    private const int VK_RSHIFT = 0xA1;
    private const int VK_LCONTROL = 0xA2;
    private const int VK_RCONTROL = 0xA3;
    private const int VK_LMENU = 0xA4;
    private const int VK_RMENU = 0xA5;

    // Unassigned virtual key used to suppress Windows Alt menu-bar activation
    private const ushort VK_MENU_MASK = 0xE8;
    private const uint INPUT_KEYBOARD = 1;
    private const uint KEYEVENTF_KEYUP = 0x0002;
    private static readonly IntPtr INJECTED_TAG = new IntPtr(0x5146584D);

    private static IntPtr _hookId = IntPtr.Zero;
    private static LowLevelKeyboardProc _proc;
    private static int _targetVk;
    private static bool _reqAlt;
    private static bool _reqCtrl;
    private static bool _reqShift;
    private static bool _onlyPremiere;
    private static bool _hotkeyActive = false;
    private static bool _suppressNextKeyUp = false;

    private static uint _cachedPid = 0;
    private static int _cachedPidTick = 0;
    private static string _cachedProcName = "";

    private static readonly AutoResetEvent _triggerEvent = new AutoResetEvent(false);
    private static volatile bool _running = true;

    private static bool IsDown(int vk) {
        return (GetAsyncKeyState(vk) & 0x8000) != 0;
    }

    private static string GetWindowTitle(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return "";
        StringBuilder sb = new StringBuilder(256);
        int len = GetWindowText(hwnd, sb, sb.Capacity);
        return len > 0 ? sb.ToString() : "";
    }

    private static bool IsSettingsWindow(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return false;
        string title = GetWindowTitle(hwnd);
        if (title.IndexOf("QuickFX Settings", StringComparison.OrdinalIgnoreCase) >= 0) {
            return true;
        }
        IntPtr root = GetAncestor(hwnd, GA_ROOT);
        if (root != IntPtr.Zero && root != hwnd) {
            string rootTitle = GetWindowTitle(root);
            if (rootTitle.IndexOf("QuickFX Settings", StringComparison.OrdinalIgnoreCase) >= 0) {
                return true;
            }
        }
        return false;
    }

    private static string GetProcessNameFast(uint pid) {
        int now = Environment.TickCount;
        if (pid == _cachedPid && unchecked(now - _cachedPidTick) < 2000) {
            return _cachedProcName;
        }

        string name = "";
        IntPtr hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (hProc != IntPtr.Zero) {
            try {
                StringBuilder sb = new StringBuilder(512);
                int size = sb.Capacity;
                if (QueryFullProcessImageName(hProc, 0, sb, ref size)) {
                    string fullPath = sb.ToString();
                    int slash = fullPath.LastIndexOf('\\');
                    name = (slash >= 0) ? fullPath.Substring(slash + 1) : fullPath;
                }
            } finally {
                CloseHandle(hProc);
            }
        } else {
            try {
                using (Process p = Process.GetProcessById((int)pid)) {
                    name = p.ProcessName ?? "";
                }
            } catch {
                name = "";
            }
        }

        _cachedPid = pid;
        _cachedPidTick = now;
        _cachedProcName = name;
        return name;
    }

    private static bool ShouldTriggerForForeground() {
        try {
            IntPtr hwnd = GetForegroundWindow();
            if (hwnd == IntPtr.Zero) return !_onlyPremiere;

            // Never intercept hotkeys while the user is inside QuickFX Settings (e.g. recording a new hotkey)
            if (IsSettingsWindow(hwnd)) return false;

            if (!_onlyPremiere) return true;

            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid == 0) return false;

            string procName = GetProcessNameFast(pid);
            if (string.IsNullOrEmpty(procName)) return false;

            string lower = procName.ToLowerInvariant();
            return lower.Contains("premiere") || lower.Contains("cephtmlengine");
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

    private static void SendMenuMaskKey() {
        INPUT[] inputs = new INPUT[2];
        inputs[0].type = INPUT_KEYBOARD;
        inputs[0].u.ki.wVk = VK_MENU_MASK;
        inputs[0].u.ki.wScan = 0;
        inputs[0].u.ki.dwFlags = 0;
        inputs[0].u.ki.time = 0;
        inputs[0].u.ki.dwExtraInfo = INJECTED_TAG;

        inputs[1].type = INPUT_KEYBOARD;
        inputs[1].u.ki.wVk = VK_MENU_MASK;
        inputs[1].u.ki.wScan = 0;
        inputs[1].u.ki.dwFlags = KEYEVENTF_KEYUP;
        inputs[1].u.ki.time = 0;
        inputs[1].u.ki.dwExtraInfo = INJECTED_TAG;

        SendInput(2, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
        if (nCode >= 0) {
            KBDLLHOOKSTRUCT info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));

            // Ignore our own synthetic menu-mask keystrokes
            if (info.dwExtraInfo == INJECTED_TAG) {
                return CallNextHookEx(_hookId, nCode, wParam, lParam);
            }

            int msg = wParam.ToInt32();
            bool isKeyDown = (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN);
            bool isKeyUp = (msg == WM_KEYUP || msg == WM_SYSKEYUP);
            int vk = (int)info.vkCode;

            // Reset active latch if a required modifier is released
            if (isKeyUp && _hotkeyActive) {
                if ((_reqAlt && (vk == VK_LMENU || vk == VK_RMENU || vk == VK_MENU)) ||
                    (_reqCtrl && (vk == VK_LCONTROL || vk == VK_RCONTROL || vk == VK_CONTROL)) ||
                    (_reqShift && (vk == VK_LSHIFT || vk == VK_RSHIFT || vk == VK_SHIFT))) {
                    _hotkeyActive = false;
                }
            }

            if (vk == _targetVk) {
                if (isKeyDown) {
                    bool altDown = ((info.flags & LLKHF_ALTDOWN) != 0) || IsDown(VK_LMENU) || IsDown(VK_RMENU);
                    bool ctrlDown = IsDown(VK_LCONTROL) || IsDown(VK_RCONTROL);
                    bool shiftDown = IsDown(VK_LSHIFT) || IsDown(VK_RSHIFT);

                    bool match = (altDown == _reqAlt) &&
                                 (ctrlDown == _reqCtrl) &&
                                 (shiftDown == _reqShift);

                    if (match && ShouldTriggerForForeground()) {
                        if (!_hotkeyActive) {
                            _hotkeyActive = true;
                            _suppressNextKeyUp = true;
                            if (_reqAlt) {
                                SendMenuMaskKey();
                            }
                            _triggerEvent.Set();
                        }
                        // Swallow the keystroke (and any auto-repeat) so Windows System Menu / Premiere never sees it
                        return (IntPtr)1;
                    } else {
                        _hotkeyActive = false;
                        _suppressNextKeyUp = false;
                    }
                } else if (isKeyUp) {
                    _hotkeyActive = false;
                    if (_suppressNextKeyUp) {
                        _suppressNextKeyUp = false;
                        return (IntPtr)1;
                    }
                }
            }
        }

        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private static void RunPollingFallback(int parentPid) {
        bool wasPressed = false;
        int tickCount = 0;

        Console.WriteLine("READY POLL");
        Console.Out.Flush();

        while (true) {
            bool altDown = IsDown(VK_MENU);
            bool ctrlDown = IsDown(VK_CONTROL);
            bool shiftDown = IsDown(VK_SHIFT);
            bool keyDown = IsDown(_targetVk);

            bool match = keyDown &&
                         (altDown == _reqAlt) &&
                         (ctrlDown == _reqCtrl) &&
                         (shiftDown == _reqShift);

            if (match && !wasPressed) {
                if (ShouldTriggerForForeground()) {
                    Console.WriteLine("TRIGGER");
                    Console.Out.Flush();
                }
            }
            wasPressed = match;

            tickCount++;
            if (tickCount >= 100) {
                tickCount = 0;
                if (!IsParentAlive(parentPid)) {
                    break;
                }
            }
            Thread.Sleep(8);
        }
    }

    public static void Run(int vk, bool reqAlt, bool reqCtrl, bool reqShift, bool onlyPremiere, int parentPid) {
        _targetVk = vk;
        _reqAlt = reqAlt;
        _reqCtrl = reqCtrl;
        _reqShift = reqShift;
        _onlyPremiere = onlyPremiere;

        _proc = new LowLevelKeyboardProc(HookCallback);

        IntPtr hMod = IntPtr.Zero;
        try {
            using (Process curProcess = Process.GetCurrentProcess())
            using (ProcessModule curModule = curProcess.MainModule) {
                if (curModule != null) {
                    hMod = GetModuleHandle(curModule.ModuleName);
                }
            }
        } catch {
            hMod = IntPtr.Zero;
        }

        _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, hMod, 0);
        if (_hookId == IntPtr.Zero) {
            _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, IntPtr.Zero, 0);
        }

        if (_hookId == IntPtr.Zero) {
            RunPollingFallback(parentPid);
            return;
        }

        uint hookThreadId = GetCurrentThreadId();

        // Dedicated stdout emitter thread so the WH_KEYBOARD_LL callback never blocks
        Thread emitterThread = new Thread(delegate () {
            while (_running) {
                if (_triggerEvent.WaitOne(500)) {
                    if (!_running) break;
                    try {
                        Console.WriteLine("TRIGGER");
                        Console.Out.Flush();
                    } catch {
                        break;
                    }
                }
            }
        });
        emitterThread.IsBackground = true;
        emitterThread.Start();

        // Parent process watchdog thread (exits cleanly when Premiere / CEP closes)
        if (parentPid > 0) {
            Thread watchdogThread = new Thread(delegate () {
                while (_running) {
                    Thread.Sleep(1000);
                    if (!IsParentAlive(parentPid)) {
                        _running = false;
                        PostThreadMessage(hookThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
                        break;
                    }
                }
            });
            watchdogThread.IsBackground = true;
            watchdogThread.Start();
        }

        Console.WriteLine("READY HOOK");
        Console.Out.Flush();

        try {
            MSG msg;
            while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
                TranslateMessage(ref msg);
                DispatchMessage(ref msg);
            }
        } finally {
            _running = false;
            _triggerEvent.Set();
            if (_hookId != IntPtr.Zero) {
                UnhookWindowsHookEx(_hookId);
                _hookId = IntPtr.Zero;
            }
            GC.KeepAlive(_proc);
        }
    }
}
"@

Add-Type -TypeDefinition $code -Language CSharp
[QuickFXHotkeyWatcher]::Run($KeyCode, ($Alt -eq 1), ($Ctrl -eq 1), ($Shift -eq 1), ($OnlyPremiere -eq 1), $ParentPid)
