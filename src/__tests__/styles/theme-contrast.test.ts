import { readFileSync } from "node:fs";
import { join } from "node:path";

const stylesheet = readFileSync(
  join(process.cwd(), "src/app/globals.css"),
  "utf8",
);

function readTheme(selector: ":root" | ".dark"): Map<string, string> {
  const pattern =
    selector === ":root" ? /:root\s*\{([^}]*)\}/ : /\.dark\s*\{([^}]*)\}/;
  const block = stylesheet.match(pattern)?.[1];

  if (!block) throw new Error(`Missing theme selector ${selector}`);

  return new Map(
    Array.from(block.matchAll(/--([\w-]+):\s*([^;]+);/g), (match) => [
      match[1],
      match[2].trim(),
    ]),
  );
}

function luminance(value: string): number {
  const match = value.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);

  if (!match) throw new Error(`Invalid HSL value: ${value}`);

  const hue = Number(match[1]) / 60;
  const saturation = Number(match[2]) / 100;
  const lightness = Number(match[3]) / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const intermediate = chroma * (1 - Math.abs((hue % 2) - 1));
  const offset = lightness - chroma / 2;
  const channels = [
    [chroma, intermediate, 0],
    [intermediate, chroma, 0],
    [0, chroma, intermediate],
    [0, intermediate, chroma],
    [intermediate, 0, chroma],
    [chroma, 0, intermediate],
  ][Math.floor(hue) % 6];
  const [red, green, blue] = channels.map((channel) => {
    const srgb = channel + offset;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(
  theme: Map<string, string>,
  first: string,
  second: string,
): number {
  const firstValue = theme.get(first);
  const secondValue = theme.get(second);

  if (!firstValue || !secondValue)
    throw new Error(`Missing color: ${first} or ${second}`);

  const firstLuminance = luminance(firstValue);
  const secondLuminance = luminance(secondValue);

  return (
    (Math.max(firstLuminance, secondLuminance) + 0.05) /
    (Math.min(firstLuminance, secondLuminance) + 0.05)
  );
}

describe.each([":root", ".dark"] as const)("theme %s", (selector) => {
  const theme = readTheme(selector);

  test.each([
    ["background", "foreground"],
    ["card", "card-foreground"],
    ["popover", "popover-foreground"],
    ["primary", "primary-foreground"],
    ["secondary", "secondary-foreground"],
    ["muted", "muted-foreground"],
    ["accent", "accent-foreground"],
    ["destructive", "destructive-foreground"],
    ["background", "primary"],
    ["background", "muted-foreground"],
  ])("%s and %s meet text contrast", (background, foreground) => {
    expect(contrast(theme, background, foreground)).toBeGreaterThanOrEqual(4.5);
  });

  test("focus ring contrasts with the background", () => {
    expect(contrast(theme, "ring", "background")).toBeGreaterThanOrEqual(3);
  });
});
