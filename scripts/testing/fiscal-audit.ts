/** Read-only diagnostics. This module never authorizes, cancels or reserves a fiscal document. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHmac, randomBytes } from 'node:crypto';
import { getCACertificates } from 'node:tls';
import dotenv from 'dotenv';
import { inspectEnv } from './fiscal-audit/environmentDiagnostics';
import { testArtifactPostgrestReads } from './fiscal-audit/artifactReads';
import { runOperationalAudit } from './fiscal-audit/operationalEvidence';
import {
  runArtifactResolveAudit,
  runOperatorAudit,
  runPolicyStatusAudit,
} from './fiscal-audit/operatorAndPolicyDiagnostics';
import {
  runOpenSslAudit,
  runReconcileHttpAudit,
  runStatusOrConsultAudit,
  runWsdlAudit,
} from './fiscal-audit/sefazConnectionDiagnostics';
import {
  runKeepAliveAudit,
  runPerformanceAudit,
} from './fiscal-audit/sefazLatencyDiagnostics';

const root = path.resolve(__dirname, '../../..');
const label = process.argv[3] || 'process';
const keyFile = path.join(os.tmpdir(), 'morantehub-fiscal-audit-hmac-key');
if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, randomBytes(32), { mode: 0o600 });
const digestKey = fs.readFileSync(keyFile);
const digest = (value: string) => createHmac('sha256', digestKey).update(value).digest('hex');

function runEnvAudit(): void {
  console.log(
    JSON.stringify({
      label,
      node: process.version,
      openssl: process.versions.openssl,
      startupExtraCA: Boolean(process.env.NODE_EXTRA_CA_CERTS),
      defaultCACount: getCACertificates('default').length,
      ...inspectEnv(process.env, digest),
    })
  );
}

function runLocalFilesAudit(): void {
  const files = [
    '.env',
    '.env.local',
    '.env.development.local',
    'erp/.env',
    'erp/.env.local',
    'erp/.env.development.local',
  ];
  console.log(
    JSON.stringify({
      label: 'local-files',
      files: files
        .filter((f) => fs.existsSync(path.join(root, f)))
        .map((f) => ({
          file: f,
          ...inspectEnv(dotenv.parse(fs.readFileSync(path.join(root, f))), digest),
        })),
    })
  );
}

async function main(): Promise<void> {
  const mode = process.argv[2];
  const handlers: Record<string, () => Promise<void> | void> = {
    'artifact-reads': () => testArtifactPostgrestReads(),
    openssl: () => runOpenSslAudit(),
    env: () => runEnvAudit(),
    local: () => runLocalFilesAudit(),
    'reconcile-http': () => runReconcileHttpAudit(),
    operational: () => runOperationalAudit(root),
    operator: () => runOperatorAudit(),
    'artifact-resolve': () => runArtifactResolveAudit(root),
    'policy-status': () => runPolicyStatusAudit(),
    wsdl: () => runWsdlAudit(),
    status: () => runStatusOrConsultAudit('status'),
    consult: () => runStatusOrConsultAudit('consult'),
    perf: () => runPerformanceAudit(),
    keepalive: () => runKeepAliveAudit(root),
  };

  const handler = mode ? handlers[mode] : undefined;
  if (!handler) throw new Error('AUDIT_MODE_INVALID');
  await handler();
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      label,
      errorCode: error.code || 'AUDIT_FAILED',
      transportCode: error.cause?.code || null,
    })
  );
  process.exitCode = 1;
});
