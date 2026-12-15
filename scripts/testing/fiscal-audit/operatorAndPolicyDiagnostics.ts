import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function resolveProjectRef(url: string): string {
  try {
    return new URL(url).hostname.split('.')[0];
  } catch {
    return '';
  }
}

/** Verifica credenciais, identidade e perfil administrativo do operador HML. */
export async function runOperatorAudit(): Promise<void> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim().toLowerCase();
  const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD;
  const projectRef = resolveProjectRef(url);
  const projectMatches = projectRef === 'hkoxhourxwlddgsfdgws';
  const vercelDevelopment = process.env.VERCEL_ENV === 'development';
  const operatorEmailPresent = Boolean(email);
  const credentialsPresent = Boolean(password && process.env.VITE_SUPABASE_ANON_KEY);

  if (!projectMatches || !vercelDevelopment || !operatorEmailPresent || !credentialsPresent) {
    console.log(
      JSON.stringify({
        mode: 'operator',
        projectRef,
        projectMatches,
        vercelDevelopment,
        environmentOk: vercelDevelopment,
        operatorEmailPresent,
        credentialsPresent,
        authenticated: false,
        administratorCheckOk: false,
        isAdministrator: false,
      })
    );
    process.exitCode = 1;
    return;
  }

  const operator = createClient(url, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const login = await operator.auth.signInWithPassword({ email: email!, password: password! });
  const authenticated =
    !login.error &&
    Boolean(login.data.session) &&
    login.data.user?.email?.trim().toLowerCase() === email;

  if (!authenticated) {
    console.log(
      JSON.stringify({
        mode: 'operator',
        projectRef,
        environment: 2,
        operatorEmailPresent: true,
        authenticated: false,
        authenticatedIdentityMatches: false,
        administratorCheckOk: false,
        isAdministrator: false,
      })
    );
    process.exitCode = 1;
    return;
  }

  const role = await operator.rpc('is_administrator');
  console.log(
    JSON.stringify({
      mode: 'operator',
      projectRef,
      environment: 2,
      operatorEmailPresent: true,
      authenticated: true,
      authenticatedIdentityMatches: true,
      administratorCheckOk: !role.error,
      isAdministrator: !role.error && role.data === true,
    })
  );
  if (role.error || role.data !== true) process.exitCode = 1;
}

/** Valida um artefato fiscal persistido com escopo de execução e operador HML. */
export async function runArtifactResolveAudit(root: string): Promise<void> {
  const [runId, orderId, scenarioKey] = process.argv.slice(3);
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim().toLowerCase();
  const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD;
  const projectRef = resolveProjectRef(url);

  if (
    projectRef !== 'hkoxhourxwlddgsfdgws' ||
    process.env.VERCEL_ENV !== 'development' ||
    !email ||
    !password ||
    !process.env.VITE_SUPABASE_ANON_KEY
  ) {
    console.log(
      JSON.stringify({
        mode: 'artifact-resolve',
        projectMatches: projectRef === 'hkoxhourxwlddgsfdgws',
        vercelDevelopment: process.env.VERCEL_ENV === 'development',
        authenticated: false,
        authenticatedIdentityMatches: false,
        administratorCheckOk: false,
        artifactValid: false,
        errorCode: 'RUNTIME_OR_PROJECT_MISMATCH',
      })
    );
    process.exitCode = 1;
    return;
  }

  const operator = createClient(url, process.env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const login = await operator.auth.signInWithPassword({ email, password });
  const authenticated =
    !login.error &&
    Boolean(login.data.session) &&
    login.data.user?.email?.trim().toLowerCase() === email;

  if (!authenticated) {
    console.log(
      JSON.stringify({
        mode: 'artifact-resolve',
        projectMatches: true,
        vercelDevelopment: true,
        authenticated: false,
        authenticatedIdentityMatches: false,
        administratorCheckOk: false,
        artifactValid: false,
        errorCode: 'CONFIGURED_OPERATOR_AUTHENTICATION_FAILED',
      })
    );
    process.exitCode = 1;
    return;
  }

  const { loadPersistedFiscalOrder } = require(
    path.join(root, 'scripts/testing/fiscal-persisted-artifact.cjs')
  );
  try {
    const artifact = await loadPersistedFiscalOrder(operator, {
      orderId,
      runId,
      scenarioKey,
      expectedEmail: email,
    });
    console.log(
      JSON.stringify({
        mode: 'artifact-resolve',
        projectMatches: true,
        vercelDevelopment: true,
        environment: 2,
        authenticated: true,
        authenticatedIdentityMatches: true,
        administratorCheckOk: true,
        artifactValid: true,
        scenarioKey: artifact.scenarioKey,
        deliveryMethod: artifact.deliveryMethod,
        status: artifact.status,
        itemCount: artifact.itemCount,
        paymentCount: artifact.paymentCount,
      })
    );
  } catch (error) {
    const code =
      error &&
      typeof (error as { code?: unknown }).code === 'string' &&
      /^[A-Z0-9_]+$/.test((error as { code: string }).code)
        ? (error as { code: string }).code
        : 'PERSISTED_ARTIFACT_VALIDATION_FAILED';
    console.log(
      JSON.stringify({
        mode: 'artifact-resolve',
        projectMatches: true,
        vercelDevelopment: true,
        environment: 2,
        authenticated: true,
        authenticatedIdentityMatches: true,
        administratorCheckOk: true,
        artifactValid: false,
        errorCode: code,
      })
    );
    process.exitCode = 1;
  }
}

/** Consulta a RPC test_artifact_policy_status garantindo política ativa de artefatos. */
export async function runPolicyStatusAudit(): Promise<void> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const apiKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const projectRef = resolveProjectRef(url);
  const projectMatches = projectRef === 'hkoxhourxwlddgsfdgws';
  const vercelDevelopment = process.env.VERCEL_ENV === 'development';
  const serviceCredentialPresent = Boolean(apiKey);
  const emptyStatus = {
    mode: 'policy-status',
    projectMatches,
    vercelDevelopment,
    environmentOk: vercelDevelopment,
    serviceCredentialPresent,
    rpcReachable: false,
    policyStatusValid: false,
    ready: false,
    policyVersion: '',
    behavioralProofRequired: true,
  };

  if (!projectMatches || !vercelDevelopment || !serviceCredentialPresent) {
    console.log(JSON.stringify(emptyStatus));
    process.exitCode = 1;
    return;
  }

  let response: Response;
  try {
    const headers: Record<string, string> = { apikey: apiKey, 'content-type': 'application/json' };
    if (apiKey.startsWith('eyJ')) headers.authorization = `Bearer ${apiKey}`;
    response = await fetch(new URL('/rest/v1/rpc/test_artifact_policy_status', url), {
      method: 'POST',
      headers,
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    console.log(JSON.stringify(emptyStatus));
    process.exitCode = 1;
    return;
  }

  let status: unknown;
  try {
    status = await response.json();
  } catch {
    status = null;
  }

  const policy = status as {
    ready?: unknown;
    policyVersion?: unknown;
    behavioralProofRequired?: unknown;
  } | null;
  const policyStatusValid = Boolean(
    policy &&
      typeof policy.ready === 'boolean' &&
      typeof policy.policyVersion === 'string' &&
      typeof policy.behavioralProofRequired === 'boolean'
  );
  const ready = policyStatusValid && policy?.ready === true;
  const policyVersion = typeof policy?.policyVersion === 'string' ? policy.policyVersion : '';
  const behavioralProofRequired = policy?.behavioralProofRequired !== false;

  console.log(
    JSON.stringify({
      ...emptyStatus,
      rpcHttpStatus: response.status,
      rpcReachable: response.ok,
      policyStatusValid,
      ready,
      policyVersion,
      behavioralProofRequired,
    })
  );
  if (
    !response.ok ||
    !policyStatusValid ||
    !ready ||
    policyVersion !== 'json-artifacts-v1' ||
    behavioralProofRequired
  ) {
    process.exitCode = 1;
  }
}
