// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: noaa-live
const { section, TEST_SPOT } = require("../lib");

// The real NOAA, only with --live.
section("noaa-live", async ({ page, t, go }) => {
  await go();
  const r = await page.evaluate(async ([lat, lng]) => { const w = await import("/js/features/weather.js"); return w.weatherAt(lat, lng); }, [TEST_SPOT.latitude, TEST_SPOT.longitude]);
  t("NOAA answers", !!r, "no answer");
  t("town is Tallahassee, FL", r?.town === "Tallahassee, FL", r?.town);
  t("has temp, hi/lo, rain", [r?.temp, r?.hi, r?.lo, r?.rain].every((n) => typeof n === "number"), JSON.stringify(r));
}, { live: true });
