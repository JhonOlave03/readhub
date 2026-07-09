import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getReadHubStats } from "../shared/stats.js";

const STATS_URI = "readhub://stats";

function registerStatsResource(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerResource(
    "readhub_stats",
    STATS_URI,
    {
      title: "Estadísticas de ReadHub",
      description:
        "Totales agregados de ReadHub: artículos publicados, autores activos, vistas y me gusta.",
      mimeType: "application/json",
    },
    async (uri) => {
      const context = createContext();
      const stats = await getReadHubStats(context);

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(stats, null, 2),
          },
        ],
      };
    }
  );
}

export { registerStatsResource };
