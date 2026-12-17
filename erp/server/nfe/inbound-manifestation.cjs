var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// api/nfe/inbound-manifestation.ts
var inbound_manifestation_exports = {};
__export(inbound_manifestation_exports, {
  default: () => handler
});
module.exports = __toCommonJS(inbound_manifestation_exports);
var import_node_crypto5 = require("node:crypto");

// api/supabaseSecretKey.ts
var import_dotenv = __toESM(require("dotenv"));
var import_path = __toESM(require("path"));
var import_fs = __toESM(require("fs"));
var localEnvironmentLoaded = false;
function ensureEnvLoaded() {
  if (process.env.MORANTE_ENV_SOURCE === "vercel-development" || process.env.VERCEL_ENV || process.env.NODE_ENV === "test" || localEnvironmentLoaded)
    return;
  localEnvironmentLoaded = true;
  const candidateDirs = [
    process.cwd(),
    import_path.default.resolve(process.cwd(), ".."),
    __dirname,
    import_path.default.resolve(__dirname, ".."),
    import_path.default.resolve(__dirname, "../.."),
    import_path.default.resolve(__dirname, "../../..")
  ];
  for (const dir of candidateDirs) {
    for (const file of [".env.local", ".env"]) {
      const fullPath = import_path.default.resolve(dir, file);
      if (import_fs.default.existsSync(fullPath)) {
        import_dotenv.default.config({ path: fullPath, override: false, quiet: true });
      }
    }
  }
}
ensureEnvLoaded();
function getSupabaseSecretKey() {
  ensureEnvLoaded();
  return process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SERVICE_KEY?.trim() || process.env.service_role?.trim();
}

// api/nfe/inbound-manifestation.ts
var import_supabase_js = require("@supabase/supabase-js");

// erp/src/pages/utils/nfe/fiscalAuthorization.ts
var FISCAL_OPERATOR_ROLES = ["manager", "administrator"];
var fiscalOperatorRoles = new Set(FISCAL_OPERATOR_ROLES);
function getFiscalProfileRoles(profile) {
  const roles = /* @__PURE__ */ new Set();
  if (typeof profile?.role === "string") roles.add(profile.role);
  if (Array.isArray(profile?.roles)) {
    for (const role of profile.roles) {
      if (typeof role === "string") roles.add(role);
    }
  }
  return roles;
}
function hasFiscalOperationRole(profile) {
  return Array.from(getFiscalProfileRoles(profile)).some((role) => fiscalOperatorRoles.has(role));
}
function hasFiscalAdministratorRole(profile) {
  return profile?.role === "administrator" || Array.isArray(profile?.roles) && profile.roles.includes("administrator");
}

// api/nfe/fiscalAuthorization.ts
async function authorizeFiscalOperator(client, authorizationHeader) {
  const headerValue = Array.isArray(authorizationHeader) ? authorizationHeader[0] : authorizationHeader;
  const token = String(headerValue || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, status: 401, message: "Autentica\xE7\xE3o necess\xE1ria." };
  try {
    const { data, error } = await client.auth.getUser(token);
    const user = data?.user;
    if (error || !user?.id) return { ok: false, status: 401, message: "Sess\xE3o inv\xE1lida." };
    const { data: profile, error: profileError } = await client.from("profiles").select("role,roles").eq("id", user.id).maybeSingle();
    if (profileError)
      return { ok: false, status: 503, message: "N\xE3o foi poss\xEDvel validar a permiss\xE3o fiscal." };
    if (!hasFiscalOperationRole(profile))
      return { ok: false, status: 403, message: "Seu perfil n\xE3o pode operar documentos fiscais." };
    return { ok: true, userId: user.id, isAdministrator: hasFiscalAdministratorRole(profile) };
  } catch {
    return { ok: false, status: 503, message: "N\xE3o foi poss\xEDvel validar a permiss\xE3o fiscal." };
  }
}

// api/nfe/nfeSigner.ts
var import_node_forge = __toESM(require("node-forge"));
var import_xml_crypto = require("xml-crypto");
var import_node_crypto2 = require("node:crypto");

// api/nfe/sefazHttpsAgent.ts
var import_node_crypto = require("node:crypto");
var import_node_https = __toESM(require("node:https"));
var import_node_tls = require("node:tls");

// api/nfe/icpBrasilRoots.ts
var icpBrasilRoots = [
  "-----BEGIN CERTIFICATE-----\nMIIGrDCCBJSgAwIBAgIJANLVi0S/gZNCMA0GCSqGSIb3DQEBDQUAMIGYMQswCQYD\nVQQGEwJCUjETMBEGA1UECgwKSUNQLUJyYXNpbDE9MDsGA1UECww0SW5zdGl0dXRv\nIE5hY2lvbmFsIGRlIFRlY25vbG9naWEgZGEgSW5mb3JtYWNhbyAtIElUSTE1MDMG\nA1UEAwwsQXV0b3JpZGFkZSBDZXJ0aWZpY2Fkb3JhIFJhaXogQnJhc2lsZWlyYSB2\nMTAwHhcNMTkwNzAxMTkxNTU5WhcNMzIwNzAxMTIwMDU5WjCBmDELMAkGA1UEBhMC\nQlIxEzARBgNVBAoMCklDUC1CcmFzaWwxPTA7BgNVBAsMNEluc3RpdHV0byBOYWNp\nb25hbCBkZSBUZWNub2xvZ2lhIGRhIEluZm9ybWFjYW8gLSBJVEkxNTAzBgNVBAMM\nLEF1dG9yaWRhZGUgQ2VydGlmaWNhZG9yYSBSYWl6IEJyYXNpbGVpcmEgdjEwMIIC\nIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAk3AxKl1ZtP0pNyjChqO7qNkn\n+/sClZeqiV/Kd7KnnbkDbI2y3VWcUG7feCE/deIxot6GH6JXncRG794UZl+4doD0\nD0/cEwBd4DvrDSZm0RT40xhmYYOTxZDJxv+coTHdmsT5aNmSkktfjzYX4HQHh/7M\nem+kTOpT/3E4K6B7KVs9HkOT7nXx5yU1qYbVWqI0qpJM9mOTSFx8C9HiKcHvLCvt\n1ioXKPAmFuHPkayOcXP2MXeb+VRNjWKU4E+L2t5uZPKVx1M/9i1DztlLb4K8OfYg\nGaPDUSF1sxnoGk5qZHLleO6KjCpmuQepmgsBvxi2YNO7X2YUwQQx1AXNSolgtkAR\n5gt+1WzxhbFUhItQqlhqxgWHefLmiT5T/Ctz/P2v+zSO4efkkIzsi1iwD+ypZvM2\nlnIvB24RcSN6jzmCahLPX4CwjwIK6JsSoMVxIhpZHCguUP4LXqP8IWUZ6WgS/4zB\n7B9E0EICl2rM1PRy+6ulv+ZOW256e8a0pijUB+hXM1msUq9L92476FAAX8va3sP7\n+Uut94+bGHmubcTLImWUPrxNT7QyrvE3FyHicfiHioeFL2oV4cXTLZrEq2wS8R4P\nKPdSzNn5Z9e2uMEGYQaSNO+OwvVycpIhOBOqrm12wJ9ZhWKtM5UOo34/o37r5ZBI\nTYXAGbhqQDB9mWXwH+0CAwEAAaOB9jCB8zBOBgNVHSAERzBFMEMGBWBMAQEAMDow\nOAYIKwYBBQUHAgEWLGh0dHA6Ly9hY3JhaXouaWNwYnJhc2lsLmdvdi5ici9EUENh\nY3JhaXoucGRmMEAGA1UdHwQ5MDcwNaAzoDGGL2h0dHA6Ly9hY3JhaXouaWNwYnJh\nc2lsLmdvdi5ici9MQ1JhY3JhaXp2MTAuY3JsMB8GA1UdIwQYMBaAFHTzfv/8n1N6\n8Xzrqz6kptoYukVjMB0GA1UdDgQWBBR0837//J9TevF866s+pKbaGLpFYzAPBgNV\nHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwIBBjANBgkqhkiG9w0BAQ0FAAOCAgEA\neCNhBSuy/Ih/T+1VOtAJju85SrtoE3vET1qXASpmjQllDHG/ph7VFNRAkC+gha+B\nCbjoA5oJ/8wwl+Qdp1KGz6nXXFTLx3osU+kjm0srmBf9nyXHPqvFyvBeB0A7sYb7\nTmII9GKD20oCxsdkccR/oE/JuTaNnGq0GYZ2aDb5v62uLi21Y6P9UBiTxZqQ4ojW\nET6kXNjlK238jpXv17FR8Sg3VusCvX7Q8eJkavvHHZDeWck2fSA+ycAc2JeL2Z0B\nMSxGWpH32WM9J8+6XqCJUXHiWEV0zCE8wDYiYC+047pTxQI/gB/FcU7jvylh98DJ\nkQPHd/Tp6Og3ynlDA9n9uBbxYHVRZs9vsZ/7xTFaxRe+zk8dhgKgZ/3RrcMFB570\n2t8LFbyuUE/kQVY6rZ0QJ9qMWQ7VPLRwRhiMeU3k8WDJb/tBbOXHBqldTbWyQ+mp\nMEDWhbrzE/IED82wAuO23Tb05cYk2xC7+Izef8fSc3XdJDuPSbcDpWukzyCDtSEH\nisLiGEtIbYRiPsF3czlQPsnIEVoTTCWxHCH1zYR6zScSv18Qh69qVe2J40K5jZoP\nGEOhq/oKhVJQAdvAFW5Odp7mF3Tk9nivjjsctJSxY26LFiV5GRV+07SSse4ti0aO\njO5PLg5SWjfcOtBG2rz02EIvQAmLcb0kGBtfdj0lW/w=\n-----END CERTIFICATE-----\n",
  "-----BEGIN CERTIFICATE-----\nMIIF9DCCA9ygAwIBAgIRAPJLbRf52a18scn+p4eCaZ8wDQYJKoZIhvcNAQELBQAw\nTzELMAkGA1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2Vh\ncmNoIEdyb3VwMRUwEwYDVQQDEwxJU1JHIFJvb3QgWDEwHhcNMjYwNTEzMDAwMDAw\nWhcNMzIwOTAyMjM1OTU5WjAuMQswCQYDVQQGEwJVUzENMAsGA1UEChMESVNSRzEQ\nMA4GA1UEAxMHUm9vdCBZUjCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIB\nANvGJnN78CTJdWL3+eGfsLN5TrNBJs+VH9hRXqRbwxu9sGNiB0BD1fcOxbSUQCJI\nM1xE13Db+5Cw1w0s0EBYsvuIP/6joF0w8cuImbgR1OGgYbSQ4OpzI+DG8SGuTlcE\n873OCS+kh3srlo6vl43M5OJg4Aeo1sfHp6kTJDoIiFBNJAY+OKfX/FUvYKuhjT+n\no49lmqmupSBI5PkBQiqrEGtWU5uxU/cQWHGu8jSjFBznZqvbNPLMXMLFxCb3WTfr\nJBXXjqvWG+v4bjzxjjeAtOlU7qarRDvNOyAuQYLln904M+faKx8hnLCpJ15ZqaEg\ncNlY+9MMWcC5yvL2A2j3l9+2buggZX+dOE91zYmIdawTvSZuVvlbRrAlLxIB6pwM\nBjneXCjYQ8+3BCCjssbSNpZU3hTcBDdhfAlEDlYr6pEatnMdmDT5BqnKC92bd0Eh\nM1fbLHioLccLCuievT8ZkPhZrq7Mii7gNXAcUEAR8+lzYal+9zTg7C5DALyVOeG/\nCqfRAMn1KSHCR0NSA6P8tn/mGRlnCct5rtVCLnVySVpU6H1qGg3DgTOuskf8eahT\nMiYbI5ezPJmO5ertalskQ1utp74+eDy92PI4ftHKTbq9IWhH4YZKh3WnJEIt+oQv\nlYZbY8tpEroKrFB6PFGzrJIDRyts4HqvuH52RFj2zv/BAgMBAAGjgeswgegwDgYD\nVR0PAQH/BAQDAgEGMBMGA1UdJQQMMAoGCCsGAQUFBwMBMA8GA1UdEwEB/wQFMAMB\nAf8wHQYDVR0OBBYEFN7nW2DQIm1AKH0/DQH+pLVStFGUMB8GA1UdIwQYMBaAFHm0\nWeZ7tuXkAXOACIjIGlj26ZtuMDIGCCsGAQUFBwEBBCYwJDAiBggrBgEFBQcwAoYW\naHR0cDovL3gxLmkubGVuY3Iub3JnLzATBgNVHSAEDDAKMAgGBmeBDAECATAnBgNV\nHR8EIDAeMBygGqAYhhZodHRwOi8veDEuYy5sZW5jci5vcmcvMA0GCSqGSIb3DQEB\nCwUAA4ICAQA8spSI95KKfn2W6GMmDpHBJSPaLbsS3W93cijJCRCYAc1fsJgL1FIL\n7C0C9ecPOdcwB2fi0Dk2p94j9iTJCxmt5CFSKLRWwnXT2MMSXexVxqoVB79BdWPx\nVXETkVme/qYSAuKVHh5Ps+5BixgmwS1JkjSAc+MfrUbNssVEEnH0aEiAh+rotXAV\nJSP/Ye7LJPEwD9DWG72vVWbhAcuOf5OLjz57Ctk7MgQHynZ7+PlHJtajroCaIbtC\nr6tcZZaAwUQm+jQyeWdV+2hv9deOYFmKeQyjjcSrN5Nadrw+L9DZJLbA1HqeNvLh\nBgqpP0fvJq2N6EtD574N6eMI7uMsJTnji2UDz9el5XLSv9fqJMuDQtYVb2oTNoKp\noUqhxPVC0aq4eG5MESaIdn8b5ZGSSeAJLMHXljEdlNza+ncfkviXk1POLnnFdvx8\n/gk6M374WbLWFXw8N141B/Rl/tINGfl1TxOIiqtiMYkL02RSGb1kq34BL9NPP27z\nRGMuHGnzS3hFIrRTfKxrzUZ9RzQWzEG3K6fJ3r2nqSltkeytis9DIBoFY9VmVyjL\nM71DMi+y1+TRSJVClEMwvA4yL++7q9XZx5r5wBRWB4kQTKH5qyoZnDw7iiuh1lID\nyDFx8r7i9vIJU5HS3moZLkYWAOilMaV9N56A9Bgb6dNcHkvg3NoaYA==\n-----END CERTIFICATE-----\n",
  "-----BEGIN CERTIFICATE-----\nMIICpjCCAiugAwIBAgIRAIchZfw0tuX7qK3Vs3BftTowCgYIKoZIzj0EAwMwTzEL\nMAkGA1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2VhcmNo\nIEdyb3VwMRUwEwYDVQQDEwxJU1JHIFJvb3QgWDIwHhcNMjYwNTEzMDAwMDAwWhcN\nMzIwOTAyMjM1OTU5WjAuMQswCQYDVQQGEwJVUzENMAsGA1UEChMESVNSRzEQMA4G\nA1UEAxMHUm9vdCBZRTB2MBAGByqGSM49AgEGBSuBBAAiA2IABDwS/6vhrcVqcbBo\n+wgdI3fwn9x7DNJJOY/lTOti0vkwuRN87RhEhTH17E7XyFjWsPYhIPt/wzOqxTd2\nb+4ZJNy9ID04YywF9U5zasDVyGSNErVNtz8uSGh5izW87j77GaOB6zCB6DAOBgNV\nHQ8BAf8EBAMCAQYwEwYDVR0lBAwwCgYIKwYBBQUHAwEwDwYDVR0TAQH/BAUwAwEB\n/zAdBgNVHQ4EFgQUo8gmWo6hTNA1Y/ybI8g6rlbzT1YwHwYDVR0jBBgwFoAUfEKW\nrt5LSDv6kviejM9ti6lyN5UwMgYIKwYBBQUHAQEEJjAkMCIGCCsGAQUFBzAChhZo\ndHRwOi8veDIuaS5sZW5jci5vcmcvMBMGA1UdIAQMMAowCAYGZ4EMAQIBMCcGA1Ud\nHwQgMB4wHKAaoBiGFmh0dHA6Ly94Mi5jLmxlbmNyLm9yZy8wCgYIKoZIzj0EAwMD\naQAwZgIxAMU19WCtmxVND8UHBZRoma49Z7jPs64Dma0eTu1OChVbB/2J7GV3nvYK\nAx54uk1G9QIxAO0miLVJu8PLNiXXXkiE/gsK3CTRTF/aeo4bMX42Zw40csRU6AC2\n6hSW1/IWaas6dg==\n-----END CERTIFICATE-----\n"
];

// api/nfe/sefazHttpsAgent.ts
var trustedSefazAuthorities = [.../* @__PURE__ */ new Set([...import_node_tls.rootCertificates, ...icpBrasilRoots])];
function validateSefazClientCertificate(certPem, privateKeyPem) {
  const certificate = new import_node_crypto.X509Certificate(certPem);
  if (certificate.ca || !certificate.checkPrivateKey((0, import_node_crypto.createPrivateKey)(privateKeyPem)))
    throw Object.assign(new Error("Certificado A1 incompat\xEDvel com a chave privada."), {
      code: "A1_KEY_MISMATCH"
    });
  const now = Date.now();
  if (Date.parse(certificate.validFrom) > now || Date.parse(certificate.validTo) <= now)
    throw Object.assign(new Error("Certificado A1 fora do per\xEDodo de validade."), {
      code: "A1_CERTIFICATE_EXPIRED"
    });
}
function createSefazHttpsAgent(certPem, privateKeyPem) {
  validateSefazClientCertificate(certPem, privateKeyPem);
  return new import_node_https.default.Agent({
    cert: certPem,
    key: privateKeyPem,
    ca: trustedSefazAuthorities,
    minVersion: "TLSv1.2",
    rejectUnauthorized: true,
    keepAlive: false
  });
}

// api/nfe/nfeSigner.ts
function extractCertificateAndKey(pfxBase64, password) {
  const normalized = pfxBase64.replace(/\s/g, "");
  if (!normalized || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(normalized) || Buffer.from(normalized, "base64").toString("base64") !== normalized) {
    throw Object.assign(new Error("O certificado A1 deve conter Base64 v\xE1lido do arquivo PFX."), {
      code: "A1_BASE64_INVALID"
    });
  }
  const pfxDer = import_node_forge.default.util.decode64(normalized);
  const pfxAsn1 = import_node_forge.default.asn1.fromDer(pfxDer);
  const p12 = import_node_forge.default.pkcs12.pkcs12FromAsn1(pfxAsn1, password || "");
  const keyBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag });
  const keyBag = keyBags[import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag]?.[0] || p12.getBags({ bagType: import_node_forge.default.pki.oids.keyBag })[import_node_forge.default.pki.oids.keyBag]?.[0];
  if (!keyBag?.key) {
    throw new Error("Chave privada RSA n\xE3o encontrada no arquivo .pfx.");
  }
  const privateKeyPem = import_node_forge.default.pki.privateKeyToPem(keyBag.key);
  const certBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.certBag });
  const privateKey = (0, import_node_crypto2.createPrivateKey)(privateKeyPem);
  const certBag = certBags[import_node_forge.default.pki.oids.certBag]?.find(
    (bag) => bag.cert && !new import_node_crypto2.X509Certificate(import_node_forge.default.pki.certificateToPem(bag.cert)).ca && new import_node_crypto2.X509Certificate(import_node_forge.default.pki.certificateToPem(bag.cert)).checkPrivateKey(privateKey)
  );
  if (!certBag?.cert) {
    throw new Error("Certificado X.509 n\xE3o encontrado no arquivo .pfx.");
  }
  const certPem = import_node_forge.default.pki.certificateToPem(certBag.cert);
  validateSefazClientCertificate(certPem, privateKeyPem);
  const certDer = import_node_forge.default.asn1.toDer(import_node_forge.default.pki.certificateToAsn1(certBag.cert)).getBytes();
  const certDerBase64 = import_node_forge.default.util.encode64(certDer);
  return {
    privateKeyPem,
    certPem,
    certDerBase64
  };
}
function signNfeEventXml(xml, privateKeyPem, certDerBase64) {
  return signFiscalEventXml(xml, privateKeyPem, certDerBase64, "infEvento");
}
function signFiscalEventXml(xml, privateKeyPem, certDerBase64, elementName) {
  const elementMatch = xml.match(
    new RegExp(`<${elementName}\\s+Id="([^"]+)"[^>]*>[\\s\\S]*?<\\/${elementName}>`)
  );
  if (!elementMatch) {
    throw new Error(`Tag <${elementName} Id="..."> n\xE3o encontrada no XML para assinatura.`);
  }
  const elementId = elementMatch[1];
  const cleanCertBase64 = certDerBase64.replace(/[\r\n\s]/g, "");
  const signer = new import_xml_crypto.SignedXml({
    privateKey: privateKeyPem,
    signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1",
    canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    getKeyInfoContent: () => `<X509Data><X509Certificate>${cleanCertBase64}</X509Certificate></X509Data>`
  });
  signer.addReference({
    xpath: `//*[local-name(.)='${elementName}']`,
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315"
    ],
    digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1",
    uri: `#${elementId}`
  });
  signer.computeSignature(xml, {
    location: {
      reference: `//*[local-name(.)='${elementName === "infNFe" && xml.includes("<infNFeSupl>") ? "infNFeSupl" : elementName}']`,
      action: "after"
    }
  });
  return signer.getSignedXml();
}

// api/nfe/nationalEnvironmentEventClient.ts
var import_axios = __toESM(require("axios"));

// api/nfe/sefazTransportDiagnostic.ts
function buildSefazTransportDiagnostic(error, contextOverride) {
  const item = error && typeof error === "object" ? error : {};
  const allowed = [
    "EPROTO",
    "ECONNRESET",
    "ECONNABORTED",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "ENOTFOUND",
    "EAI_AGAIN",
    "ERR_BAD_RESPONSE",
    "ERR_BAD_REQUEST",
    "ERR_CANCELED",
    "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
    "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
    "CERT_HAS_EXPIRED",
    "DEPTH_ZERO_SELF_SIGNED_CERT",
    "SELF_SIGNED_CERT_IN_CHAIN",
    "ERR_TLS_CERT_ALTNAME_INVALID",
    "A1_KEY_MISMATCH",
    "A1_CERTIFICATE_EXPIRED",
    "SEFAZ_SOAP_FAULT",
    "SEFAZ_ENDPOINT_INVALID"
  ];
  const safeCode = (value) => typeof value === "string" && (allowed.includes(value) || /^(?:ERR_(?:SSL|TLS|OSSL)_[A-Z0-9_]{1,64}|UND_ERR_[A-Z0-9_]{1,64})$/.test(value)) ? value : "UNKNOWN_TRANSPORT_ERROR";
  const code = typeof item.response?.data === "string" && /<(?:[\w-]+:)?Fault\b/i.test(item.response.data) ? "SEFAZ_SOAP_FAULT" : safeCode(item.code);
  const status = item.response?.status;
  const message = typeof item.message === "string" ? item.message.toLowerCase() : "";
  const tlsReason = message.includes("alert unknown ca") ? "PEER_UNKNOWN_CA" : message.includes("alert certificate expired") ? "PEER_CERTIFICATE_EXPIRED" : message.includes("alert bad certificate") ? "PEER_BAD_CERTIFICATE" : message.includes("alert handshake failure") ? "PEER_HANDSHAKE_FAILURE" : void 0;
  const category = code === "SEFAZ_SOAP_FAULT" ? "SOAP_FAULT" : ["A1_KEY_MISMATCH", "A1_CERTIFICATE_EXPIRED"].includes(code) || tlsReason === "PEER_BAD_CERTIFICATE" ? "MTLS_CLIENT_CERTIFICATE" : [
    "ETIMEDOUT",
    "ECONNABORTED",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_BODY_TIMEOUT"
  ].includes(code) ? "TIMEOUT" : code === "ECONNRESET" ? "SOCKET_RESET" : ["ENOTFOUND", "EAI_AGAIN"].includes(code) ? "DNS_FAILURE" : ["ECONNREFUSED"].includes(code) ? "TCP_FAILURE" : code === "EPROTO" || /^(?:ERR_(?:SSL|TLS|OSSL)_|CERT_|UNABLE_|DEPTH_|SELF_SIGNED)/.test(code) ? "TLS_FAILURE" : Number.isInteger(status) ? "HTTP_ERROR" : "TRANSPORT_UNKNOWN";
  const name = ["Error", "AxiosError", "TypeError", "SystemError"].includes(item.name) ? item.name : "Error";
  const context = contextOverride || item.sefazTransportContext || {};
  let endpoint;
  let hostname;
  try {
    const url = new URL(context.endpoint);
    if (url.protocol === "https:" && [
      "nfe.sefa.pr.gov.br",
      "nfce.sefa.pr.gov.br",
      "homologacao.nfe.sefa.pr.gov.br",
      "homologacao.nfce.sefa.pr.gov.br",
      "www.nfe.fazenda.gov.br",
      "www1.nfe.fazenda.gov.br",
      "hom1.nfe.fazenda.gov.br"
    ].includes(url.hostname) && /^\/(?:(?:nfe|nfce)\/[A-Za-z0-9]+|NFe(?:RecepcaoEvento4|DistribuicaoDFe)\/NFe(?:RecepcaoEvento4|DistribuicaoDFe)\.asmx)$/.test(url.pathname)) {
      endpoint = `${url.origin}${url.pathname}`;
      hostname = url.hostname;
    }
  } catch {
  }
  const errno = typeof item.errno === "number" && Number.isInteger(item.errno) ? item.errno : allowed.includes(item.errno) ? item.errno : void 0;
  const syscall = ["getaddrinfo", "connect", "read", "write", "send", "recv"].includes(item.syscall) ? item.syscall : void 0;
  const causes = [];
  let cause = item.cause;
  for (let depth = 0; cause && typeof cause === "object" && depth < 2; depth++) {
    causes.push({
      code: safeCode(cause.code),
      ...Number.isInteger(cause.errno) ? { errno: cause.errno } : {},
      ...["getaddrinfo", "connect", "read", "write"].includes(cause.syscall) ? { syscall: cause.syscall } : {}
    });
    cause = cause.cause;
  }
  const peer = context.peerCertificate || {};
  const safeCN = (value) => typeof value === "string" && /^[\w .,*()/:-]{1,160}$/.test(value) ? value : void 0;
  const safeDate = (value) => typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value)) ? value : void 0;
  const peerCertificate = {
    subjectCN: safeCN(peer.subjectCN),
    issuerCN: safeCN(peer.issuerCN),
    validFrom: safeDate(peer.validFrom),
    validTo: safeDate(peer.validTo),
    fingerprint256: typeof peer.fingerprint256 === "string" && /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/i.test(peer.fingerprint256) ? peer.fingerprint256 : void 0
  };
  return {
    name,
    code,
    category,
    message: `${category}: ${tlsReason || code}`,
    ...Number.isInteger(status) && status >= 100 && status <= 599 ? { httpStatus: status } : {},
    ...tlsReason ? { tlsReason } : {},
    ...errno !== void 0 ? { errno } : {},
    ...syscall ? { syscall } : {},
    ...endpoint ? { endpoint, hostname } : {},
    ...["dns", "connect", "tls", "request", "response"].includes(context.phase) ? { phase: context.phase } : {},
    ...context.tlsProtocol === "TLSv1.2" || context.tlsProtocol === "TLSv1.3" ? { tlsProtocol: context.tlsProtocol } : {},
    ...["55", "65"].includes(context.model) ? { model: context.model } : {},
    ...[1, 2].includes(context.environment) ? { environment: context.environment } : {},
    ...Object.values(peerCertificate).some((value) => value !== void 0) ? { peerCertificate } : {},
    ...Number.isFinite(context.durationMs) && context.durationMs >= 0 ? { durationMs: Math.min(Math.round(context.durationMs), 6e5) } : {},
    ...Number.isFinite(context.timeoutMs) && context.timeoutMs > 0 ? { timeoutMs: Math.min(Math.round(context.timeoutMs), 6e5) } : {},
    ...causes.length ? { cause: causes } : {}
  };
}
var SefazTransportError = class extends Error {
  code;
  diagnostic;
  constructor(error, context) {
    const diagnostic = buildSefazTransportDiagnostic(error, context);
    super(diagnostic.message);
    this.name = diagnostic.name;
    this.code = diagnostic.code;
    this.diagnostic = diagnostic;
  }
};
function sefazTransportDiagnostic(error) {
  return error instanceof SefazTransportError ? error.diagnostic : buildSefazTransportDiagnostic(error);
}
function isPreTransmissionSefazTransportFailure(error) {
  const diagnostic = sefazTransportDiagnostic(error);
  return ["DNS_FAILURE", "TCP_FAILURE", "TLS_FAILURE", "MTLS_CLIENT_CERTIFICATE"].includes(
    diagnostic.category
  );
}

// api/nfe/nationalEnvironmentEventClient.ts
var NATIONAL_EVENT_ENDPOINTS = {
  1: "https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
  2: "https://hom1.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx"
};
async function sendNationalEventOnce(input) {
  const url = NATIONAL_EVENT_ENDPOINTS[input.environment];
  if (!url) throw new Error("Ambiente fiscal inv\xE1lido para o Ambiente Nacional.");
  const endpoint = new URL(url);
  const allowedHost = input.environment === 1 ? "www.nfe.fazenda.gov.br" : "hom1.nfe.fazenda.gov.br";
  if (endpoint.protocol !== "https:" || endpoint.hostname !== allowedHost || endpoint.pathname !== "/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx") {
    throw new Error("Endpoint de manifesta\xE7\xE3o fora da lista oficial do Ambiente Nacional.");
  }
  const startedAt = Date.now();
  const agent = createSefazHttpsAgent(input.certPem, input.privateKeyPem);
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">${input.xmlPayload}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;
  try {
    const response = await import_axios.default.post(url, envelope, {
      httpsAgent: agent,
      proxy: false,
      maxRedirects: 0,
      signal: AbortSignal.timeout(25e3),
      headers: {
        "Content-Type": 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento"',
        Accept: "application/soap+xml, text/xml"
      },
      timeout: 25e3
    });
    if (typeof response.data !== "string" || /<(?:[\w.-]+:)?Fault\b/i.test(response.data)) {
      throw new SefazTransportError(
        { name: "Error", code: "SEFAZ_SOAP_FAULT", response: { status: response.status, data: response.data } },
        { endpoint: url, environment: input.environment, phase: "response", durationMs: Date.now() - startedAt, timeoutMs: 25e3 }
      );
    }
    return response.data;
  } catch (error) {
    if (error instanceof SefazTransportError) throw error;
    throw new SefazTransportError(error, {
      endpoint: url,
      environment: input.environment,
      durationMs: Date.now() - startedAt,
      timeoutMs: 25e3
    });
  } finally {
    agent.destroy();
  }
}

// api/nfe/inboundManifestationProtocol.ts
var import_node_crypto3 = require("node:crypto");

// shared-utils/fiscalIdentifiers.ts
var CNPJ_PATTERN = /^[A-Z0-9]{12}[0-9]{2}$/;
var ACCESS_KEY_PATTERN = /^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$/;
function normalizeFiscalIdentifier(value) {
  return String(value ?? "").trim().toUpperCase().replace(/[.\-/\s]/g, "");
}

// shared-utils/fiscal-cfop-model/data/cfopBaseCatalog.ts
var CFOP_CATALOG_BASE = [
  // --- SAÍDAS INTERNAS (5.xxx) ---
  {
    code: "5102",
    description: "Venda de mercadoria adquirida ou recebida de terceiros",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55", "65"],
    active: true,
    isOwnProduction: false,
    isSt: false,
    notes: "Opera\xE7\xE3o padr\xE3o de venda varejo/com\xE9rcio no Paran\xE1."
  },
  {
    code: "5101",
    description: "Venda de produ\xE7\xE3o do estabelecimento",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55", "65"],
    active: true,
    isOwnProduction: true,
    isSt: false,
    notes: "Venda de m\xF3veis e itens fabricados no estabelecimento no Paran\xE1."
  },
  {
    code: "5405",
    description: "Venda de mercadoria adquirida de terceiros com ST (Substitu\xEDdo)",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55", "65"],
    active: true,
    isOwnProduction: false,
    isSt: true,
    notes: "Mercadoria com ICMS ST retido anteriormente (CSOSN 500) no Paran\xE1."
  },
  {
    code: "5403",
    description: "Venda de mercadoria de terceiros sujeita a ST na condi\xE7\xE3o de substituto tribut\xE1rio",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55", "65"],
    active: true,
    isOwnProduction: false,
    isSt: true,
    notes: "Venda de mercadoria de terceiros em opera\xE7\xE3o com ST, na condi\xE7\xE3o de contribuinte substituto."
  },
  {
    code: "5104",
    description: "Venda de mercadoria adquirida de terceiros efetuada fora do estabelecimento",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55", "65"],
    active: true,
    isOwnProduction: false,
    isSt: false,
    notes: "Venda realizada fora do estabelecimento (ex: entrega externa/feiras)."
  },
  {
    code: "5152",
    description: "Transfer\xEAncia de mercadoria adquirida ou recebida de terceiros",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isTransfer: true,
    notes: "Transfer\xEAncia entre filiais/dep\xF3sitos dentro do Paran\xE1."
  },
  {
    code: "5202",
    description: "Devolu\xE7\xE3o de compra para comercializa\xE7\xE3o",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    notes: "Devolu\xE7\xE3o de compra a fornecedor dentro do Paran\xE1."
  },
  {
    code: "5411",
    description: "Devolu\xE7\xE3o de compra para comercializa\xE7\xE3o com ST",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    isSt: true,
    notes: "Devolu\xE7\xE3o de mercadoria com ST a fornecedor no Paran\xE1."
  },
  {
    code: "5910",
    description: "Remessa em bonifica\xE7\xE3o, doa\xE7\xE3o ou brinde",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Brindes ou bonifica\xE7\xF5es no Paran\xE1."
  },
  {
    code: "5912",
    description: "Remessa para demonstra\xE7\xE3o",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Remessa para demonstra\xE7\xE3o no Paran\xE1."
  },
  {
    code: "5914",
    description: "Remessa para exposi\xE7\xE3o ou feira",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Remessa para showroom/feira no Paran\xE1."
  },
  {
    code: "5915",
    description: "Remessa para conserto ou reparo",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Remessa para assist\xEAncia t\xE9cnica/conserto no Paran\xE1."
  },
  {
    code: "5949",
    description: "Outra sa\xEDda de mercadoria ou presta\xE7\xE3o de servi\xE7o n\xE3o especificado",
    direction: "outbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    notes: "Outras sa\xEDdas n\xE3o especificadas dentro do Paran\xE1."
  },
  {
    code: "5933",
    description: "Presta\xE7\xE3o de servi\xE7o tributado pelo ISSQN dentro do Estado",
    direction: "outbound",
    scope: "internal",
    itemType: "service",
    allowedModels: ["55"],
    active: true,
    notes: "Exclusivo para servi\xE7o sujeito a ISSQN. Proibido para venda de mercadoria."
  },
  // --- SAÍDAS INTERESTADUAIS (6.xxx) ---
  {
    code: "6102",
    description: "Venda de mercadoria adquirida ou recebida de terceiros para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isOwnProduction: false,
    isSt: false,
    notes: "Classifica\xE7\xE3o de venda interestadual de terceiros; n\xE3o aprova a tributa\xE7\xE3o do cen\xE1rio."
  },
  {
    code: "6101",
    description: "Venda de produ\xE7\xE3o do estabelecimento para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isOwnProduction: true,
    isSt: false,
    notes: "Venda de produ\xE7\xE3o pr\xF3pria entregue em outra UF."
  },
  {
    code: "6108",
    description: "Venda de mercadoria adquirida de terceiros destinada a n\xE3o contribuinte",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isOwnProduction: false,
    stApplicability: "scenario_dependent",
    notes: "CFOP de venda a n\xE3o contribuinte; aplicabilidade e tributos dependem do cen\xE1rio e da matriz aprovada."
  },
  {
    code: "6107",
    description: "Venda de produ\xE7\xE3o do estabelecimento destinada a n\xE3o contribuinte",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isOwnProduction: true,
    isSt: false,
    notes: "Produ\xE7\xE3o pr\xF3pria para n\xE3o contribuinte em outra UF."
  },
  {
    code: "6404",
    description: "Venda de mercadoria sujeita a ST com imposto retido anteriormente",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isOwnProduction: false,
    isSt: true,
    notes: "Mercadoria com ST retido vendida para fora do Estado."
  },
  {
    code: "6403",
    description: "Venda de mercadoria de terceiros sujeita a ST na condi\xE7\xE3o de substituto tribut\xE1rio para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isOwnProduction: false,
    isSt: true,
    notes: "Venda interestadual de mercadoria de terceiros com ST, na condi\xE7\xE3o de contribuinte substituto."
  },
  {
    code: "6152",
    description: "Transfer\xEAncia de mercadoria adquirida de terceiros para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isTransfer: true,
    notes: "Transfer\xEAncia entre estabelecimentos em UFs distintas."
  },
  {
    code: "6202",
    description: "Devolu\xE7\xE3o de compra para comercializa\xE7\xE3o para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    notes: "Devolu\xE7\xE3o a fornecedor localizado em outra UF."
  },
  {
    code: "6411",
    description: "Devolu\xE7\xE3o de compra para comercializa\xE7\xE3o com ST para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    isSt: true,
    notes: "Devolu\xE7\xE3o de mercadoria com ST a fornecedor em outra UF."
  },
  {
    code: "6910",
    description: "Remessa em bonifica\xE7\xE3o, doa\xE7\xE3o ou brinde para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Brindes ou bonifica\xE7\xF5es fora do Paran\xE1."
  },
  {
    code: "6912",
    description: "Remessa para demonstra\xE7\xE3o para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Demonstra\xE7\xE3o em outra UF."
  },
  {
    code: "6914",
    description: "Remessa para exposi\xE7\xE3o ou feira para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Exposi\xE7\xE3o ou feira em outra UF."
  },
  {
    code: "6915",
    description: "Remessa para conserto ou reparo para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isShipment: true,
    notes: "Envio para conserto em outra UF."
  },
  {
    code: "6949",
    description: "Outra sa\xEDda de mercadoria ou presta\xE7\xE3o de servi\xE7o n\xE3o especificado fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    notes: "Outras sa\xEDdas interestaduais n\xE3o especificadas."
  },
  {
    code: "6933",
    description: "Presta\xE7\xE3o de servi\xE7o tributado pelo ISSQN para fora do Estado",
    direction: "outbound",
    scope: "interstate",
    itemType: "service",
    allowedModels: ["55"],
    active: true,
    notes: "Exclusivo para servi\xE7o sujeito a ISSQN. Proibido para venda de mercadoria."
  },
  // --- ENTRADAS INTERNAS (1.xxx) ---
  {
    code: "1202",
    description: "Devolu\xE7\xE3o de venda de mercadoria adquirida ou recebida de terceiros",
    direction: "inbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    notes: "Entrada por devolu\xE7\xE3o de cliente dentro do Paran\xE1."
  },
  {
    code: "1201",
    description: "Devolu\xE7\xE3o de venda de produ\xE7\xE3o do estabelecimento",
    direction: "inbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    isOwnProduction: true,
    notes: "Entrada por devolu\xE7\xE3o de venda de produ\xE7\xE3o pr\xF3pria no Paran\xE1."
  },
  {
    code: "1411",
    description: "Devolu\xE7\xE3o de venda de mercadoria adquirida de terceiros com ST",
    direction: "inbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    isSt: true,
    notes: "Entrada devolu\xE7\xE3o de mercadoria com ST no Paran\xE1."
  },
  {
    code: "1949",
    description: "Outra entrada de mercadoria ou presta\xE7\xE3o de servi\xE7o n\xE3o especificada",
    direction: "inbound",
    scope: "internal",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    notes: "Entradas diversas / estorno conforme RICMS/PR art. 298."
  },
  // --- ENTRADAS INTERESTADUAIS (2.xxx) ---
  {
    code: "2202",
    description: "Devolu\xE7\xE3o de venda de mercadoria adquirida de terceiros fora do Estado",
    direction: "inbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    notes: "Entrada por devolu\xE7\xE3o de cliente localizado em outra UF."
  },
  {
    code: "2201",
    description: "Devolu\xE7\xE3o de venda de produ\xE7\xE3o do estabelecimento fora do Estado",
    direction: "inbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    isOwnProduction: true,
    notes: "Entrada por devolu\xE7\xE3o de cliente de outra UF para produ\xE7\xE3o pr\xF3pria."
  },
  {
    code: "2411",
    description: "Devolu\xE7\xE3o de venda de mercadoria com ST fora do Estado",
    direction: "inbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    isReturn: true,
    isSt: true,
    notes: "Entrada devolu\xE7\xE3o de mercadoria com ST de outra UF."
  },
  {
    code: "2949",
    description: "Outra entrada de mercadoria ou presta\xE7\xE3o de servi\xE7o n\xE3o especificada de fora do Estado",
    direction: "inbound",
    scope: "interstate",
    itemType: "product",
    allowedModels: ["55"],
    active: true,
    notes: "Outras entradas interestaduais n\xE3o especificadas."
  }
];

// shared-utils/fiscal-cfop-model/data/cfopSemantics.ts
var CFOP_SEMANTICS = {
  // --- Saídas Internas (5.xxx) ---
  "5102": { operationType: "sale", merchandiseOrigin: "third_party" },
  "5101": { operationType: "sale", merchandiseOrigin: "own_production" },
  "5405": { operationType: "sale", merchandiseOrigin: "third_party" },
  "5403": { operationType: "sale", merchandiseOrigin: "third_party" },
  "5104": { operationType: "sale_outside_establishment", merchandiseOrigin: "third_party" },
  "5152": { operationType: "transfer", merchandiseOrigin: "third_party" },
  "5202": { operationType: "supplier_return", merchandiseOrigin: "third_party" },
  "5411": { operationType: "supplier_return", merchandiseOrigin: "third_party" },
  "5910": { operationType: "bonus_donation_gift", merchandiseOrigin: "not_applicable" },
  "5912": { operationType: "shipment", merchandiseOrigin: "not_applicable" },
  "5914": { operationType: "shipment", merchandiseOrigin: "not_applicable" },
  "5915": { operationType: "shipment", merchandiseOrigin: "not_applicable" },
  "5949": { operationType: "other", merchandiseOrigin: "not_applicable" },
  "5933": { operationType: "service", merchandiseOrigin: "not_applicable" },
  // --- Saídas Interestaduais (6.xxx) ---
  "6102": { operationType: "sale", merchandiseOrigin: "third_party" },
  "6101": { operationType: "sale", merchandiseOrigin: "own_production" },
  "6108": { operationType: "sale_to_non_taxpayer", merchandiseOrigin: "third_party" },
  "6107": { operationType: "sale_to_non_taxpayer", merchandiseOrigin: "own_production" },
  "6404": { operationType: "sale", merchandiseOrigin: "third_party" },
  "6403": { operationType: "sale", merchandiseOrigin: "third_party" },
  "6152": { operationType: "transfer", merchandiseOrigin: "third_party" },
  "6202": { operationType: "supplier_return", merchandiseOrigin: "third_party" },
  "6411": { operationType: "supplier_return", merchandiseOrigin: "third_party" },
  "6910": { operationType: "bonus_donation_gift", merchandiseOrigin: "not_applicable" },
  "6912": { operationType: "shipment", merchandiseOrigin: "not_applicable" },
  "6914": { operationType: "shipment", merchandiseOrigin: "not_applicable" },
  "6915": { operationType: "shipment", merchandiseOrigin: "not_applicable" },
  "6949": { operationType: "other", merchandiseOrigin: "not_applicable" },
  "6933": { operationType: "service", merchandiseOrigin: "not_applicable" },
  // --- Entradas Internas (1.xxx) ---
  "1202": { operationType: "customer_return", merchandiseOrigin: "third_party" },
  "1201": { operationType: "customer_return", merchandiseOrigin: "own_production" },
  "1411": { operationType: "customer_return", merchandiseOrigin: "third_party" },
  "1949": { operationType: "other", merchandiseOrigin: "not_applicable" },
  // --- Entradas Interestaduais (2.xxx) ---
  "2202": { operationType: "customer_return", merchandiseOrigin: "third_party" },
  "2201": { operationType: "customer_return", merchandiseOrigin: "own_production" },
  "2411": { operationType: "customer_return", merchandiseOrigin: "third_party" },
  "2949": { operationType: "other", merchandiseOrigin: "not_applicable" }
};

// shared-utils/fiscal-cfop-model/catalog.ts
if (CFOP_CATALOG_BASE.length !== Object.keys(CFOP_SEMANTICS).length) {
  throw new Error("Cat\xE1logo CFOP sem classifica\xE7\xE3o sem\xE2ntica completa.");
}
if (new Set(CFOP_CATALOG_BASE.map((item) => item.code)).size !== CFOP_CATALOG_BASE.length) {
  throw new Error("Cat\xE1logo CFOP cont\xE9m c\xF3digo duplicado.");
}
var CANONICAL_CFOPS = CFOP_CATALOG_BASE.map((item) => {
  const semantics = CFOP_SEMANTICS[item.code];
  if (!semantics) throw new Error(`CFOP ${item.code} sem natureza ou origem classificada.`);
  return { ...item, ...semantics };
});
var CFOP_BY_CODE = new Map(
  CANONICAL_CFOPS.map((def) => [def.code, def])
);

// erp/src/pages/utils/nfe/nfeXmlBuilder.ts
function getSaoPauloDateParts(instant) {
  if (!(instant instanceof Date) || Number.isNaN(instant.getTime()))
    throw new Error("Instante de emiss\xE3o inv\xE1lido.");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(instant);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}
function formatNfeDateTime(instant) {
  const parts = getSaoPauloDateParts(instant);
  const localTimeAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second)
  );
  const offsetMinutes = Math.round((localTimeAsUtc - instant.getTime()) / 6e4);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absoluteOffsetMinutes = Math.abs(offsetMinutes);
  const offset = `${sign}${String(Math.floor(absoluteOffsetMinutes / 60)).padStart(2, "0")}:${String(absoluteOffsetMinutes % 60).padStart(2, "0")}`;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}

// api/nfe/inboundManifestationProtocol.ts
var extractTag = (xml, tag) => {
  const match = xml.match(
    new RegExp(`<(?:(?:[\\w.-]+):)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${tag}\\s*>`, "i")
  );
  return match?.[1]?.trim() || "";
};
var extractBlock = (xml, tag) => {
  const match = xml.match(
    new RegExp(`<(?:(?:[\\w.-]+):)?${tag}\\b[^>]*>[\\s\\S]*?<\\/(?:(?:[\\w.-]+):)?${tag}\\s*>`, "i")
  );
  return match?.[0] || "";
};
function buildInboundScienceEventXml(input) {
  const batchId = `${String((0, import_node_crypto3.randomInt)(0, 1e12)).padStart(12, "0")}${String((0, import_node_crypto3.randomInt)(0, 1e3)).padStart(3, "0")}`;
  return `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${batchId}</idLote>${buildInboundScienceEventElement(input)}</envEvento>`;
}
function buildInboundScienceEventElement(input) {
  const { accessKey, environment, recipientCnpj } = input;
  if (!ACCESS_KEY_PATTERN.test(accessKey) || accessKey.slice(20, 22) !== "55")
    throw new Error("A Ci\xEAncia da Emiss\xE3o deste fluxo exige chave de NF-e modelo 55 v\xE1lida.");
  if (!CNPJ_PATTERN.test(recipientCnpj))
    throw new Error("O CNPJ destinat\xE1rio informado para a Ci\xEAncia \xE9 inv\xE1lido.");
  if (environment !== 1 && environment !== 2)
    throw new Error("O ambiente fiscal da NF-e n\xE3o foi identificado.");
  const timestamp = formatNfeDateTime(/* @__PURE__ */ new Date());
  return `<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="ID210210${accessKey}01"><cOrgao>91</cOrgao><tpAmb>${environment}</tpAmb><CNPJ>${recipientCnpj}</CNPJ><chNFe>${accessKey}</chNFe><dhEvento>${timestamp}</dhEvento><tpEvento>210210</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Ciencia da Operacao</descEvento></detEvento></infEvento></evento>`;
}
function buildInboundScienceEventBatchXml(signedEvents) {
  if (signedEvents.length < 1 || signedEvents.length > 20)
    throw new Error("O lote de Ci\xEAncia deve conter entre 1 e 20 eventos.");
  if (signedEvents.some(
    (event) => !/^<evento\b[\s\S]*<infEvento\b/i.test(event) || !/<Signature\b/i.test(event)
  )) {
    throw new Error("O lote cont\xE9m evento sem a assinatura digital esperada.");
  }
  const batchId = `${String((0, import_node_crypto3.randomInt)(0, 1e12)).padStart(12, "0")}${String((0, import_node_crypto3.randomInt)(0, 1e3)).padStart(3, "0")}`;
  return `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${batchId}</idLote>${signedEvents.join("")}</envEvento>`;
}
function parseInboundManifestationResponse(xml) {
  const eventResult = extractBlock(xml, "retEvento");
  const batchResult = extractBlock(xml, "retEnvEvento") || xml;
  const resultXml = eventResult || batchResult;
  const cStat = extractTag(resultXml, "cStat") || null;
  const xMotivo = extractTag(resultXml, "xMotivo") || null;
  const protocolNumber = extractTag(resultXml, "nProt") || null;
  const protocolDate = extractTag(resultXml, "dhRegEvento") || null;
  if (eventResult && ["135", "136"].includes(cStat || "")) {
    return { status: "registered", cStat, xMotivo, protocolNumber, protocolDate };
  }
  if (!cStat || cStat === "128" || cStat === "573") {
    return { status: "unknown", cStat, xMotivo, protocolNumber, protocolDate };
  }
  return { status: "rejected", cStat, xMotivo, protocolNumber, protocolDate };
}
function parseInboundManifestationBatchResponse(xml) {
  const blocks = [...xml.matchAll(/<(?:[\w.-]+:)?retEvento\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?retEvento\s*>/gi)].map((match) => match[0]);
  return blocks.map((block) => ({
    accessKey: extractTag(block, "chNFe") || null,
    responseXml: block,
    ...parseInboundManifestationResponse(block)
  }));
}

// api/nfe/inbound-manifestation/processAutomaticScienceBatch.ts
var import_node_crypto4 = require("node:crypto");
async function processAutomaticScienceBatch(db, candidates, hasMore, configuredCnpj, userId, pfxBase64) {
  const environment = Number(candidates[0]?.ambiente);
  let certificate;
  let prepared;
  try {
    certificate = extractCertificateAndKey(pfxBase64, process.env.NFE_CERTIFICATE_PASSWORD || "");
    prepared = candidates.map((invoice) => {
      const accessKey = normalizeFiscalIdentifier(invoice.chave_acesso);
      const recipientCnpj = normalizeFiscalIdentifier(invoice.destinatario_cnpj);
      const event = buildInboundScienceEventElement({ accessKey, environment, recipientCnpj });
      const signedEvent = signNfeEventXml(event, certificate.privateKeyPem, certificate.certDerBase64);
      return {
        accessKey,
        environment,
        recipientCnpj,
        signedEvent,
        signedXml: buildInboundScienceEventBatchXml([signedEvent])
      };
    });
  } catch (error) {
    return {
      status: 409,
      body: {
        success: false,
        error: error instanceof Error ? error.message : "N\xE3o foi poss\xEDvel preparar a Ci\xEAncia da Emiss\xE3o."
      }
    };
  }
  const { data: batchRows, error: batchError } = await db.rpc(
    "reserve_sefaz_manifestation_batch",
    { p_cnpj: configuredCnpj }
  );
  if (batchError)
    return {
      status: 503,
      body: {
        success: false,
        skipped: true,
        retryable: true,
        hasMore,
        error: "N\xE3o foi poss\xEDvel reservar a fila de Ci\xEAncia por CNPJ."
      }
    };
  const batchLease = Array.isArray(batchRows) ? batchRows[0] : batchRows;
  if (!batchLease?.allowed)
    return {
      status: 429,
      body: {
        success: false,
        skipped: true,
        hasMore,
        retryAfter: batchLease?.next_allowed_at || null,
        error: "Outro lote de Ci\xEAncia est\xE1 em processamento ou aguardando o intervalo m\xEDnimo por CNPJ."
      }
    };
  if (!batchLease.claim_token)
    return {
      status: 503,
      body: {
        success: false,
        skipped: true,
        retryable: true,
        hasMore,
        error: "A fila de Ci\xEAncia foi reservada sem identificador de execu\xE7\xE3o."
      }
    };
  const finishBatch = async (cooldownSeconds2) => {
    const { data, error } = await db.rpc("finish_sefaz_manifestation_batch", {
      p_cnpj: configuredCnpj,
      p_claim_token: batchLease.claim_token,
      p_cooldown_seconds: cooldownSeconds2
    });
    const finished = Array.isArray(data) ? data[0] : data;
    return error ? null : finished?.next_allowed_at || null;
  };
  let reservations;
  try {
    reservations = await Promise.all(prepared.map(async (event) => {
      const requestId = (0, import_node_crypto4.randomUUID)();
      const { data, error } = await db.rpc("reserve_inbound_manifestation_event", {
        p_access_key: event.accessKey,
        p_environment: event.environment,
        p_recipient_cnpj: event.recipientCnpj,
        p_signed_xml: event.signedXml,
        p_user_id: userId,
        p_request_id: requestId
      });
      const reservation = Array.isArray(data) ? data[0] : data;
      return { event, reservation, error };
    }));
  } catch {
    const nextAllowedAt2 = await finishBatch(0);
    return {
      status: 503,
      body: {
        success: false,
        skipped: true,
        hasMore,
        retryable: true,
        retryAfter: nextAllowedAt2,
        error: "N\xE3o foi poss\xEDvel reservar os eventos individuais de Ci\xEAncia."
      }
    };
  }
  const reserved = reservations.filter((item) => !item.error && item.reservation?.created === true && item.reservation.event_id).map((item) => ({ ...item.event, eventId: item.reservation.event_id }));
  const reservationPendingCount = reservations.filter((item) => item.error && ![
    "INBOUND_MANIFESTATION_PREVIOUS_EVENT_PENDING",
    "INBOUND_INVOICE_NOT_FOUND",
    "INBOUND_MANIFESTATION_REQUIRES_SUMMARY",
    "INBOUND_MANIFESTATION_ENVIRONMENT_MISMATCH",
    "INBOUND_MANIFESTATION_RECIPIENT_MISMATCH"
  ].some((code) => String(item.error.message || "").includes(code))).length;
  if (!reserved.length) {
    const nextAllowedAt2 = await finishBatch(0);
    return {
      status: reservationPendingCount ? 202 : 200,
      body: {
        success: !reservationPendingCount,
        skipped: !reservationPendingCount,
        hasMore,
        nextAllowedAt: nextAllowedAt2,
        pending: Boolean(reservationPendingCount),
        pendingCount: reservationPendingCount,
        retryable: Boolean(reservationPendingCount),
        message: reservationPendingCount ? "Algumas Ci\xEAncias n\xE3o puderam ser reservadas e precisam de reconcilia\xE7\xE3o." : "Nenhuma Ci\xEAncia nova precisou ser transmitida."
      }
    };
  }
  let responseXml;
  try {
    responseXml = await sendNationalEventOnce({
      environment,
      xmlPayload: buildInboundScienceEventBatchXml(reserved.map((event) => event.signedEvent)),
      certPem: certificate.certPem,
      privateKeyPem: certificate.privateKeyPem
    });
  } catch (error) {
    const diagnostic = sefazTransportDiagnostic(error);
    console.error("[inbound-manifestation] Falha no envio do lote de Ci\xEAncia:", diagnostic);
    const preTransmission = isPreTransmissionSefazTransportFailure(error);
    await db.from("inbound_manifestation_events").update({
      status: preTransmission ? "pre_transmission_failed" : "unknown",
      xmotivo: preTransmission ? `Falha local de conex\xE3o antes do envio ao Ambiente Nacional (${diagnostic.message}).` : "Transmiss\xE3o do lote iniciada sem confirma\xE7\xE3o da resposta do Ambiente Nacional."
    }).in("id", reserved.map((event) => event.eventId)).eq("status", "transmitting");
    const nextAllowedAt2 = await finishBatch(5);
    if (preTransmission) {
      return {
        status: 503,
        body: {
          success: false,
          hasMore: true,
          retryable: true,
          retryAfter: nextAllowedAt2 || new Date(Date.now() + 5e3).toISOString(),
          pending: false,
          error: `N\xE3o foi poss\xEDvel conectar com seguran\xE7a ao Ambiente Nacional antes do envio (${diagnostic.code}). Nenhuma Ci\xEAncia foi transmitida; uma nova tentativa ocorrer\xE1 automaticamente.`
        }
      };
    }
    return {
      status: 202,
      body: {
        success: false,
        hasMore,
        retryAfter: nextAllowedAt2 || new Date(Date.now() + 5e3).toISOString(),
        pending: true,
        pendingCount: reserved.length + reservationPendingCount,
        error: "Resultado incerto ap\xF3s o envio do lote. N\xE3o reenvie as Ci\xEAncias at\xE9 reconciliar o hist\xF3rico fiscal."
      }
    };
  }
  const eventResults = parseInboundManifestationBatchResponse(responseXml);
  const sefazBlocked = eventResults.some((item) => item.cStat === "656") || /<(?:[\w.-]+:)?cStat\b[^>]*>\s*656\s*<\//i.test(responseXml);
  const updateResults = await Promise.all(reserved.map(async (event) => {
    const result = eventResults.find((item) => item.accessKey === event.accessKey) || {
      status: "unknown",
      cStat: null,
      xMotivo: "A resposta n\xE3o trouxe retorno individual para esta NF-e.",
      protocolNumber: null,
      protocolDate: null,
      responseXml
    };
    const { data, error } = await db.from("inbound_manifestation_events").update({
      status: result.status,
      response_xml: result.responseXml || responseXml,
      cstat: result.cStat,
      xmotivo: result.xMotivo,
      protocol_number: result.protocolNumber,
      protocol_date: result.protocolDate,
      confirmed_at: result.status === "registered" ? (/* @__PURE__ */ new Date()).toISOString() : null
    }).eq("id", event.eventId).eq("status", "transmitting").select("id").maybeSingle();
    return { status: result.status, error: Boolean(error || !data) };
  }));
  const registeredCount = updateResults.filter((item) => !item.error && item.status === "registered").length;
  const rejectedCount = updateResults.filter((item) => !item.error && item.status === "rejected").length;
  const pendingCount = updateResults.filter((item) => item.error || item.status === "unknown").length + reservationPendingCount;
  const cooldownSeconds = sefazBlocked ? 3600 : 5;
  const nextAllowedAt = await finishBatch(cooldownSeconds);
  const shouldContinueQueue = hasMore || registeredCount > 0;
  return {
    status: pendingCount ? 202 : registeredCount ? 200 : 422,
    body: {
      success: !pendingCount && registeredCount > 0,
      hasMore: shouldContinueQueue,
      xmlLookupPending: registeredCount > 0,
      nextAllowedAt: nextAllowedAt || new Date(Date.now() + cooldownSeconds * 1e3).toISOString(),
      retryAfter: sefazBlocked ? nextAllowedAt || new Date(Date.now() + 36e5).toISOString() : void 0,
      sefazBlocked,
      processed: registeredCount > 0,
      processedCount: registeredCount,
      rejectedCount,
      pending: Boolean(pendingCount),
      pendingCount,
      retryable: Boolean(reservationPendingCount),
      error: pendingCount ? "O lote foi enviado, mas h\xE1 Ci\xEAncias sem confirma\xE7\xE3o individual; n\xE3o reenvie at\xE9 reconciliar o hist\xF3rico." : registeredCount ? void 0 : "A SEFAZ rejeitou todas as Ci\xEAncias deste lote."
    }
  };
}

// shared-utils/stock/inboundInvoiceCompleteness.ts
var COMMERCIAL_VALUE_KEYS = [
  "quantity",
  "quantidade",
  "qCom",
  "unitCost",
  "unit_cost",
  "valor_unitario",
  "vUnCom",
  "totalCost",
  "total_cost",
  "valor_total",
  "vProd"
];
function hasInboundItemCommercialData(items) {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.some((item) => {
    if (!item || typeof item !== "object") return false;
    const record = item;
    return COMMERCIAL_VALUE_KEYS.some((key) => {
      const value = Number(record[key] ?? 0);
      return Number.isFinite(value) && value !== 0;
    });
  });
}

// api/nfe/inboundXmlConsultQueue.ts
var INBOUND_XML_CONSULT_RETRY_INTERVAL_MS = 15 * 60 * 1e3;
var SEFAZ_DFE_AVAILABILITY_WINDOW_MS = 90 * 24 * 60 * 60 * 1e3;
function queryKey(accessKey, environment) {
  return `${accessKey}:${Number(environment)}`;
}
function registeredManifestationKeys(events) {
  return new Set(
    events.filter((event) => event.status === "registered").map((event) => queryKey(event.access_key, event.environment))
  );
}
function attemptTime(attempt, now) {
  const consultedAt = attempt.consulted_at ? Date.parse(attempt.consulted_at) : NaN;
  return Number.isFinite(consultedAt) ? consultedAt : now;
}
function isWithinSefazDfeWindow(invoice, now) {
  if (!invoice.data_emissao) return true;
  const issuedAt = Date.parse(invoice.data_emissao);
  if (!Number.isFinite(issuedAt)) return true;
  return now - issuedAt <= SEFAZ_DFE_AVAILABILITY_WINDOW_MS;
}
function isPermanentXmlConsultResult(result) {
  return result === "full_without_commercial_data";
}
function getNextInboundXmlConsultRetryAt(summaries, manifestationEvents, consultedKeys, now = Date.now()) {
  const registered = registeredManifestationKeys(manifestationEvents);
  const attempts = new Map(
    consultedKeys.map((attempt) => [
      queryKey(attempt.access_key, attempt.environment),
      attempt
    ])
  );
  const retryAt = summaries.filter(
    (invoice) => registered.has(queryKey(invoice.chave_acesso, invoice.ambiente)) && isWithinSefazDfeWindow(invoice, now)
  ).map((invoice) => attempts.get(queryKey(invoice.chave_acesso, invoice.ambiente))).filter(
    (attempt) => Boolean(attempt) && !isPermanentXmlConsultResult(attempt?.result)
  ).map((attempt) => attemptTime(attempt, now) + INBOUND_XML_CONSULT_RETRY_INTERVAL_MS).sort((a, b) => a - b)[0];
  return retryAt === void 0 ? null : new Date(Math.max(now, retryAt)).toISOString();
}
function selectPendingInboundXmlConsults(summaries, manifestationEvents, consultedKeys, now = Date.now()) {
  const registered = registeredManifestationKeys(manifestationEvents);
  const attempts = new Map(
    consultedKeys.map((attempt) => [
      queryKey(attempt.access_key, attempt.environment),
      attempt
    ])
  );
  return summaries.filter((invoice) => {
    const key = queryKey(invoice.chave_acesso, invoice.ambiente);
    if (!registered.has(key) || !isWithinSefazDfeWindow(invoice, now)) return false;
    const attempt = attempts.get(key);
    if (attempt && isPermanentXmlConsultResult(attempt.result)) return false;
    return !attempt || now >= attemptTime(attempt, now) + INBOUND_XML_CONSULT_RETRY_INTERVAL_MS;
  }).sort((a, b) => {
    const aAttempt = attempts.get(queryKey(a.chave_acesso, a.ambiente));
    const bAttempt = attempts.get(queryKey(b.chave_acesso, b.ambiente));
    if (!aAttempt) return bAttempt ? -1 : 0;
    if (!bAttempt) return 1;
    return attemptTime(aAttempt, now) - attemptTime(bAttempt, now);
  });
}

// api/nfe/inbound-manifestation/consultNextRegisteredSummary.ts
var DIRECT_CONSULT_INTERVAL_MS = 5 * 60 * 1e3;
async function getNextDirectConsultAt(db, configuredCnpj) {
  const { data } = await db.from("sefaz_direct_consult_control").select("next_allowed_at").eq("cnpj", configuredCnpj).maybeSingle();
  return typeof data?.next_allowed_at === "string" ? data.next_allowed_at : new Date(Date.now() + DIRECT_CONSULT_INTERVAL_MS).toISOString();
}
async function consultNextRegisteredSummary(db, configuredCnpj, invoice, remainingCount, authorizationHeader) {
  const accessKey = normalizeFiscalIdentifier(invoice.chave_acesso);
  const environment = Number(invoice.ambiente);
  const environmentName = environment === 1 ? "production" : "homologation";
  const normalizedAuthorization = typeof authorizationHeader === "string" && authorizationHeader.trim() ? authorizationHeader.trim() : void 0;
  const { data, error } = await db.functions.invoke("sefaz-inbound-sync", {
    body: { accessKey, environment: environmentName },
    ...normalizedAuthorization ? { headers: { Authorization: normalizedAuthorization } } : {}
  });
  if (error || !data) {
    const retryAfter2 = await getNextDirectConsultAt(db, configuredCnpj);
    return {
      status: 202,
      body: {
        success: false,
        pending: true,
        retryable: true,
        hasMore: true,
        retryAfter: retryAfter2,
        xmlLookupPending: true,
        error: "N\xE3o foi poss\xEDvel confirmar a consulta autom\xE1tica do XML. A fila tentar\xE1 novamente ap\xF3s o intervalo da SEFAZ."
      }
    };
  }
  if (data.code === "SEFAZ_DIRECT_COOLDOWN") {
    return {
      status: 200,
      body: {
        success: true,
        skipped: true,
        hasMore: true,
        retryAfter: data.retryAfter || await getNextDirectConsultAt(db, configuredCnpj),
        xmlLookupPending: true,
        message: "A consulta autom\xE1tica do XML aguarda o intervalo de cinco minutos por CNPJ."
      }
    };
  }
  if (data.success !== true) {
    const retryAfter2 = typeof data.retryAfter === "string" ? data.retryAfter : await getNextDirectConsultAt(db, configuredCnpj);
    return {
      status: 202,
      body: {
        success: false,
        pending: true,
        retryable: true,
        hasMore: true,
        retryAfter: retryAfter2,
        sefazBlocked: data.code === "SEFAZ_RATE_LIMIT" || data.cStat === "656",
        xmlLookupPending: true,
        cStat: typeof data.cStat === "string" ? data.cStat : null,
        error: typeof data.message === "string" ? data.message : "A SEFAZ ainda n\xE3o confirmou a consulta autom\xE1tica do XML."
      }
    };
  }
  const documentKind = data.document?.kind;
  const documentHasCommercialData = data.document?.hasCommercialData !== false;
  let persistedFullXml = false;
  let persistedItemsCount = 0;
  if (documentKind === "full") {
    const { data: savedInvoice, error: savedInvoiceError } = await db.from("inbound_invoices").select("xml_conteudo,itens").eq("id", invoice.id).maybeSingle();
    const hasFullXml = !savedInvoiceError && /<(?:[\w.-]+:)?(?:nfeProc|infNFe)\b/i.test(String(savedInvoice?.xml_conteudo || ""));
    const hasCommercialData = !savedInvoiceError && hasInboundItemCommercialData(savedInvoice?.itens);
    persistedFullXml = hasFullXml && hasCommercialData;
    persistedItemsCount = Array.isArray(savedInvoice?.itens) ? savedInvoice.itens.length : 0;
  }
  const fullWithoutCommercialData = documentKind === "full" && !documentHasCommercialData;
  const retryNeeded = !persistedFullXml && !fullWithoutCommercialData;
  const attemptResult = persistedFullXml ? "full_received" : fullWithoutCommercialData ? "full_without_commercial_data" : documentKind === "summary" || documentKind === "full" ? "summary" : "no_document";
  const { error: attemptError } = await db.from("sefaz_inbound_xml_consult_attempts").upsert({
    access_key: accessKey,
    environment,
    result: attemptResult,
    consulted_at: (/* @__PURE__ */ new Date()).toISOString()
  }, { onConflict: "access_key,environment" });
  if (attemptError) {
    return {
      status: 503,
      body: {
        success: false,
        retryable: true,
        hasMore: true,
        retryAfter: await getNextDirectConsultAt(db, configuredCnpj),
        xmlLookupPending: true,
        error: "A consulta terminou, mas n\xE3o foi poss\xEDvel salvar o hor\xE1rio da pr\xF3xima tentativa."
      }
    };
  }
  const retryAfter = remainingCount > 0 ? await getNextDirectConsultAt(db, configuredCnpj) : retryNeeded ? new Date(Date.now() + INBOUND_XML_CONSULT_RETRY_INTERVAL_MS).toISOString() : null;
  return {
    status: 200,
    body: {
      success: true,
      processed: persistedFullXml,
      xmlCompleted: persistedFullXml,
      xmlItemsCount: persistedItemsCount,
      xmlLookupPending: remainingCount > 0 || retryNeeded,
      hasMore: remainingCount > 0 || retryNeeded,
      retryAfter,
      cStat: typeof data.cStat === "string" ? data.cStat : null,
      xMotivo: typeof data.xMotivo === "string" ? data.xMotivo : null,
      message: persistedFullXml ? `XML completo e ${persistedItemsCount} itens importados automaticamente da SEFAZ.` : fullWithoutCommercialData ? "A SEFAZ retornou o XML com itens sem quantidades ou valores comerciais; a nota permanece marcada como incompleta para confer\xEAncia." : "A SEFAZ ainda n\xE3o disponibilizou o XML completo desta nota; uma nova consulta autom\xE1tica ser\xE1 feita em 15 minutos."
    }
  };
}

// api/nfe/inbound-manifestation.ts
var supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "https://hkoxhourxwlddgsfdgws.supabase.co";
var serviceKey = getSupabaseSecretKey() || "";
var isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST")
    return res.status(405).json({ success: false, error: "M\xE9todo n\xE3o permitido." });
  if (!serviceKey)
    return res.status(503).json({ success: false, error: "Servi\xE7o fiscal indispon\xEDvel." });
  const db = (0, import_supabase_js.createClient)(supabaseUrl, serviceKey);
  const authorization = await authorizeFiscalOperator(db, req.headers.authorization);
  if (!authorization.ok)
    return res.status(authorization.status).json({ success: false, error: authorization.message });
  const automatic = req.body?.action === "process-auto";
  const requestId = automatic ? (0, import_node_crypto5.randomUUID)() : String(req.body?.requestId || "");
  let accessKey = normalizeFiscalIdentifier(req.body?.accessKey);
  if (!automatic && !ACCESS_KEY_PATTERN.test(accessKey))
    return res.status(400).json({ success: false, error: "Chave de acesso inv\xE1lida." });
  if (!isUuid(requestId))
    return res.status(400).json({ success: false, error: "Identificador da solicita\xE7\xE3o inv\xE1lido." });
  const { data: settingsRow, error: settingsError } = await db.from("settings").select("data").eq("id", "app").maybeSingle();
  const configuredCnpj = normalizeFiscalIdentifier(settingsRow?.data?.companyCnpj);
  const autoScienceEnabled = settingsRow?.data?.autoInboundScienceEnabled === true;
  if (settingsError || !CNPJ_PATTERN.test(configuredCnpj))
    return res.status(409).json({ success: false, error: "O CNPJ da empresa n\xE3o est\xE1 configurado corretamente." });
  if (automatic) {
    const candidates = [];
    const xmlCandidates = [];
    let nextXmlConsultRetryAt = null;
    let xmlConsultTrackingAvailable = true;
    let foundEligible = false;
    let batchEnvironment = null;
    for (let offset = 0; candidates.length < 20; offset += 100) {
      const { data: summaries, error: summariesError } = await db.from("inbound_invoices").select("id,chave_acesso,modelo,ambiente,destinatario_cnpj,status_sefaz,xml_conteudo,data_emissao").eq("status_sefaz", "autorizada").ilike("xml_conteudo", "%resNFe%").order("data_emissao", { ascending: false }).order("id", { ascending: true }).range(offset, offset + 99);
      if (summariesError)
        return res.status(503).json({ success: false, error: "N\xE3o foi poss\xEDvel procurar notas resumo pendentes." });
      if (!summaries?.length) break;
      const eligible = summaries.filter((invoice2) => {
        const key = normalizeFiscalIdentifier(invoice2.chave_acesso);
        const environment2 = Number(invoice2.ambiente);
        return ACCESS_KEY_PATTERN.test(key) && key.slice(20, 22) === "55" && (environment2 === 1 || environment2 === 2) && normalizeFiscalIdentifier(invoice2.destinatario_cnpj) === configuredCnpj && String(invoice2.modelo || key.slice(20, 22)) === "55" && /<(?:[\w.-]+:)?resNFe\b/i.test(String(invoice2.xml_conteudo || ""));
      }).map((invoice2) => ({
        ...invoice2,
        chave_acesso: normalizeFiscalIdentifier(invoice2.chave_acesso),
        ambiente: Number(invoice2.ambiente)
      }));
      if (eligible.length) {
        foundEligible = true;
        const candidateKeys = eligible.map((invoice2) => normalizeFiscalIdentifier(invoice2.chave_acesso));
        const { data: previousEvents, error: previousEventsError } = await db.from("inbound_manifestation_events").select("access_key,environment,status").eq("event_type", "210210").in("access_key", candidateKeys);
        if (previousEventsError)
          return res.status(503).json({ success: false, error: "N\xE3o foi poss\xEDvel confirmar se j\xE1 existe uma Ci\xEAncia registrada." });
        const attemptedKeys = new Set(
          (previousEvents || []).filter((event) => event.status !== "pre_transmission_failed").map((event) => `${event.access_key}:${event.environment}`)
        );
        let previousConsults = [];
        if (xmlConsultTrackingAvailable) {
          const consultResult = await db.from("sefaz_inbound_xml_consult_attempts").select("access_key,environment,consulted_at,result").in("access_key", candidateKeys);
          if (consultResult.error) {
            const consultError = consultResult.error;
            const consultTableMissing = ["42P01", "PGRST205"].includes(consultError.code || "") || /sefaz_inbound_xml_consult_attempts/i.test(consultError.message || "") && /(does not exist|could not find|not found)/i.test(consultError.message || "");
            if (!consultTableMissing)
              return res.status(503).json({ success: false, error: "N\xE3o foi poss\xEDvel conferir as consultas autom\xE1ticas de XML j\xE1 realizadas." });
            xmlConsultTrackingAvailable = false;
          } else {
            previousConsults = consultResult.data || [];
          }
        }
        const pending = autoScienceEnabled ? eligible.filter(
          (invoice2) => !attemptedKeys.has(`${normalizeFiscalIdentifier(invoice2.chave_acesso)}:${Number(invoice2.ambiente)}`)
        ) : [];
        const pendingXml = xmlConsultTrackingAvailable ? selectPendingInboundXmlConsults(eligible, previousEvents || [], previousConsults) : [];
        xmlCandidates.push(...pendingXml.slice(0, 20 - xmlCandidates.length));
        const nextRetryAt = xmlConsultTrackingAvailable ? getNextInboundXmlConsultRetryAt(eligible, previousEvents || [], previousConsults) : null;
        if (nextRetryAt && (!nextXmlConsultRetryAt || Date.parse(nextRetryAt) < Date.parse(nextXmlConsultRetryAt)))
          nextXmlConsultRetryAt = nextRetryAt;
        if (batchEnvironment === null && pending.length)
          batchEnvironment = Number(pending[0].ambiente);
        candidates.push(...pending.filter((invoice2) => Number(invoice2.ambiente) === batchEnvironment).slice(0, 20 - candidates.length));
      }
      if (candidates.length >= 20 || summaries.length < 100) break;
    }
    if (!candidates.length && xmlCandidates.length) {
      const authorizationHeader = Array.isArray(req.headers.authorization) ? req.headers.authorization[0] : req.headers.authorization;
      const consultation = await consultNextRegisteredSummary(
        db,
        configuredCnpj,
        xmlCandidates[0],
        xmlCandidates.length - 1,
        authorizationHeader
      );
      return res.status(consultation.status).json(consultation.body);
    }
    if (!candidates.length && nextXmlConsultRetryAt) {
      return res.status(200).json({
        success: true,
        skipped: true,
        hasMore: true,
        retryAfter: nextXmlConsultRetryAt,
        xmlLookupPending: true,
        message: "A busca autom\xE1tica do XML completo aguarda o intervalo da SEFAZ."
      });
    }
    if (!candidates.length && foundEligible && !xmlConsultTrackingAvailable) {
      return res.status(409).json({
        success: false,
        retryable: false,
        xmlLookupPending: true,
        error: "Consulta autom\xE1tica do XML pausada: tabela sefaz_inbound_xml_consult_attempts indispon\xEDvel."
      });
    }
    if (!candidates.length)
      return res.status(200).json({
        success: true,
        skipped: true,
        message: !autoScienceEnabled ? "A Ci\xEAncia autom\xE1tica est\xE1 desativada; a busca autom\xE1tica do XML continua apenas para notas que j\xE1 t\xEAm Ci\xEAncia registrada." : foundEligible ? "As notas resumo eleg\xEDveis j\xE1 possuem tentativa de Ci\xEAncia ou consulta de XML registrada." : "Nenhuma nota resumo eleg\xEDvel para Ci\xEAncia autom\xE1tica."
      });
    const pfxBase642 = process.env.NFE_CERTIFICATE_BASE64;
    if (!pfxBase642)
      return res.status(503).json({ success: false, error: "Certificado digital n\xE3o configurado no servidor." });
    const batchResult = await processAutomaticScienceBatch(
      db,
      candidates,
      candidates.length >= 20 || xmlCandidates.length > 0,
      configuredCnpj,
      authorization.userId,
      pfxBase642
    );
    return res.status(batchResult.status).json(batchResult.body);
  }
  const { data: invoice, error: invoiceError } = await db.from("inbound_invoices").select("id,chave_acesso,modelo,ambiente,destinatario_cnpj,status_sefaz,xml_conteudo").eq("chave_acesso", accessKey).maybeSingle();
  if (invoiceError)
    return res.status(503).json({ success: false, error: "N\xE3o foi poss\xEDvel validar a NF-e de entrada." });
  if (!invoice)
    return res.status(404).json({ success: false, error: "Importe ou consulte a nota antes de enviar Ci\xEAncia." });
  if (Number(invoice.ambiente) !== 1 && Number(invoice.ambiente) !== 2)
    return res.status(409).json({ success: false, error: "O ambiente fiscal desta nota n\xE3o est\xE1 identificado. Consulte a nota novamente pela SEFAZ." });
  const environment = Number(invoice.ambiente);
  if (environment === 1 && !automatic && req.body?.productionConfirmed !== true)
    return res.status(400).json({ success: false, error: "Confirme explicitamente o envio da Ci\xEAncia em Produ\xE7\xE3o." });
  const recipientCnpj = normalizeFiscalIdentifier(invoice.destinatario_cnpj);
  if (recipientCnpj !== configuredCnpj)
    return res.status(409).json({ success: false, error: "O destinat\xE1rio da nota n\xE3o corresponde ao CNPJ configurado para esta empresa." });
  if (String(invoice.modelo || accessKey.slice(20, 22)) !== "55")
    return res.status(409).json({ success: false, error: "Ci\xEAncia do destinat\xE1rio s\xF3 pode ser enviada para NF-e modelo 55." });
  if (!/<(?:[\w.-]+:)?resNFe\b/i.test(String(invoice.xml_conteudo || "")))
    return res.status(409).json({ success: false, error: "A Ci\xEAncia est\xE1 dispon\xEDvel apenas enquanto a SEFAZ fornece o resumo da NF-e." });
  const pfxBase64 = process.env.NFE_CERTIFICATE_BASE64;
  if (!pfxBase64)
    return res.status(503).json({ success: false, error: "Certificado digital n\xE3o configurado no servidor." });
  let signedXml;
  let certificate;
  try {
    certificate = extractCertificateAndKey(pfxBase64, process.env.NFE_CERTIFICATE_PASSWORD || "");
    const eventXml = buildInboundScienceEventXml({
      accessKey,
      environment,
      recipientCnpj
    });
    signedXml = signNfeEventXml(eventXml, certificate.privateKeyPem, certificate.certDerBase64);
  } catch (error) {
    return res.status(409).json({
      success: false,
      error: error instanceof Error ? error.message : "N\xE3o foi poss\xEDvel preparar a Ci\xEAncia da Emiss\xE3o."
    });
  }
  const { data: batchRows, error: batchError } = await db.rpc(
    "reserve_sefaz_manifestation_batch",
    { p_cnpj: configuredCnpj }
  );
  if (batchError)
    return res.status(503).json({ success: false, retryable: true, error: "N\xE3o foi poss\xEDvel reservar a fila de Ci\xEAncia por CNPJ." });
  const batchLease = Array.isArray(batchRows) ? batchRows[0] : batchRows;
  if (!batchLease?.allowed)
    return res.status(429).json({
      success: false,
      skipped: true,
      retryAfter: batchLease?.next_allowed_at || null,
      error: "Outro lote de Ci\xEAncia est\xE1 em processamento ou aguardando o intervalo m\xEDnimo por CNPJ."
    });
  if (!batchLease.claim_token)
    return res.status(503).json({ success: false, retryable: true, error: "A fila de Ci\xEAncia foi reservada sem identificador de execu\xE7\xE3o." });
  const finishBatch = async (cooldownSeconds) => {
    const { data, error } = await db.rpc("finish_sefaz_manifestation_batch", {
      p_cnpj: configuredCnpj,
      p_claim_token: batchLease.claim_token,
      p_cooldown_seconds: cooldownSeconds
    });
    const finished = Array.isArray(data) ? data[0] : data;
    return error ? null : finished?.next_allowed_at || null;
  };
  const { data: reservation, error: reservationError } = await db.rpc(
    "reserve_inbound_manifestation_event",
    {
      p_access_key: accessKey,
      p_environment: environment,
      p_recipient_cnpj: recipientCnpj,
      p_signed_xml: signedXml,
      p_user_id: authorization.userId,
      p_request_id: requestId
    }
  );
  if (reservationError) {
    const message = String(reservationError.message || "");
    await finishBatch(0);
    if (message.includes("INBOUND_MANIFESTATION_PREVIOUS_EVENT_PENDING"))
      return res.status(409).json({ success: false, pending: true, error: "Existe uma tentativa de Ci\xEAncia com resultado incerto. N\xE3o reenvie o evento; reconcilie o hist\xF3rico fiscal antes de tentar novamente." });
    if (message.includes("INBOUND_INVOICE_NOT_FOUND"))
      return res.status(404).json({ success: false, error: "NF-e de entrada n\xE3o encontrada." });
    if (message.includes("INBOUND_MANIFESTATION_REQUIRES_SUMMARY"))
      return res.status(409).json({ success: false, error: "A nota n\xE3o est\xE1 mais apenas como resumo." });
    if (message.includes("INBOUND_MANIFESTATION_ENVIRONMENT_MISMATCH"))
      return res.status(409).json({ success: false, error: "O ambiente fiscal da nota mudou. Atualize a lista antes de continuar." });
    if (message.includes("INBOUND_MANIFESTATION_RECIPIENT_MISMATCH"))
      return res.status(409).json({ success: false, error: "O destinat\xE1rio da NF-e n\xE3o corresponde ao CNPJ do evento." });
    return res.status(409).json({ success: false, error: "N\xE3o foi poss\xEDvel reservar a transmiss\xE3o da Ci\xEAncia." });
  }
  const reservationRow = Array.isArray(reservation) ? reservation[0] : reservation;
  if (!reservationRow?.event_id) {
    await finishBatch(0);
    return res.status(503).json({ success: false, pending: true, error: "A tentativa foi reservada sem confirma\xE7\xE3o do hist\xF3rico. N\xE3o reenvie." });
  }
  if (reservationRow.created !== true) {
    const { data: previousEvent, error: previousError } = await db.from("inbound_manifestation_events").select("status,cstat,xmotivo,protocol_number").eq("id", reservationRow.event_id).maybeSingle();
    await finishBatch(0);
    if (previousError || !previousEvent)
      return res.status(503).json({ success: false, pending: true, error: "A Ci\xEAncia j\xE1 possui uma tentativa registrada, mas seu estado n\xE3o p\xF4de ser consultado." });
    if (previousEvent.status === "registered")
      return res.status(200).json({ success: true, alreadyProcessed: true, processed: automatic, cStat: previousEvent.cstat, xMotivo: previousEvent.xmotivo, protocolNumber: previousEvent.protocol_number });
    if (previousEvent.status === "rejected")
      return res.status(422).json({ success: false, cStat: previousEvent.cstat, xMotivo: previousEvent.xmotivo, error: previousEvent.xmotivo || "A SEFAZ rejeitou a Ci\xEAncia." });
    return res.status(202).json({ success: false, pending: true, error: "A tentativa anterior ainda est\xE1 em processamento ou precisa de reconcilia\xE7\xE3o. Nenhum evento novo foi enviado." });
  }
  let responseXml;
  try {
    responseXml = await sendNationalEventOnce({
      environment,
      xmlPayload: signedXml,
      certPem: certificate.certPem,
      privateKeyPem: certificate.privateKeyPem
    });
  } catch (error) {
    const diagnostic = sefazTransportDiagnostic(error);
    console.error("[inbound-manifestation] Falha no envio de Ci\xEAncia individual:", diagnostic);
    const preTransmission = isPreTransmissionSefazTransportFailure(error);
    await db.from("inbound_manifestation_events").update({
      status: preTransmission ? "pre_transmission_failed" : "unknown",
      xmotivo: preTransmission ? `Falha local de conex\xE3o antes do envio ao Ambiente Nacional (${diagnostic.message}).` : "Transmiss\xE3o iniciada sem confirma\xE7\xE3o da resposta do Ambiente Nacional."
    }).eq("id", reservationRow.event_id).eq("status", "transmitting");
    const nextAllowedAt2 = await finishBatch(5);
    if (preTransmission) {
      return res.status(503).json({
        success: false,
        pending: false,
        retryable: true,
        retryAfter: nextAllowedAt2,
        error: `N\xE3o foi poss\xEDvel conectar com seguran\xE7a ao Ambiente Nacional antes do envio (${diagnostic.code}). Tente novamente.`
      });
    }
    return res.status(202).json({ success: false, pending: true, retryAfter: nextAllowedAt2, error: "Resultado incerto ap\xF3s o envio. N\xE3o reenvie a Ci\xEAncia at\xE9 reconciliar a situa\xE7\xE3o fiscal." });
  }
  const result = parseInboundManifestationResponse(responseXml);
  const { error: updateError } = await db.from("inbound_manifestation_events").update({
    status: result.status,
    response_xml: responseXml,
    cstat: result.cStat,
    xmotivo: result.xMotivo,
    protocol_number: result.protocolNumber,
    protocol_date: result.protocolDate,
    confirmed_at: result.status === "registered" ? (/* @__PURE__ */ new Date()).toISOString() : null
  }).eq("id", reservationRow.event_id).eq("status", "transmitting");
  const sefazBlocked = result.cStat === "656" || /<(?:[\w.-]+:)?cStat\b[^>]*>\s*656\s*<\//i.test(responseXml);
  const nextAllowedAt = await finishBatch(sefazBlocked ? 3600 : 5);
  if (updateError)
    return res.status(503).json({ success: result.status === "registered", pending: true, retryAfter: sefazBlocked ? nextAllowedAt : void 0, cStat: result.cStat, error: "A resposta da SEFAZ foi recebida, mas o hist\xF3rico local precisa de reconcilia\xE7\xE3o. N\xE3o reenvie o evento." });
  if (result.status === "unknown")
    return res.status(202).json({ success: false, pending: true, retryAfter: nextAllowedAt, cStat: result.cStat, xMotivo: result.xMotivo, error: result.xMotivo || "O Ambiente Nacional n\xE3o confirmou o resultado do evento. N\xE3o reenvie." });
  if (result.status === "rejected")
    return res.status(422).json({ success: false, retryAfter: sefazBlocked ? nextAllowedAt : void 0, sefazBlocked, cStat: result.cStat, xMotivo: result.xMotivo, error: result.xMotivo || "A SEFAZ rejeitou a Ci\xEAncia da Emiss\xE3o." });
  return res.status(200).json({
    success: true,
    nextAllowedAt,
    processed: automatic,
    cStat: result.cStat,
    xMotivo: result.xMotivo,
    protocolNumber: result.protocolNumber,
    protocolDate: result.protocolDate
  });
}
//# sourceMappingURL=inbound-manifestation.cjs.map
