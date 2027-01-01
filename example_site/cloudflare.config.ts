const name = process.env.ASTRO_WORKER_NAME;
if (!name) throw new Error("Set ASTRO_WORKER_NAME to the existing Worker name.");

export default {
  worker: {
    name,
    compatibilityDate: "2026-12-31",
    workersDev: false,
    assets: { htmlHandling: "force-trailing-slash", notFoundHandling: "none" },
  },
};
