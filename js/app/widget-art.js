// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Painted widget frames (art/widget-*.webp), and where the light bulbs sit in each, so the lights can twinkle
// over the painting. Bulbs are [x, y] as fractions of the picture.
export const PAINTED = {
  christmas: { src: "art/widget-christmas.webp", inset: 0.19, // the garland and its corner bows's depth, as a share of the height
    bulbs: [
      [0.1103,0.0010],[0.1300,0.0014],[0.1818,0.0025],[0.2631,0.0014],[0.3066,0.0021],[0.3369,0.0021],[0.3669,0.0013],[0.4036,0.0019],
      [0.4748,0.0017],[0.5436,0.0027],[0.5991,0.0007],[0.6822,0.0024],[0.7947,0.0017],[0.8959,0.0006],[0.2991,0.0264],[0.4498,0.0261],
      [0.5407,0.0275],[0.6994,0.0315],[0.9012,0.0340],[0.3905,0.0349],[0.1169,0.0389],[0.1932,0.0366],[0.3306,0.0392],[0.5066,0.0385],
      [0.8032,0.0429],[0.4943,0.0435],[0.8537,0.0444],[0.7614,0.0491],[0.8322,0.0502],[0.2319,0.0526],[0.5785,0.0562],[0.6876,0.0638],
      [0.1668,0.0687],[0.7861,0.0769],[0.0134,0.1187],[0.0577,0.1374],[0.9455,0.2053],[0.0307,0.2096],[0.9742,0.2200],[0.0191,0.2292],
      [0.0353,0.2320],[0.9517,0.2677],[0.0208,0.3107],[0.0489,0.3501],[0.9637,0.3566],[0.0228,0.4863],[0.0155,0.5289],[0.9610,0.5317],
      [0.9801,0.5623],[0.9463,0.6181],[0.0295,0.6254],[0.0218,0.6724],[0.0354,0.6828],[0.0168,0.6994],[0.9743,0.7281],[0.0449,0.7408],
      [0.3877,0.9260],[0.5723,0.9264],[0.2362,0.9270],[0.3604,0.9296],[0.2425,0.9341],[0.7017,0.9328],[0.0950,0.9329],[0.8348,0.9379],
      [0.1667,0.9431],[0.1883,0.9526],[0.8640,0.9491],[0.8090,0.9559],[0.5177,0.9570],[0.8901,0.9603],[0.4379,0.9607],[0.5855,0.9610],
      [0.1101,0.9649],[0.7630,0.9660],[0.4947,0.9693]] },
};

/** One picture of the bulbs glowing, at `scale` of the widget's size (the phone scales it up; the glow is soft anyway).
 *  Picture k of n: every bulb fades in and out a whole number of times over the n pictures, so the loop has no jump. */
export function drawGlow(w, h, k, n, bulbs, scale = 0.5) {
  const cv = Object.assign(document.createElement("canvas"), { width: Math.round(w * scale), height: Math.round(h * scale) }), ctx = cv.getContext("2d");
  const r = cv.height * 0.045;
  bulbs.forEach(([x, y], i) => {
    const turns = 1 + (i * 7) % 2, start = ((i * 2654435761) % 1000) / 1000 * Math.PI * 2; // fixed per bulb: no flicker between redraws
    const t = 0.5 + 0.5 * Math.sin((2 * Math.PI * turns * k) / n + start);
    if (t < 0.02) return;
    const g = ctx.createRadialGradient(x * cv.width, y * cv.height, 0, x * cv.width, y * cv.height, r);
    g.addColorStop(0, `rgba(255,240,200,${0.95 * t})`); g.addColorStop(0.35, `rgba(255,226,160,${0.55 * t})`); g.addColorStop(1, "rgba(255,220,150,0)");
    ctx.fillStyle = g; ctx.fillRect(x * cv.width - r, y * cv.height - r, 2 * r, 2 * r);
  });
  return cv;
}
