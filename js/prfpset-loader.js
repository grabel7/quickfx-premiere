/**
 * Auto-discovers and parses Adobe Premiere Pro's installed User Presets
 * from "Effect Presets and Custom Items.prfpset" (XML format).
 *
 * Premiere Pro .prfpset structure:
 *   <TreeItem> -> <TreeItemBase> -> <Name> + <Data ObjectRef="ID"/>
 *   <FilterPresetItem ObjectID="ID"> -> <FilterPresets> -> <FilterPreset ObjectRef="FP_ID"/>
 *   <FilterPreset ObjectID="FP_ID"> -> <FilterMatchName> + <Component ObjectRef="COMP_ID"/>
 *   <VideoFilterComponent ObjectID="COMP_ID"> -> <Component> -> <DisplayName> + <Params>
 *   <AudioFilterComponent ObjectID="COMP_ID"> -> <AudioComponent> -> <Component> -> <DisplayName> + <Params>
 */
(function (global) {
  "use strict";

  var CACHE_KEY = "quickfx_prfpset_parsed_cache_v2";

  var INTRINSIC_MATCH_NAMES = {
    "AE.ADBE Motion": true,
    "AE.ADBE Opacity": true,
    "AE.ADBE Time Remapping": true,
    "AE.ADBE Volume": true,
    "ADBE Motion": true,
    "ADBE Opacity": true,
    "ADBE Volume": true
  };

  function getNodeModules() {
    if (typeof window.cep_node !== "undefined" && window.cep_node.require) {
      return {
        fs: window.cep_node.require("fs"),
        path: window.cep_node.require("path"),
        os: window.cep_node.require("os")
      };
    }
    if (typeof require === "function") {
      try {
        return {
          fs: require("fs"),
          path: require("path"),
          os: require("os")
        };
      } catch (e) {}
    }
    return null;
  }

  /**
   * Finds all "Effect Presets and Custom Items.prfpset" files under Documents\Adobe\Premiere Pro\
   * and returns the best match (prefers matching Premiere major version, then most recently modified).
   */
  function findPremierePresetFiles(csInterface, appVersion) {
    var mod = getNodeModules();
    if (!mod) return [];

    var fs = mod.fs;
    var path = mod.path;
    var os = mod.os;

    var candidateRoots = [];
    try {
      if (csInterface && csInterface.isInCEP()) {
        var docs = csInterface.getSystemPath(SystemPath.MY_DOCUMENTS);
        if (docs) candidateRoots.push(path.join(docs, "Adobe", "Premiere Pro"));
      }
    } catch (e) {}

    var home = os.homedir();
    candidateRoots.push(path.join(home, "Documents", "Adobe", "Premiere Pro"));
    candidateRoots.push(path.join(home, "OneDrive", "Documents", "Adobe", "Premiere Pro"));
    candidateRoots.push(path.join(home, "OneDrive", "Documentos", "Adobe", "Premiere Pro"));

    var seenRoots = {};
    var foundFiles = [];

    for (var r = 0; r < candidateRoots.length; r++) {
      var root = candidateRoots[r];
      if (!root || seenRoots[root.toLowerCase()]) continue;
      seenRoots[root.toLowerCase()] = true;

      if (!fs.existsSync(root)) continue;

      var versionDirs = [];
      try {
        versionDirs = fs.readdirSync(root);
      } catch (e1) { continue; }

      for (var v = 0; v < versionDirs.length; v++) {
        var verDir = path.join(root, versionDirs[v]);
        var stat = null;
        try { stat = fs.statSync(verDir); } catch (e2) {}
        if (!stat || !stat.isDirectory()) continue;

        var subItems = [];
        try { subItems = fs.readdirSync(verDir); } catch (e3) { continue; }

        for (var s = 0; s < subItems.length; s++) {
          var subPath = path.join(verDir, subItems[s]);
          var subStat = null;
          try { subStat = fs.statSync(subPath); } catch (e4) {}
          if (!subStat) continue;

          if (subStat.isDirectory() && subItems[s].indexOf("Profile-") === 0) {
            var presetFile = path.join(subPath, "Effect Presets and Custom Items.prfpset");
            if (fs.existsSync(presetFile)) {
              try {
                var fStat = fs.statSync(presetFile);
                foundFiles.push({
                  filePath: presetFile,
                  versionDir: versionDirs[v],
                  mtimeMs: fStat.mtimeMs || 0
                });
              } catch (e5) {}
            }
          }
        }
      }
    }

    var targetMajor = "";
    if (appVersion) {
      var parts = String(appVersion).split(".");
      if (parts.length > 0) targetMajor = parts[0];
    }

    foundFiles.sort(function (a, b) {
      var aMatch = targetMajor && a.versionDir.indexOf(targetMajor + ".") === 0 ? 1 : 0;
      var bMatch = targetMajor && b.versionDir.indexOf(targetMajor + ".") === 0 ? 1 : 0;
      if (bMatch !== aMatch) return bMatch - aMatch;
      return b.mtimeMs - a.mtimeMs;
    });

    return foundFiles;
  }

  function directChildText(el, tagName) {
    if (!el) return "";
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 1 && n.tagName === tagName) {
        return (n.textContent || "").trim();
      }
    }
    return "";
  }

  function directChildEl(el, tagName) {
    if (!el) return null;
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 1 && n.tagName === tagName) {
        return n;
      }
    }
    return null;
  }

  function parseParamValue(rawToken, isPoint) {
    if (rawToken === undefined || rawToken === null || rawToken === "") return null;
    var s = String(rawToken).trim();
    if (isPoint || s.indexOf(":") !== -1) {
      var xy = s.split(":");
      if (xy.length >= 2) {
        var x = parseFloat(xy[0]);
        var y = parseFloat(xy[1]);
        if (!isNaN(x) && !isNaN(y)) return [x, y];
      }
      return null;
    }
    if (s === "true") return true;
    if (s === "false") return false;
    var num = parseFloat(s);
    if (!isNaN(num)) return num;
    return null;
  }

  function parseKeyframeString(kfStr, isPoint) {
    if (!kfStr) return [];
    var entries = kfStr.split(";");
    var list = [];
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i].trim();
      if (!entry) continue;
      var cols = entry.split(",");
      if (cols.length < 2) continue;
      var ticks = parseFloat(cols[0]);
      var val = parseParamValue(cols[1], isPoint);
      if (!isNaN(ticks) && val !== null) {
        list.push({
          ticks: ticks,
          seconds: ticks / 254016000000,
          value: val
        });
      }
    }
    return list;
  }

  function findInnerComponent(compEl) {
    if (!compEl) return null;
    var direct = directChildEl(compEl, "Component");
    if (direct) return direct;
    var audioComp = directChildEl(compEl, "AudioComponent");
    if (audioComp) {
      var audioInner = directChildEl(audioComp, "Component");
      if (audioInner) return audioInner;
    }
    var videoComp = directChildEl(compEl, "VideoComponent");
    if (videoComp) {
      var videoInner = directChildEl(videoComp, "Component");
      if (videoInner) return videoInner;
    }
    return compEl;
  }

  function extractParamsFromComponent(compEl, innerComp, idMap, anchorInTicks) {
    var props = [];
    var paramsContainer = directChildEl(innerComp, "Params") || directChildEl(compEl, "Params");
    if (!paramsContainer) return props;

    for (var i = 0; i < paramsContainer.childNodes.length; i++) {
      var refNode = paramsContainer.childNodes[i];
      if (refNode.nodeType !== 1) continue;
      var paramId = refNode.getAttribute("ObjectRef");
      var paramEl = paramId ? idMap[paramId] : refNode;
      if (!paramEl) continue;

      var tag = paramEl.tagName || "";
      var isPoint = tag.indexOf("Point") !== -1;
      var name = directChildText(paramEl, "Name");
      if (!name) continue;

      // Skip huge uint64 color blobs (ParameterControlType 5) which ExtendScript setValue expects as [a,r,g,b]
      var ctrlType = directChildText(paramEl, "ParameterControlType");
      if (ctrlType === "5") continue;

      var startKf = directChildText(paramEl, "StartKeyframe");
      var keyframesStr = directChildText(paramEl, "Keyframes");

      var value = null;
      if (startKf) {
        var cols = startKf.split(",");
        if (cols.length >= 2) {
          value = parseParamValue(cols[1], isPoint);
        }
      }

      var keyframes = parseKeyframeString(keyframesStr, isPoint);
      if (value === null && keyframes.length > 0) {
        value = keyframes[0].value;
      }

      if (value !== null || keyframes.length > 0) {
        var propObj = { name: name, value: value };
        if (keyframes.length > 1) {
          var baseSec = anchorInTicks > 0 ? (anchorInTicks / 254016000000) : keyframes[0].seconds;
          propObj.keyframes = keyframes.map(function (kf) {
            var offset = kf.seconds - baseSec;
            if (offset < 0) offset = kf.seconds - keyframes[0].seconds;
            return { offset: offset, value: kf.value };
          });
        }
        props.push(propObj);
      }
    }

    return props;
  }

  /**
   * Parses a Premiere Pro .prfpset XML string into QuickFX preset objects.
   */
  function parsePrfpsetXML(xmlString) {
    if (!xmlString || typeof xmlString !== "string") return [];

    var parser = new DOMParser();
    var doc = parser.parseFromString(xmlString, "text/xml");
    if (!doc || doc.getElementsByTagName("parsererror").length > 0) {
      return [];
    }

    // Build ObjectID -> Element map
    var idMap = {};
    var allEls = doc.getElementsByTagName("*");
    for (var i = 0; i < allEls.length; i++) {
      var el = allEls[i];
      var oid = el.getAttribute("ObjectID");
      if (oid) idMap[oid] = el;
    }

    var presets = [];
    var seenNames = {};

    // In Premiere Pro .prfpset XML, each preset is a <TreeItem> whose <TreeItemBase>
    // has <Name> and <Data ObjectRef="..."/> pointing to a <FilterPresetItem>.
    var treeItems = doc.getElementsByTagName("TreeItem");
    for (var t = 0; t < treeItems.length; t++) {
      var treeEl = treeItems[t];
      var baseEl = directChildEl(treeEl, "TreeItemBase");
      if (!baseEl) continue;

      var presetName = directChildText(baseEl, "Name");
      var dataEl = directChildEl(baseEl, "Data");
      var dataRef = dataEl ? dataEl.getAttribute("ObjectRef") : null;
      if (!presetName || !dataRef) continue;

      var itemEl = idMap[dataRef];
      if (!itemEl || itemEl.tagName !== "FilterPresetItem") continue;

      var steps = [];
      var fpList = directChildEl(itemEl, "FilterPresets");
      var fpRefs = [];

      if (fpList) {
        for (var c = 0; c < fpList.childNodes.length; c++) {
          var child = fpList.childNodes[c];
          if (child.nodeType === 1 && child.getAttribute("ObjectRef")) {
            fpRefs.push(child.getAttribute("ObjectRef"));
          }
        }
      } else {
        var singleFp = directChildEl(itemEl, "FilterPreset");
        if (singleFp && singleFp.getAttribute("ObjectRef")) {
          fpRefs.push(singleFp.getAttribute("ObjectRef"));
        }
      }

      for (var f = 0; f < fpRefs.length; f++) {
        var fpEl = idMap[fpRefs[f]];
        if (!fpEl) continue;

        var compRefEl = directChildEl(fpEl, "Component");
        var compEl = compRefEl && compRefEl.getAttribute("ObjectRef")
          ? idMap[compRefEl.getAttribute("ObjectRef")]
          : compRefEl;
        if (!compEl) continue;

        var compTag = compEl.tagName || "";
        var innerComp = findInnerComponent(compEl);
        var displayName = directChildText(innerComp, "DisplayName") || directChildText(compEl, "DisplayName");
        var matchName =
          directChildText(compEl, "MatchName") ||
          directChildText(fpEl, "FilterMatchName") ||
          directChildText(innerComp, "MatchName");

        if (!displayName && !matchName) continue;

        var category = compTag.indexOf("Audio") !== -1 ? "audio" : "video";
        var intrinsicFlag = directChildText(innerComp, "Intrinsic") === "true";
        var isIntrinsic = intrinsicFlag || !!INTRINSIC_MATCH_NAMES[matchName];
        var anchorInTicks = parseFloat(directChildText(fpEl, "AnchorInPoint")) || 0;
        var properties = extractParamsFromComponent(compEl, innerComp, idMap, anchorInTicks);

        steps.push({
          name: displayName || matchName,
          matchName: matchName || "",
          category: category,
          isIntrinsic: isIntrinsic,
          properties: properties
        });
      }

      if (steps.length > 0) {
        var uniqueKey = presetName.toLowerCase();
        if (seenNames[uniqueKey]) continue;
        seenNames[uniqueKey] = true;

        var summary = steps.map(function (s) { return s.name; }).join(" + ");
        presets.push({
          id: "prfpset_" + t + "_" + presetName.replace(/[^a-zA-Z0-9]/g, "_"),
          name: presetName,
          subtitle: summary,
          source: "premiere",
          builtin: true,
          steps: steps
        });
      }
    }

    return presets;
  }

  /**
   * Loads all installed Premiere Pro presets from disk automatically (with mtime cache).
   */
  function loadPremierePresets(csInterface, appVersion, forceReload) {
    var mod = getNodeModules();
    if (!mod) {
      return { ok: false, presets: [], filePath: null };
    }

    var files = findPremierePresetFiles(csInterface, appVersion);
    if (files.length === 0) {
      return { ok: true, presets: [], filePath: null };
    }

    var primary = files[0];

    // Use cached parsed presets if the .prfpset file hasn't changed on disk
    if (!forceReload) {
      try {
        var cached = JSON.parse(localStorage.getItem(CACHE_KEY));
        if (
          cached &&
          cached.filePath === primary.filePath &&
          cached.mtimeMs === primary.mtimeMs &&
          Array.isArray(cached.presets)
        ) {
          return {
            ok: true,
            presets: cached.presets,
            filePath: primary.filePath,
            versionDir: primary.versionDir
          };
        }
      } catch (eCache) {}
    }

    try {
      var xml = mod.fs.readFileSync(primary.filePath, "utf8");
      var parsed = parsePrfpsetXML(xml);
      try {
        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({
            filePath: primary.filePath,
            mtimeMs: primary.mtimeMs,
            presets: parsed
          })
        );
      } catch (eSave) {}
      return {
        ok: true,
        presets: parsed,
        filePath: primary.filePath,
        versionDir: primary.versionDir
      };
    } catch (e) {
      return { ok: false, presets: [], filePath: primary.filePath, error: String(e) };
    }
  }

  global.PremierePresetLoader = {
    findPremierePresetFiles: findPremierePresetFiles,
    parsePrfpsetXML: parsePrfpsetXML,
    loadPremierePresets: loadPremierePresets
  };
})(window);
