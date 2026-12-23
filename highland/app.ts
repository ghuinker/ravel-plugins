import { app } from "@ravel/app.ts";
import { theme } from "@ravel/theme.ts";

export const plugs = {
  themes: theme({
    label: "Highland",
    preset: "personal",
    accent: "#b5541c",
    font: "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif",
    vars: {
      light: {
        "--ui-page": "#dcebd0",
        "--ui-canvas": "transparent",
        "--ui-card": "#f8f6ea",
        "--ui-ink": "#3a2e22",
        "--ui-mute": "#82745e",
        "--ui-wash": "#ecebd8",
        "--ui-chip": "rgb(90 110 50 / .1)",
        "--ui-line": "rgb(90 80 40 / .22)",
      },
      dark: {
        "--ui-page": "#141c12",
        "--ui-canvas": "transparent",
        "--ui-card": "#222a1c",
        "--ui-ink": "#eee6d2",
        "--ui-mute": "#a89c82",
        "--ui-wash": "#1c2418",
        "--ui-chip": "rgb(190 210 150 / .1)",
        "--ui-line": "rgb(220 210 160 / .16)",
      },
    },
    dials: [{"kind":"cows","label":"Cows","hint":"How many graze on the hillside.","min":0,"max":6,"fallback":4}],
    css: {
      light: "./vars.light.css",
      dark: "./vars.dark.css",
      extra: "./extra.css",
    },
    client: "./scenery.client.ts",
  }),
};

export default app({});
