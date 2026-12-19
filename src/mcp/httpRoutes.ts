import type http from 'node:http';
import { McpAuthError } from './auth.js';
import { McpRateLimitError } from './middleware/mcpRateLimit.js';
import { generateMcpOpenApiSpec } from './openApiSpec.js';

export interface McpHttpServerAdapter {
  executeToolWithAuth: (
    toolName: string,
    params: unknown,
    authHeader?: string,
    requestedClient?: string
  ) => Promise<{ data: any }>;
  handleStreamableRequest: (
    req: http.IncomingMessage,
    res: http.ServerResponse,
    parsedBody: unknown,
    authHeader?: string,
    requestedClient?: string
  ) => Promise<void>;
}

export async function handleMcpHttpRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  adapter: McpHttpServerAdapter
): Promise<void> {
  // Headers de CORS e Segurança
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-MCP-Client-Id'
  );

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  // 1. Health Check
  if (pathname === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'morantehub-mcp', mode: 'read-only' }));
    return;
  }

  // 2. OpenAPI Schema (para Custom GPTs / ChatGPT Actions)
  if (pathname === '/openapi.json' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(generateMcpOpenApiSpec()));
    return;
  }

  // 3. Execução REST Direta de Tool
  if (pathname.startsWith('/api/tools/') && req.method === 'POST') {
    const toolName = pathname.replace('/api/tools/', '').trim();
    const authHeader = req.headers.authorization;
    const requestedClient = (req.headers['x-mcp-client-id'] as string) || undefined;

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });

    req.on('end', async () => {
      try {
        let parsedBody = {};
        if (body) {
          try {
            parsedBody = JSON.parse(body);
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'INVALID_JSON_PAYLOAD' }));
            return;
          }
        }

        const result = await adapter.executeToolWithAuth(
          toolName,
          parsedBody,
          authHeader,
          requestedClient
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result.data));
      } catch (err: any) {
        const status =
          err.statusCode ||
          (err instanceof McpAuthError
            ? err.statusCode
            : err instanceof McpRateLimitError
              ? 429
              : 500);
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: err.code || 'INTERNAL_ERROR',
            message: err.message || 'Ocorreu um erro ao processar a requisição.',
          })
        );
      }
    });
    return;
  }

  // 4. Endpoint MCP Streamable HTTP (ChatGPT e demais clientes remotos)
  if (pathname === '/mcp' && req.method === 'POST') {
    const authHeader = req.headers.authorization;
    const requestedClient = (req.headers['x-mcp-client-id'] as string) || undefined;

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });

    req.on('end', async () => {
      try {
        const rpcRequest = body ? JSON.parse(body) : {};
        await adapter.handleStreamableRequest(req, res, rpcRequest, authHeader, requestedClient);
      } catch (err: any) {
        if (!res.headersSent) {
          const status = err.statusCode || (err instanceof SyntaxError ? 400 : 500);
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: null,
              error: {
                code: status === 401 ? -32001 : -32603,
                message: err.message || 'Erro ao processar requisição MCP.',
              },
            })
          );
        }
      }
    });
    return;
  }

  // 5. Endpoint de distribuição DF-e SEFAZ (mTLS Proxy Seguro Node.js)
  if (
    (pathname === '/api/nfe/dist-dfe' || pathname === '/api/sefaz/dist-dfe') &&
    req.method === 'POST'
  ) {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', async () => {
      try {
        const parsedBody = body ? JSON.parse(body) : {};
        const mockReq: any = {
          method: 'POST',
          headers: req.headers,
          body: parsedBody,
        };
        const mockRes: any = {
          setHeader: (k: string, v: string) => res.setHeader(k, v),
          status: (code: number) => {
            res.statusCode = code;
            return mockRes;
          },
          json: (data: any) => {
            res.writeHead(res.statusCode || 200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(data));
          },
          end: () => res.end(),
        };

        const distDfeModule = await import('../../erp/api/nfe/dist-dfe.js');
        await distDfeModule.default(mockReq, mockRes);
      } catch (err: any) {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'INTERNAL_ERROR', message: err.message }));
        }
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'NOT_FOUND' }));
}
