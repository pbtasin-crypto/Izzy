export const theme = {
  bg: {
    deepest: '#0A0810',
    deep: '#120E1F',
    dark: '#1A1530',
    panel: '#221B3A',
    panelAlt: '#2A2147',
    bubble: '#2D2550',
    bubbleMe: '#7C5CE0',
    input: '#1F1838',
  },
  border: {
    subtle: '#2A2342',
    mid: '#3A3158',
    strong: '#4A3F70',
  },
  accent: {
    primary: '#9B7BFF',
    primaryDim: '#7C5CE0',
    primaryBright: '#B89BFF',
    glow: '#6B4FE8',
  },
  text: {
    primary: '#F3EFFD',
    secondary: '#B8AECC',
    tertiary: '#8A82A3',
    onAccent: '#FFFFFF',
    muted: '#6A6285',
  },
  status: {
    online: '#3DD68C',
    away: '#F4B740',
    offline: '#6A6285',
  },
  error: {
    bg: '#3A1F2E',
    text: '#FF7A9C',
    border: '#5A2A40',
  },
  success: '#3DD68C',
  warning: '#F4B740',
} as const;

export type Theme = typeof theme;
