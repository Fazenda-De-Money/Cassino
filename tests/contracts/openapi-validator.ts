import { existsSync, readFileSync } from 'node:fs';

export interface OpenApiEndpointSpec {
  path: string;
  methods: string[];
}

export interface ParsedOpenApiSummary {
  version: string;
  endpoints: OpenApiEndpointSpec[];
  hasSecuritySchemes: boolean;
  rawText: string;
}

export function parseOpenApiSummary(filePath: string): ParsedOpenApiSummary {
  if (!existsSync(filePath)) {
    throw new Error(`Especificação OpenAPI não encontrada: ${filePath}`);
  }
  const rawText = readFileSync(filePath, 'utf8');
  const verMatch = rawText.match(/^openapi:\s*["']?([0-9.]+)["']?/m);
  const version = verMatch?.[1] ?? 'unknown';

  const lines = rawText.split('\n');
  const endpoints: OpenApiEndpointSpec[] = [];
  let inPaths = false;
  let current: OpenApiEndpointSpec | null = null;

  for (const line of lines) {
    if (/^paths:\s*$/.test(line)) {
      inPaths = true;
      continue;
    }
    if (inPaths && /^[a-zA-Z0-9_-]+:\s*/.test(line) && !line.startsWith(' ')) {
      inPaths = false;
      current = null;
      continue;
    }
    if (!inPaths) continue;

    const pathMatch = line.match(/^ {2}(\/[^:\s]*):\s*$/);
    if (pathMatch?.[1]) {
      current = { path: pathMatch[1], methods: [] };
      endpoints.push(current);
      continue;
    }
    const methodMatch = line.match(/^ {4}(get|post|put|patch|delete):\s*$/i);
    if (methodMatch?.[1] && current) {
      current.methods.push(methodMatch[1].toLowerCase());
    }
  }

  return {
    version,
    endpoints,
    hasSecuritySchemes: /^\s{2}securitySchemes:\s*$/m.test(rawText),
    rawText
  };
}

export function assertOpenApiHasOperations(
  summary: ParsedOpenApiSummary,
  required: Array<{ path: string; method: string }>
): void {
  for (const req of required) {
    const ep = summary.endpoints.find((e) => e.path === req.path);
    if (!ep) {
      throw new Error(`Endpoint obrigatório ausente no OpenAPI: ${req.path}`);
    }
    if (!ep.methods.includes(req.method.toLowerCase())) {
      throw new Error(`Método '${req.method}' ausente em ${req.path} no OpenAPI`);
    }
  }
}
