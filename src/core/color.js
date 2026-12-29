/** Colours chosen by people: only #rrggbb is accepted, and text on top stays readable. */

const HEX = /^#[0-9a-f]{6}$/i;
const DARK_TEXT = '#1f1f1f';
const LIGHT_TEXT = '#ffffff';

export const isColor = (value) => typeof value === 'string' && HEX.test(value);

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** Dark or light text, whichever is easier to read on this background. */
export const readableOn = (background) => (contrast(background, DARK_TEXT) >= contrast(background, LIGHT_TEXT) ? DARK_TEXT : LIGHT_TEXT);
