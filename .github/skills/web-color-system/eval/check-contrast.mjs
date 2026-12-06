const pairs = [
  ["SaaS body", "#243247", "#FFFFFF", 4.5],
  ["SaaS primary button", "#FFFFFF", "#1D4ED8", 4.5],
  ["PC builder body", "#183128", "#F5F7F2", 4.5],
  ["PC builder primary button", "#FFFFFF", "#365314", 7],
  ["E-commerce body", "#3B241D", "#FFF9F2", 4.5],
  ["E-commerce purchase button", "#FFFFFF", "#9A3412", 7],
  ["Dark theme body", "#E6EDF3", "#0D1117", 7],
  ["Dark theme muted text", "#9EADBD", "#161B22", 7],
  ["Dark theme primary button", "#0B1220", "#6EA8FE", 7],
];

function channel(hex, index) {
  const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new TypeError(`Expected 6-digit sRGB hex, got ${hex}`);
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

let failed = 0;
for (const [name, foreground, background, minimum] of pairs) {
  const first = luminance(foreground);
  const second = luminance(background);
  const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  const pass = ratio + 1e-10 >= minimum;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}: ${ratio.toFixed(2)}:1 (required ${minimum}:1)`);
  if (!pass) failed += 1;
}

if (failed) process.exitCode = 1;
else console.log(`All ${pairs.length} representative text pairs passed their configured WCAG contrast thresholds.`);
