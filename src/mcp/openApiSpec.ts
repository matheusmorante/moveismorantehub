import { ALL_MCP_TOOLS } from './tools/index.js';

export function generateMcpOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'MoranteHub Post Generation MCP API',
      description:
        'API Privada somente-leitura para geração de posts e consulta de produtos no MoranteHub.',
      version: '1.0.0',
    },
    servers: [{ url: `http://localhost:${process.env.MCP_PORT || 3333}` }],
    paths: Object.fromEntries(
      ALL_MCP_TOOLS.map((tool) => [
        `/api/tools/${tool.name}`,
        {
          post: {
            summary: tool.description,
            operationId: tool.name,
            security: [{ BearerAuth: [] }],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: { type: 'object' },
                },
              },
            },
            responses: {
              '200': { description: 'Sucesso', content: { 'application/json': {} } },
              '401': { description: 'Não autorizado' },
              '429': { description: 'Rate Limit excedido' },
            },
          },
        },
      ])
    ),
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT / Secret Token',
        },
      },
    },
  };
}
