import http from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { validateMcpAuth } from './auth.js';
import { handleMcpHttpRequest } from './httpRoutes.js';
import { checkRateLimit } from './middleware/mcpRateLimit.js';
import { recordAuditLog } from './middleware/mcpAudit.js';
import { ALL_MCP_TOOLS, getMcpToolByName } from './tools/index.js';
import { McpClientAuth } from './types/mcp.js';

export class MoranteHubMcpServer {
  private readonly server: Server;
  private httpServer: http.Server | null = null;
  private remoteAuthContext: { authHeader?: string; requestedClient?: string } | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'morantehub-post-generation-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // 1. Listagem de Tools (100% Read-Only)
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: ALL_MCP_TOOLS.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: {
            type: 'object',
            properties: (tool.inputSchema as any).shape
              ? Object.fromEntries(
                  Object.entries((tool.inputSchema as any).shape).map(([k, v]: [string, any]) => [
                    k,
                    {
                      type: v._def?.typeName === 'ZodNumber' ? 'number' : 'string',
                      description: v.description || k,
                    },
                  ])
                )
              : {},
          },
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
        })),
      };
    });

    // 2. Execução de Tools
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const toolName = request.params.name;
      const tool = getMcpToolByName(toolName);

      if (!tool) {
        throw new Error(`Tool "${toolName}" não reconhecida no servidor MCP.`);
      }

      try {
        const result = this.remoteAuthContext
          ? (
              await this.executeToolWithAuth(
                toolName,
                request.params.arguments || {},
                this.remoteAuthContext.authHeader,
                this.remoteAuthContext.requestedClient
              )
            ).data
          : await tool.handler(request.params.arguments || {});
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (err: any) {
        throw new Error(`Erro ao executar ${toolName}: ${err?.message || String(err)}`);
      }
    });
  }

  /**
   * Inicia o servidor no modo Stdio (para Antigravity IDE / Cursor / CLI).
   */
  async startStdio(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Servidor MCP MoranteHub iniciado via Stdio (Read-Only).');
  }

  /**
   * Processa uma requisição MCP Streamable HTTP real.
   */
  async handleStreamableHttpRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    parsedBody: unknown,
    authHeader?: string,
    requestedClient?: string
  ): Promise<void> {
    validateMcpAuth(authHeader, requestedClient);
    this.remoteAuthContext = { authHeader, requestedClient };

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    try {
      await this.server.connect(transport);
      await transport.handleRequest(req, res, parsedBody);
    } finally {
      this.remoteAuthContext = null;
      await transport.close();
    }
  }

  /**
   * Executa uma tool diretamente com autenticação e auditoria completas.
   */
  async executeToolWithAuth(
    toolName: string,
    params: unknown,
    authHeader?: string,
    requestedClient?: string
  ): Promise<{ data: any; auth: McpClientAuth; durationMs: number }> {
    const start = Date.now();
    let auth: McpClientAuth;

    try {
      auth = validateMcpAuth(authHeader, requestedClient);
    } catch (err: any) {
      recordAuditLog({
        tool: toolName,
        clientId: requestedClient || 'unknown',
        status: 'UNAUTHORIZED',
        durationMs: Date.now() - start,
        errorMessage: err.message,
      });
      throw err;
    }

    try {
      checkRateLimit(auth.clientId);
    } catch (err: any) {
      recordAuditLog({
        tool: toolName,
        clientId: auth.clientId,
        status: 'RATE_LIMITED',
        durationMs: Date.now() - start,
        errorMessage: err.message,
      });
      throw err;
    }

    const tool = getMcpToolByName(toolName);
    if (!tool) {
      const err = new Error(`Tool "${toolName}" não encontrada no MCP.`);
      recordAuditLog({
        tool: toolName,
        clientId: auth.clientId,
        status: 'ERROR',
        durationMs: Date.now() - start,
        errorMessage: err.message,
      });
      throw err;
    }

    try {
      const data = await tool.handler(params);
      const durationMs = Date.now() - start;

      const pId = (params as any)?.productId;
      const cId = (params as any)?.campaign || (params as any)?.campaignId;

      recordAuditLog({
        tool: toolName,
        clientId: auth.clientId,
        productId: typeof pId === 'string' ? pId : null,
        campaign: typeof cId === 'string' ? cId : null,
        status: 'SUCCESS',
        durationMs,
      });

      return { data, auth, durationMs };
    } catch (err: any) {
      const durationMs = Date.now() - start;
      recordAuditLog({
        tool: toolName,
        clientId: auth.clientId,
        status: 'ERROR',
        durationMs,
        errorMessage: err.message || String(err),
      });
      throw err;
    }
  }

  /**
   * Inicia o servidor HTTP/HTTPS privado para ChatGPT e Antigravity.
   */
  startHttp(port = Number(process.env.MCP_PORT) || 3333): Promise<number> {
    return new Promise((resolve, reject) => {
      this.httpServer = http.createServer(async (req, res) => {
        await handleMcpHttpRequest(req, res, {
          executeToolWithAuth: (toolName, params, authHeader, requestedClient) =>
            this.executeToolWithAuth(toolName, params, authHeader, requestedClient),
          handleStreamableRequest: (innerReq, innerRes, parsedBody, authHeader, requestedClient) => {
            const requestServer = new MoranteHubMcpServer();
            return requestServer.handleStreamableHttpRequest(
              innerReq,
              innerRes,
              parsedBody,
              authHeader,
              requestedClient
            );
          },
        });
      });

      this.httpServer.listen(port, '0.0.0.0', () => {
        const addr = this.httpServer?.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        if (process.env.NODE_ENV !== 'test') {
          console.log(
            `[MCP Server] Servidor MCP Privado do MoranteHub rodando na porta ${actualPort}`
          );
        }
        resolve(actualPort);
      });

      this.httpServer.on('error', reject);
    });
  }

  stopHttp(): Promise<void> {
    return new Promise((resolve) => {
      if (this.httpServer) {
        this.httpServer.close(() => resolve());
      } else {
        resolve();
      }
    });
  }
}
