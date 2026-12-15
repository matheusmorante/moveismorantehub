import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import forge from 'node-forge';
import { extractCertificateAndKey } from '../../../api/nfe/nfeSigner';
import { sendSoapToSefaz } from '../../../api/nfe/sefazClient';
import { wsdl } from './wsdlDiagnostics';

/** Testa handshake TLS mútuo e cadeia ICP-Brasil v10 via OpenSSL para NF-e e NFC-e HML. */
export function runOpenSslAudit(): void {
  const extracted = extractCertificateAndKey(
    process.env.NFE_CERTIFICATE_BASE64 || '',
    process.env.NFE_CERTIFICATE_PASSWORD || ''
  );
  const probeDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'morantehub-openssl-client-'));
  const clientFile = path.join(probeDirectory, 'encrypted-client.pem');
  const encryptedKey = forge.pki.encryptRsaPrivateKey(
    forge.pki.privateKeyFromPem(extracted.privateKeyPem),
    process.env.NFE_CERTIFICATE_PASSWORD || '',
    { algorithm: 'aes256' }
  );
  fs.writeFileSync(clientFile, extracted.certPem + encryptedKey, { mode: 0o600 });
  try {
    for (const model of ['55', '65']) {
      const hostname = `homologacao.${model === '65' ? 'nfce' : 'nfe'}.sefa.pr.gov.br`;
      const response = spawnSync(
        'C:/Program Files/Git/usr/bin/openssl.exe',
        [
          's_client',
          '-connect',
          `${hostname}:443`,
          '-servername',
          hostname,
          '-verify_return_error',
          '-verify_hostname',
          hostname,
          '-CAfile',
          path.join(os.tmpdir(), 'morantehub-official-v10.pem'),
          '-brief',
          '-cert',
          clientFile,
          '-key',
          clientFile,
          '-pass',
          'env:NFE_CERTIFICATE_PASSWORD',
        ],
        { input: '', encoding: 'utf8', timeout: 20000, windowsHide: true }
      );
      const output = response.stdout + response.stderr;
      const metadata = output
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) =>
          /^(CONNECTION ESTABLISHED|Protocol version:|Ciphersuite:|Verification:|Verified peername:)/.test(
            line
          )
        );
      const success = response.status === 0 && metadata.includes('Verification: OK');
      console.log(
        JSON.stringify({
          model,
          hostname,
          policy: 'openssl-verified-v10-mtls',
          success,
          exitCode: response.status,
          metadata,
          ...(!success
            ? {
                errorCode:
                  response.error && 'code' in response.error
                    ? response.error.code
                    : output.match(/error:([A-Fa-f0-9]+):/)?.[1] || 'OPENSSL_VERIFICATION_FAILED',
              }
            : {}),
        })
      );
      if (!success) process.exitCode = 1;
    }
  } finally {
    fs.unlinkSync(clientFile);
    fs.rmdirSync(probeDirectory);
  }
}

/** Valida consulta read-only de reconciliação na rota local `/api/nfe/consult`. */
export async function runReconcileHttpAudit(): Promise<void> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  if (new URL(url).hostname !== 'hkoxhourxwlddgsfdgws.supabase.co') {
    throw new Error('AUDIT_PROJECT_MISMATCH');
  }
  const db = createClient(
    url,
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data: doc, error } = await db
    .from('nfe_documents')
    .select('id,ambiente,modelo,emission_request_id')
    .eq('emission_request_id', 'aa1146c0-ea67-47aa-9ec6-8af7e5907dcd')
    .single();
  if (error || doc?.ambiente !== 2 || doc.modelo !== '65') {
    throw new Error('AUDIT_DOCUMENT_MISMATCH');
  }
  const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL;
  const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD;
  if (!email || !password) throw new Error('AUDIT_OPERATOR_UNAVAILABLE');
  const operator = createClient(url, process.env.VITE_SUPABASE_ANON_KEY || '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const login = await operator.auth.signInWithPassword({ email, password });
  if (login.error || !login.data.session) throw new Error('AUDIT_OPERATOR_AUTH_FAILED');
  try {
    // A rota oficial /api/nfe/consult apenas consulta protocolo, sem disparo de emissão.
    const response = await fetch('http://127.0.0.1:5173/api/nfe/consult', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login.data.session.access_token}`,
      },
      body: JSON.stringify({ documentId: doc.id }),
      signal: AbortSignal.timeout(45000),
      redirect: 'error',
    });
    const result = await response.json();
    const success =
      result.state === 'authorized' || (result.state === 'not_found' && result.pending === false);
    console.log(
      JSON.stringify({
        mode: 'reconcile-http',
        environment: 2,
        model: '65',
        documentId: doc.id,
        emissionRequestId: doc.emission_request_id,
        endpoint: '/api/nfe/consult',
        http: response.status,
        code: result.code,
        cStat: result.cStat,
        state: result.state,
        pending: result.pending,
        success,
        protocolPresent: Boolean(result.protocolNumber),
        retransmissionEnabled: false,
        emissionTriggered: false,
      })
    );
    if (!success) process.exitCode = 1;
  } finally {
    await operator.auth.signOut({ scope: 'local' });
  }
}

/** Verifica disponibilidade dos WSDLs SEFAZ-PR para o modelo informado. */
export async function runWsdlAudit(): Promise<void> {
  const model = process.argv[3];
  const policy = process.argv[4] || 'erp';
  const environment = process.argv[5] === '1' ? 1 : 2;
  const services = [
    'NFeAutorizacao4',
    'NFeRetAutorizacao4',
    'NFeConsultaProtocolo4',
    'NFeStatusServico4',
    'NFeRecepcaoEvento4',
    'NFeInutilizacao4',
  ];
  if (!['55', '65'].includes(model)) throw new Error('AUDIT_MODEL_INVALID');
  for (const service of services) {
    const result = (await wsdl(model, service, policy, environment)) as { success: boolean };
    console.log(JSON.stringify(result));
    if (!result.success) process.exitCode = 1;
  }
}

/** Executa consulta SOAP de status de serviço ou protocolo na SEFAZ-PR HML. */
export async function runStatusOrConsultAudit(mode: 'status' | 'consult'): Promise<void> {
  const model = process.argv[3] === '65' ? '65' : '55';
  const segment = model === '65' ? 'nfce' : 'nfe';
  let accessKey: string | undefined;
  if (mode === 'consult') {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    if (new URL(url).hostname !== 'hkoxhourxwlddgsfdgws.supabase.co') {
      throw new Error('AUDIT_PROJECT_MISMATCH');
    }
    const db = createClient(
      url,
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    let query = db
      .from('nfe_documents')
      .select('chave_acesso,ambiente,modelo')
      .eq('ambiente', 2)
      .eq('modelo', model);
    query =
      model === '65'
        ? query.eq('emission_request_id', 'aa1146c0-ea67-47aa-9ec6-8af7e5907dcd')
        : query
            .eq('status', 'homologada')
            .not('chave_acesso', 'is', null)
            .order('created_at', { ascending: false })
            .limit(1);
    const { data, error } = await query.single();
    if (error || data?.ambiente !== 2 || data.modelo !== model) {
      throw new Error('AUDIT_DOCUMENT_MISMATCH');
    }
    accessKey = data.chave_acesso;
  }
  const service = mode === 'status' ? 'NFeStatusServico4' : 'NFeConsultaProtocolo4';
  const cert = extractCertificateAndKey(
    process.env.NFE_CERTIFICATE_BASE64 || '',
    process.env.NFE_CERTIFICATE_PASSWORD || ''
  );
  const xmlPayload =
    mode === 'status'
      ? '<consStatServ xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>2</tpAmb><cUF>41</cUF><xServ>STATUS</xServ></consStatServ>'
      : `<consSitNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>2</tpAmb><xServ>CONSULTAR</xServ><chNFe>${accessKey}</chNFe></consSitNFe>`;
  const result = await sendSoapToSefaz({
    url: `https://homologacao.${segment}.sefa.pr.gov.br/${segment}/${service}`,
    action: `http://www.portalfiscal.inf.br/nfe/wsdl/${service}/${
      mode === 'status' ? 'nfeStatusServicoNF' : 'nfeConsultaNF'
    }`,
    xmlPayload,
    serviceNamespace: `http://www.portalfiscal.inf.br/nfe/wsdl/${service}`,
    certPem: cert.certPem,
    privateKeyPem: cert.privateKeyPem,
  });
  const cStat = result.match(/<cStat>(\d+)<\/cStat>/)?.[1];
  console.log(
    JSON.stringify({
      mode,
      model,
      environment: 2,
      cStat,
      success:
        mode === 'status'
          ? cStat === '107'
          : ['100', '150', '217', '101', '151', '155'].includes(cStat || ''),
      reason: result.match(/<xMotivo>(.*?)<\/xMotivo>/)?.[1],
      responseBytes: result.length,
      protocolPresent: /<nProt>/.test(result),
    })
  );
  if (!cStat || (mode === 'status' && cStat !== '107')) process.exitCode = 1;
}
