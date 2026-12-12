export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { syncTelegramPollers } = await import("./lib/telegramPoller");
    const { startSchedulerLoop } = await import("./lib/scheduler");
    void syncTelegramPollers();
    startSchedulerLoop();
  }
}
