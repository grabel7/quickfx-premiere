/**
 * Self-contained Adobe CEP CSInterface bridge for QuickFX.
 * Supports evalScript, CSEvent messaging, requestOpenExtension, and resizeContent.
 */
(function (global) {
  "use strict";

  var SystemPath = {
    USER_DATA: "userData",
    COMMON_FILES: "commonFiles",
    MY_DOCUMENTS: "myDocuments",
    APPLICATION: "application",
    EXTENSION: "extension",
    HOST_APPLICATION: "hostApplication"
  };

  function CSEvent(type, scope, appId, extensionId) {
    this.type = type;
    this.scope = scope || "APPLICATION";
    this.appId = appId || "";
    this.extensionId = extensionId || "";
    this.data = "";
  }

  function CSInterface() {
    this.hostEnvironment = this.getHostEnvironment();
  }

  CSInterface.prototype.isInCEP = function () {
    return typeof window.__adobe_cep__ !== "undefined";
  };

  CSInterface.prototype.getHostEnvironment = function () {
    if (!this.isInCEP()) return null;
    try {
      return JSON.parse(window.__adobe_cep__.getHostEnvironment());
    } catch (e) {
      return null;
    }
  };

  CSInterface.prototype.getApplicationID = function () {
    if (this.hostEnvironment && this.hostEnvironment.appId) {
      return this.hostEnvironment.appId;
    }
    return "";
  };

  CSInterface.prototype.getExtensionID = function () {
    if (!this.isInCEP()) return "";
    return window.__adobe_cep__.getExtensionId();
  };

  CSInterface.prototype.evalScript = function (script, callback) {
    if (!this.isInCEP()) {
      if (typeof callback === "function") {
        callback("EvalScript error: Not running inside Adobe CEP");
      }
      return;
    }
    window.__adobe_cep__.evalScript(script, callback || function () {});
  };

  CSInterface.prototype.closeExtension = function () {
    if (this.isInCEP()) {
      window.__adobe_cep__.closeExtension();
    }
  };

  CSInterface.prototype.requestOpenExtension = function (extensionId, params) {
    if (this.isInCEP()) {
      window.__adobe_cep__.requestOpenExtension(extensionId, params || "");
    }
  };

  CSInterface.prototype.resizeContent = function (width, height) {
    if (this.isInCEP() && window.__adobe_cep__.resizeContent) {
      window.__adobe_cep__.resizeContent(width, height);
    }
  };

  CSInterface.prototype.dispatchEvent = function (event) {
    if (!this.isInCEP()) return;
    if (!event.appId) {
      event.appId = this.getApplicationID();
    }
    if (!event.extensionId) {
      event.extensionId = this.getExtensionID();
    }
    if (typeof event.data === "object") {
      event.data = JSON.stringify(event.data);
    }
    window.__adobe_cep__.dispatchEvent(event);
  };

  CSInterface.prototype.addEventListener = function (type, listener, obj) {
    if (this.isInCEP()) {
      window.__adobe_cep__.addEventListener(type, listener, obj);
    }
  };

  CSInterface.prototype.removeEventListener = function (type, listener, obj) {
    if (this.isInCEP()) {
      window.__adobe_cep__.removeEventListener(type, listener, obj);
    }
  };

  CSInterface.prototype.getSystemPath = function (pathType) {
    if (!this.isInCEP()) return "";
    var path = decodeURI(window.__adobe_cep__.getSystemPath(pathType));
    var os = this.getOSInformation();
    if (os.indexOf("Windows") >= 0) {
      path = path.replace("file:///", "");
    } else if (os.indexOf("Mac") >= 0) {
      path = path.replace("file://", "");
    }
    return path;
  };

  CSInterface.prototype.getOSInformation = function () {
    var ua = navigator.userAgent;
    if (navigator.platform === "Win32" || navigator.platform === "Windows") return "Windows";
    if (navigator.platform === "MacIntel" || navigator.platform === "Macintosh" || ua.indexOf("Mac") >= 0) return "Mac OS";
    return "Unknown OS";
  };

  global.SystemPath = SystemPath;
  global.CSEvent = CSEvent;
  global.CSInterface = CSInterface;
})(window);
