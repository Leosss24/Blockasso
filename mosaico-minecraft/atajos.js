"use strict";

(() => {
  const { localizeText } = BlockassoLanguage;
  const keys = new Map([
    ["F7", "previous"],
    ["F8", "play"],
    ["F9", "repeat"],
    ["F10", "next"],
  ]);
  const actions = new Set(keys.values());
  const button = document.getElementById("connect-shortcuts");
  const status = document.getElementById("shortcut-status");
  let bridge;

  function perform(action) {
    if (!document.getElementById("mosaic-workspace").hidden && actions.has(action)) document.getElementById(action).click();
  }

  document.addEventListener("keydown", event => {
    if (!event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey || !keys.has(event.code)) return;
    event.preventDefault();
    if (!event.repeat && button.dataset.connected !== "true") perform(keys.get(event.code));
  });

  const endpoint = location.protocol === "file:" && /^#atajos=(\d{1,5})\.([0-9a-f]{48})$/.exec(location.hash);
  if (!endpoint || Number(endpoint[1]) < 1 || Number(endpoint[1]) > 65535) return;
  document.getElementById("shortcut-bridge").hidden = false;

  function disconnect(message) {
    bridge?.close();
    bridge = null;
    button.dataset.connected = "false";
    localizeText(button, "Activar atajos");
    localizeText(status, message);
  }

  button.addEventListener("click", () => {
    if (bridge) {
      disconnect("Atajos globales desconectados.");
      return;
    }
    const stream = new EventSource(`http://127.0.0.1:${endpoint[1]}/atajos/${endpoint[2]}`);
    bridge = stream;
    localizeText(button, "Desconectar");
    localizeText(status, "Conectando con el lanzador de Windows…");
    stream.onopen = () => {
      if (bridge !== stream) return;
      button.dataset.connected = "true";
      localizeText(status, "Atajos activos. Puedes volver a Minecraft.");
      document.getElementById("shortcut-keys").open = true;
    };
    stream.onmessage = event => {
      if (bridge === stream) perform(event.data);
    };
    stream.addEventListener("reemplazado", () => {
      if (bridge === stream) disconnect("Los atajos están conectados a otra pestaña de la guía.");
    });
    stream.onerror = () => {
      if (bridge !== stream) return;
      button.dataset.connected = "false";
      const message = "Conexión interrumpida. Comprueba que el lanzador sigue abierto.";
      if (stream.readyState === EventSource.CLOSED) disconnect(message);
      else localizeText(status, message);
    };
  });

  window.addEventListener("pagehide", () => disconnect("Actívalos antes de volver a Minecraft."));
})();
