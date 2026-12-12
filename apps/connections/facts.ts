import { secrets, type SecretInfo } from "@ravel/secrets.ts";

const site = () => (Deno.env.get("RAVEL_SITE") ?? Deno.cwd()).replace(/\/+$/, "");

const read = (path: string) => {
  try {
    return Deno.readTextFileSync(`${site()}/${path}`);
  } catch {
    return "";
  }
};

export const readAbout = () => read("about.md");

/** The platform files Ravel ships for Claude, as file stems. */
export function connectStems(): string[] {
  try {
    return [...Deno.readDirSync(`${site()}/.ravel/connect`)].filter((entry) => entry.isFile && entry.name.endsWith(".md")).map((entry) => entry.name.slice(0, -3));
  } catch {
    return [];
  }
}

export const listSecrets = (): Promise<SecretInfo[]> => secrets.list().catch(() => []);

export type ServerInfo = { name: string; remote: boolean; host: string; secret?: string };

type Raw = { url?: string; secret?: string; command?: string[] };

export function serversFrom(servers: Record<string, Raw> | undefined): ServerInfo[] {
  return Object.entries(servers ?? {}).map(([name, entry]) => {
    let host = "";
    if (entry.url) {
      try {
        host = new URL(entry.url).host;
      } catch {
        host = entry.url;
      }
    }
    return { name, remote: !!entry.url, host, secret: entry.secret };
  });
}

/** The MCP servers the root app.ts gives site Claude, or none when it can't be read. */
export async function readServers(): Promise<ServerInfo[]> {
  try {
    const mod = await import(`file://${site()}/app.ts`);
    return serversFrom(mod.default?.servers);
  } catch {
    return [];
  }
}
