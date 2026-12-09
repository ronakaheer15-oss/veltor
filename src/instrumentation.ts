export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { syncTelegramPollers } = await import("./lib/telegramPoller");
    void syncTelegramPollers();
  }
}
