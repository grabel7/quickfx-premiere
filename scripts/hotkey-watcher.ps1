param(
    [int]$KeyCode = 32,
    [int]$ScanCode = 0,
    [int]$Extended = 0,
    [int]$KeyCharCode = 0,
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

    [DllImport("user32.dll")]
    private static extern IntPtr GetKeyboardLayout(uint idThread);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern short VkKeyScanEx(char ch, IntPtr dwhkl);

    [DllImport("user32.dll")]
    private static extern uint MapVirtualKeyEx(uint uCode, uint uMapType, IntPtr dwhkl);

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

    private const uint LLKHF_EXTENDED = 0x01;
    private const uint LLKHF_ALTDOWN = 0x20;
    private const uint GA_ROOT = 2;
    private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    private const uint MAPVK_VSC_TO_VK_EX = 3;
    private const uint MAPVK_VK_TO_VSC_EX = 4;

    private const int VK_SHIFT = 0x10;
    private const int VK_CONTROL = 0x11;
    private const int VK_MENU = 0x12;
    private const int VK_LWIN = 0x5B;
    private const int VK_RWIN = 0x5C;
    private const int VK_LSHIFT = 0xA0;
    private const int VK_RSHIFT = 0xA1;
    private const int VK_LCONTROL = 0xA2;
    private const int VK_RCONTROL = 0xA3;
    private const int VK_LMENU = 0xA4;
    private const int VK_RMENU = 0xA5;
    private const int VK_PROCESSKEY = 0xE5; // 229

    // Unassigned virtual key used to suppress Windows Alt menu-bar activation
    private const ushort VK_MENU_MASK = 0xE8;
    private const uint INPUT_KEYBOARD = 1;
    private const uint KEYEVENTF_KEYUP = 0x0002;
    private static readonly IntPtr INJECTED_TAG = new IntPtr(0x5146584D);

    private static IntPtr _hookId = IntPtr.Zero;
    private static LowLevelKeyboardProc _proc;
    private static uint _hookThreadId = 0;

    private static volatile int _targetVk = 0;
    private static volatile int _targetScanCode = 0;
    private static volatile bool _targetExtended = false;
    private static volatile int _resolvedCharVk = 0;
    private static volatile int _resolvedCharScan = 0;
    private static volatile bool _resolvedCharExt = false;
    private static volatile bool _reqAlt = false;
    private static volatile bool _reqCtrl = false;
    private static volatile bool _reqShift = false;
    private static volatile bool _onlyPremiere = true;
    private static volatile bool _paused = false;
    private static volatile int _pausedSinceTick = 0;

    private static bool _hotkeyActive = false;
    private static bool _suppressNextKeyUp = false;

    private static uint _cachedPid = 0;
    private static int _cachedPidTick = 0;
    private static string _cachedProcName = "";

    private static readonly object _stdoutLock = new object();
    private static readonly AutoResetEvent _triggerEvent = new AutoResetEvent(false);
    private static volatile bool _running = true;

    private static void WriteLineSafe(string line) {
        lock (_stdoutLock) {
            try {
                Console.WriteLine(line);
                Console.Out.Flush();
            } catch {}
        }
    }

    private static IntPtr GetActiveKeyboardLayout() {
        try {
            IntPtr fg = GetForegroundWindow();
            if (fg != IntPtr.Zero) {
                uint pid;
                uint tid = GetWindowThreadProcessId(fg, out pid);
                if (tid != 0) {
                    IntPtr hkl = GetKeyboardLayout(tid);
                    if (hkl != IntPtr.Zero) return hkl;
                }
            }
        } catch {}
        return GetKeyboardLayout(0);
    }

    private static void ApplyConfig(int vk, int scanCode, bool extended, int keyCharCode, bool reqAlt, bool reqCtrl, bool reqShift, bool onlyPremiere) {
        int resolvedVk = vk;
        int charVk = 0;
        int charScan = 0;
        bool charExt = false;

        IntPtr hkl = GetActiveKeyboardLayout();

        // If we have a hardware scanCode, resolve its exact layout VK for polling/fallback
        if (scanCode > 0) {
            uint vsc = extended ? (uint)(0xE000 | (scanCode & 0xFF)) : (uint)(scanCode & 0xFF);
            uint mappedVk = MapVirtualKeyEx(vsc, MAPVK_VSC_TO_VK_EX, hkl);
            if (mappedVk != 0) {
                resolvedVk = (int)mappedVk;
            }
        } else if (keyCharCode > 0 && keyCharCode <= 0xFFFF) {
            // Legacy config without scanCode (e.g. "'" saved under v2.0.x):
            // resolve the exact key on the active Windows keyboard layout (ABNT2, US, etc.).
            short vkScan = VkKeyScanEx((char)keyCharCode, hkl);
            if (vkScan != -1) {
                charVk = vkScan & 0xFF;
                uint mappedScan = MapVirtualKeyEx((uint)charVk, MAPVK_VK_TO_VSC_EX, hkl);
                if (mappedScan != 0) {
                    charScan = (int)(mappedScan & 0xFF);
                    uint prefix = mappedScan & 0xFF00;
                    charExt = (prefix == 0xE000 || prefix == 0xE100);
                }
                if (resolvedVk <= 0 || resolvedVk == VK_PROCESSKEY) {
                    resolvedVk = charVk;
                }
            }
        }

        _targetVk = resolvedVk;
        _targetScanCode = scanCode;
        _targetExtended = extended;
        _resolvedCharVk = charVk;
        _resolvedCharScan = charScan;
        _resolvedCharExt = charExt;
        _reqAlt = reqAlt;
        _reqCtrl = reqCtrl;
        _reqShift = reqShift;
        _onlyPremiere = onlyPremiere;
        _hotkeyActive = false;
        _suppressNextKeyUp = false;

        WriteLineSafe(string.Format(
            "CONFIGURED vk={0} scan={1} ext={2} charScan={3} charVk={4} alt={5} ctrl={6} shift={7} onlyPremiere={8}",
            _targetVk, _targetScanCode, _targetExtended ? 1 : 0,
            _resolvedCharScan, _resolvedCharVk,
            _reqAlt ? 1 : 0, _reqCtrl ? 1 : 0, _reqShift ? 1 : 0, _onlyPremiere ? 1 : 0
        ));
    }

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

    private static bool IsTargetKey(int vk, int scan, bool isExt) {
        int targetScan = _targetScanCode;
        if (targetScan > 0) {
            if (scan > 0) {
                return (scan == targetScan) && (isExt == _targetExtended);
            }
            // Injected/virtual keystroke without scanCode
            return (_targetVk > 0 && vk == _targetVk);
        }

        int charScan = _resolvedCharScan;
        if (charScan > 0 && scan > 0) {
            if ((scan == charScan) && (isExt == _resolvedCharExt)) return true;
            return (_targetVk > 0 && _targetVk != VK_PROCESSKEY && vk == _targetVk);
        }

        return (_targetVk > 0 && vk == _targetVk);
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
        if (nCode >= 0) {
            if (_paused) {
                if (unchecked(Environment.TickCount - _pausedSinceTick) > 30000) {
                    _paused = false;
                } else {
                    return CallNextHookEx(_hookId, nCode, wParam, lParam);
                }
            }

            KBDLLHOOKSTRUCT info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));

            // Ignore our own synthetic menu-mask keystrokes
            if (info.dwExtraInfo == INJECTED_TAG) {
                return CallNextHookEx(_hookId, nCode, wParam, lParam);
            }

            int msg = wParam.ToInt32();
            bool isKeyDown = (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN);
            bool isKeyUp = (msg == WM_KEYUP || msg == WM_SYSKEYUP);
            int vk = (int)info.vkCode;
            int scan = (int)(info.scanCode & 0xFF);
            bool isExt = (info.flags & LLKHF_EXTENDED) != 0;

            // Reset active latch if a required modifier is released
            if (isKeyUp && _hotkeyActive) {
                if ((_reqAlt && (vk == VK_LMENU || vk == VK_RMENU || vk == VK_MENU)) ||
                    (_reqCtrl && (vk == VK_LCONTROL || vk == VK_RCONTROL || vk == VK_CONTROL)) ||
                    (_reqShift && (vk == VK_LSHIFT || vk == VK_RSHIFT || vk == VK_SHIFT))) {
                    _hotkeyActive = false;
                }
            }

            if (IsTargetKey(vk, scan, isExt)) {
                if (isKeyDown) {
                    bool altDown = ((info.flags & LLKHF_ALTDOWN) != 0) || IsDown(VK_LMENU) || IsDown(VK_RMENU);
                    bool ctrlDown = IsDown(VK_LCONTROL) || IsDown(VK_RCONTROL);
                    bool shiftDown = IsDown(VK_LSHIFT) || IsDown(VK_RSHIFT);
                    bool winDown = IsDown(VK_LWIN) || IsDown(VK_RWIN);

                    bool match = !winDown &&
                                 (altDown == _reqAlt) &&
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
                        // Swallow the keystroke (and any auto-repeat / dead-key state) so Windows / Premiere never sees it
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

    private static void StartStdinControlThread() {
        Thread controlThread = new Thread(delegate () {
            try {
                string line;
                while (_running && (line = Console.In.ReadLine()) != null) {
                    line = line.Trim();
                    if (line.Length == 0) continue;

                    if (line == "PAUSE") {
                        _paused = true;
                        _pausedSinceTick = Environment.TickCount;
                        _hotkeyActive = false;
                        _suppressNextKeyUp = false;
                    } else if (line == "RESUME") {
                        _paused = false;
                        _hotkeyActive = false;
                        _suppressNextKeyUp = false;
                    } else if (line == "QUIT") {
                        _running = false;
                        if (_hookThreadId != 0) {
                            PostThreadMessage(_hookThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
                        }
                        break;
                    } else if (line.StartsWith("CONFIG ")) {
                        string[] parts = line.Split(' ');
                        if (parts.Length >= 9) {
                            int vk, scan, ext, charCode, alt, ctrl, shift, onlyPremiere;
                            if (int.TryParse(parts[1], out vk) &&
                                int.TryParse(parts[2], out scan) &&
                                int.TryParse(parts[3], out ext) &&
                                int.TryParse(parts[4], out charCode) &&
                                int.TryParse(parts[5], out alt) &&
                                int.TryParse(parts[6], out ctrl) &&
                                int.TryParse(parts[7], out shift) &&
                                int.TryParse(parts[8], out onlyPremiere)) {
                                _paused = false;
                                ApplyConfig(vk, scan, ext == 1, charCode, alt == 1, ctrl == 1, shift == 1, onlyPremiere == 1);
                            }
                        }
                    }
                }
            } catch {}

            // Stdin closed (parent bg.js exited) -> shut down hook cleanly
            if (_running) {
                _running = false;
                if (_hookThreadId != 0) {
                    PostThreadMessage(_hookThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
                }
            }
        });
        controlThread.IsBackground = true;
        controlThread.Start();
    }

    private static void RunPollingFallback(int parentPid) {
        bool wasPressed = false;
        int tickCount = 0;

        WriteLineSafe("READY POLL");

        while (_running) {
            if (_paused) {
                if (unchecked(Environment.TickCount - _pausedSinceTick) > 30000) {
                    _paused = false;
                } else {
                    wasPressed = false;
                    Thread.Sleep(16);
                    continue;
                }
            }

            int pollVk = _resolvedCharVk > 0 ? _resolvedCharVk : _targetVk;
            bool altDown = IsDown(VK_MENU);
            bool ctrlDown = IsDown(VK_CONTROL);
            bool shiftDown = IsDown(VK_SHIFT);
            bool winDown = IsDown(VK_LWIN) || IsDown(VK_RWIN);
            bool keyDown = pollVk > 0 && IsDown(pollVk);

            bool match = keyDown && !winDown &&
                         (altDown == _reqAlt) &&
                         (ctrlDown == _reqCtrl) &&
                         (shiftDown == _reqShift);

            if (match && !wasPressed) {
                if (ShouldTriggerForForeground()) {
                    WriteLineSafe("TRIGGER");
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

    public static void Run(int vk, int scanCode, bool extended, int keyCharCode, bool reqAlt, bool reqCtrl, bool reqShift, bool onlyPremiere, int parentPid) {
        ApplyConfig(vk, scanCode, extended, keyCharCode, reqAlt, reqCtrl, reqShift, onlyPremiere);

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

        _hookThreadId = GetCurrentThreadId();
        StartStdinControlThread();

        if (_hookId == IntPtr.Zero) {
            RunPollingFallback(parentPid);
            return;
        }

        // Dedicated stdout emitter thread so the WH_KEYBOARD_LL callback never blocks
        Thread emitterThread = new Thread(delegate () {
            while (_running) {
                if (_triggerEvent.WaitOne(500)) {
                    if (!_running) break;
                    WriteLineSafe("TRIGGER");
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
                        PostThreadMessage(_hookThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
                        break;
                    }
                }
            });
            watchdogThread.IsBackground = true;
            watchdogThread.Start();
        }

        WriteLineSafe("READY HOOK");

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
[QuickFXHotkeyWatcher]::Run(
    $KeyCode,
    $ScanCode,
    ($Extended -eq 1),
    $KeyCharCode,
    ($Alt -eq 1),
    ($Ctrl -eq 1),
    ($Shift -eq 1),
    ($OnlyPremiere -eq 1),
    $ParentPid
)
