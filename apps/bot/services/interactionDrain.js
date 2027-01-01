// Keep the Discord client available until accepted handlers have sent their replies.
function registerInteractions(client, handle) {
  const active = new Set();
  function receive(interaction) {
    const task = handle(interaction);
    active.add(task);
    task.catch(error => console.error("Discord interaction failed", error))
      .finally(() => active.delete(task));
  }
  client.on("interactionCreate", receive);

  return async function drainAndDisconnect(ready, maxMs) {
    let disconnecting;
    function disconnect() {
      if (!disconnecting) {
        client.off("interactionCreate", receive);
        disconnecting = client.destroy();
      }
      return disconnecting;
    }

    async function finish() {
      await ready;
      // Discord can deliver more clicks while earlier replies are pending.
      while (active.size && !disconnecting) await Promise.allSettled(active);
      await disconnect();
    }

    let timer;
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => {
        console.warn("Shutdown cap reached while draining bot work");
        disconnect().catch(error => console.error("Discord disconnect failed", error));
        resolve();
      }, maxMs);
    });
    try {
      await Promise.race([finish(), deadline]);
    } finally {
      clearTimeout(timer);
    }
  };
}

module.exports = { registerInteractions };
