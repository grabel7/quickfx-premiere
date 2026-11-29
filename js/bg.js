/**
 * QuickFX Background Daemon (runs invisibly when Premiere Pro launches).
 * Listens for the user's configured activation hotkey and toggles the compact console bar.
 */
(function () {
  "use strict";

  var csInterface = new CSInterface();
  if (!csInterface.isInCEP()) return;

  var cp = null;
  var path = null;
  try {
    var req = (window.cep_node && window.cep_node.require) ? window.cep_node.require : require;
    cp = req("child_process");
    path = req("path");
  } catch (e) {
    return;
  }

  var watcherProc = null;
  var consoleOpen = false;
  var lastTriggerTs = 0;

  function stopWatcher() {
    if (watcherProc) {
      try { watcherProc.kill(); } catch (e) {}
      watcherProc = null;
    }
  }

  function startWatcher() {
    stopWatcher();

    var cfg = QuickFXConfig.loadConfig();
    if (!cfg || !cfg.hotkey || !cfg.hotkey.vk) return;

    var extPath = csInterface.getSystemPath(SystemPath.EXTENSION);
    var scriptPath = path.join(extPath, "scripts", "hotkey-watcher.ps1");

    var args = [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle", "Hidden",
      "-ExecutionPolicy", "Bypass",
      "-File", scriptPath,
      "-KeyCode", String(cfg.hotkey.vk),
      "-Alt", cfg.hotkey.alt ? "1" : "0",
      "-Ctrl", cfg.hotkey.ctrl ? "1" : "0",
      "-Shift", cfg.hotkey.shift ? "1" : "0",
      "-OnlyPremiere", cfg.onlyPremiere ? "1" : "0",
      "-ParentPid", String(process.pid || 0)
    ];

    try {
      watcherProc = cp.spawn("powershell.exe", args, {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });

      watcherProc.stdout.on("data", function (chunk) {
        var text = String(chunk);
        if (text.indexOf("TRIGGER") !== -1) {
          var now = Date.now();
          if (now - lastTriggerTs < 220) return;
          lastTriggerTs = now;
          toggleConsole();
        }
      });

      watcherProc.on("exit", function () {
        watcherProc = null;
      });
    } catch (e) {}
  }

  function toggleConsole() {
    if (consoleOpen) {
      var ev = new CSEvent("com.quickfx.close", "APPLICATION");
      csInterface.dispatchEvent(ev);
    } else {
      csInterface.requestOpenExtension("com.quickfx.console", "");
    }
  }

  // Track whether the floating console bar is open or closed
  csInterface.addEventListener("com.quickfx.console.opened", function () {
    consoleOpen = true;
  });

  csInterface.addEventListener("com.quickfx.console.closed", function () {
    consoleOpen = false;
  });

  // Restart hotkey watcher immediately whenever Settings saves a new hotkey
  csInterface.addEventListener("com.quickfx.config.updated", function () {
    startWatcher();
  });

  window.addEventListener("beforeunload", stopWatcher);

  startWatcher();
})();
