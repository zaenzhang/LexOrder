/* WPS desktop JS add-in bootstrap. This file is deliberately a classic script. */
(function () {
  "use strict";

  // Keep native pane IDs, not launch credentials, in this browser's memory.
  var panes = [];

  function application() {
    var app = window.Application || window.wps;
    // Older runtimes can expose Writer on Application and add-in methods on wps.
    if ((!app || typeof app.CreateTaskPane !== "function" || typeof app.GetTaskPane !== "function") && window.wps) {
      app = window.wps;
    }
    if (!app || typeof app.CreateTaskPane !== "function" || typeof app.GetTaskPane !== "function") {
      throw new Error("WPS_TASKPANE_UNAVAILABLE");
    }
    return app;
  }

  function writerApplication() {
    var root = window.Application || window.wps;
    if (!root) throw new Error("WPS_DOCUMENT_UNAVAILABLE");
    // The official legacy wps-jsapi separates the add-in root from Writer's model.
    return typeof root.WpsApplication === "function" ? root.WpsApplication() : root;
  }

  function documentKey(doc) {
    var fullName = doc.FullName;
    if (typeof fullName === "string" && fullName.length > 0) return fullName;
    var name = doc.Name;
    if (typeof name === "string" && name.length > 0) return name;
    throw new Error("WPS_DOCUMENT_UNAVAILABLE");
  }

  function getLivePane(app, writer, entry) {
    var pane = null;
    try {
      pane = app.GetTaskPane(entry.id);
      if (!pane) return null;
      if (typeof writer.IsObjectValid === "function" && !writer.IsObjectValid(entry.document)) {
        pane.Delete();
        return null;
      }
      // Reading a closed native document can throw even on hosts without IsObjectValid.
      documentKey(entry.document);
      return typeof pane.Visible === "boolean" ? pane : null;
    } catch (_error) {
      try {
        if (pane) pane.Delete();
      } catch (_deleteError) {
        // The pane may already have been deleted by WPS.
      }
      return null;
    }
  }

  function showFailure() {
    var message = "无法打开律迹侧边栏。请先在 WPS 文字中打开文档，并确认律迹正在运行、加载项地址可以访问，然后重试。";
    // Do not display or log a native exception: it may contain a launch URL.
    try {
      var app = window.Application || window.wps;
      if (app && typeof app.alert === "function") {
        app.alert(message);
        return;
      }
    } catch (_error) {
      // Use the add-in browser's ordinary error notification if native alert failed.
    }
    window.alert(message);
  }

  function openPane(url, reconnect) {
    var app = application();
    var writer = writerApplication();
    if (!writer) throw new Error("WPS_DOCUMENT_UNAVAILABLE");
    var doc = writer.ActiveDocument;
    if (!doc) throw new Error("WPS_DOCUMENT_UNAVAILABLE");
    var key = documentKey(doc);
    var current = null;
    var currentEntry = null;
    var live = [];

    for (var index = 0; index < panes.length; index += 1) {
      var entry = panes[index];
      var pane = getLivePane(app, writer, entry);
      if (!pane) continue;
      live.push(entry);
      if (entry.document === doc || documentKey(entry.document) === key) {
        current = pane;
        currentEntry = entry;
      } else {
        pane.Visible = false;
      }
    }
    panes = live;

    if (!current) {
      current = app.CreateTaskPane(url, "律迹");
      if (!current || typeof current.ID !== "number") throw new Error("WPS_TASKPANE_CREATION_FAILED");
      panes.push({ document: doc, id: current.ID });
    } else {
      // Re-read the current native object after Save As / host wrapper recreation.
      currentEntry.document = doc;
      if (reconnect) current.Navigate(url);
    }
    current.Visible = true;
    return true;
  }

  window.LexorderOnLoad = function () {
    return true;
  };

  window.LexorderOpenTaskPane = function () {
    try {
      // Deployment root: /word-addin/wps/. The React page is a sibling, not an iframe.
      return openPane(new URL("taskpane.html", window.location.href).href, false);
    } catch (_error) {
      showFailure();
      return false;
    }
  };

  window.LexorderOpenTaskPaneFromHost = function (params) {
    try {
      var input = typeof params === "string" ? JSON.parse(params) : params;
      if (!input || typeof input.taskpaneUrl !== "string") throw new Error("WPS_LAUNCH_URL_MISSING");
      // The desktop owns this URL and the office_launch hash; XML never carries it.
      var url = new URL(input.taskpaneUrl);
      var expected = new URL("taskpane.html", window.location.href);
      if ((url.protocol !== "http:" && url.protocol !== "https:") || url.origin !== expected.origin
        || url.pathname !== expected.pathname || url.username || url.password || url.search) {
        throw new Error("WPS_LAUNCH_URL_INVALID");
      }
      return openPane(url.href, true);
    } catch (_error) {
      showFailure();
      return false;
    }
  };
})();
