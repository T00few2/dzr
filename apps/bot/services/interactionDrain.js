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
  return function drain() {
    client.off("interactionCreate", receive);
    return Promise.allSettled(active);
  };
}

module.exports = { registerInteractions };
