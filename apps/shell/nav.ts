import { clientScript } from "@ravel/client.ts";

export const navScript = () => clientScript(import.meta.resolve("./nav.client.ts"));
export const canvasScript = () => clientScript(import.meta.resolve("./canvas.client.ts"));
