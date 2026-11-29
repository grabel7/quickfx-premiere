/**
 * QuickFX Console — Adobe Premiere Pro ExtendScript Backend (ES3-compatible)
 * Bridges the CEP Command Console UI with Premiere Pro DOM + QE DOM.
 */

var QuickFX = (function () {
  var qeEnabled = false;

  function ensureQE() {
    if (!qeEnabled) {
      try {
        app.enableQE();
        qeEnabled = (typeof qe !== "undefined" && qe !== null);
      } catch (e) {
        qeEnabled = false;
      }
    }
    return qeEnabled;
  }

  // ES3-safe JSON serializer
  function escapeStr(s) {
    return String(s)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t");
  }

  function toJSON(val) {
    if (val === null || val === undefined) {
      return "null";
    }
    var t = typeof val;
    if (t === "number") {
      return isFinite(val) ? String(val) : "null";
    }
    if (t === "boolean") {
      return val ? "true" : "false";
    }
    if (t === "string") {
      return '"' + escapeStr(val) + '"';
    }
    if (val instanceof Array) {
      var arrParts = [];
      for (var i = 0; i < val.length; i++) {
        arrParts.push(toJSON(val[i]));
      }
      return "[" + arrParts.join(",") + "]";
    }
    if (t === "object") {
      var objParts = [];
      for (var k in val) {
        if (val.hasOwnProperty(k)) {
          var v = val[k];
          if (typeof v !== "function" && typeof v !== "undefined") {
            objParts.push('"' + escapeStr(k) + '":' + toJSON(v));
          }
        }
      }
      return "{" + objParts.join(",") + "}";
    }
    return "null";
  }

  function parseJSON(str) {
    if (!str || typeof str !== "string") {
      return null;
    }
    try {
      return eval("(" + str + ")");
    } catch (e) {
      return null;
    }
  }

  function isIntrinsicMatchName(matchName) {
    if (!matchName) return false;
    var m = String(matchName);
    return (
      m === "AE.ADBE Motion" ||
      m === "AE.ADBE Opacity" ||
      m === "AE.ADBE Time Remapping" ||
      m === "AE.ADBE Volume" ||
      m === "ADBE Motion" ||
      m === "ADBE Opacity" ||
      m === "ADBE Volume"
    );
  }

  // Collect all selected clips in the active sequence
  function getSelectedClips(seq) {
    var result = { video: [], audio: [] };
    if (!seq) return result;

    var t, c, track, clip;
    for (t = 0; t < seq.videoTracks.numTracks; t++) {
      track = seq.videoTracks[t];
      for (c = 0; c < track.clips.numItems; c++) {
        clip = track.clips[c];
        if (clip && clip.isSelected()) {
          result.video.push({ clip: clip, trackIndex: t, clipIndex: c });
        }
      }
    }

    for (t = 0; t < seq.audioTracks.numTracks; t++) {
      track = seq.audioTracks[t];
      for (c = 0; c < track.clips.numItems; c++) {
        clip = track.clips[c];
        if (clip && clip.isSelected()) {
          result.audio.push({ clip: clip, trackIndex: t, clipIndex: c });
        }
      }
    }

    return result;
  }

  // Find matching QE TrackItem for a Standard DOM clip
  function findQEClip(qeSeq, isVideo, trackIndex, stdClip) {
    if (!qeSeq || !stdClip) return null;
    var qeTrack = isVideo
      ? qeSeq.getVideoTrackAt(trackIndex)
      : qeSeq.getAudioTrackAt(trackIndex);
    if (!qeTrack) return null;

    var targetStart = String(stdClip.start.ticks);
    var targetEnd = String(stdClip.end.ticks);
    var numItems = qeTrack.numItems;

    for (var i = 0; i < numItems; i++) {
      var item = qeTrack.getItemAt(i);
      if (!item || item.type === "Empty") continue;
      try {
        if (
          String(item.start.ticks) === targetStart &&
          String(item.end.ticks) === targetEnd
        ) {
          return item;
        }
      } catch (e) {}
    }

    // Fallback: match by start ticks only
    for (var j = 0; j < numItems; j++) {
      var item2 = qeTrack.getItemAt(j);
      if (!item2 || item2.type === "Empty") continue;
      try {
        if (String(item2.start.ticks) === targetStart) {
          return item2;
        }
      } catch (e2) {}
    }

    return null;
  }

  // Apply parameter overrides (static values or keyframes) to the latest matching component on a clip
  function applyComponentParams(stdClip, effectName, matchName, props) {
    if (!stdClip || !props || props.length === 0) return;
    var comps = stdClip.components;
    if (!comps) return;

    var targetComp = null;
    // Search backwards so we target the most recently added instance of this effect
    for (var i = comps.numItems - 1; i >= 0; i--) {
      var comp = comps[i];
      if (!comp) continue;
      if (
        (matchName && comp.matchName === matchName) ||
        comp.displayName === effectName
      ) {
        targetComp = comp;
        break;
      }
    }
    if (!targetComp) return;

    var clipInSec = 0;
    try {
      if (stdClip.inPoint && typeof stdClip.inPoint.seconds === "number") {
        clipInSec = stdClip.inPoint.seconds;
      }
    } catch (eIn) {}

    for (var p = 0; p < props.length; p++) {
      var spec = props[p];
      if (!spec) continue;
      for (var j = 0; j < targetComp.properties.numItems; j++) {
        var prop = targetComp.properties[j];
        if (!prop) continue;
        if (
          prop.displayName === spec.name ||
          (spec.index !== undefined && j === spec.index)
        ) {
          try {
            if (spec.keyframes && spec.keyframes.length > 1) {
              prop.setTimeVarying(true);
              for (var k = 0; k < spec.keyframes.length; k++) {
                var kf = spec.keyframes[k];
                var kfTime = clipInSec + (kf.offset || 0);
                prop.addKey(kfTime);
                prop.setValueAtKey(kfTime, kf.value, true);
              }
            } else if (spec.value !== undefined && spec.value !== null) {
              prop.setValue(spec.value, true);
            }
          } catch (e) {}
          break;
        }
      }
    }
  }

  function resolveVideoEffect(name) {
    var fx = qe.project.getVideoEffectByName(name);
    if (fx && fx.name) return fx;
    try {
      var list = qe.project.getVideoEffectList();
      var low = String(name).toLowerCase();
      for (var i = 0; i < list.length; i++) {
        if (String(list[i]).toLowerCase() === low) {
          fx = qe.project.getVideoEffectByName(list[i]);
          if (fx && fx.name) return fx;
        }
      }
    } catch (e) {}
    return null;
  }

  function resolveAudioEffect(name) {
    var fx = qe.project.getAudioEffectByName(name);
    if (fx && fx.name) return fx;
    try {
      var list = qe.project.getAudioEffectList();
      var low = String(name).toLowerCase();
      for (var i = 0; i < list.length; i++) {
        if (String(list[i]).toLowerCase() === low) {
          fx = qe.project.getAudioEffectByName(list[i]);
          if (fx && fx.name) return fx;
        }
      }
    } catch (e) {}
    return null;
  }

  function applySingleEffectToSelection(seq, qeSeq, selection, step) {
    var applied = 0;
    var cat = step.category || "video";
    var name = step.name;
    var isIntrinsic = !!step.isIntrinsic || isIntrinsicMatchName(step.matchName);

    if (cat === "video") {
      if (selection.video.length === 0) {
        return { ok: false, applied: 0, error: "Nenhum clipe de vídeo selecionado." };
      }
      var vFx = null;
      if (!isIntrinsic) {
        vFx = resolveVideoEffect(name);
        if (!vFx || !vFx.name) {
          return { ok: false, applied: 0, error: 'Efeito de vídeo não encontrado: "' + name + '"' };
        }
      }
      for (var i = 0; i < selection.video.length; i++) {
        var entry = selection.video[i];
        if (!isIntrinsic) {
          var qeClip = findQEClip(qeSeq, true, entry.trackIndex, entry.clip);
          if (qeClip) {
            try {
              qeClip.addVideoEffect(vFx);
              applied++;
            } catch (e) {}
          }
        } else {
          applied++;
        }
        if (step.properties && step.properties.length > 0) {
          applyComponentParams(entry.clip, name, step.matchName, step.properties);
        }
      }
      return { ok: applied > 0, applied: applied };
    }

    if (cat === "audio") {
      if (selection.audio.length === 0) {
        return { ok: false, applied: 0, error: "Nenhum clipe de áudio selecionado." };
      }
      var aFx = null;
      if (!isIntrinsic) {
        aFx = resolveAudioEffect(name);
        if (!aFx || !aFx.name) {
          return { ok: false, applied: 0, error: 'Efeito de áudio não encontrado: "' + name + '"' };
        }
      }
      for (var j = 0; j < selection.audio.length; j++) {
        var aEntry = selection.audio[j];
        if (!isIntrinsic) {
          var qeAClip = findQEClip(qeSeq, false, aEntry.trackIndex, aEntry.clip);
          if (qeAClip) {
            try {
              qeAClip.addAudioEffect(aFx);
              applied++;
            } catch (e2) {}
          }
        } else {
          applied++;
        }
        if (step.properties && step.properties.length > 0) {
          applyComponentParams(aEntry.clip, name, step.matchName, step.properties);
        }
      }
      return { ok: applied > 0, applied: applied };
    }

    if (cat === "vtransition") {
      if (selection.video.length === 0) {
        return { ok: false, applied: 0, error: "Nenhum clipe de vídeo selecionado." };
      }
      var vt = qe.project.getVideoTransitionByName(name);
      if (!vt || !vt.name) {
        return { ok: false, applied: 0, error: 'Transição de vídeo não encontrada: "' + name + '"' };
      }
      var pos = step.position || "both";
      for (var k = 0; k < selection.video.length; k++) {
        var vEntry = selection.video[k];
        var qeVClip = findQEClip(qeSeq, true, vEntry.trackIndex, vEntry.clip);
        if (qeVClip) {
          try {
            if (pos === "start" || pos === "both") {
              qeVClip.addTransition(vt, true);
            }
            if (pos === "end" || pos === "both") {
              qeVClip.addTransition(vt, false);
            }
            applied++;
          } catch (e3) {}
        }
      }
      return { ok: applied > 0, applied: applied };
    }

    if (cat === "atransition") {
      if (selection.audio.length === 0) {
        return { ok: false, applied: 0, error: "Nenhum clipe de áudio selecionado." };
      }
      var at = qe.project.getAudioTransitionByName(name);
      if (!at || !at.name) {
        return { ok: false, applied: 0, error: 'Transição de áudio não encontrada: "' + name + '"' };
      }
      var aPos = step.position || "both";
      for (var m = 0; m < selection.audio.length; m++) {
        var audEntry = selection.audio[m];
        var qeAudClip = findQEClip(qeSeq, false, audEntry.trackIndex, audEntry.clip);
        if (qeAudClip) {
          try {
            if (aPos === "start" || aPos === "both") {
              qeAudClip.addTransition(at, true);
            }
            if (aPos === "end" || aPos === "both") {
              qeAudClip.addTransition(at, false);
            }
            applied++;
          } catch (e4) {}
        }
      }
      return { ok: applied > 0, applied: applied };
    }

    return { ok: false, applied: 0, error: "Categoria desconhecida: " + cat };
  }

  return {
    getEnvironmentInfo: function () {
      try {
        var seq = app.project ? app.project.activeSequence : null;
        var sel = getSelectedClips(seq);
        return toJSON({
          ok: true,
          appVersion: app.version || "",
          sequenceName: seq ? seq.name : null,
          videoSelected: sel.video.length,
          audioSelected: sel.audio.length,
          totalSelected: sel.video.length + sel.audio.length
        });
      } catch (e) {
        return toJSON({ ok: false, error: String(e) });
      }
    },

    getAllEffects: function () {
      try {
        if (!ensureQE()) {
          return toJSON({ ok: false, error: "Não foi possível ativar o QE DOM do Premiere." });
        }

        var videoEffects = [];
        var audioEffects = [];
        var videoTransitions = [];
        var audioTransitions = [];

        try {
          var vList = qe.project.getVideoEffectList();
          if (vList) {
            for (var i = 0; i < vList.length; i++) {
              if (vList[i]) videoEffects.push(String(vList[i]));
            }
          }
        } catch (e1) {}

        try {
          var aList = qe.project.getAudioEffectList();
          if (aList) {
            for (var j = 0; j < aList.length; j++) {
              if (aList[j]) audioEffects.push(String(aList[j]));
            }
          }
        } catch (e2) {}

        try {
          var vtList = qe.project.getVideoTransitionList();
          if (vtList) {
            for (var k = 0; k < vtList.length; k++) {
              if (vtList[k]) videoTransitions.push(String(vtList[k]));
            }
          }
        } catch (e3) {}

        try {
          var atList = qe.project.getAudioTransitionList();
          if (atList) {
            for (var m = 0; m < atList.length; m++) {
              if (atList[m]) audioTransitions.push(String(atList[m]));
            }
          }
        } catch (e4) {}

        return toJSON({
          ok: true,
          videoEffects: videoEffects,
          audioEffects: audioEffects,
          videoTransitions: videoTransitions,
          audioTransitions: audioTransitions
        });
      } catch (e) {
        return toJSON({ ok: false, error: String(e) });
      }
    },

    applyEffect: function (payloadStr) {
      try {
        var payload = parseJSON(payloadStr);
        if (!payload || !payload.name) {
          return toJSON({ ok: false, error: "Parâmetros inválidos." });
        }

        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) {
          return toJSON({ ok: false, error: "Nenhuma sequência ativa no Premiere." });
        }

        if (!ensureQE()) {
          return toJSON({ ok: false, error: "QE DOM indisponível." });
        }

        var qeSeq = qe.project.getActiveSequence();
        var selection = getSelectedClips(seq);
        var res = applySingleEffectToSelection(seq, qeSeq, selection, payload);

        if (!res.ok) {
          return toJSON({
            ok: false,
            error: res.error || "Não foi possível aplicar o efeito."
          });
        }

        return toJSON({
          ok: true,
          appliedCount: res.applied,
          message: '"' + payload.name + '" aplicado em ' + res.applied + " clipe(s)."
        });
      } catch (e) {
        return toJSON({ ok: false, error: String(e) });
      }
    },

    applyPreset: function (presetStr) {
      try {
        var preset = parseJSON(presetStr);
        if (!preset || !preset.steps || preset.steps.length === 0) {
          return toJSON({ ok: false, error: "Preset vazio ou inválido." });
        }

        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) {
          return toJSON({ ok: false, error: "Nenhuma sequência ativa no Premiere." });
        }

        if (!ensureQE()) {
          return toJSON({ ok: false, error: "QE DOM indisponível." });
        }

        var qeSeq = qe.project.getActiveSequence();
        var selection = getSelectedClips(seq);
        if (selection.video.length === 0 && selection.audio.length === 0) {
          return toJSON({ ok: false, error: "Selecione pelo menos um clipe na timeline." });
        }

        var totalApplied = 0;
        var errors = [];
        for (var s = 0; s < preset.steps.length; s++) {
          var res = applySingleEffectToSelection(seq, qeSeq, selection, preset.steps[s]);
          if (res.ok) {
            totalApplied += res.applied;
          } else if (res.error) {
            errors.push(res.error);
          }
        }

        if (totalApplied === 0) {
          return toJSON({
            ok: false,
            error: errors.length > 0 ? errors[0] : "Nenhum efeito do preset pôde ser aplicado."
          });
        }

        return toJSON({
          ok: true,
          appliedCount: totalApplied,
          message: 'Preset "' + preset.name + '" aplicado com sucesso!'
        });
      } catch (e) {
        return toJSON({ ok: false, error: String(e) });
      }
    },

    captureSelectedClipPreset: function (includeIntrinsic) {
      try {
        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) {
          return toJSON({ ok: false, error: "Nenhuma sequência ativa." });
        }

        var sel = getSelectedClips(seq);
        var target = null;
        var category = "video";

        if (sel.video.length > 0) {
          target = sel.video[0].clip;
          category = "video";
        } else if (sel.audio.length > 0) {
          target = sel.audio[0].clip;
          category = "audio";
        } else {
          return toJSON({ ok: false, error: "Selecione um clipe na timeline para capturar seus efeitos." });
        }

        var steps = [];
        var comps = target.components;
        for (var i = 0; i < comps.numItems; i++) {
          var comp = comps[i];
          if (!comp) continue;

          var intrinsic = isIntrinsicMatchName(comp.matchName);
          if (intrinsic && !includeIntrinsic) {
            continue;
          }

          var props = [];
          for (var j = 0; j < comp.properties.numItems; j++) {
            var prop = comp.properties[j];
            if (!prop) continue;
            try {
              var val = prop.getValue();
              var t = typeof val;
              if (
                t === "number" ||
                t === "boolean" ||
                t === "string" ||
                val instanceof Array
              ) {
                props.push({
                  name: String(prop.displayName),
                  index: j,
                  value: val
                });
              }
            } catch (eProp) {}
          }

          steps.push({
            name: String(comp.displayName),
            matchName: String(comp.matchName || ""),
            category: category,
            isIntrinsic: intrinsic,
            properties: props
          });
        }

        if (steps.length === 0) {
          return toJSON({
            ok: false,
            error: "O clipe selecionado não possui efeitos extras. (Dica: ative 'Incluir Movimento/Opacidade' para capturar transformações.)"
          });
        }

        return toJSON({
          ok: true,
          clipName: String(target.name || "Clipe"),
          steps: steps
        });
      } catch (e) {
        return toJSON({ ok: false, error: String(e) });
      }
    },

    runAction: function (actionId) {
      try {
        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) {
          return toJSON({ ok: false, error: "Nenhuma sequência ativa." });
        }

        var sel = getSelectedClips(seq);

        if (actionId === "reset_motion") {
          if (sel.video.length === 0) {
            return toJSON({ ok: false, error: "Selecione pelo menos um clipe de vídeo." });
          }
          for (var i = 0; i < sel.video.length; i++) {
            var clip = sel.video[i].clip;
            for (var c = 0; c < clip.components.numItems; c++) {
              var comp = clip.components[c];
              if (comp && (comp.matchName === "AE.ADBE Motion" || comp.matchName === "ADBE Motion")) {
                try { comp.properties[0].setValue([0.5, 0.5], true); } catch (e0) {}
                try { comp.properties[1].setValue(100, true); } catch (e1) {}
                try { comp.properties[4].setValue(0, true); } catch (e2) {}
                try { comp.properties[5].setValue([0.5, 0.5], true); } catch (e3) {}
              }
            }
          }
          return toJSON({ ok: true, message: "Movimento resetado em " + sel.video.length + " clipe(s)." });
        }

        if (actionId === "reset_opacity") {
          if (sel.video.length === 0) {
            return toJSON({ ok: false, error: "Selecione pelo menos um clipe de vídeo." });
          }
          for (var o = 0; o < sel.video.length; o++) {
            var oClip = sel.video[o].clip;
            for (var oc = 0; oc < oClip.components.numItems; oc++) {
              var oComp = oClip.components[oc];
              if (oComp && (oComp.matchName === "AE.ADBE Opacity" || oComp.matchName === "ADBE Opacity")) {
                try { oComp.properties[0].setValue(100, true); } catch (eO) {}
              }
            }
          }
          return toJSON({ ok: true, message: "Opacidade resetada para 100%." });
        }

        if (actionId === "scale_110" || actionId === "scale_120") {
          if (sel.video.length === 0) {
            return toJSON({ ok: false, error: "Selecione pelo menos um clipe de vídeo." });
          }
          var targetScale = actionId === "scale_110" ? 110 : 120;
          for (var s = 0; s < sel.video.length; s++) {
            var sClip = sel.video[s].clip;
            for (var sc = 0; sc < sClip.components.numItems; sc++) {
              var sComp = sClip.components[sc];
              if (sComp && (sComp.matchName === "AE.ADBE Motion" || sComp.matchName === "ADBE Motion")) {
                try { sComp.properties[1].setValue(targetScale, true); } catch (eS) {}
              }
            }
          }
          return toJSON({ ok: true, message: "Escala definida para " + targetScale + "% em " + sel.video.length + " clipe(s)." });
        }

        if (actionId === "toggle_enable") {
          var allClips = sel.video.concat(sel.audio);
          if (allClips.length === 0) {
            return toJSON({ ok: false, error: "Selecione pelo menos um clipe." });
          }
          for (var d = 0; d < allClips.length; d++) {
            try {
              allClips[d].clip.disabled = !allClips[d].clip.disabled;
            } catch (eD) {}
          }
          return toJSON({ ok: true, message: "Ativação alternada em " + allClips.length + " clipe(s)." });
        }

        if (actionId === "fade_in_out") {
          if (!ensureQE()) {
            return toJSON({ ok: false, error: "QE DOM indisponível." });
          }
          var qeSeq = qe.project.getActiveSequence();
          var count = 0;
          if (sel.video.length > 0) {
            var vRes = applySingleEffectToSelection(seq, qeSeq, sel, {
              name: "Cross Dissolve",
              category: "vtransition",
              position: "both"
            });
            count += vRes.applied;
          }
          if (sel.audio.length > 0) {
            var aRes = applySingleEffectToSelection(seq, qeSeq, sel, {
              name: "Constant Power",
              category: "atransition",
              position: "both"
            });
            count += aRes.applied;
          }
          if (count === 0) {
            return toJSON({ ok: false, error: "Selecione clipes de vídeo ou áudio na timeline." });
          }
          return toJSON({ ok: true, message: "Fade In/Out aplicado em " + count + " clipe(s)." });
        }

        if (actionId === "add_marker_green" || actionId === "add_marker_red") {
          var cti = seq.getPlayerPosition();
          var marker = seq.markers.createMarker(cti.seconds);
          marker.name = actionId === "add_marker_green" ? "OK / Bom Take" : "Revisar / Cortar";
          marker.setColorByIndex(actionId === "add_marker_green" ? 0 : 1);
          return toJSON({ ok: true, message: "Marcador adicionado na agulha." });
        }

        if (actionId.indexOf("label_") === 0) {
          var colorIdx = parseInt(actionId.replace("label_", ""), 10);
          var labelClips = sel.video.concat(sel.audio);
          if (labelClips.length === 0) {
            return toJSON({ ok: false, error: "Selecione pelo menos um clipe." });
          }
          var labeled = 0;
          for (var l = 0; l < labelClips.length; l++) {
            try {
              if (labelClips[l].clip.projectItem) {
                labelClips[l].clip.projectItem.setColorLabel(colorIdx);
                labeled++;
              }
            } catch (eL) {}
          }
          return toJSON({ ok: true, message: "Cor do rótulo atualizada em " + labeled + " item(ns)." });
        }

        return toJSON({ ok: false, error: "Ação desconhecida: " + actionId });
      } catch (e) {
        return toJSON({ ok: false, error: String(e) });
      }
    }
  };
})();
