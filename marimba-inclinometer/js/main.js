(function (global) {
  "use strict";

  function bootstrap() {
    if (!global.MarimbaGame || typeof global.MarimbaGame.initializeGame !== "function") {
      console.error("Marimba Inclinometer: Game module failed to load.");
      return;
    }

    global.MarimbaGame.initializeGame();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})(window);
