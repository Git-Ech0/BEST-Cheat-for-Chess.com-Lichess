mergeInto(LibraryManager.library, {
  bc_wait_line: function () {
    var queue = Module._bcQueue || (Module._bcQueue = []);
    if (queue.length > 0) {
      var line = String(queue.shift());
      var n = lengthBytesUTF8(line) + 1;
      var ptr = _malloc(n);
      stringToUTF8(line, ptr, n);
      return ptr;
    }
    return Asyncify.handleSleep(function (wakeUp) {
      var waiter = function () {
        var q = Module._bcQueue || (Module._bcQueue = []);
        if (q.length === 0) {
          Module._bcWaiter = waiter;
          return;
        }
        Module._bcWaiter = null;
        var next = String(q.shift());
        var len = lengthBytesUTF8(next) + 1;
        var p = _malloc(len);
        stringToUTF8(next, p, len);
        wakeUp(p);
      };
      Module._bcWaiter = waiter;
    });
  },
  bc_yield_and_poll: function () {
    return Asyncify.handleSleep(function (wakeUp) {
      setTimeout(function () {
        var q = Module._bcQueue || (Module._bcQueue = []);
        var stopNow = Boolean(Module._bcStopFlag);
        if (q.length > 0) {
          var kept = [];
          var sawNewGo = false;
          for (var i = 0; i < q.length; i++) {
            var raw = q[i];
            var cmd = String(raw || "").trim();
            if (!sawNewGo && (cmd === "stop" || cmd === "quit")) {
              stopNow = true;
              if (cmd === "quit") kept.push(raw);
              continue;
            }
            if (cmd === "go" || cmd.indexOf("go ") === 0) sawNewGo = true;
            kept.push(raw);
          }
          Module._bcQueue = kept;
        }
        Module._bcStopFlag = false;
        wakeUp(stopNow ? 1 : 0);
      }, 0);
    });
  }
});