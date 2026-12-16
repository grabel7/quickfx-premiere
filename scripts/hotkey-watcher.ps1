param(
    [int]$KeyCode = 32,
    [int]$ScanCode = 0,
    [int]$Extended = 0,
    [int]$KeyCharCode = 0,
    [int]$Alt = 1,
    [int]$Ctrl = 0,
    [int]$Shift = 0,
    [int]$OnlyPremiere = 1,
    [int]$IgnoreWhileTyping = 1,
    [int]$ParentPid = 0
)

$code = @"
using System;
using System.Diagnostics;
using System.IO;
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

    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetCursorInfo(ref CURSORINFO pci);

    [DllImport("user32.dll")]
    private static extern IntPtr LoadCursor(IntPtr hInstance, int lpCursorName);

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
    private struct RECT {
        public int left;
        public int top;
        public int right;
        public int bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT {
        public int x;
        public int y;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct GUITHREADINFO {
        public int cbSize;
        public uint flags;
        public IntPtr hwndActive;
        public IntPtr hwndFocus;
        public IntPtr hwndCapture;
        public IntPtr hwndMenuOwner;
        public IntPtr hwndMoveSize;
        public IntPtr hwndCaret;
        public RECT rcCaret;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct CURSORINFO {
        public int cbSize;
        public int flags;
        public IntPtr hCursor;
        public POINT ptScreenPos;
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
    private const uint GW_OWNER = 4;
    private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    private const uint MAPVK_VSC_TO_VK_EX = 3;
    private const uint MAPVK_VK_TO_VSC_EX = 4;
    private const int CURSOR_SHOWING = 0x00000001;
    private const int IDC_IBEAM = 32513;

    private const int VK_LBUTTON = 0x01;
    private const int VK_BACK = 0x08;
    private const int VK_RETURN = 0x0D;
    private const int VK_SHIFT = 0x10;
    private const int VK_CONTROL = 0x11;
    private const int VK_MENU = 0x12;
    private const int VK_ESCAPE = 0x1B;
    private const int VK_SPACE = 0x20;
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
    private static volatile bool _reqAlt = false;
    private static volatile bool _reqCtrl = false;
    private static volatile bool _reqShift = false;
    private static volatile bool _onlyPremiere = true;
    private static volatile bool _ignoreWhileTyping = true;
    private static volatile bool _paused = false;
    private static volatile int _pausedSinceTick = 0;

    // Fast, zero-COM, auto-expiring typing context state (never gets permanently stuck)
    private static volatile int _ibClickTick = 0;
    private static volatile int _lastTextKeyTick = 0;
    private static volatile int _lastLetterTick = 0;
    private static volatile int _typingStreak = 0;
    private static IntPtr _hIBeamCursor = IntPtr.Zero;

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

    private static void ApplyConfig(int vk, int scanCode, bool extended, int keyCharCode, bool reqAlt, bool reqCtrl, bool reqShift, bool onlyPremiere, bool ignoreWhileTyping) {
        int resolvedVk = vk;
        int resolvedScan = scanCode;
        bool resolvedExt = extended;

        IntPtr hkl = GetActiveKeyboardLayout();

        if (resolvedScan > 0) {
            // Hardware scanCode provided: compute its exact layout VK for polling fallback
            uint vsc = resolvedExt ? (uint)(0xE000 | (resolvedScan & 0xFF)) : (uint)(resolvedScan & 0xFF);
            uint mappedVk = MapVirtualKeyEx(vsc, MAPVK_VSC_TO_VK_EX, hkl);
            if (mappedVk != 0) {
                resolvedVk = (int)mappedVk;
            }
        } else if (resolvedVk > 0 && resolvedVk != VK_PROCESSKEY) {
            // Legacy config with a valid VK (e.g. vk=192 for "'" on ABNT2):
            // resolve its exact hardware scanCode directly from VK — NEVER override from a US label!
            uint mappedScan = MapVirtualKeyEx((uint)resolvedVk, MAPVK_VK_TO_VSC_EX, hkl);
            if (mappedScan != 0) {
                resolvedScan = (int)(mappedScan & 0xFF);
                uint prefix = mappedScan & 0xFF00;
                resolvedExt = (prefix == 0xE000 || prefix == 0xE100);
            }
        } else if (keyCharCode > 0 && keyCharCode <= 0xFFFF) {
            // Last resort only when VK was 0 or VK_PROCESSKEY (229)
            short vkScan = VkKeyScanEx((char)keyCharCode, hkl);
            if (vkScan != -1) {
                resolvedVk = vkScan & 0xFF;
                uint mappedScan = MapVirtualKeyEx((uint)resolvedVk, MAPVK_VK_TO_VSC_EX, hkl);
                if (mappedScan != 0) {
                    resolvedScan = (int)(mappedScan & 0xFF);
                    uint prefix = mappedScan & 0xFF00;
                    resolvedExt = (prefix == 0xE000 || prefix == 0xE100);
                }
            }
        }

        _targetVk = resolvedVk;
        _targetScanCode = resolvedScan;
        _targetExtended = resolvedExt;
        _reqAlt = reqAlt;
        _reqCtrl = reqCtrl;
        _reqShift = reqShift;
        _onlyPremiere = onlyPremiere;
        _ignoreWhileTyping = ignoreWhileTyping;
        _hotkeyActive = false;
        _suppressNextKeyUp = false;
        ResetTypingState();

        WriteLineSafe(string.Format(
            "CONFIGURED vk={0} scan={1} ext={2} alt={3} ctrl={4} shift={5} onlyPremiere={6} ignoreTyping={7}",
            _targetVk, _targetScanCode, _targetExtended ? 1 : 0,
            _reqAlt ? 1 : 0, _reqCtrl ? 1 : 0, _reqShift ? 1 : 0,
            _onlyPremiere ? 1 : 0, _ignoreWhileTyping ? 1 : 0
        ));
    }

    private static void ResetTypingState() {
        _ibClickTick = 0;
        _lastTextKeyTick = 0;
        _lastLetterTick = 0;
        _typingStreak = 0;
    }

    private static bool IsDown(int vk) {
        return (GetAsyncKeyState(vk) & 0x8000) != 0;
    }

    private static bool IsCursorCurrentlyIBeam() {
        if (_hIBeamCursor == IntPtr.Zero) return false;
        CURSORINFO ci = new CURSORINFO();
        ci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
        if (GetCursorInfo(ref ci) && ((ci.flags & CURSOR_SHOWING) != 0)) {
            return ci.hCursor == _hIBeamCursor;
        }
        return false;
    }

    private static string GetWindowTitle(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return "";
        StringBuilder sb = new StringBuilder(256);
        int len = GetWindowText(hwnd, sb, sb.Capacity);
        return len > 0 ? sb.ToString() : "";
    }

    private static string GetWindowClassName(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return "";
        StringBuilder sb = new StringBuilder(128);
        int len = GetClassName(hwnd, sb, sb.Capacity);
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

    private static string GetForegroundProcessLower(out IntPtr fgHwnd, out uint fgThreadId) {
        fgHwnd = GetForegroundWindow();
        fgThreadId = 0;
        if (fgHwnd == IntPtr.Zero) return "";
        uint pid;
        fgThreadId = GetWindowThreadProcessId(fgHwnd, out pid);
        if (pid == 0) return "";
        string procName = GetProcessNameFast(pid);
        return string.IsNullOrEmpty(procName) ? "" : procName.ToLowerInvariant();
    }

    private static bool IsHotkeyATypingKey() {
        if (_reqCtrl || _reqAlt) return false;
        int vk = _targetVk;
        if (vk >= 0x70 && vk <= 0x87) return false; // F1-F24
        if (vk == VK_ESCAPE) return false;
        if (vk >= 0x21 && vk <= 0x2E) return false; // Nav keys
        if (vk == 0x2C || vk == 0x91 || vk == 0x13) return false; // PrtSc/ScrLk/Pause
        return true;
    }

    private static bool ContainsAnyIgnoreCase(string text, string[] needles) {
        if (string.IsNullOrEmpty(text)) return false;
        for (int i = 0; i < needles.Length; i++) {
            if (text.IndexOf(needles[i], StringComparison.OrdinalIgnoreCase) >= 0) {
                return true;
            }
        }
        return false;
    }

    private static readonly string[] DIALOG_TITLE_HINTS = new string[] {
        "marker", "marcador", "rename", "renomear", "find", "localizar",
        "search", "pesquisar", "captions", "legendas",
        "new sequence", "nova sequencia", "nova sequência",
        "new bin", "nova bandeja", "export", "exportar",
        "preferences", "preferencias", "preferências",
        "keyboard shortcuts", "atalhos", "save as", "salvar como", "open project", "abrir projeto"
    };

    private static readonly string[] EDIT_CLASS_HINTS = new string[] {
        "edit", "richedit", "textbox", "combobox", "scintilla"
    };

    private static bool IsPremiereDialogOrEditControl(IntPtr fgHwnd, uint fgThreadId) {
        // Layer 1: Standard dialog class, Marker/Rename/Export dialog titles, or owned titled popup dialogs
        string fgClass = GetWindowClassName(fgHwnd);
        if (fgClass == "#32770" || ContainsAnyIgnoreCase(fgClass, EDIT_CLASS_HINTS)) {
            return true;
        }

        string fgTitle = GetWindowTitle(fgHwnd);
        if (ContainsAnyIgnoreCase(fgTitle, DIALOG_TITLE_HINTS)) {
            return true;
        }

        IntPtr root = GetAncestor(fgHwnd, GA_ROOT);
        if (root != IntPtr.Zero) {
            string rootClass = GetWindowClassName(root);
            if (rootClass == "#32770") return true;

            string rootTitle = GetWindowTitle(root);
            if (ContainsAnyIgnoreCase(rootTitle, DIALOG_TITLE_HINTS)) {
                return true;
            }

            // Secondary owned dialog windows in Premiere Pro (e.g. Marker, New Bin, Rename, Sequence Settings)
            IntPtr owner = GetWindow(root, GW_OWNER);
            if (owner != IntPtr.Zero &&
                rootTitle.Length > 0 &&
                rootTitle.IndexOf("Adobe Premiere Pro", StringComparison.OrdinalIgnoreCase) < 0) {
                return true;
            }
        }

        // Layer 2: Win32 Caret or focused native Edit control (instant, zero COM)
        if (fgThreadId != 0) {
            GUITHREADINFO gti = new GUITHREADINFO();
            gti.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
            if (GetGUIThreadInfo(fgThreadId, ref gti)) {
                if (gti.hwndCaret != IntPtr.Zero) {
                    return true;
                }
                if (gti.hwndFocus != IntPtr.Zero) {
                    string focusClass = GetWindowClassName(gti.hwndFocus);
                    if (ContainsAnyIgnoreCase(focusClass, EDIT_CLASS_HINTS)) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    private static bool IsUserTypingInPremiere(IntPtr fgHwnd, uint fgThreadId, string procLower) {
        if (!_ignoreWhileTyping) return false;
        if (!IsHotkeyATypingKey()) return false;
        // Only apply inside Premiere Pro itself (never suppress inside QuickFX Console CEP window)
        if (procLower.IndexOf("premiere", StringComparison.Ordinal) < 0) return false;

        // Layer 1 & 2: Marker / modal dialogs, Win32 caret, native Edit controls
        if (IsPremiereDialogOrEditControl(fgHwnd, fgThreadId)) {
            return true;
        }

        int now = Environment.TickCount;

        // Layer 3: Cursor is currently I-Beam (hovering/typing in Type Tool or text box)
        // OR user clicked while cursor was I-Beam recently (auto-expires after 4s idle or on any non-IBeam click)
        if (IsCursorCurrentlyIBeam()) {
            return true;
        }
        int ibTick = _ibClickTick;
        if (ibTick != 0) {
            if (unchecked(now - ibTick) < 4000) {
                return true;
            }
            _ibClickTick = 0;
        }

        // Layer 4: Active typing burst (auto-expires quickly, never locks out)
        if (_typingStreak >= 2 && unchecked(now - _lastTextKeyTick) < 1500) {
            return true;
        }
        if (_lastLetterTick != 0 && unchecked(now - _lastLetterTick) < 500) {
            return true;
        }

        return false;
    }

    private static bool IsPureTimelineShortcutVk(int vk) {
        return vk == VK_SPACE ||
               vk == 'V' || vk == 'C' || vk == 'M' ||
               vk == 'I' || vk == 'O' ||
               vk == 'J' || vk == 'K' || vk == 'L';
    }

    private static bool IsTypingKeyVk(int vk) {
        if (vk >= 'A' && vk <= 'Z') return true;
        if (vk >= '0' && vk <= '9') return true;
        if (vk == VK_BACK) return true;
        if ((vk >= 0xBA && vk <= 0xC2) || (vk >= 0xDB && vk <= 0xE2)) return true;
        return false;
    }

    private static void ObservePremiereKeyForTypingContext(int vk, bool altDown, bool ctrlDown, bool shiftDown) {
        IntPtr fgHwnd;
        uint fgTid;
        string procLower = GetForegroundProcessLower(out fgHwnd, out fgTid);
        if (procLower.IndexOf("premiere", StringComparison.Ordinal) < 0) return;

        int now = Environment.TickCount;

        // Escape or Ctrl+Enter exits text editing / Type Tool / Marker dialog immediately
        if (vk == VK_ESCAPE || (ctrlDown && vk == VK_RETURN)) {
            ResetTypingState();
            return;
        }

        if (ctrlDown || altDown) return;

        // Refresh active I-Beam typing window while user keeps typing
        if (_ibClickTick != 0 && (IsTypingKeyVk(vk) || vk == VK_SPACE || vk == VK_RETURN)) {
            _ibClickTick = now;
        }

        // Space continues an active typing streak ("é só"), but solo Space (play/pause) never starts one
        if (vk == VK_SPACE) {
            if (_typingStreak >= 1 && unchecked(now - _lastTextKeyTick) < 1000) {
                _typingStreak++;
                _lastTextKeyTick = now;
            }
            return;
        }

        if (IsTypingKeyVk(vk)) {
            if (unchecked(now - _lastTextKeyTick) < 1000) {
                _typingStreak++;
            } else {
                _typingStreak = 1;
            }
            _lastTextKeyTick = now;

            if (shiftDown || !IsPureTimelineShortcutVk(vk)) {
                _lastLetterTick = now;
            }
        }
    }

    private static bool ShouldTriggerForForeground(out IntPtr fgHwnd, out uint fgTid, out string procLower) {
        fgHwnd = IntPtr.Zero;
        fgTid = 0;
        procLower = "";
        try {
            procLower = GetForegroundProcessLower(out fgHwnd, out fgTid);
            if (fgHwnd == IntPtr.Zero) return !_onlyPremiere;

            // Never intercept hotkeys while the user is inside QuickFX Settings
            if (IsSettingsWindow(fgHwnd)) return false;

            if (!_onlyPremiere) return true;
            if (string.IsNullOrEmpty(procLower)) return false;

            return procLower.Contains("premiere") || procLower.Contains("cephtmlengine");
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
            return (_targetVk > 0 && vk == _targetVk);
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

            if (isKeyUp && _hotkeyActive) {
                if ((_reqAlt && (vk == VK_LMENU || vk == VK_RMENU || vk == VK_MENU)) ||
                    (_reqCtrl && (vk == VK_LCONTROL || vk == VK_RCONTROL || vk == VK_CONTROL)) ||
                    (_reqShift && (vk == VK_LSHIFT || vk == VK_RSHIFT || vk == VK_SHIFT))) {
                    _hotkeyActive = false;
                }
            }

            bool isTarget = IsTargetKey(vk, scan, isExt);

            if (isKeyDown) {
                bool altDown = ((info.flags & LLKHF_ALTDOWN) != 0) || IsDown(VK_LMENU) || IsDown(VK_RMENU);
                bool ctrlDown = IsDown(VK_LCONTROL) || IsDown(VK_RCONTROL);
                bool shiftDown = IsDown(VK_LSHIFT) || IsDown(VK_RSHIFT);
                bool winDown = IsDown(VK_LWIN) || IsDown(VK_RWIN);

                if (isTarget) {
                    bool match = !winDown &&
                                 (altDown == _reqAlt) &&
                                 (ctrlDown == _reqCtrl) &&
                                 (shiftDown == _reqShift);

                    IntPtr fgHwnd;
                    uint fgTid;
                    string procLower;
                    if (match && ShouldTriggerForForeground(out fgHwnd, out fgTid, out procLower)) {
                        if (IsUserTypingInPremiere(fgHwnd, fgTid, procLower)) {
                            _hotkeyActive = false;
                            _suppressNextKeyUp = false;
                            ObservePremiereKeyForTypingContext(vk, altDown, ctrlDown, shiftDown);
                            return CallNextHookEx(_hookId, nCode, wParam, lParam);
                        }

                        if (!_hotkeyActive) {
                            _hotkeyActive = true;
                            _suppressNextKeyUp = true;
                            if (_reqAlt) {
                                SendMenuMaskKey();
                            }
                            _triggerEvent.Set();
                        }
                        return (IntPtr)1;
                    } else {
                        _hotkeyActive = false;
                        _suppressNextKeyUp = false;
                    }
                }

                if (!winDown && _ignoreWhileTyping) {
                    ObservePremiereKeyForTypingContext(vk, altDown, ctrlDown, shiftDown);
                }
            } else if (isKeyUp && isTarget) {
                _hotkeyActive = false;
                if (_suppressNextKeyUp) {
                    _suppressNextKeyUp = false;
                    return (IntPtr)1;
                }
            }
        }

        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    // Pure Win32 click/cursor monitor — ZERO COM / ZERO messages sent to Premiere Pro
    private static void StartCursorClickMonitorThread() {
        _hIBeamCursor = LoadCursor(IntPtr.Zero, IDC_IBEAM);

        Thread monitorThread = new Thread(delegate () {
            bool prevLButton = false;

            while (_running) {
                try {
                    if (!_ignoreWhileTyping) {
                        prevLButton = false;
                        Thread.Sleep(250);
                        continue;
                    }

                    IntPtr fgHwnd;
                    uint fgTid;
                    string procLower = GetForegroundProcessLower(out fgHwnd, out fgTid);
                    bool inPremiere = procLower.IndexOf("premiere", StringComparison.Ordinal) >= 0;

                    if (!inPremiere) {
                        ResetTypingState();
                        prevLButton = false;
                        Thread.Sleep(150);
                        continue;
                    }

                    bool lButtonDown = IsDown(VK_LBUTTON);
                    if (lButtonDown && !prevLButton) {
                        if (IsCursorCurrentlyIBeam()) {
                            _ibClickTick = Environment.TickCount;
                        } else {
                            // Any click with a non-I-Beam cursor (including Premiere custom tool cursors) exits text mode immediately
                            ResetTypingState();
                        }
                    }
                    prevLButton = lButtonDown;
                } catch {}

                Thread.Sleep(60);
            }
        });
        monitorThread.IsBackground = true;
        monitorThread.Start();
    }

    private static void StartSingleInstanceGuard() {
        try {
            int myPid = Process.GetCurrentProcess().Id;
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string dir = Path.Combine(appData, "QuickFXConsole");
            if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
            string pidFile = Path.Combine(dir, "watcher.pid");

            if (File.Exists(pidFile)) {
                try {
                    string oldText = File.ReadAllText(pidFile).Trim();
                    int oldPid;
                    if (int.TryParse(oldText, out oldPid) && oldPid > 0 && oldPid != myPid) {
                        EventWaitHandle oldStop;
                        if (EventWaitHandle.TryOpenExisting("Local\\QuickFXHotkeyWatcher_Stop_" + oldPid, out oldStop)) {
                            using (oldStop) {
                                oldStop.Set();
                            }
                        }
                    }
                } catch {}
            }

            try { File.WriteAllText(pidFile, myPid.ToString()); } catch {}

            Thread stopListener = new Thread(delegate () {
                try {
                    bool created;
                    using (EventWaitHandle myStop = new EventWaitHandle(false, EventResetMode.ManualReset, "Local\\QuickFXHotkeyWatcher_Stop_" + myPid, out created)) {
                        while (_running) {
                            if (myStop.WaitOne(500)) {
                                _running = false;
                                if (_hookThreadId != 0) {
                                    PostThreadMessage(_hookThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
                                }
                                break;
                            }
                        }
                    }
                } catch {}
            });
            stopListener.IsBackground = true;
            stopListener.Start();
        } catch {}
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
                            int ignoreTyping = 1;
                            if (parts.Length >= 10) int.TryParse(parts[9], out ignoreTyping);
                            if (int.TryParse(parts[1], out vk) &&
                                int.TryParse(parts[2], out scan) &&
                                int.TryParse(parts[3], out ext) &&
                                int.TryParse(parts[4], out charCode) &&
                                int.TryParse(parts[5], out alt) &&
                                int.TryParse(parts[6], out ctrl) &&
                                int.TryParse(parts[7], out shift) &&
                                int.TryParse(parts[8], out onlyPremiere)) {
                                _paused = false;
                                ApplyConfig(vk, scan, ext == 1, charCode, alt == 1, ctrl == 1, shift == 1, onlyPremiere == 1, ignoreTyping == 1);
                            }
                        }
                    }
                }
            } catch {}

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

            int pollVk = _targetVk;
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
                IntPtr fgHwnd;
                uint fgTid;
                string procLower;
                if (ShouldTriggerForForeground(out fgHwnd, out fgTid, out procLower) &&
                    !IsUserTypingInPremiere(fgHwnd, fgTid, procLower)) {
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

    public static void Run(int vk, int scanCode, bool extended, int keyCharCode, bool reqAlt, bool reqCtrl, bool reqShift, bool onlyPremiere, bool ignoreWhileTyping, int parentPid) {
        ApplyConfig(vk, scanCode, extended, keyCharCode, reqAlt, reqCtrl, reqShift, onlyPremiere, ignoreWhileTyping);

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
        StartSingleInstanceGuard();
        StartCursorClickMonitorThread();
        StartStdinControlThread();

        if (_hookId == IntPtr.Zero) {
            RunPollingFallback(parentPid);
            return;
        }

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
    ($IgnoreWhileTyping -eq 1),
    $ParentPid
)
