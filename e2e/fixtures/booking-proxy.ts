import { expect, type Route } from "@playwright/test";

// Browser load state can already be idle when an SPA starts a new booking
// lookup. Wait for the actual proxy responses before replacing the document.
export function bookingProxy() {
  let pending = 0;
  let lastActivity = 0;
  return {
    async forward(route: Route, url: string) {
      pending++;
      try {
        const response = await route.fetch({ url });
        await route.fulfill({ response });
      } finally {
        pending--;
        lastActivity = Date.now();
      }
    },
    async drain() {
      await expect.poll(() => pending === 0 && Date.now() - lastActivity >= 200).toBe(true);
    },
  };
}
