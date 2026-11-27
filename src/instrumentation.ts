/**
 * Runs once when the server starts. Loads both Sheet tabs in the background so the first
 * visitor doesn't wait 2–5 s for Apps Script. The Node-only work lives in its own file:
 * this one is also built for the Edge runtime, where `fs` doesn't exist.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
