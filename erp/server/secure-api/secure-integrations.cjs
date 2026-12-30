"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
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

// erp/node_modules/@supabase/supabase-js/dist/tracingRegistry.cjs
var require_tracingRegistry = __commonJS({
  "erp/node_modules/@supabase/supabase-js/dist/tracingRegistry.cjs"(exports2) {
    var EXTRACTOR_KEY = Symbol.for("@supabase/supabase-js.traceContextExtractor");
    function registerTraceContextExtractor(extractor) {
      globalThis[EXTRACTOR_KEY] = extractor;
    }
    function getTraceContextExtractor() {
      return globalThis[EXTRACTOR_KEY];
    }
    Object.defineProperty(exports2, "getTraceContextExtractor", {
      enumerable: true,
      get: function() {
        return getTraceContextExtractor;
      }
    });
    Object.defineProperty(exports2, "registerTraceContextExtractor", {
      enumerable: true,
      get: function() {
        return registerTraceContextExtractor;
      }
    });
  }
});

// erp/node_modules/@supabase/supabase-js/dist/index.cjs
var require_dist = __commonJS({
  "erp/node_modules/@supabase/supabase-js/dist/index.cjs"(exports2) {
    var require_tracingRegistry2 = require_tracingRegistry();
    var _supabase_functions_js = require("@supabase/functions-js");
    var _supabase_postgrest_js = require("@supabase/postgrest-js");
    var _supabase_realtime_js = require("@supabase/realtime-js");
    var _supabase_storage_js = require("@supabase/storage-js");
    var _supabase_auth_js = require("@supabase/auth-js");
    var version = "2.118.0";
    var JS_ENV = "";
    var JS_RUNTIME_VERSION;
    if (typeof Deno !== "undefined") {
      JS_ENV = "deno";
      JS_RUNTIME_VERSION = (_Deno$version = Deno.version) === null || _Deno$version === void 0 ? void 0 : _Deno$version.deno;
    } else if (typeof document !== "undefined") JS_ENV = "web";
    else if (typeof navigator !== "undefined" && navigator.product === "ReactNative") JS_ENV = "react-native";
    else {
      JS_ENV = "node";
      const _process = globalThis["process"];
      JS_RUNTIME_VERSION = _process === null || _process === void 0 || (_process$version = _process["version"]) === null || _process$version === void 0 ? void 0 : _process$version.replace(/^v/, "");
    }
    var _Deno$version;
    var _process$version;
    var _runtimeMeta = [`runtime=${JS_ENV}`];
    if (JS_RUNTIME_VERSION) _runtimeMeta.push(`runtime-version=${JS_RUNTIME_VERSION}`);
    var DEFAULT_HEADERS = { "X-Client-Info": `supabase-js/${version}; ${_runtimeMeta.join("; ")}` };
    var DEFAULT_GLOBAL_OPTIONS = { headers: DEFAULT_HEADERS };
    var DEFAULT_DB_OPTIONS = { schema: "public" };
    var DEFAULT_AUTH_OPTIONS = {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      flowType: "implicit"
    };
    var DEFAULT_REALTIME_OPTIONS = {};
    var DEFAULT_TRACE_PROPAGATION_OPTIONS = {
      enabled: false,
      respectSamplingDecision: true
    };
    function parseTraceParent(traceparent) {
      if (!traceparent || typeof traceparent !== "string") return null;
      const parts = traceparent.split("-");
      if (parts.length !== 4) return null;
      const [version$1, traceId, parentId, traceFlags] = parts;
      if (version$1.length !== 2 || traceId.length !== 32 || parentId.length !== 16 || traceFlags.length !== 2) return null;
      const hexRegex = /^[0-9a-f]+$/i;
      if (!hexRegex.test(version$1) || !hexRegex.test(traceId) || !hexRegex.test(parentId) || !hexRegex.test(traceFlags)) return null;
      if (traceId === "00000000000000000000000000000000" || parentId === "0000000000000000") return null;
      return {
        version: version$1,
        traceId,
        parentId,
        traceFlags,
        isSampled: (parseInt(traceFlags, 16) & 1) === 1
      };
    }
    function shouldPropagateToTarget(targetUrl, targets) {
      if (!targetUrl || !targets || targets.length === 0) return false;
      let url;
      if (targetUrl instanceof URL) url = targetUrl;
      else try {
        url = new URL(targetUrl);
      } catch (error) {
        return false;
      }
      for (const target of targets) try {
        if (typeof target === "string") {
          if (matchStringTarget(url.hostname, target)) return true;
        } else if (target instanceof RegExp) {
          if (target.test(url.hostname)) return true;
        } else if (typeof target === "function") {
          if (target(url)) return true;
        }
      } catch (error) {
        continue;
      }
      return false;
    }
    function matchStringTarget(hostname, target) {
      if (target === hostname) return true;
      if (target.startsWith("*.")) {
        const domain = target.slice(2);
        if (hostname.endsWith(domain)) {
          if (hostname === domain || hostname.endsWith("." + domain)) return true;
        }
      }
      return false;
    }
    function getDefaultPropagationTargets(supabaseUrl) {
      const targets = [];
      try {
        const url = new URL(supabaseUrl);
        targets.push(url.hostname);
      } catch (error) {
      }
      targets.push("*.supabase.co", "*.supabase.in");
      targets.push("localhost", "127.0.0.1", "[::1]");
      return targets;
    }
    function _typeof(o) {
      "@babel/helpers - typeof";
      return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o$1) {
        return typeof o$1;
      } : function(o$1) {
        return o$1 && "function" == typeof Symbol && o$1.constructor === Symbol && o$1 !== Symbol.prototype ? "symbol" : typeof o$1;
      }, _typeof(o);
    }
    function toPrimitive(t, r) {
      if ("object" != _typeof(t) || !t) return t;
      var e = t[Symbol.toPrimitive];
      if (void 0 !== e) {
        var i = e.call(t, r || "default");
        if ("object" != _typeof(i)) return i;
        throw new TypeError("@@toPrimitive must return a primitive value.");
      }
      return ("string" === r ? String : Number)(t);
    }
    function toPropertyKey(t) {
      var i = toPrimitive(t, "string");
      return "symbol" == _typeof(i) ? i : i + "";
    }
    function _defineProperty(e, r, t) {
      return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
        value: t,
        enumerable: true,
        configurable: true,
        writable: true
      }) : e[r] = t, e;
    }
    function ownKeys(e, r) {
      var t = Object.keys(e);
      if (Object.getOwnPropertySymbols) {
        var o = Object.getOwnPropertySymbols(e);
        r && (o = o.filter(function(r$1) {
          return Object.getOwnPropertyDescriptor(e, r$1).enumerable;
        })), t.push.apply(t, o);
      }
      return t;
    }
    function _objectSpread2(e) {
      for (var r = 1; r < arguments.length; r++) {
        var t = null != arguments[r] ? arguments[r] : {};
        r % 2 ? ownKeys(Object(t), true).forEach(function(r$1) {
          _defineProperty(e, r$1, t[r$1]);
        }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function(r$1) {
          Object.defineProperty(e, r$1, Object.getOwnPropertyDescriptor(t, r$1));
        });
      }
      return e;
    }
    var resolveFetch = (customFetch) => {
      if (customFetch) return (...args) => customFetch(...args);
      return (...args) => fetch(...args);
    };
    var resolveHeadersConstructor = () => {
      return Headers;
    };
    var isNewApiKey = (key) => key.startsWith("sb_publishable_") || key.startsWith("sb_secret_");
    var TEMP_KEY_PREFIX = "sb_temp_";
    var warnedKeySubtypes = /* @__PURE__ */ new Set();
    var checkApiKeyFormat = (key) => {
      var _key$match$, _key$match;
      if (!key.startsWith("sb_") || isNewApiKey(key) || key.startsWith(TEMP_KEY_PREFIX)) return;
      const subtype = (_key$match$ = (_key$match = key.match(/^sb_[a-zA-Z0-9]+_/)) === null || _key$match === void 0 ? void 0 : _key$match[0]) !== null && _key$match$ !== void 0 ? _key$match$ : "unknown";
      if (warnedKeySubtypes.has(subtype)) return;
      warnedKeySubtypes.add(subtype);
      console.warn("@supabase/supabase-js: Unrecognized Supabase API key format. The client will proceed and send this key as-is; if you see authentication errors you may need to upgrade @supabase/supabase-js to a version that recognizes this key type.");
    };
    var fetchWithAuth = (supabaseKey, supabaseUrl, getAccessToken, customFetch, tracePropagationOptions, options) => {
      const fetch$1 = resolveFetch(customFetch);
      const HeadersConstructor = resolveHeadersConstructor();
      const traceEnabled = (tracePropagationOptions === null || tracePropagationOptions === void 0 ? void 0 : tracePropagationOptions.enabled) === true;
      const respectSampling = (tracePropagationOptions === null || tracePropagationOptions === void 0 ? void 0 : tracePropagationOptions.respectSamplingDecision) !== false;
      const traceTargets = traceEnabled ? getDefaultPropagationTargets(supabaseUrl) : null;
      const allowKeyAsBearer = !((options === null || options === void 0 ? void 0 : options.omitApiKeyAsBearer) && isNewApiKey(supabaseKey));
      return async (input, init) => {
        const realToken = await getAccessToken();
        let headers = new HeadersConstructor(init === null || init === void 0 ? void 0 : init.headers);
        if (!headers.has("apikey")) headers.set("apikey", supabaseKey);
        if (!headers.has("Authorization")) {
          const bearer = realToken !== null && realToken !== void 0 ? realToken : allowKeyAsBearer ? supabaseKey : null;
          if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
        }
        if (traceTargets) {
          const traceHeaders = getTraceHeaders(input, traceTargets, respectSampling);
          if (traceHeaders) {
            if (traceHeaders.traceparent && !headers.has("traceparent")) headers.set("traceparent", traceHeaders.traceparent);
            if (traceHeaders.tracestate && !headers.has("tracestate")) headers.set("tracestate", traceHeaders.tracestate);
            if (traceHeaders.baggage && !headers.has("baggage")) headers.set("baggage", traceHeaders.baggage);
          }
        }
        return fetch$1(input, _objectSpread2(_objectSpread2({}, init), {}, { headers }));
      };
    };
    var warnedMissingTracingRuntime = false;
    var warnedNonW3CPropagator = false;
    function getTraceHeaders(input, targets, respectSampling) {
      const extractTraceContext = require_tracingRegistry2.getTraceContextExtractor();
      if (!extractTraceContext) {
        if (!warnedMissingTracingRuntime) {
          warnedMissingTracingRuntime = true;
          console.warn("@supabase/supabase-js: tracePropagation is enabled but the tracing runtime is not loaded, so trace headers will not be attached. Add `import '@supabase/supabase-js/tracing'` at your application entry point (requires the OpenTelemetry API package to be installed). The CDN/UMD build does not support trace propagation.");
        }
        return null;
      }
      if (!shouldPropagateToTarget(typeof input === "string" ? input : input instanceof URL ? input : input.url, targets)) return null;
      const traceContext = extractTraceContext();
      if (!traceContext || !traceContext.traceparent) {
        var _traceContext$carrier;
        if ((traceContext === null || traceContext === void 0 || (_traceContext$carrier = traceContext.carrierKeys) === null || _traceContext$carrier === void 0 ? void 0 : _traceContext$carrier.length) && !warnedNonW3CPropagator) {
          warnedNonW3CPropagator = true;
          const sentryHint = traceContext.carrierKeys.includes("sentry-trace") ? " Sentry detected: set `propagateTraceparent: true` in Sentry.init() to emit it." : " Configure your tracing SDK to emit W3C trace context on outgoing requests.";
          console.warn(`@supabase/supabase-js: tracePropagation is enabled and a tracing SDK is active, but its propagator wrote [${traceContext.carrierKeys.join(", ")}] and no W3C traceparent header, so trace headers will not be attached.` + sentryHint);
        }
        return null;
      }
      if (respectSampling) {
        const parsed = parseTraceParent(traceContext.traceparent);
        if (parsed && !parsed.isSampled) return { traceparent: traceContext.traceparent };
      }
      return traceContext;
    }
    function normalizeTracePropagation(value) {
      return typeof value === "boolean" ? { enabled: value } : value;
    }
    function ensureTrailingSlash(url) {
      return url.endsWith("/") ? url : url + "/";
    }
    var warnedTopLevelSchema = false;
    function checkTopLevelSchemaOption(options) {
      if (warnedTopLevelSchema) return;
      if (typeof options !== "object" || options === null || !("schema" in options) || options.schema === void 0) return;
      warnedTopLevelSchema = true;
      console.warn(`@supabase/supabase-js: The "schema" option must be nested under "db", e.g. createClient(url, key, { db: { schema: 'myschema' } }). A top-level "schema" is ignored and queries go to the default schema.`);
    }
    function applySettingDefaults(options, defaults) {
      var _DEFAULT_GLOBAL_OPTIO, _globalOptions$header, _ref, _tracePropagationOpti, _ref2, _tracePropagationOpti2;
      const { db: dbOptions, auth: authOptions, realtime: realtimeOptions, global: globalOptions } = options;
      const { db: DEFAULT_DB_OPTIONS$1, auth: DEFAULT_AUTH_OPTIONS$1, realtime: DEFAULT_REALTIME_OPTIONS$1, global: DEFAULT_GLOBAL_OPTIONS$1 } = defaults;
      const tracePropagationOptions = normalizeTracePropagation(options.tracePropagation);
      const DEFAULT_TRACE_PROPAGATION_OPTIONS$1 = normalizeTracePropagation(defaults.tracePropagation);
      const result = {
        db: _objectSpread2(_objectSpread2({}, DEFAULT_DB_OPTIONS$1), dbOptions),
        auth: _objectSpread2(_objectSpread2({}, DEFAULT_AUTH_OPTIONS$1), authOptions),
        realtime: _objectSpread2(_objectSpread2({}, DEFAULT_REALTIME_OPTIONS$1), realtimeOptions),
        storage: {},
        global: _objectSpread2(_objectSpread2(_objectSpread2({}, DEFAULT_GLOBAL_OPTIONS$1), globalOptions), {}, { headers: _objectSpread2(_objectSpread2({}, (_DEFAULT_GLOBAL_OPTIO = DEFAULT_GLOBAL_OPTIONS$1 === null || DEFAULT_GLOBAL_OPTIONS$1 === void 0 ? void 0 : DEFAULT_GLOBAL_OPTIONS$1.headers) !== null && _DEFAULT_GLOBAL_OPTIO !== void 0 ? _DEFAULT_GLOBAL_OPTIO : {}), (_globalOptions$header = globalOptions === null || globalOptions === void 0 ? void 0 : globalOptions.headers) !== null && _globalOptions$header !== void 0 ? _globalOptions$header : {}) }),
        tracePropagation: {
          enabled: (_ref = (_tracePropagationOpti = tracePropagationOptions === null || tracePropagationOptions === void 0 ? void 0 : tracePropagationOptions.enabled) !== null && _tracePropagationOpti !== void 0 ? _tracePropagationOpti : DEFAULT_TRACE_PROPAGATION_OPTIONS$1 === null || DEFAULT_TRACE_PROPAGATION_OPTIONS$1 === void 0 ? void 0 : DEFAULT_TRACE_PROPAGATION_OPTIONS$1.enabled) !== null && _ref !== void 0 ? _ref : false,
          respectSamplingDecision: (_ref2 = (_tracePropagationOpti2 = tracePropagationOptions === null || tracePropagationOptions === void 0 ? void 0 : tracePropagationOptions.respectSamplingDecision) !== null && _tracePropagationOpti2 !== void 0 ? _tracePropagationOpti2 : DEFAULT_TRACE_PROPAGATION_OPTIONS$1 === null || DEFAULT_TRACE_PROPAGATION_OPTIONS$1 === void 0 ? void 0 : DEFAULT_TRACE_PROPAGATION_OPTIONS$1.respectSamplingDecision) !== null && _ref2 !== void 0 ? _ref2 : true
        },
        accessToken: async () => ""
      };
      if (options.accessToken) result.accessToken = options.accessToken;
      else delete result.accessToken;
      return result;
    }
    function validateSupabaseUrl(supabaseUrl) {
      const trimmedUrl = supabaseUrl === null || supabaseUrl === void 0 ? void 0 : supabaseUrl.trim();
      if (!trimmedUrl) throw new Error("supabaseUrl is required.");
      if (!trimmedUrl.match(/^https?:\/\//i)) throw new Error("Invalid supabaseUrl: Must be a valid HTTP or HTTPS URL.");
      try {
        return new URL(ensureTrailingSlash(trimmedUrl));
      } catch (_unused) {
        throw Error("Invalid supabaseUrl: Provided URL is malformed.");
      }
    }
    var SupabaseAuthClient = class extends _supabase_auth_js.AuthClient {
      constructor(options) {
        super(options);
      }
    };
    var SupabaseClient = class {
      /**
      * Create a new client for use in the browser.
      *
      * @category Initializing
      *
      * @param supabaseUrl The unique Supabase URL which is supplied when you create a new project in your project dashboard.
      * @param supabaseKey The unique Supabase Key which is supplied when you create a new project in your project dashboard.
      * @param options Optional configuration for the client:
      * - `db.schema` — You can switch in between schemas. The schema needs to be on the list of exposed schemas inside Supabase.
      * - `auth.autoRefreshToken` — Set to `true` if you want to automatically refresh the token before expiring.
      * - `auth.persistSession` — Set to `true` if you want to automatically save the user session into local storage.
      * - `auth.detectSessionInUrl` — Set to `true` if you want to automatically detect OAuth grants in the URL and sign in the user.
      * - `realtime` — Options passed along to the realtime-js constructor.
      * - `storage` — Options passed along to the storage-js constructor.
      * - `global.fetch` — A custom fetch implementation.
      * - `global.headers` — Any additional headers to send with each network request.
      *
      * @example Creating a client
      * ```js
      * import { createClient } from '@supabase/supabase-js'
      *
      * // Create a single supabase client for interacting with your database
      * const supabase = createClient('https://xyzcompany.supabase.co', 'your-publishable-key')
      * ```
      *
      * @example With a custom domain
      * ```js
      * import { createClient } from '@supabase/supabase-js'
      *
      * // Use a custom domain as the supabase URL
      * const supabase = createClient('https://my-custom-domain.com', 'your-publishable-key')
      * ```
      *
      * @example With additional parameters
      * ```js
      * import { createClient } from '@supabase/supabase-js'
      *
      * const options = {
      *   db: {
      *     schema: 'public',
      *   },
      *   auth: {
      *     autoRefreshToken: true,
      *     persistSession: true,
      *     detectSessionInUrl: true
      *   },
      *   global: {
      *     headers: { 'x-my-custom-header': 'my-app-name' },
      *   },
      * }
      * const supabase = createClient("https://xyzcompany.supabase.co", "your-publishable-key", options)
      * ```
      *
      * @exampleDescription With custom schemas
      * By default the API server points to the `public` schema. You can enable other database schemas within the Dashboard.
      * Go to [Settings > API > Exposed schemas](/dashboard/project/_/settings/api) and add the schema which you want to expose to the API.
      *
      * Note: each client connection can only access a single schema, so the code above can access the `other_schema` schema but cannot access the `public` schema.
      *
      * @example With custom schemas
      * ```js
      * import { createClient } from '@supabase/supabase-js'
      *
      * const supabase = createClient('https://xyzcompany.supabase.co', 'your-publishable-key', {
      *   // Provide a custom schema. Defaults to "public".
      *   db: { schema: 'other_schema' }
      * })
      * ```
      *
      * @exampleDescription Custom fetch implementation
      * `supabase-js` uses the runtime's global `fetch` to make HTTP requests,
      * but an alternative `fetch` implementation can be provided as an option.
      * This is useful in environments where the global `fetch` is unavailable or where you want to customize request behavior.
      *
      * @example Custom fetch implementation
      * ```js
      * import { createClient } from '@supabase/supabase-js'
      *
      * const supabase = createClient('https://xyzcompany.supabase.co', 'your-publishable-key', {
      *   global: { fetch: fetch.bind(globalThis) }
      * })
      * ```
      *
      * @exampleDescription React Native options with AsyncStorage
      * For React Native we recommend using `AsyncStorage` as the storage implementation for Supabase Auth.
      *
      * @example React Native options with AsyncStorage
      * ```js
      * import 'react-native-url-polyfill/auto'
      * import { createClient } from '@supabase/supabase-js'
      * import AsyncStorage from "@react-native-async-storage/async-storage";
      *
      * const supabase = createClient("https://xyzcompany.supabase.co", "your-publishable-key", {
      *   auth: {
      *     storage: AsyncStorage,
      *     autoRefreshToken: true,
      *     persistSession: true,
      *     detectSessionInUrl: false,
      *   },
      * });
      * ```
      *
      * @exampleDescription React Native options with Expo SecureStore
      * If you wish to encrypt the user's session information, you can use `aes-js` and store the encryption key in Expo SecureStore.
      * The `aes-js` library, a reputable JavaScript-only implementation of the AES encryption algorithm in CTR mode.
      * A new 256-bit encryption key is generated using the `react-native-get-random-values` library.
      * This key is stored inside Expo's SecureStore, while the value is encrypted and placed inside AsyncStorage.
      *
      * Please make sure that:
      * - You keep the `expo-secure-store`, `aes-js` and `react-native-get-random-values` libraries up-to-date.
      * - Choose the correct [`SecureStoreOptions`](https://docs.expo.dev/versions/latest/sdk/securestore/#securestoreoptions) for your app's needs.
      *   E.g. [`SecureStore.WHEN_UNLOCKED`](https://docs.expo.dev/versions/latest/sdk/securestore/#securestorewhen_unlocked) regulates when the data can be accessed.
      * - Carefully consider optimizations or other modifications to the above example, as those can lead to introducing subtle security vulnerabilities.
      *
      * @example React Native options with Expo SecureStore
      * ```ts
      * import 'react-native-url-polyfill/auto'
      * import { createClient } from '@supabase/supabase-js'
      * import AsyncStorage from '@react-native-async-storage/async-storage';
      * import * as SecureStore from 'expo-secure-store';
      * import * as aesjs from 'aes-js';
      * import 'react-native-get-random-values';
      *
      * // As Expo's SecureStore does not support values larger than 2048
      * // bytes, an AES-256 key is generated and stored in SecureStore, while
      * // it is used to encrypt/decrypt values stored in AsyncStorage.
      * class LargeSecureStore {
      *   private async _encrypt(key: string, value: string) {
      *     const encryptionKey = crypto.getRandomValues(new Uint8Array(256 / 8));
      *
      *     const cipher = new aesjs.ModeOfOperation.ctr(encryptionKey, new aesjs.Counter(1));
      *     const encryptedBytes = cipher.encrypt(aesjs.utils.utf8.toBytes(value));
      *
      *     await SecureStore.setItemAsync(key, aesjs.utils.hex.fromBytes(encryptionKey));
      *
      *     return aesjs.utils.hex.fromBytes(encryptedBytes);
      *   }
      *
      *   private async _decrypt(key: string, value: string) {
      *     const encryptionKeyHex = await SecureStore.getItemAsync(key);
      *     if (!encryptionKeyHex) {
      *       return encryptionKeyHex;
      *     }
      *
      *     const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(encryptionKeyHex), new aesjs.Counter(1));
      *     const decryptedBytes = cipher.decrypt(aesjs.utils.hex.toBytes(value));
      *
      *     return aesjs.utils.utf8.fromBytes(decryptedBytes);
      *   }
      *
      *   async getItem(key: string) {
      *     const encrypted = await AsyncStorage.getItem(key);
      *     if (!encrypted) { return encrypted; }
      *
      *     return await this._decrypt(key, encrypted);
      *   }
      *
      *   async removeItem(key: string) {
      *     await AsyncStorage.removeItem(key);
      *     await SecureStore.deleteItemAsync(key);
      *   }
      *
      *   async setItem(key: string, value: string) {
      *     const encrypted = await this._encrypt(key, value);
      *
      *     await AsyncStorage.setItem(key, encrypted);
      *   }
      * }
      *
      * const supabase = createClient("https://xyzcompany.supabase.co", "your-publishable-key", {
      *   auth: {
      *     storage: new LargeSecureStore(),
      *     autoRefreshToken: true,
      *     persistSession: true,
      *     detectSessionInUrl: false,
      *   },
      * });
      * ```
      *
      * @example With a database query
      * ```ts
      * import { createClient } from '@supabase/supabase-js'
      *
      * const supabase = createClient('https://xyzcompany.supabase.co', 'your-publishable-key')
      *
      * const { data } = await supabase.from('profiles').select('*')
      * ```
      *
      * @exampleDescription With OpenTelemetry tracing
      * Opt in to W3C trace context propagation so the `trace_id` from your
      * client-side spans is attached to Supabase requests and appears in API
      * Gateway and Edge Function logs. Requires `@opentelemetry/api` to be
      * installed in your application and the tracing runtime to be loaded via
      * `import '@supabase/supabase-js/tracing'`. See [Tracing with the JS SDK](https://supabase.com/docs/guides/telemetry/client-side-tracing).
      *
      * @example With OpenTelemetry tracing
      * ```ts
      * import '@supabase/supabase-js/tracing'
      * import { createClient } from '@supabase/supabase-js'
      * import { trace } from '@opentelemetry/api'
      *
      * const supabase = createClient('https://xyzcompany.supabase.co', 'your-publishable-key', {
      *   tracePropagation: true,
      * })
      *
      * const tracer = trace.getTracer('my-app')
      *
      * await tracer.startActiveSpan('fetch-users', async (span) => {
      *   // Outgoing request carries the active trace context.
      *   const { data, error } = await supabase.from('users').select('*')
      *   span.end()
      * })
      * ```
      */
      constructor(supabaseUrl, supabaseKey, options) {
        var _settings$auth$storag, _settings$global$head;
        this.supabaseUrl = supabaseUrl;
        this.supabaseKey = supabaseKey;
        const baseUrl = validateSupabaseUrl(supabaseUrl);
        if (!supabaseKey) throw new Error("supabaseKey is required.");
        checkApiKeyFormat(supabaseKey);
        checkTopLevelSchemaOption(options);
        this.realtimeUrl = new URL("realtime/v1", baseUrl);
        this.realtimeUrl.protocol = this.realtimeUrl.protocol.replace("http", "ws");
        this.authUrl = new URL("auth/v1", baseUrl);
        this.storageUrl = new URL("storage/v1", baseUrl);
        this.functionsUrl = new URL("functions/v1", baseUrl);
        const defaultStorageKey = `sb-${baseUrl.hostname.split(".")[0]}-auth-token`;
        const DEFAULTS = {
          db: DEFAULT_DB_OPTIONS,
          realtime: DEFAULT_REALTIME_OPTIONS,
          auth: _objectSpread2(_objectSpread2({}, DEFAULT_AUTH_OPTIONS), {}, { storageKey: defaultStorageKey }),
          global: DEFAULT_GLOBAL_OPTIONS,
          tracePropagation: DEFAULT_TRACE_PROPAGATION_OPTIONS
        };
        const settings = applySettingDefaults(options !== null && options !== void 0 ? options : {}, DEFAULTS);
        this.settings = settings;
        this.storageKey = (_settings$auth$storag = settings.auth.storageKey) !== null && _settings$auth$storag !== void 0 ? _settings$auth$storag : "";
        this.headers = (_settings$global$head = settings.global.headers) !== null && _settings$global$head !== void 0 ? _settings$global$head : {};
        if (!settings.accessToken) {
          var _settings$auth;
          this.auth = this._initSupabaseAuthClient((_settings$auth = settings.auth) !== null && _settings$auth !== void 0 ? _settings$auth : {}, this.headers, settings.global.fetch);
        } else {
          this.accessToken = settings.accessToken;
          this.auth = new Proxy({}, { get: (_, prop) => {
            throw new Error(`@supabase/supabase-js: Supabase Client is configured with the accessToken option, accessing supabase.auth.${String(prop)} is not possible`);
          } });
        }
        this.fetch = fetchWithAuth(supabaseKey, supabaseUrl, this._getSessionToken.bind(this), settings.global.fetch, settings.tracePropagation);
        this.functionsFetch = fetchWithAuth(supabaseKey, supabaseUrl, this._getSessionToken.bind(this), settings.global.fetch, settings.tracePropagation, { omitApiKeyAsBearer: true });
        this.realtime = this._initRealtimeClient(_objectSpread2({
          headers: this.headers,
          accessToken: this._getAccessToken.bind(this),
          fetch: this.fetch
        }, settings.realtime));
        if (this.accessToken) Promise.resolve(this.accessToken()).then((token) => this.realtime.setAuth(token)).catch((e) => console.warn("Failed to set initial Realtime auth token:", e));
        this.rest = new _supabase_postgrest_js.PostgrestClient(new URL("rest/v1", baseUrl).href, {
          headers: this.headers,
          schema: settings.db.schema,
          fetch: this.fetch,
          timeout: settings.db.timeout,
          urlLengthLimit: settings.db.urlLengthLimit,
          retry: settings.db.retry
        });
        this.storage = new _supabase_storage_js.StorageClient(this.storageUrl.href, this.headers, this.fetch, options === null || options === void 0 ? void 0 : options.storage);
        if (!settings.accessToken) this._listenForAuthEvents();
      }
      /**
      * Supabase Functions allows you to deploy and invoke edge functions.
      */
      get functions() {
        return new _supabase_functions_js.FunctionsClient(this.functionsUrl.href, {
          headers: this.headers,
          customFetch: this.functionsFetch
        });
      }
      /**
      * Perform a query on a table or a view.
      *
      * @param relation - The table or view name to query
      */
      from(relation) {
        return this.rest.from(relation);
      }
      /**
      * Select a schema to query or perform an function (rpc) call.
      *
      * The schema needs to be on the list of exposed schemas inside Supabase.
      *
      * @param schema - The schema to query
      */
      schema(schema) {
        return this.rest.schema(schema);
      }
      /**
      * Fetch the OpenAPI description PostgREST publishes for this client's schema.
      *
      * The document lists only the tables, views and functions the caller's role
      * holds privileges on. The request carries the same `apikey` and
      * `Authorization` headers as every other query, so the description is scoped
      * to the signed-in user. Call `.schema()` first to describe a schema other
      * than the client default.
      *
      * @example
      * ```ts
      * const { data, error } = await supabase.getOpenApiSpec()
      * ```
      */
      getOpenApiSpec() {
        return this.rest.getOpenApiSpec();
      }
      /**
      * Perform a function call.
      *
      * @param fn - The function name to call
      * @param args - The arguments to pass to the function call
      * @param options - Named parameters
      * @param options.head - When set to `true`, `data` will not be returned.
      * Useful if you only need the count.
      * @param options.get - When set to `true`, the function will be called with
      * read-only access mode.
      * @param options.count - Count algorithm to use to count rows returned by the
      * function. Only applicable for [set-returning
      * functions](https://www.postgresql.org/docs/current/functions-srf.html).
      *
      * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
      * hood.
      *
      * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
      * statistics under the hood.
      *
      * `"estimated"`: Uses exact count for low numbers and planned count for high
      * numbers.
      */
      rpc(fn, args = {}, options = {
        head: false,
        get: false,
        count: void 0
      }) {
        return this.rest.rpc(fn, args, options);
      }
      /**
      * Creates a Realtime channel with Broadcast, Presence, and Postgres Changes.
      *
      * @param {string} name - The name of the Realtime channel.
      * @param {Object} opts - The options to pass to the Realtime channel.
      *
      * @category Realtime
      */
      channel(name, opts = { config: {} }) {
        return this.realtime.channel(name, opts);
      }
      /**
      * Returns all Realtime channels.
      *
      * @category Realtime
      *
      * @example Get all channels
      * ```js
      * const channels = supabase.getChannels()
      * ```
      */
      getChannels() {
        return this.realtime.getChannels();
      }
      /**
      * Unsubscribes and removes Realtime channel from Realtime client.
      *
      * @param {RealtimeChannel} channel - The name of the Realtime channel.
      *
      *
      * @category Realtime
      *
      * @remarks
      * - Removing a channel is a great way to maintain the performance of your project's Realtime service as well as your database if you're listening to Postgres changes. Supabase will automatically handle cleanup 30 seconds after a client is disconnected, but unused channels may cause degradation as more clients are simultaneously subscribed.
      *
      * @example Removes a channel
      * ```js
      * supabase.removeChannel(myChannel)
      * ```
      */
      removeChannel(channel) {
        return this.realtime.removeChannel(channel);
      }
      /**
      * Unsubscribes and removes all Realtime channels from Realtime client.
      *
      * @category Realtime
      *
      * @remarks
      * - Removing channels is a great way to maintain the performance of your project's Realtime service as well as your database if you're listening to Postgres changes. Supabase will automatically handle cleanup 30 seconds after a client is disconnected, but unused channels may cause degradation as more clients are simultaneously subscribed.
      *
      * @example Remove all channels
      * ```js
      * supabase.removeAllChannels()
      * ```
      */
      removeAllChannels() {
        return this.realtime.removeAllChannels();
      }
      /**
      * The raw session token — the custom `accessToken` result or the signed-in user's JWT —
      * or `null` when there is no session. Unlike {@link _getAccessToken} it does not fall back
      * to `supabaseKey`, so callers can distinguish "no session" from "has session".
      */
      async _getSessionToken() {
        var _this = this;
        var _data$session$access_, _data$session;
        if (_this.accessToken) return await _this.accessToken();
        const { data } = await _this.auth.getSession();
        return (_data$session$access_ = (_data$session = data.session) === null || _data$session === void 0 ? void 0 : _data$session.access_token) !== null && _data$session$access_ !== void 0 ? _data$session$access_ : null;
      }
      async _getAccessToken() {
        var _this2 = this;
        var _await$this$_getSessi;
        return (_await$this$_getSessi = await _this2._getSessionToken()) !== null && _await$this$_getSessi !== void 0 ? _await$this$_getSessi : _this2.supabaseKey;
      }
      _initSupabaseAuthClient({ autoRefreshToken, persistSession, detectSessionInUrl, storage, userStorage, storageKey, flowType, lock, debug, throwOnError, experimental, lockAcquireTimeout, skipAutoInitialize }, headers, fetch$1) {
        const authHeaders = {
          Authorization: `Bearer ${this.supabaseKey}`,
          apikey: `${this.supabaseKey}`
        };
        return new SupabaseAuthClient({
          url: this.authUrl.href,
          headers: _objectSpread2(_objectSpread2({}, authHeaders), headers),
          storageKey,
          autoRefreshToken,
          persistSession,
          detectSessionInUrl,
          storage,
          userStorage,
          flowType,
          lock,
          debug,
          throwOnError,
          experimental,
          fetch: fetch$1,
          lockAcquireTimeout,
          skipAutoInitialize,
          hasCustomAuthorizationHeader: Object.keys(this.headers).some((key) => key.toLowerCase() === "authorization")
        });
      }
      _initRealtimeClient(options) {
        return new _supabase_realtime_js.RealtimeClient(this.realtimeUrl.href, _objectSpread2(_objectSpread2({}, options), {}, { params: _objectSpread2(_objectSpread2({}, { apikey: this.supabaseKey }), options === null || options === void 0 ? void 0 : options.params) }));
      }
      _listenForAuthEvents() {
        return this.auth.onAuthStateChange((event, session) => {
          this._handleTokenChanged(event, "CLIENT", session === null || session === void 0 ? void 0 : session.access_token);
        });
      }
      _handleTokenChanged(event, source, token) {
        if ((event === "TOKEN_REFRESHED" || event === "SIGNED_IN" || event === "INITIAL_SESSION") && this.changedAccessToken !== token) {
          this.changedAccessToken = token;
          this.realtime.setAuth(token);
        } else if (event === "SIGNED_OUT") {
          this.realtime.setAuth();
          if (source == "STORAGE") this.auth.signOut();
          this.changedAccessToken = void 0;
        }
      }
    };
    var createClient4 = (supabaseUrl, supabaseKey, options) => {
      return new SupabaseClient(supabaseUrl, supabaseKey, options);
    };
    function shouldShowDeprecationWarning() {
      if (typeof window !== "undefined" || globalThis["Deno"] !== void 0) return false;
      const _process = globalThis["process"];
      if (!_process) return false;
      const processVersion = _process["version"];
      if (processVersion === void 0 || processVersion === null) return false;
      const versionMatch = processVersion.match(/^v(\d+)\./);
      if (!versionMatch) return false;
      return parseInt(versionMatch[1], 10) <= 20;
    }
    if (shouldShowDeprecationWarning()) console.warn("\u26A0\uFE0F  Node.js 20 and below are deprecated and will no longer be supported in future versions of @supabase/supabase-js. Please upgrade to Node.js 22 or later. For more information, visit: https://github.com/orgs/supabase/discussions/45715");
    Object.defineProperty(exports2, "FunctionRegion", {
      enumerable: true,
      get: function() {
        return _supabase_functions_js.FunctionRegion;
      }
    });
    Object.defineProperty(exports2, "FunctionsError", {
      enumerable: true,
      get: function() {
        return _supabase_functions_js.FunctionsError;
      }
    });
    Object.defineProperty(exports2, "FunctionsFetchError", {
      enumerable: true,
      get: function() {
        return _supabase_functions_js.FunctionsFetchError;
      }
    });
    Object.defineProperty(exports2, "FunctionsHttpError", {
      enumerable: true,
      get: function() {
        return _supabase_functions_js.FunctionsHttpError;
      }
    });
    Object.defineProperty(exports2, "FunctionsRelayError", {
      enumerable: true,
      get: function() {
        return _supabase_functions_js.FunctionsRelayError;
      }
    });
    Object.defineProperty(exports2, "PostgrestError", {
      enumerable: true,
      get: function() {
        return _supabase_postgrest_js.PostgrestError;
      }
    });
    Object.defineProperty(exports2, "StorageApiError", {
      enumerable: true,
      get: function() {
        return _supabase_storage_js.StorageApiError;
      }
    });
    exports2.SupabaseClient = SupabaseClient;
    exports2.createClient = createClient4;
    Object.keys(_supabase_auth_js).forEach(function(k) {
      if (k !== "default" && !Object.prototype.hasOwnProperty.call(exports2, k)) Object.defineProperty(exports2, k, {
        enumerable: true,
        get: function() {
          return _supabase_auth_js[k];
        }
      });
    });
    Object.keys(_supabase_realtime_js).forEach(function(k) {
      if (k !== "default" && !Object.prototype.hasOwnProperty.call(exports2, k)) Object.defineProperty(exports2, k, {
        enumerable: true,
        get: function() {
          return _supabase_realtime_js[k];
        }
      });
    });
  }
});

// erp/api/_lib/secureIntegrations/handler.ts
var handler_exports = {};
__export(handler_exports, {
  checkAiQuotaOrReject: () => checkAiQuotaOrReject,
  default: () => handler,
  getOperation: () => getOperation,
  handleGemini: () => handleGemini,
  handleGoogleRoutes: () => handleGoogleRoutes,
  handleMetaGraph: () => handleMetaGraph,
  handleOpenAi: () => handleOpenAi,
  recordAiUsageTokensSafe: () => recordAiUsageTokensSafe,
  releaseAiReservationSafe: () => releaseAiReservationSafe
});
module.exports = __toCommonJS(handler_exports);

// erp/api/_lib/secureIntegrations/types.ts
var MAX_META_REQUEST_BYTES = 1e6;
var MAX_OPENAI_REQUEST_BYTES = 4e6;
var MAX_ROUTE_REQUEST_BYTES = 16e3;
var OPENAI_MODEL_PATTERN = /^(gpt-6-luna|gpt-5\.6-luna|gpt-6-sol|gpt-6-astra|gpt-5\.2-pro|gpt-5(-mini|-nano|-pro)?|gpt-4o(-mini)?)$/i;
var OPENAI_EMBEDDING_MODEL_PATTERN = /^text-embedding-3-(small|large)$/i;
var ROUTES_FIELD_MASK = "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline";
var GRAPH_VERSION = "v26.0";
function bodySize(value) {
  return Buffer.byteLength(JSON.stringify(value ?? {}), "utf8");
}
function getOperation(req) {
  const value = req.query?.operation;
  return Array.isArray(value) ? String(value[0] || "") : String(value || "");
}

// erp/api/_lib/authenticatedErpRequest.ts
var import_supabase_js = __toESM(require_dist(), 1);
var DEFAULT_PERMISSION_ROLES = {
  createEditOrders: ["manager"],
  startDelivery: ["administrator", "manager", "deliverer", "seller", "stockist"],
  viewOrders: ["manager"],
  viewChannelCatalog: ["manager"],
  viewMarketing: ["manager"],
  manageCatalogImageTemplates: ["manager"],
  viewDeliverySchedule: ["manager", "seller", "deliverer"],
  viewCustomerSupport: ["manager", "seller", "deliverer"]
};
function getBearerToken(req) {
  const header = Array.isArray(req.headers.authorization) ? req.headers.authorization[0] : req.headers.authorization;
  return /^Bearer\s+(\S+)$/i.exec(String(header || ""))?.[1] || "";
}
async function authenticateErpRequest(req, res, options = {}) {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Sess\xE3o inv\xE1lida. Entre novamente." });
    return null;
  }
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
  if (!supabaseUrl || !anonKey) {
    res.status(503).json({ error: "Servi\xE7o indispon\xEDvel no servidor." });
    return null;
  }
  const userDb = (0, import_supabase_js.createClient)(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: auth, error: authError } = await userDb.auth.getUser(token);
  if (authError || !auth.user?.id) {
    res.status(401).json({ error: "Sess\xE3o inv\xE1lida. Entre novamente." });
    return null;
  }
  const { data: profile, error: profileError } = await userDb.from("profiles").select("role,roles").eq("id", auth.user.id).maybeSingle();
  if (profileError) {
    res.status(503).json({ error: "N\xE3o foi poss\xEDvel validar o perfil." });
    return null;
  }
  const roles = (Array.isArray(profile?.roles) ? profile.roles : []).filter((role) => typeof role === "string" && role.trim().length > 0 && role !== "pending");
  if (!roles.length && typeof profile?.role === "string" && profile.role.trim() && profile.role !== "pending") {
    roles.push(profile.role);
  }
  if (profile?.role === "administrator" && !roles.includes("administrator")) {
    roles.push("administrator");
  }
  if (!roles.length) {
    res.status(403).json({ error: "Perfil sem acesso ao servi\xE7o." });
    return null;
  }
  const { data: settings, error: settingsError } = await userDb.from("settings").select(options.includeWhatsAppConfig ? "data->rolePermissions,whatsappConfig:data->whatsappConfig" : "data->rolePermissions").eq("id", "app").maybeSingle();
  if (settingsError) {
    res.status(503).json({ error: "N\xE3o foi poss\xEDvel validar as permiss\xF5es." });
    return null;
  }
  return {
    userId: auth.user.id,
    roles,
    userDb,
    rolePermissions: (settings && "rolePermissions" in settings ? settings.rolePermissions : null) || {},
    ...options.includeWhatsAppConfig ? { whatsappConfig: settings && "whatsappConfig" in settings ? settings.whatsappConfig : void 0 } : {}
  };
}
function hasErpPermission(context, permission) {
  if (context.roles.includes("administrator")) return true;
  const configured = context.rolePermissions[permission];
  const allowedRoles = Array.isArray(configured) ? configured.filter((role) => typeof role === "string") : DEFAULT_PERMISSION_ROLES[permission] || [];
  return context.roles.some((role) => allowedRoles.includes(role));
}

// erp/server/secure-api/verifyMetaAppCredentials.ts
var import_node_crypto = require("node:crypto");
function getGraphErrorDetails(body) {
  const graphError = body && typeof body === "object" && !Array.isArray(body) ? body.error : void 0;
  const graphCode = graphError && typeof graphError === "object" && !Array.isArray(graphError) ? graphError.code : void 0;
  const graphSubcode = graphError && typeof graphError === "object" && !Array.isArray(graphError) ? graphError.error_subcode : void 0;
  const graphMessage = graphError && typeof graphError === "object" && !Array.isArray(graphError) && typeof graphError.message === "string" ? graphError.message.toLowerCase() : "";
  const safeGraphCode = typeof graphCode === "number" || typeof graphCode === "string" ? graphCode : void 0;
  const safeGraphSubcode = typeof graphSubcode === "number" ? graphSubcode : void 0;
  const safeGraphErrorKind = /appsecret[ _-]?proof/.test(graphMessage) ? /invalid|incorrect/.test(graphMessage) ? "invalid_appsecret_proof" : /required|missing/.test(graphMessage) ? "appsecret_proof_required" : "unknown" : /invalid oauth|cannot parse access token|invalid access token/.test(graphMessage) || safeGraphCode === 190 ? "invalid_access_token" : /invalid parameter/.test(graphMessage) || safeGraphCode === 100 ? "invalid_parameter" : "unknown";
  return {
    ...safeGraphCode !== void 0 ? { graphCode: safeGraphCode } : {},
    ...safeGraphSubcode !== void 0 ? { graphSubcode: safeGraphSubcode } : {},
    graphErrorKind: safeGraphErrorKind
  };
}
async function verifyMetaAppCredentials({
  appId,
  appSecret,
  accessToken,
  graphVersion,
  signal
}) {
  const normalizedAppId = appId.trim();
  const normalizedSecret = appSecret.trim();
  const normalizedAccessToken = accessToken.trim();
  if (!/^\d{1,32}$/.test(normalizedAppId) || !normalizedSecret || !normalizedAccessToken) {
    return { valid: false, reason: "invalid_input" };
  }
  const appAccessToken = `${normalizedAppId}|${normalizedSecret}`;
  const appSecretProof = (0, import_node_crypto.createHmac)("sha256", normalizedSecret).update(appAccessToken).digest("hex");
  const appUrl = new URL(`https://graph.facebook.com/${encodeURIComponent(graphVersion)}/${encodeURIComponent(normalizedAppId)}`);
  appUrl.searchParams.set("fields", "id");
  appUrl.searchParams.set("appsecret_proof", appSecretProof);
  const appResponse = await fetch(appUrl, {
    method: "GET",
    headers: { Authorization: `Bearer ${appAccessToken}` },
    signal
  });
  const appBody = await appResponse.json().catch(() => null);
  if (!appResponse.ok) {
    return {
      valid: false,
      reason: "app_credentials_rejected",
      graphStatus: appResponse.status,
      ...getGraphErrorDetails(appBody)
    };
  }
  if (!appBody || typeof appBody !== "object" || Array.isArray(appBody)) {
    return { valid: false, reason: "invalid_response", graphStatus: appResponse.status };
  }
  const verifiedAppId = appBody.id;
  if (String(verifiedAppId ?? "") !== normalizedAppId) {
    return { valid: false, reason: "app_id_mismatch", graphStatus: appResponse.status };
  }
  const url = new URL(`https://graph.facebook.com/${encodeURIComponent(graphVersion)}/debug_token`);
  url.searchParams.set("input_token", normalizedAccessToken);
  url.searchParams.set("appsecret_proof", appSecretProof);
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${appAccessToken}` },
    signal
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    return { valid: false, reason: "graph_http_error", graphStatus: response.status, ...getGraphErrorDetails(body) };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, reason: "invalid_response", graphStatus: response.status };
  }
  const data = body.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, reason: "invalid_response", graphStatus: response.status, ...getGraphErrorDetails(body) };
  }
  const token = data;
  if (token.is_valid !== true) return { valid: false, reason: "token_invalid", graphStatus: response.status };
  if (String(token.app_id ?? "") !== normalizedAppId) {
    return { valid: false, reason: "app_id_mismatch", graphStatus: response.status };
  }
  return { valid: true };
}

// erp/server/secure-api/verifyWhatsAppWebhookSubscription.ts
var import_node_crypto2 = require("node:crypto");
function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function getAppId(subscription) {
  if (!isRecord(subscription)) return "";
  if (typeof subscription.id === "string") return subscription.id;
  if (typeof subscription.app_id === "string") return subscription.app_id;
  const apiData = subscription.whatsapp_business_api_data;
  return isRecord(apiData) && typeof apiData.id === "string" ? apiData.id : "";
}
async function verifyWhatsAppWebhookSubscription({
  appId,
  appSecret,
  accessToken,
  wabaId,
  graphVersion,
  signal
}) {
  const normalizedAppId = appId.trim();
  const normalizedSecret = appSecret.trim();
  const normalizedToken = accessToken.trim();
  const normalizedWabaId = wabaId.trim();
  if (!/^\d{1,32}$/.test(normalizedAppId) || !/^\d{1,32}$/.test(normalizedWabaId) || !normalizedSecret || !normalizedToken || !/^v\d+\.\d+$/.test(graphVersion)) {
    return { valid: false, reason: "invalid_input" };
  }
  const appSecretProof = (0, import_node_crypto2.createHmac)("sha256", normalizedSecret).update(normalizedToken).digest("hex");
  let after;
  for (let page = 0; page < 10; page++) {
    const url = new URL(`https://graph.facebook.com/${graphVersion}/${encodeURIComponent(normalizedWabaId)}/subscribed_apps`);
    url.searchParams.set("limit", "100");
    url.searchParams.set("appsecret_proof", appSecretProof);
    if (after) url.searchParams.set("after", after);
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${normalizedToken}` },
      signal
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const graphError = isRecord(body) && isRecord(body.error) ? body.error : {};
      return {
        valid: false,
        reason: "graph_http_error",
        graphStatus: response.status,
        ...typeof graphError.code === "number" || typeof graphError.code === "string" ? { graphCode: graphError.code } : {},
        ...typeof graphError.error_subcode === "number" ? { graphSubcode: graphError.error_subcode } : {}
      };
    }
    if (!isRecord(body) || !Array.isArray(body.data)) {
      return { valid: false, reason: "invalid_response", graphStatus: response.status };
    }
    if (body.data.some((subscription) => getAppId(subscription) === normalizedAppId)) {
      return { valid: true, subscribed: true };
    }
    const paging = isRecord(body.paging) ? body.paging : {};
    if (typeof paging.next !== "string" || !paging.next) {
      return { valid: true, subscribed: false };
    }
    const cursors = isRecord(paging.cursors) ? paging.cursors : {};
    const nextAfter = typeof cursors.after === "string" ? cursors.after : "";
    if (!nextAfter || nextAfter.length > 2048 || nextAfter === after) {
      return { valid: false, reason: "invalid_response", graphStatus: response.status };
    }
    after = nextAfter;
  }
  return { valid: false, reason: "pagination_limit_exceeded" };
}

// erp/server/secure-api/ensureWhatsAppEchoWebhookSubscription.ts
var import_node_crypto3 = require("node:crypto");
function isRecord2(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function fieldNames(value) {
  if (!Array.isArray(value)) return null;
  const names = value.map((field) => {
    if (typeof field === "string") return field;
    return isRecord2(field) && typeof field.name === "string" ? field.name : "";
  });
  if (names.some((name) => !name)) return null;
  return [...new Set(names)];
}
function callbackIsProduction(value) {
  if (typeof value !== "string") return false;
  try {
    const callback = new URL(value);
    return callback.protocol === "https:" && ["morantehub.com", "morantehub.vercel.app"].includes(callback.hostname) && callback.pathname === "/api/whatsapp-webhook" && !callback.username && !callback.password && !callback.search && !callback.hash;
  } catch {
    return false;
  }
}
function graphErrorDetails(body) {
  const error = isRecord2(body) && isRecord2(body.error) ? body.error : {};
  return typeof error.code === "number" || typeof error.code === "string" ? { graphCode: error.code } : {};
}
function parseSubscriptionList(body) {
  if (!isRecord2(body) || !Array.isArray(body.data)) return null;
  return body.data.filter(isRecord2);
}
async function ensureWhatsAppEchoWebhookSubscription({
  appId,
  appSecret,
  verifyToken,
  graphVersion,
  signal
}) {
  const normalizedAppId = appId.trim();
  const normalizedSecret = appSecret.trim();
  const normalizedVerifyToken = verifyToken.trim();
  if (!/^\d{1,32}$/.test(normalizedAppId) || !normalizedSecret || !/^v\d+\.\d+$/.test(graphVersion)) {
    return { valid: false, reason: "invalid_input" };
  }
  if (!normalizedVerifyToken) return { valid: false, reason: "verify_token_missing" };
  const appAccessToken = `${normalizedAppId}|${normalizedSecret}`;
  const appSecretProof = (0, import_node_crypto3.createHmac)("sha256", normalizedSecret).update(appAccessToken).digest("hex");
  const url = new URL(`https://graph.facebook.com/${graphVersion}/${normalizedAppId}/subscriptions`);
  url.searchParams.set("appsecret_proof", appSecretProof);
  const getSubscriptions = async () => {
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${appAccessToken}` },
      signal
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      return { ok: false, result: { valid: false, reason: "graph_http_error", graphStatus: response.status, ...graphErrorDetails(body) } };
    }
    const subscriptions = parseSubscriptionList(body);
    if (!subscriptions) {
      return { ok: false, result: { valid: false, reason: "invalid_response", graphStatus: response.status } };
    }
    const matches = subscriptions.filter((subscription2) => subscription2.object === "whatsapp_business_account");
    if (matches.length !== 1) {
      return { ok: false, result: { valid: false, reason: matches.length ? "invalid_response" : "subscription_not_found" } };
    }
    const subscription = matches[0];
    const fields = fieldNames(subscription.fields);
    if (!fields) {
      return { ok: false, result: { valid: false, reason: "invalid_response", graphStatus: response.status } };
    }
    return { ok: true, response, subscription, fields };
  };
  const currentResult = await getSubscriptions();
  if (!currentResult.ok) return currentResult.result;
  const { subscription: current, fields: currentFields } = currentResult;
  if (current.active !== true) return { valid: false, reason: "subscription_inactive" };
  if (!currentFields.includes("messages")) return { valid: false, reason: "messages_not_subscribed" };
  if (!callbackIsProduction(current.callback_url)) return { valid: false, reason: "callback_not_allowed" };
  if (currentFields.includes("smb_message_echoes")) {
    return { valid: true, changed: false, fields: currentFields };
  }
  const form = new URLSearchParams({
    object: "whatsapp_business_account",
    callback_url: current.callback_url,
    verify_token: normalizedVerifyToken,
    fields: [...currentFields, "smb_message_echoes"].join(",")
  });
  if (typeof current.include_values === "boolean") {
    form.set("include_values", String(current.include_values));
  }
  const updateResponse = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${appAccessToken}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: form,
    signal
  });
  const updateBody = await updateResponse.json().catch(() => null);
  if (!updateResponse.ok) {
    return { valid: false, reason: "graph_http_error", graphStatus: updateResponse.status, ...graphErrorDetails(updateBody) };
  }
  const verifiedResult = await getSubscriptions();
  if (!verifiedResult.ok) return verifiedResult.result;
  const { subscription: verified, fields: verifiedFields } = verifiedResult;
  const preservedFields = currentFields.every((field) => verifiedFields.includes(field));
  if (verified.active !== true || verified.callback_url !== current.callback_url || !preservedFields || !verifiedFields.includes("messages") || !verifiedFields.includes("smb_message_echoes")) {
    return { valid: false, reason: "verification_failed" };
  }
  return { valid: true, changed: true, fields: verifiedFields };
}

// shared-utils/meta/metaCatalogIds.ts
var META_ADS_CREATIVE_CATALOG_ID = "3884846918337684";
var META_WHATSAPP_CATALOG_ID = "949184464866249";

// erp/src/pages/utils/metaService/metaGraphProxyPolicy.ts
var numericId = (value) => {
  const normalized2 = typeof value === "string" ? value.trim() : "";
  if (!/^\d{1,32}$/.test(normalized2)) throw new Error("Identificador Meta inv\xE1lido.");
  return normalized2;
};
var configuredId = (value) => {
  if (typeof value !== "string" || !value.trim()) throw new Error("Integra\xE7\xE3o Meta n\xE3o configurada.");
  return numericId(value);
};
var configuredResourceId = (requested, configured) => {
  const configuredValue = configuredId(configured);
  if (requested === void 0 || requested === null || requested === "") return configuredValue;
  if (numericId(requested) !== configuredValue) {
    throw new Error("Identificador Meta n\xE3o corresponde \xE0 configura\xE7\xE3o.");
  }
  return configuredValue;
};
function getCatalogTarget(value) {
  if (value === void 0 || value === null) return "whatsapp";
  if (value === "whatsapp" || value === "ads") return value;
  throw new Error("Destino do cat\xE1logo Meta inv\xE1lido.");
}
function getCatalogId(target, settings) {
  return target === "ads" ? configuredId(META_ADS_CREATIVE_CATALOG_ID) : configuredId(settings.catalogId);
}
function getBatchHandle(value) {
  const handle = typeof value === "string" ? value.trim() : "";
  if (!/^[A-Za-z0-9_=-]{1,512}$/.test(handle)) {
    throw new Error("Identificador do lote inv\xE1lido.");
  }
  return handle;
}
function parseMetaCatalogBatchHandle(value, defaultTarget = "whatsapp") {
  const handle = typeof value === "string" ? value.trim() : "";
  const combined = /^both:([A-Za-z0-9_=-]{1,512})\|([A-Za-z0-9_=-]{1,512})$/.exec(handle);
  if (combined) {
    return {
      catalogTargets: ["whatsapp", "ads"],
      handles: [combined[1], combined[2]]
    };
  }
  const scoped = /^(wa|ads):(.+)$/.exec(handle);
  if (scoped) {
    return {
      catalogTargets: [scoped[1] === "ads" ? "ads" : "whatsapp"],
      handles: [getBatchHandle(scoped[2])]
    };
  }
  return { catalogTargets: [defaultTarget], handles: [getBatchHandle(handle)] };
}
function record(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Dados da solicita\xE7\xE3o inv\xE1lidos.");
  }
  return value;
}
function validateMessage(payloadValue) {
  const payload = record(payloadValue);
  if (payload.messaging_product !== "whatsapp") throw new Error("Mensagem inv\xE1lida.");
  const type = payload.type;
  if (!["text", "template", "document", "interactive"].includes(String(type))) {
    throw new Error("Tipo de mensagem n\xE3o permitido.");
  }
  const to = typeof payload.to === "string" ? payload.to : "";
  if (!/^\d{10,15}$/.test(to)) throw new Error("Telefone destinat\xE1rio inv\xE1lido.");
  if (type === "text") {
    const text = record(payload.text);
    if (typeof text.body !== "string" || !text.body.trim() || text.body.length > 4096) {
      throw new Error("Texto da mensagem inv\xE1lido.");
    }
  }
  if (type === "template") {
    const template = record(payload.template);
    if (typeof template.name !== "string" || !/^[a-zA-Z0-9_]{1,512}$/.test(template.name)) {
      throw new Error("Modelo de mensagem inv\xE1lido.");
    }
  }
  if (type === "document") {
    const document2 = record(payload.document);
    if (typeof document2.link !== "string" || !document2.link.startsWith("https://")) {
      throw new Error("Documento inv\xE1lido.");
    }
  }
  return payload;
}
function validateCatalogBatch(payloadValue) {
  const payload = record(payloadValue);
  const requests = payload.requests;
  if (payload.item_type !== "PRODUCT_ITEM" || !Array.isArray(requests) || requests.length < 1 || requests.length > 50) {
    throw new Error("Lote do cat\xE1logo inv\xE1lido.");
  }
  const requestsForMeta = requests.map((requestValue) => {
    const request = record(requestValue);
    if (!["CREATE", "UPDATE", "DELETE"].includes(String(request.method))) {
      throw new Error("Opera\xE7\xE3o de cat\xE1logo inv\xE1lida.");
    }
    if (typeof request.retailer_id !== "string" || !request.retailer_id.trim() || request.retailer_id.length > 100) {
      throw new Error("Identificador do produto inv\xE1lido.");
    }
    if (request.method === "DELETE") {
      return { method: "DELETE", data: { id: request.retailer_id } };
    }
    record(request.data);
    return request;
  });
  return { ...payload, requests: requestsForMeta };
}
function planMetaGraphRequest(input, settings) {
  switch (input.operation) {
    case "sender_status": {
      const phoneId = configuredResourceId(input.phoneNumberId, settings.phoneNumberId);
      return {
        permission: "manageSettings",
        method: "GET",
        path: `${phoneId}?fields=verified_name,display_phone_number,quality_rating,code_verification_status,status,quality_score,messaging_limit_tier`
      };
    }
    case "connection_test": {
      const phoneId = configuredResourceId(input.phoneNumberId, settings.phoneNumberId);
      return {
        permission: "manageSettings",
        method: "GET",
        path: `${phoneId}?fields=id,verified_name,display_phone_number,quality_rating,code_verification_status,status,quality_score,messaging_limit_tier`
      };
    }
    case "list_templates":
      return {
        permission: "manageSettings",
        method: "GET",
        path: `${configuredResourceId(input.wabaId, settings.wabaId)}/message_templates?fields=name,status,language,category,components`
      };
    case "send_message": {
      if (input.purpose === "customer_support") {
        throw new Error("Envio indispon\xEDvel por pol\xEDtica da empresa.");
      }
      const purpose = input.purpose;
      const permissionByPurpose = {
        sales: "createEditOrders",
        delivery: "startDelivery",
        warranty: "viewOrders",
        settings_test: "manageSettings"
      };
      const permission = permissionByPurpose[purpose];
      if (!permission) throw new Error("Finalidade de mensagem inv\xE1lida.");
      return {
        permission,
        method: "POST",
        path: `${configuredId(settings.phoneNumberId)}/messages`,
        body: validateMessage(input.payload)
      };
    }
    case "list_catalog_products":
      return {
        permission: "viewChannelCatalog",
        method: "GET",
        path: `${configuredResourceId(input.catalogId, getCatalogId(getCatalogTarget(input.catalogTarget), settings))}/products?fields=id,retailer_id,name,description,price,currency,image_url,url,visibility,is_hidden`
      };
    case "sync_catalog_batch":
      return {
        permission: "productConfig",
        method: "POST",
        path: `${getCatalogId(getCatalogTarget(input.catalogTarget), settings)}/items_batch`,
        body: validateCatalogBatch(input.payload)
      };
    case "check_catalog_batch": {
      const requestedTarget = input.catalogTarget === void 0 ? void 0 : getCatalogTarget(input.catalogTarget);
      const batch = parseMetaCatalogBatchHandle(input.handle, requestedTarget);
      const target = requestedTarget ?? batch.catalogTargets[0];
      const targetIndex = batch.catalogTargets.indexOf(target);
      if (targetIndex < 0) throw new Error("Destino do lote Meta n\xE3o corresponde ao identificador.");
      const handle = batch.handles[targetIndex];
      return {
        permission: "productConfig",
        method: "GET",
        path: `${getCatalogId(target, settings)}/check_batch_request_status?handle=${encodeURIComponent(handle)}`
      };
    }
    case "list_product_sets":
      return {
        permission: "viewChannelCatalog",
        method: "GET",
        path: `${getCatalogId(getCatalogTarget(input.catalogTarget), settings)}/product_sets?fields=id,name,filter`
      };
    case "delete_product_set":
      return {
        permission: "productConfig",
        method: "DELETE",
        path: numericId(input.productSetId)
      };
    default:
      throw new Error("Opera\xE7\xE3o Meta n\xE3o permitida.");
  }
}

// erp/api/_lib/metaCatalogReconciliation/handler.ts
var import_node_crypto6 = require("node:crypto");

// erp/api/_lib/metaCatalogReconciliation/run.ts
var import_node_crypto5 = require("node:crypto");
var import_supabase_js2 = __toESM(require_dist(), 1);

// shared-utils/meta/metaCatalogConstants.ts
var META_CATALOG_GLOBAL_PREFIX = `\u{1F69A}\u{1F4E6} Entrega r\xE1pida (1 a 5 dias \xFAteis) para Curitiba e Regi\xE3o, consulte conosco a disponibilidade e o valor do frete

\u{1F4B3} Pagamento parcelado nas bandeiras VISA, MASTER, MASTERCARD, MAESTRO, HIPERCARD, ELO, em at\xE9 10x sem juros no cart\xE3o de cr\xE9dito

\u{1F4B3} Parcelamos em at\xE9 12x no credi\xE1rio, sujeito \xE0 an\xE1lise e aprova\xE7\xE3o de cr\xE9dito.

\u{1F6A8}\u26A0\uFE0F Aceitamos Senff com juros.

\u2705 \xC0 vista tem desconto no pix, d\xE9bito ou dinheiro!


\u2705 Sem taxa de frete para endere\xE7os pr\xF3ximos.


\u2705 Montagem Inclu\xEDda para a retirada ou entrega.


\u2705 Atendimento Via WhatsApp

https://wa.me/5541997493547


\u{1F6D2} VEJA MAIS DOS NOSSOS PRODUTOS CLICANDO NO LINK ABAIXO:

https://moveismorante.com.br

___________________________________

M\xF3veis Morante

\u25B6 CNPJ: 44.512 248/0001-07

\u{1F552} Aberto: Seg a Sex ( 9h \xE0s 18h ) e Sab ( 9h \xE0s 17h )

\u{1F5FA}\u{1F4CD}Rua Cascavel, 306, Guaraituba, Colombo - PR

____________________________________`;
var META_CATALOG_WHATSAPP_BASE_DESCRIPTION = `\u{1F3E0} *M\xF3veis Morante*
\u{1F4CD} R. Cascavel, 306 - Guaraituba, Colombo - PR
\u231A Seg a Sex: 9h \xE0s 18h | S\xE1b: 9h \xE0s 17h
\u{1F4DE} (41) 99749-3547

\u2015\u2015\u2015\u2015\u2015\u2015\u2015\u2015\u2015\u2015\u2015\u2015`;

// shared-utils/meta/metaCatalogPayload.ts
function normalizeLineEndings(value) {
  return String(value ?? "").replace(/\r\n/g, "\n").trim();
}
function formatBoldItalicLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return "";
  const unwrapped = trimmed.replace(/^\*{3}(.+)\*{3}$/, "$1").replace(/^\*_(.+)_\*$/, "$1").replace(/^_\*(.+)\*_$/, "$1").trim();
  return unwrapped ? `*_${unwrapped}_*` : "";
}
function resolveMetaCatalogOpportunity(source) {
  if (!source) return null;
  if (source.opportunity) return source.opportunity;
  if (Array.isArray(source.opportunities)) return source.opportunities[0] ?? null;
  return source.opportunities ?? null;
}
function formatMetaCatalogOpportunityNotice(opportunity) {
  const rawObservations = normalizeLineEndings(opportunity?.observations);
  if (!rawObservations) return "";
  const oppName = String(opportunity?.name ?? "").trim();
  const oppLabel = oppName ? ` (${oppName})` : "";
  const lines = rawObservations.split("\n");
  if (lines.length === 1) {
    return formatBoldItalicLine(`\u26A0\uFE0F Aviso Importante${oppLabel}: ${rawObservations}`);
  }
  const formattedParagraphs = rawObservations.split(/\n{2,}/).map(
    (paragraph) => paragraph.split("\n").map(formatBoldItalicLine).filter(Boolean).join("\n")
  ).filter(Boolean);
  if (oppName && formattedParagraphs[0] === formatBoldItalicLine(oppName)) {
    formattedParagraphs.shift();
  }
  const header = formatBoldItalicLine(`\u26A0\uFE0F Aviso Importante${oppLabel}:`);
  return [header, ...formattedParagraphs].filter(Boolean).join("\n\n");
}
function stripLeadingPrefixes(text, prefixes) {
  const validPrefixes = prefixes.filter(Boolean);
  let remaining = text;
  let stripped = true;
  while (stripped && remaining) {
    stripped = false;
    for (const prefix of validPrefixes) {
      if (remaining.startsWith(prefix)) {
        remaining = remaining.slice(prefix.length).trim();
        stripped = true;
      }
    }
  }
  return remaining;
}
function buildMetaCatalogDescription(productDescription, whatsappBaseDescription, opportunity) {
  const globalPrefix = normalizeLineEndings(META_CATALOG_GLOBAL_PREFIX);
  const configuredBase = normalizeLineEndings(
    whatsappBaseDescription ?? META_CATALOG_WHATSAPP_BASE_DESCRIPTION
  );
  const itemDescription = stripLeadingPrefixes(
    normalizeLineEndings(productDescription),
    [globalPrefix, configuredBase]
  );
  const opportunityNotice = formatMetaCatalogOpportunityNotice(opportunity);
  const shouldInsertNotice = Boolean(
    opportunityNotice && !itemDescription.startsWith(opportunityNotice)
  );
  return [
    configuredBase,
    shouldInsertNotice ? opportunityNotice : "",
    itemDescription
  ].filter(Boolean).join("\n\n");
}
function resolveProductType(product) {
  const relations = product.product_categories || [];
  const parentCategories = relations.map((pc) => pc.categories).filter((cat) => Boolean(cat && cat.type === "category")).map((cat) => cat.name).filter(Boolean);
  const environments = relations.map((pc) => pc.categories).filter((cat) => Boolean(cat && cat.type === "environment")).map((cat) => cat.name).filter(Boolean);
  if (environments.length > 0 && parentCategories.length > 0) {
    return `${environments[0]} > ${parentCategories[0]}`;
  }
  if (parentCategories.length > 0) {
    return String(parentCategories[0]);
  }
  if (environments.length > 0) {
    return String(environments[0]);
  }
  const group = product.groupName || product.group_name;
  if (group && group !== "Furniture") {
    return group;
  }
  return "M\xF3veis";
}
function isSlugSku(val) {
  if (!val) return false;
  const s = String(val).trim();
  if (s === "01-7bdb15") return true;
  if (/^[a-z0-9]+(-[a-z0-9]+){2,}$/.test(s) && /[a-z]/.test(s)) {
    if (!/^(sku|default|cod)-/i.test(s)) {
      return true;
    }
  }
  return false;
}
function extractVariationAttributes(attributes) {
  let color = "";
  let size = "";
  if (Array.isArray(attributes)) {
    const corAttr = attributes.find(
      (a) => a && (a.name?.toLowerCase() === "cor" || a.key?.toLowerCase() === "cor" || a.attribute_name?.toLowerCase() === "cor")
    );
    if (corAttr) color = String(corAttr.value || corAttr.option || "").trim();
    const tamAttr = attributes.find(
      (a) => a && (a.name?.toLowerCase() === "tamanho" || a.key?.toLowerCase() === "tamanho" || a.attribute_name?.toLowerCase() === "tamanho")
    );
    if (tamAttr) size = String(tamAttr.value || tamAttr.option || "").trim();
  } else if (attributes && typeof attributes === "object") {
    const record3 = attributes;
    color = String(record3.Cor || record3.cor || "").trim();
    size = String(record3.Tamanho || record3.tamanho || "").trim();
  }
  return { color, size };
}
function buildDescription(parentTitle, baseDescription, opportunity) {
  const globalPrefix = normalizeLineEndings(META_CATALOG_GLOBAL_PREFIX);
  const opportunityNotice = formatMetaCatalogOpportunityNotice(opportunity);
  const content = normalizeLineEndings(baseDescription || parentTitle);
  return [globalPrefix, opportunityNotice, content].filter(Boolean).join("\n\n");
}
function buildMetaCatalogItems(products, variations, opportunities) {
  const oppMap = /* @__PURE__ */ new Map();
  opportunities.forEach((opportunity) => {
    oppMap.set(opportunity.id, opportunity);
  });
  const allItems = [];
  for (const parent of products) {
    if (parent.deleted || parent.deleted_at !== null || parent.status !== "published" || parent.is_draft) {
      continue;
    }
    const isSalvado = parent.is_salvado === true || parent.product_kind === "salvado";
    if (!isSalvado && parent.active === false) {
      continue;
    }
    const isParentPublished = parent.status === "published";
    const parentVariations = variations.filter(
      (variation) => variation.product_id === parent.id && variation.status !== "hidden" && variation.status !== "draft" && (isSalvado || variation.active !== false) && (variation.status === "published" || !variation.status && isParentPublished)
    );
    const hasPublishedVars = parentVariations.some((v) => v.status === "published");
    if (!isParentPublished && !hasPublishedVars) {
      continue;
    }
    const parentTitle = parent.name || parent.title || (parent.description ? parent.description.split("\n")[0] : "Produto Morante");
    const opportunity = parent.opportunity_id ? oppMap.get(parent.opportunity_id) : null;
    const baseDescription = parent.whatsapp_description || parent.description || parentTitle;
    const fullDescription = buildDescription(parentTitle, baseDescription, opportunity);
    const productType = resolveProductType(parent);
    const parentCondition = parent.condition === "usado" || parent.condition === "used" ? "used" : parent.is_salvado ? "refurbished" : "new";
    const parentSlug = parent.slug || parent.id;
    if (parentVariations.length > 0) {
      for (const variation of parentVariations) {
        const { color: attrColor, size: attrSize } = extractVariationAttributes(variation.attributes);
        const color = variation.color || attrColor || "";
        const size = variation.size || attrSize || "";
        const fallbackVariationTitle = [color, size].filter(Boolean).join(" / ");
        const variationTitle = String(variation.name || "").trim() || (fallbackVariationTitle ? `${parentTitle} - ${fallbackVariationTitle}` : parentTitle);
        let variationImages = [];
        if (variation.image_url) {
          variationImages = String(variation.image_url).split(",").map((image) => image.trim()).filter(Boolean);
        }
        if (variationImages.length === 0 && Array.isArray(parent.images) && parent.images.length > 0) {
          variationImages = parent.images;
        }
        const hasVarSpecificPrice = Boolean(variation.sales_price || variation.price);
        const isParentPrice = variation.use_parent_price === true || !hasVarSpecificPrice && variation.use_parent_price !== false;
        const rawVarPrice = isParentPrice ? parent.sales_price || parent.unit_price || parent.price || 0 : variation.sales_price || variation.price || parent.sales_price || parent.price || 0;
        const hasVarSpecificPromo = Boolean(variation.promo_price);
        const isParentPromo = variation.use_parent_promo_price === true || !hasVarSpecificPromo && variation.use_parent_promo_price !== false;
        const rawVarPromo = isParentPromo ? parent.promo_price : variation.promo_price || parent.promo_price;
        let varPrice = Number(rawVarPrice || 0);
        const varPromo = Number(rawVarPromo || 0);
        if (varPrice <= 0 && varPromo > 0) {
          varPrice = varPromo;
        }
        const varLink = `https://moveismorante.com.br/produto/${parentSlug}?var=${variation.id}`;
        const rawVarSku = String(variation.sku || variation.code || "").trim();
        const varSku = (!isSlugSku(rawVarSku) && rawVarSku ? rawVarSku : "") || (parent.code ? `${parent.code}-${String(parentVariations.indexOf(variation) + 1).padStart(2, "0")}` : variation.id);
        allItems.push({
          id: variation.id,
          code: varSku,
          name: variationTitle,
          description: fullDescription,
          sales_price: varPrice,
          promo_price: varPromo > 0 && varPromo < varPrice ? varPromo : void 0,
          opportunityName: opportunity?.name || void 0,
          activeCampaignNames: variation.activeCampaignNames || [],
          stock: variation.stock !== void 0 ? variation.stock : parent.stock,
          active: true,
          status: "published",
          isPublished: true,
          images: variationImages,
          brand: parent.brand || "M\xF3veis Morante",
          group_name: parent.group_name,
          productType,
          condition: parentCondition,
          is_salvado: Boolean(parent.is_salvado),
          material: parent.material || void 0,
          color: color || void 0,
          size: size || void 0,
          slug: parentSlug,
          url: varLink,
          isVariation: true,
          productId: parent.id
        });
      }
    } else {
      let parentPrice = Number(
        parent.sales_price || parent.unit_price || parent.price || 0
      );
      const parentPromo = Number(parent.promo_price || 0);
      if (parentPrice <= 0 && parentPromo > 0) {
        parentPrice = parentPromo;
      }
      const prodLink = `https://moveismorante.com.br/produto/${parentSlug}`;
      const rawParentCode = String(parent.code || "").trim();
      const rawParentSku = String(parent.sku || "").trim();
      const parentSku = (!isSlugSku(rawParentCode) && rawParentCode ? rawParentCode : "") || (!isSlugSku(rawParentSku) && rawParentSku ? rawParentSku : "") || parent.id;
      allItems.push({
        id: parent.id,
        code: parentSku,
        name: parentTitle,
        description: fullDescription,
        sales_price: parentPrice,
        promo_price: parentPromo > 0 && parentPromo < parentPrice ? parentPromo : void 0,
        opportunityName: opportunity?.name || void 0,
        activeCampaignNames: parent.activeCampaignNames || [],
        stock: parent.stock,
        active: true,
        status: "published",
        isPublished: true,
        images: Array.isArray(parent.images) ? parent.images : [],
        brand: parent.brand || "M\xF3veis Morante",
        group_name: parent.group_name,
        productType,
        condition: parentCondition,
        is_salvado: Boolean(parent.is_salvado),
        material: parent.material || void 0,
        slug: parentSlug,
        url: prodLink,
        isVariation: false
      });
    }
  }
  return allItems;
}

// shared-utils/meta/metaCatalogBatchPayload.ts
var META_CATALOG_BATCH_LIMIT = 50;
var META_CATALOG_AVAILABILITY = {
  availability: "in stock",
  quantity_to_sell_on_facebook: 1
};
var isMetaCatalogBatchDeletion = (product) => product.status === "hidden" || product.hidden === true || product.deleted === true || product.deleted_at !== void 0 && product.deleted_at !== null || product.status === "draft";
var SUPABASE_STORAGE_PATTERN = /https:\/\/.*?\.supabase\.co\/storage\/v1\/object\/public\/products\/(.*)/i;
var R2_BASE_URL = "https://pub-389127050a434f568c29dc66bdce2567.r2.dev";
var META_CATALOG_FALLBACK_IMAGE_URL = "https://moveismorante.com.br/logo.png";
var formatMetaCatalogDecimalPrice = (value) => {
  if (value === null || value === void 0 || value === "") return "";
  const number = Number(value);
  if (Number.isNaN(number)) return "";
  return number.toFixed(2).replace(".", ",");
};
var serializeMetaCatalogInternalLabels = (labels) => {
  if (!Array.isArray(labels)) return void 0;
  const normalizedLabels = Array.from(
    new Set(
      labels.map((label) => String(label || "").trim()).filter(Boolean).map((label) => label.length > 110 ? label.slice(0, 110) : label)
    )
  );
  const escapedLabels = normalizedLabels.map(
    (label) => `'${label.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`
  );
  return `[${escapedLabels.join(",")}]`;
};
var sanitizeMetaCatalogImageUrl = (urlValue, fallback = META_CATALOG_FALLBACK_IMAGE_URL) => {
  if (!urlValue) return fallback;
  let url = String(urlValue).trim().split("?")[0];
  if (SUPABASE_STORAGE_PATTERN.test(url)) {
    const match = url.match(SUPABASE_STORAGE_PATTERN);
    if (match?.[1]) {
      const fileName = match[1].split("/").pop();
      if (fileName) url = `${R2_BASE_URL}/${fileName}`;
    }
  }
  if (!url.startsWith("http://") && !url.startsWith("https://")) url = `https://${url}`;
  return encodeURI(url);
};
var buildMetaCatalogBatchPayload = (products, whatsappBaseDescription) => {
  if (products.length < 1 || products.length > META_CATALOG_BATCH_LIMIT) {
    throw new Error(`Cada lote Meta deve conter entre 1 e ${META_CATALOG_BATCH_LIMIT} itens.`);
  }
  const requests = products.map((product) => {
    const retailerId = String(product.code || product.sku || product.id);
    if (isMetaCatalogBatchDeletion(product)) {
      return { method: "DELETE", retailer_id: retailerId, data: { id: retailerId } };
    }
    const cleanTitle = product.name || product.title || (product.description ? String(product.description).split("\n")[0] : "Produto Morante");
    const baseDescription = product.whatsappDescription || product.whatsapp_description || product.description || cleanTitle;
    const opportunity = resolveMetaCatalogOpportunity(product);
    const cleanDescription = buildMetaCatalogDescription(
      baseDescription,
      whatsappBaseDescription,
      opportunity
    );
    const rawPrice = product.sales_price ?? product.salesPrice ?? product.price ?? product.unitPrice ?? product.unit_price ?? 0;
    let itemPrice = Number(rawPrice);
    const promoPrice = product.promo_price ?? product.promoPrice ? Number(product.promo_price ?? product.promoPrice) : 0;
    if (itemPrice <= 0 && promoPrice > 0) itemPrice = promoPrice;
    const hasPromo = promoPrice > 0 && promoPrice < itemPrice;
    const currentPrice = hasPromo ? promoPrice : itemPrice;
    const oldPriceFormatted = hasPromo ? formatMetaCatalogDecimalPrice(itemPrice) : void 0;
    const opportunityName = product.opportunityName || product.opportunity_name || opportunity?.name || "";
    const productType = product.productType || (product.groupName && product.groupName !== "Furniture" ? product.groupName : void 0) || (product.group_name && product.group_name !== "Furniture" ? product.group_name : void 0) || resolveProductType(product);
    const condition = product.condition === "used" || product.condition === "usado" ? "used" : product.is_salvado || product.condition === "refurbished" ? "refurbished" : "new";
    const productLink = product.url || (product.slug ? `https://moveismorante.com.br/produto/${product.slug}` : `https://moveismorante.com.br/produto/${product.id}`);
    const imageUrls = [];
    if (Array.isArray(product.images) && product.images.length > 0) {
      product.images.forEach((image) => {
        if (!image) return;
        String(image).split(",").forEach((value) => {
          const trimmed = value.trim();
          if (trimmed && !imageUrls.includes(trimmed)) imageUrls.push(trimmed);
        });
      });
    } else if (product.image_url) {
      String(product.image_url).split(",").forEach((value) => {
        const trimmed = value.trim();
        if (trimmed && !imageUrls.includes(trimmed)) imageUrls.push(trimmed);
      });
    }
    const sanitizedImages = imageUrls.map((url) => sanitizeMetaCatalogImageUrl(url, "")).filter(Boolean);
    const mainImageUrl = sanitizedImages[0] || "";
    const additionalImageUrls = sanitizedImages.length > 1 ? sanitizedImages.slice(1, 10) : [];
    if (itemPrice <= 0 || !mainImageUrl) {
      return { method: "DELETE", retailer_id: retailerId, data: { id: retailerId } };
    }
    return {
      method: "UPDATE",
      retailer_id: retailerId,
      data: {
        id: retailerId,
        title: cleanTitle,
        description: cleanDescription,
        price: `${itemPrice.toFixed(2)} BRL`,
        sale_price: hasPromo ? `${promoPrice.toFixed(2)} BRL` : void 0,
        condition,
        ...META_CATALOG_AVAILABILITY,
        image_link: mainImageUrl,
        additional_image_link: additionalImageUrls.join(",") || void 0,
        brand: product.brand || "M\xF3veis Morante",
        link: productLink,
        product_type: productType,
        item_group_id: "",
        custom_label_0: productType,
        custom_label_1: formatMetaCatalogDecimalPrice(currentPrice),
        custom_label_2: oldPriceFormatted,
        custom_label_3: opportunityName || void 0,
        internal_label: serializeMetaCatalogInternalLabels(product.activeCampaignNames),
        color: product.color || void 0,
        size: product.size || void 0,
        material: product.material || void 0,
        gender: "unisex",
        identifier_exists: "no"
      }
    };
  });
  return { item_type: "PRODUCT_ITEM", requests };
};

// erp/api/_lib/metaCatalogReconciliation/graph.ts
var PRODUCT_FIELDS = [
  "id",
  "retailer_id",
  "name",
  "description",
  "price",
  "currency",
  "sale_price",
  "condition",
  "availability",
  "image_url",
  "additional_image_urls",
  "brand",
  "url",
  "product_type",
  "retailer_product_group_id",
  "custom_label_0",
  "custom_label_1",
  "custom_label_2",
  "custom_label_3",
  "custom_label_4",
  "custom_number_4",
  "color",
  "size",
  "material",
  "gender",
  "quantity_to_sell_on_facebook",
  "visibility",
  "is_hidden",
  "errors",
  "image_cdn_urls",
  "additional_image_cdn_urls"
].join(",");
var BATCH_POLL_DELAY_MS = 800;
var BATCH_POLL_MAX_DELAY_MS = 5e3;
var BATCH_POLL_TIMEOUT_MS = 45e3;
var GraphBatchUnconfirmed = class extends Error {
  constructor(message, rejected = /* @__PURE__ */ new Map()) {
    super(message);
    this.rejected = rejected;
  }
};
var GraphRequestError = class extends Error {
  constructor(status, code) {
    super(`Meta Graph HTTP ${status}${code}.`);
    this.status = status;
  }
};
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal.addEventListener("abort", cancel, { once: true });
  });
}
function createCatalogGraph(token, signal) {
  async function request(path, query, payload) {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${path}${query ? `?${query}` : ""}`;
    const response = await fetch(url, {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...payload ? { "Content-Type": "application/json" } : {}
      },
      body: payload ? JSON.stringify(payload) : void 0,
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(1e4)])
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body || body.error) {
      const code = Number.isFinite(body?.error?.code) ? `, c\xF3digo ${body?.error?.code}` : "";
      throw new GraphRequestError(response.status, code);
    }
    return body;
  }
  async function* readEdge(path, query) {
    const cursors = /* @__PURE__ */ new Set();
    for (; ; ) {
      const page = await request(path, query);
      if (!Array.isArray(page.data)) throw new Error("A Meta retornou uma p\xE1gina inv\xE1lida.");
      yield page.data;
      if (!page.paging?.next) return;
      const after = page.paging.cursors?.after || new URL(page.paging.next).searchParams.get("after");
      if (!after || cursors.has(after)) throw new Error("A pagina\xE7\xE3o da Meta n\xE3o avan\xE7ou.");
      cursors.add(after);
      query.set("after", after);
    }
  }
  async function readProducts(catalogId, filter, fields = PRODUCT_FIELDS) {
    const query = new URLSearchParams({ fields, limit: "200", bulk_pagination: "true" });
    if (filter) query.set("filter", JSON.stringify(filter));
    const items = [];
    const seen = /* @__PURE__ */ new Set();
    for await (const page of readEdge(`${catalogId}/products`, query)) {
      for (const entry of page) {
        const item = entry;
        if (!item || typeof item.retailer_id !== "string" || !item.retailer_id || typeof item.id !== "string" || !/^\d+$/.test(item.id)) {
          throw new Error("A Meta retornou um item sem identificador v\xE1lido.");
        }
        if (seen.has(item.id)) throw new Error("A Meta repetiu um item na pagina\xE7\xE3o do cat\xE1logo.");
        seen.add(item.id);
        items.push(item);
      }
    }
    return items;
  }
  async function isExclusiveCatalog(catalogId, appId) {
    let exclusive = /^\d+$/.test(appId);
    let sourceCount = 0;
    const query = new URLSearchParams({ fields: "id,name", limit: "50" });
    for await (const page of readEdge(`${catalogId}/data_sources`, query)) {
      for (const entry of page) {
        const source = entry;
        if (!source?.id || typeof source.name !== "string") {
          throw new Error("A Meta retornou uma fonte de dados sem identifica\xE7\xE3o.");
        }
        exclusive &&= source.name === `App ${appId}`;
        sourceCount++;
      }
    }
    return exclusive && sourceCount === 1;
  }
  async function readRetailers(catalogId, ids, fields) {
    const products = [];
    for (let index = 0; index < ids.length; index += 20) {
      const group = ids.slice(index, index + 20);
      const page = await readProducts(catalogId, { retailer_id: { is_any: group } }, fields);
      const matching = new Set(group);
      products.push(...page.filter((item) => matching.has(item.retailer_id)));
    }
    return products;
  }
  async function submit(catalogId, changes) {
    let result;
    try {
      result = await request(`${catalogId}/items_batch`, void 0, {
        item_type: "PRODUCT_ITEM",
        allow_upsert: false,
        requests: changes.map(({ method, data }) => ({ method, data }))
      });
    } catch (error) {
      if (error instanceof GraphRequestError && error.status >= 400 && error.status < 500) {
        return new Map(changes.map(({ retailer_id }) => [retailer_id, error.message]));
      }
      throw new GraphBatchUnconfirmed(error instanceof Error ? error.message : "Envio do lote sem confirma\xE7\xE3o.");
    }
    const rejected = validationFailures(result.validation_status, changes, token);
    if (rejected.size === changes.length) return rejected;
    try {
      if (!Array.isArray(result.handles) || !result.handles.length || result.handles.some(
        (handle) => typeof handle !== "string" || !/^[A-Za-z0-9_=-]{1,512}$/.test(handle)
      )) {
        throw new Error("A Meta n\xE3o forneceu um identificador para confirmar o lote.");
      }
      const batches = await Promise.all(result.handles.map((handle) => poll(catalogId, handle, changes)));
      return new Map([...batches.flatMap((batch) => [...batch]), ...rejected]);
    } catch (error) {
      throw new GraphBatchUnconfirmed(error instanceof Error ? error.message : "Lote n\xE3o confirmado pela Meta.", rejected);
    }
  }
  async function poll(catalogId, handle, changes) {
    const deadline = Date.now() + BATCH_POLL_TIMEOUT_MS;
    let delay = BATCH_POLL_DELAY_MS;
    do {
      const response = await request(
        `${catalogId}/check_batch_request_status`,
        new URLSearchParams({ handle, load_ids_of_invalid_requests: "true" })
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      const row = rows.find((entry) => entry?.handle === handle) ?? (rows.length === 1 && !rows[0]?.handle ? rows[0] : null);
      if (!row || typeof row.status !== "string") throw new Error("Status inv\xE1lido para o lote Meta.");
      const status = row.status.toLowerCase();
      if (status === "finished") return failedItems(row, changes);
      if (["failed", "error", "cancelled", "canceled", "expired"].includes(status)) {
        return new Map(changes.map((change) => [change.retailer_id, `Lote Meta encerrou com status ${status}.`]));
      }
      await sleep(delay, signal);
      delay = Math.min(delay * 2, BATCH_POLL_MAX_DELAY_MS);
    } while (Date.now() < deadline);
    throw new Error("A Meta ainda n\xE3o confirmou o lote dentro do tempo limite.");
  }
  return { readProducts, readRetailers, isExclusiveCatalog, submit, sleep: (ms) => sleep(ms, signal) };
}
function validationFailures(statuses, changes, token) {
  const failures = /* @__PURE__ */ new Map();
  if (!Array.isArray(statuses)) return failures;
  const requested = new Set(changes.map(({ retailer_id }) => retailer_id));
  for (const status of statuses) {
    if (!Array.isArray(status?.errors) || !status.errors.length) continue;
    const id = status.retailer_id ?? status.id ?? (changes.length === 1 ? changes[0].retailer_id : void 0);
    if (typeof id !== "string" || !requested.has(id)) continue;
    const detail = status.errors.find((error) => typeof error?.message === "string")?.message;
    const reason = typeof detail === "string" ? detail.split(token || "\0").join("[redigido]").replace(/\s+/g, " ").trim().slice(0, 200) : "";
    failures.set(id, reason ? `A Meta recusou o item na valida\xE7\xE3o: ${reason}` : "A Meta recusou o item na valida\xE7\xE3o do lote.");
  }
  return failures;
}
function failedItems(row, changes) {
  const requested = new Set(changes.map((change) => change.retailer_id));
  const failures = /* @__PURE__ */ new Map();
  const errors = Array.isArray(row.errors) ? row.errors : [];
  for (const id of Array.isArray(row.ids_of_invalid_requests) ? row.ids_of_invalid_requests : []) {
    if (typeof id === "string" && requested.has(id)) failures.set(id, "A Meta recusou o item no lote.");
  }
  let unidentifiedError = false;
  for (const error of errors) {
    const id = error?.id ?? error?.retailer_id;
    if (typeof id !== "string" || !requested.has(id)) {
      unidentifiedError = true;
      continue;
    }
    const code = typeof error.code === "number" ? ` (c\xF3digo ${error.code})` : "";
    failures.set(id, `A Meta recusou o item no lote${code}.`);
  }
  if (unidentifiedError || Number(row.errors_total_count ?? 0) > 0 && !failures.size) {
    return new Map(changes.map(({ retailer_id }) => [
      retailer_id,
      failures.get(retailer_id) ?? "A Meta reportou falhas sem identificar todos os itens."
    ]));
  }
  return failures;
}

// erp/api/_lib/metaCatalogReconciliation/plan.ts
var import_node_crypto4 = require("node:crypto");

// shared-utils/testing/testArtifactPolicy.ts
var record2 = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
function artifactData(value) {
  const row = record2(value);
  const data = record2(row.order_data ?? row.orderData ?? value);
  let metadata = data.testArtifact ?? record2(data.technical_specs ?? data.technicalSpecs).testArtifact ?? record2(data.full_address ?? data.fullAddress).testArtifact ?? record2(data.address).testArtifact ?? record2(data.attributes).testArtifact;
  if (metadata === void 0) {
    for (const note of [data.notes, data.observation]) {
      if (typeof note !== "string") continue;
      try {
        metadata = record2(JSON.parse(note)).testArtifact;
      } catch {
      }
      if (metadata !== void 0) break;
    }
  }
  return metadata === void 0 ? data : record2(metadata);
}
function isIdentifiedTestArtifact(value) {
  const data = artifactData(value);
  const row = record2(value);
  const root = record2(row.order_data ?? row.orderData ?? value);
  if (root.is_test === true || root.is_test === "true" || root.isTest === true || root.isTest === "true") return true;
  return data.is_test === true || data.is_test === "true" || data.isTest === true || data.isTest === "true";
}

// shared-utils/products/core/isTestProduct.ts
var asRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
var hasExplicitTestIdentifier = (value) => typeof value === "string" && (/^\s*(?:TEST_AUT_|NFEHML26P\d*)/i.test(value) || /\[?\s*HML\s*NF\s*TEST\b/i.test(value));
var isHmlFiscalTestProduct = (observations) => typeof observations === "string" && ["HMLNFTEST", "NFE_HML_MATRIX_2026_10"].some(
  (marker) => observations.toUpperCase().includes(marker)
);
var isTestProduct = (value) => {
  const product = asRecord(value);
  if (!product) return isHmlFiscalTestProduct(value);
  if (isIdentifiedTestArtifact(product)) return true;
  if (product.is_test === true || product.is_test === "true" || product.isTest === true || product.isTest === "true") {
    return true;
  }
  if (isHmlFiscalTestProduct(product.observations)) return true;
  if ([product.id, product.code, product.sku, product.name, product.title].some(
    hasExplicitTestIdentifier
  )) {
    return true;
  }
  const variations = [
    ...Array.isArray(product.variations) ? product.variations : [],
    ...Array.isArray(product.product_variations) ? product.product_variations : []
  ];
  return variations.some(isTestProduct);
};

// shared-utils/products/catalog/productMetaCatalogSyncItems.ts
var deletedItem = (id, code) => ({
  id,
  code,
  deleted: true,
  status: "hidden"
});
var getVariationCode = (variation, index, parentCode) => {
  const rawCode = String(variation.sku || variation.code || "").trim();
  return !isSlugSku(rawCode) && rawCode || (parentCode ? `${parentCode}-${String(index + 1).padStart(2, "0")}` : variation.id);
};
var getParentCode = (product) => {
  const rawCode = String(product.code || "").trim();
  const rawSku = String(product.sku || "").trim();
  return !isSlugSku(rawCode) && rawCode || !isSlugSku(rawSku) && rawSku || product.id;
};
var getParentDeleteCodes = (product) => uniqueCodes([getParentCode(product), product.code, product.sku, product.id]);
var uniqueCodes = (values) => Array.from(new Set(values.map((value) => String(value || "").trim()).filter(Boolean)));
function getVariationDeleteCodes(variation, index, parentCode) {
  const rawSku = String(variation.sku || "").trim();
  const rawCode = String(variation.code || "").trim();
  const rawId = String(variation.id || "").trim();
  const idPrefix = rawId && rawId.length >= 6 ? rawId.slice(0, 6) : "";
  const cleanParentCode = String(parentCode || "").trim();
  const generatedCode = cleanParentCode ? `${cleanParentCode}-${String(index + 1).padStart(2, "0")}` : rawId;
  return uniqueCodes([
    getVariationCode(variation, index, cleanParentCode),
    generatedCode,
    isSlugSku(rawSku) ? "" : rawSku,
    isSlugSku(rawCode) ? "" : rawCode,
    rawId,
    // Padrões legados com sufixo hash/UUID da variação (ex: 000227-01-641cc6, 000253-b976c2):
    idPrefix && rawSku ? `${rawSku}-${idPrefix}` : "",
    idPrefix && cleanParentCode ? `${cleanParentCode}-${idPrefix}` : "",
    idPrefix && generatedCode ? `${generatedCode}-${idPrefix}` : ""
  ]);
}
function buildProductMetaCatalogSyncItems(product, variations, opportunities) {
  const items = [];
  const isSalvado = product.is_salvado === true || product.product_kind === "salvado";
  const isParentEligible = product.status === "published" && !product.deleted_at && !product.deleted && !product.is_draft && (isSalvado || product.active !== false);
  if (variations.length > 0) {
    getParentDeleteCodes(product).forEach((code) => items.push(deletedItem(product.id, code)));
    const built2 = isParentEligible ? buildMetaCatalogItems(
      [product],
      variations,
      opportunities.filter((opportunity) => opportunity.id === product.opportunity_id)
    ) : [];
    const itemsById = /* @__PURE__ */ new Map();
    built2.forEach((item) => {
      if (item.isVariation && !itemsById.has(item.id)) itemsById.set(item.id, item);
    });
    variations.forEach((variation, index) => {
      const currentItem = itemsById.get(variation.id);
      if (currentItem) {
        items.push(currentItem);
        getVariationDeleteCodes(variation, index, product.code).filter((code) => code !== currentItem.code).forEach((code) => items.push(deletedItem(variation.id, code)));
        return;
      }
      getVariationDeleteCodes(variation, index, product.code).forEach((code) => {
        items.push(deletedItem(variation.id, code));
      });
    });
    return items;
  }
  if (!isParentEligible) {
    return getParentDeleteCodes(product).map((code) => deletedItem(product.id, code));
  }
  const built = buildMetaCatalogItems(
    [product],
    [],
    opportunities.filter((opportunity) => opportunity.id === product.opportunity_id)
  );
  if (built.length === 0) {
    return getParentDeleteCodes(product).map((code) => deletedItem(product.id, code));
  }
  const currentCodes = new Set(built.map((item) => item.code));
  const legacyDeletes = getParentDeleteCodes(product).filter((code) => !currentCodes.has(code)).map((code) => deletedItem(product.id, code));
  return [...built, ...legacyDeletes];
}

// erp/api/_lib/metaCatalogReconciliation/source.ts
var UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
var PAGE_SIZE = 200;
var PRODUCT_FIELDS2 = "id,name,description,status,active,deleted,deleted_at,opportunity_id,unit_price,price,promo_price,images,brand,code,is_draft,slug,is_salvado,product_kind,material,condition,observations,testArtifact:technical_specs->testArtifact,product_categories(categories(name,type)),opportunities(id,name,slug,observations)";
var VARIATION_FIELDS = "id,product_id,status,active,merged_to_variation_id,name,sku,image_url,price,promo_price,attributes,use_parent_price,use_parent_promo_price";
async function* completePages(load, entity, keyOf) {
  const seen = /* @__PURE__ */ new Set();
  let total = 0;
  let previous;
  do {
    const from = seen.size;
    const { data, error, count } = await load({
      from,
      to: from + PAGE_SIZE - 1,
      options: from ? {} : { count: "exact" },
      previous
    });
    if (error || !Array.isArray(data)) {
      throw new Error(`Supabase: falha ao carregar ${entity}${error?.code ? ` (${error.code})` : ""}.`);
    }
    if (from === 0) {
      if (count == null || !Number.isSafeInteger(count) || count < 0) {
        throw new Error(`Supabase: contagem indispon\xEDvel para ${entity}.`);
      }
      total = count;
    }
    if (data.length > Math.min(PAGE_SIZE, total - from) || !data.length && from < total) {
      throw new Error(`Supabase: pagina\xE7\xE3o incompleta de ${entity}.`);
    }
    for (const row of data) {
      const key = keyOf(row);
      if (!key || seen.has(key)) throw new Error(`Supabase: pagina\xE7\xE3o inv\xE1lida de ${entity}.`);
      seen.add(key);
    }
    previous = data.at(-1);
    yield data;
  } while (seen.size < total);
}
async function readPages(load, entity, keyOf) {
  const result = [];
  for await (const rows of completePages(load, entity, keyOf)) result.push(...rows);
  return result;
}
function loadVerifiedItems(db, catalogIds, scope) {
  return readPages(({ from, to, options }) => {
    const query = db.from("meta_catalog_verified_items").select("catalog_id,retailer_id,meta_item_id,product_id", options).in("catalog_id", catalogIds);
    if (scope.productId) query.eq("product_id", scope.productId);
    if (scope.retailerIds) query.in("retailer_id", scope.retailerIds);
    return query.order("catalog_id").order("retailer_id").range(from, to);
  }, "v\xEDnculos legados da Meta", (row) => `${row.catalog_id}:${row.retailer_id}`);
}
async function loadRetailerOwners(db, retailerIds) {
  const owners = /* @__PURE__ */ new Map();
  function add(key, productId, requested) {
    if (!key || !requested.has(key)) return;
    const matches = owners.get(key) ?? /* @__PURE__ */ new Set();
    matches.add(productId);
    owners.set(key, matches);
  }
  for (let offset = 0; offset < retailerIds.length; offset += 50) {
    const batch = retailerIds.slice(offset, offset + 50);
    const requested = new Set(batch);
    const uuids = batch.filter((id) => UUID.test(id));
    const products = (column, values) => readPages(
      ({ from, to, options }) => db.from("products").select("id,code", options).in(column, values).order("id").range(from, to),
      "identificadores de produtos",
      (row) => row.id
    );
    const variations = (column, values) => readPages(
      ({ from, to, options }) => db.from("product_variations").select("id,product_id,sku", options).in(column, values).order("id").range(from, to),
      "identificadores de varia\xE7\xF5es",
      (row) => row.id
    );
    const [codes, skus, productIds, variationIds] = await Promise.all([
      products("code", batch),
      variations("sku", batch),
      uuids.length ? products("id", uuids) : [],
      uuids.length ? variations("id", uuids) : []
    ]);
    for (const row of [...codes, ...productIds]) {
      add(row.code, row.id, requested);
      add(row.id, row.id, requested);
    }
    for (const row of [...skus, ...variationIds]) {
      add(row.sku, row.product_id, requested);
      add(row.id, row.product_id, requested);
    }
  }
  return owners;
}
async function loadCandidateRetailers(db, productId) {
  const [products, variations] = await Promise.all([
    readPages(({ options }) => db.from("products").select("id,code", options).eq("id", productId), "c\xF3digo do produto", (row) => row.id),
    readPages(
      ({ from, to, options }) => db.from("product_variations").select("id,product_id,sku", options).eq("product_id", productId).order("id").range(from, to),
      "SKUs das varia\xE7\xF5es",
      (row) => row.id
    )
  ]);
  const product = products[0] ?? { id: productId };
  const legacyItems = buildProductMetaCatalogSyncItems({ ...product, status: "hidden" }, variations, []);
  return [...new Set(legacyItems.map(({ code }) => code))].filter((code) => code.length <= 100);
}
function addDesiredItems(desired, products, variations, campaignRows, description, candidateProductId) {
  const variationsByProduct = /* @__PURE__ */ new Map();
  const campaignNames = /* @__PURE__ */ new Map();
  const salvadoIds = new Set(products.filter((product) => product.is_salvado === true || product.product_kind === "salvado").map(({ id }) => id));
  for (const row of campaignRows) {
    const key = row.variation_id ?? row.product_id;
    const name = row.promotion_name?.trim();
    if (!name) continue;
    const names = campaignNames.get(key) ?? /* @__PURE__ */ new Set();
    names.add(name);
    campaignNames.set(key, names);
  }
  for (const variation of variations) {
    const family = variationsByProduct.get(variation.product_id) ?? [];
    family.push({
      ...variation,
      status: variation.active === false && !salvadoIds.has(variation.product_id) || variation.merged_to_variation_id || isTestProduct(variation) ? "hidden" : variation.status,
      activeCampaignNames: [...campaignNames.get(variation.id) ?? []].sort()
    });
    variationsByProduct.set(variation.product_id, family);
  }
  for (const { opportunities, product_categories, ...product } of products) {
    const categoryLinks = (product_categories ?? []).flatMap(({ categories }) => Array.isArray(categories) ? categories.map((category) => ({ categories: category })) : [{ categories }]);
    const productVariations = variationsByProduct.get(product.id) ?? [];
    if (product.id === candidateProductId) {
      desired.candidateRetailers = [...new Set(
        buildProductMetaCatalogSyncItems({ ...product, status: "hidden" }, productVariations, []).map(({ code }) => code).filter((code) => code.length <= 100)
      )];
    }
    const items = buildProductMetaCatalogSyncItems(
      { ...product, product_categories: categoryLinks, activeCampaignNames: [...campaignNames.get(product.id) ?? []].sort() },
      productVariations,
      Array.isArray(opportunities) ? opportunities : opportunities ? [opportunities] : []
    );
    for (const item of items) {
      if ("deleted" in item || desired.blocked.has(item.code)) continue;
      const request = buildMetaCatalogBatchPayload([item], description).requests[0];
      const price = Number(item.sales_price);
      if (request.method === "DELETE" || !Number.isFinite(price) || item.code.length > 100) {
        desired.blocked.set(item.code, "Produto publicado com pre\xE7o, imagem ou identificador inv\xE1lido.");
      } else if (desired.items.has(item.code)) {
        desired.blocked.set(item.code, "Identificador compartilhado por mais de um item do ERP.");
      } else {
        desired.items.set(item.code, { productId: product.id, request });
        continue;
      }
      desired.items.delete(item.code);
    }
  }
}
async function loadDesiredCatalog(db, description, productIds, candidateProductId) {
  const desired = { items: /* @__PURE__ */ new Map(), blocked: /* @__PURE__ */ new Map(), candidateRetailers: null };
  if (productIds?.length === 0) return desired;
  const productPages = completePages(({ options, previous }) => {
    const query = db.from("products").select(PRODUCT_FIELDS2, options).eq("status", "published").is("deleted_at", null).not("deleted", "is", true).not("is_draft", "is", true).or("active.not.is.false,is_salvado.is.true,product_kind.eq.salvado");
    if (productIds) query.in("id", productIds);
    if (previous) query.gt("id", previous.id);
    return query.order("id").limit(PAGE_SIZE);
  }, "produtos publicados", (row) => row.id);
  for await (const page of productPages) {
    const products = page.filter((product) => !isTestProduct(product));
    if (products.length) {
      const ids = products.map(({ id }) => id);
      const [variations, campaigns] = await Promise.all([
        readPages(
          ({ from, to, options }) => db.from("product_variations").select(VARIATION_FIELDS, options).in("product_id", ids).order("id").range(from, to),
          "varia\xE7\xF5es",
          (row) => row.id
        ),
        readPages(
          ({ from, to, options }) => db.from("active_campaign_prices").select("product_id,variation_id,promotion_id,promotion_name", options).in("product_id", ids).order("product_id").order("variation_id").order("promotion_id").range(from, to),
          "campanhas vigentes",
          (row) => JSON.stringify([row.product_id, row.variation_id, row.promotion_id])
        )
      ]);
      addDesiredItems(desired, products, variations, campaigns, description, candidateProductId);
    }
  }
  return desired;
}

// erp/api/_lib/metaCatalogReconciliation/plan.ts
var OWNER_PREFIX = "morantehub:v1:";
var ownershipLabel = (productId) => OWNER_PREFIX + productId.toLowerCase();
function ownerOf(product, verified) {
  const label = product.custom_label_4;
  if (typeof label === "string" && label.startsWith(OWNER_PREFIX)) {
    const parentId = label.slice(OWNER_PREFIX.length);
    if (UUID.test(parentId)) return parentId.toLowerCase();
  }
  const link = verified.get(product.retailer_id);
  return link?.meta_item_id === product.id ? link.product_id : void 0;
}
var normalized = (value) => String(value ?? "").replace(/\r\n/g, "\n").trim();
var availability = (value) => normalized(value).toLowerCase().replace(/[\s_-]+/g, " ");
function hasMetaPublishedVisibility(item) {
  const hidden = normalized(item.is_hidden).toLowerCase();
  return hidden !== "true" && hidden !== "1" && (normalized(item.visibility).toLowerCase() || "published") === "published";
}
function matchesMetaAvailability(data, remote) {
  return availability(data.availability) === availability(remote.availability) && normalized(data.quantity_to_sell_on_facebook) === normalized(remote.quantity_to_sell_on_facebook);
}
function priceInCents(value) {
  const number = normalized(value).replace(/[A-Z$\s]/gi, "");
  if (!number) return null;
  const decimal = /[.,]\d{2}$/.test(number) ? number.slice(0, -3).replace(/[.,]/g, "") + "." + number.slice(-2) : number.replace(/,/g, ".");
  const amount = Number(decimal);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}
function normalizeImages(value) {
  return (Array.isArray(value) ? value : normalized(value).split(",")).map((url) => {
    const text = normalized(url);
    try {
      return decodeURI(text);
    } catch {
      return text;
    }
  }).filter(Boolean);
}
var compareFields = {
  title: "name",
  description: "description",
  condition: "condition",
  brand: "brand",
  link: "url",
  product_type: "product_type",
  item_group_id: "retailer_product_group_id",
  custom_label_0: "custom_label_0",
  custom_label_1: "custom_label_1",
  custom_label_2: "custom_label_2",
  custom_label_3: "custom_label_3",
  custom_label_4: "custom_label_4",
  custom_number_4: "custom_number_4",
  color: "color",
  size: "size",
  material: "material",
  gender: "gender"
};
var clearableFields = [
  "sale_price",
  "additional_image_link",
  "custom_label_2",
  "custom_label_3",
  "color",
  "size",
  "material"
];
function matchesMetaProduct(data, remote) {
  const regular = priceInCents(remote.price);
  const sale = priceInCents(remote.sale_price);
  return regular === priceInCents(data.price) && (sale === regular || sale === 0 ? null : sale) === priceInCents(data.sale_price) && (normalized(remote.currency).toUpperCase() || (/BRL|R\$/i.test(normalized(remote.price)) ? "BRL" : "")) === "BRL" && data.visibility === "published" && hasMetaPublishedVisibility(remote) && matchesMetaAvailability(data, remote) && Object.entries(compareFields).every(([field, remoteField]) => normalized(data[field]) === normalized(remote[remoteField])) && normalizeImages(data.image_link)[0] === normalizeImages(remote.image_url)[0] && JSON.stringify(normalizeImages(data.additional_image_link)) === JSON.stringify(normalizeImages(remote.additional_image_urls));
}
function withOwnership(data, productId) {
  const labels = normalized(data.internal_label);
  const campaignRevision = (0, import_node_crypto4.createHash)("sha256").update(labels).digest().readUInt32BE(0) % 2147483646 + 1;
  return {
    ...data,
    visibility: "published",
    custom_label_4: ownershipLabel(productId),
    custom_number_4: campaignRevision
  };
}
function planCatalogChanges(desired, remote, verified, { scope, completeSnapshot = false, exclusive = false, retailerOwners, explicitRetailers } = {}) {
  const result = { changes: [], errors: new Map(desired.blocked), unchanged: 0 };
  const current = /* @__PURE__ */ new Map();
  for (const item of remote) {
    const existing = current.get(item.retailer_id);
    if (existing && existing.id !== item.id) {
      result.errors.set(item.retailer_id, "Identificador duplicado no cat\xE1logo da Meta.");
    }
    current.set(item.retailer_id, item);
  }
  for (const [retailerId, { productId, request }] of desired.items) {
    if (result.errors.has(retailerId) || scope && !scope.has(productId)) continue;
    const item = current.get(retailerId);
    const owner = item ? ownerOf(item, verified) : void 0;
    const matches = retailerOwners?.get(retailerId);
    const uniqueMatch = matches?.size === 1 && matches.has(productId);
    const ambiguous = matches && !uniqueMatch;
    const data = withOwnership(request.data, productId);
    if (ambiguous) {
      result.errors.set(retailerId, "Identificador compartilhado por mais de um cadastro do ERP.");
    } else if (!item) {
      result.changes.push({ method: "CREATE", retailer_id: retailerId, data });
    } else if (!(exclusive && (completeSnapshot || uniqueMatch || !owner)) && (!owner || owner !== productId && !completeSnapshot)) {
      result.errors.set(retailerId, "Identificador ocupado por um item cuja origem no ERP n\xE3o foi comprovada.");
    } else if (matchesMetaProduct(data, item)) {
      result.unchanged++;
    } else {
      const cleared = Object.fromEntries(clearableFields.map((field) => [field, data[field] ?? ""]));
      result.changes.push({ method: "UPDATE", retailer_id: retailerId, data: { ...data, ...cleared } });
    }
  }
  for (const [retailerId, item] of current) {
    if (desired.items.has(retailerId) || result.errors.has(retailerId)) continue;
    const owner = ownerOf(item, verified);
    const matches = retailerOwners?.get(retailerId);
    const uniqueMatch = matches?.size === 1 && (!scope || [...matches].some((id) => scope.has(id)));
    const knownOwner = Boolean(owner && (!scope || scope.has(owner)) && (!matches || uniqueMatch));
    if (exclusive && (completeSnapshot || uniqueMatch) || knownOwner) {
      result.changes.push({ method: "DELETE", retailer_id: retailerId, data: { id: retailerId } });
    } else if (explicitRetailers?.has(retailerId)) {
      result.errors.set(retailerId, exclusive ? "O SKU n\xE3o p\xF4de ser associado ao cadastro nesta sincroniza\xE7\xE3o pontual." : "Item presente na Meta com origem n\xE3o comprovada.");
    }
  }
  return result;
}

// erp/api/_lib/metaCatalogReconciliation/deletionHistory.ts
async function recordDeletionAttempts(db, { runId, catalogId, retailerIds, trigger }) {
  const { error } = await db.from("meta_catalog_sync_deletions").insert(retailerIds.map((retailerId) => ({
    run_id: runId,
    catalog_id: catalogId,
    retailer_id: retailerId,
    trigger
  })));
  if (error) throw new Error("O hist\xF3rico de exclus\xF5es n\xE3o p\xF4de ser registrado no Supabase.");
}
async function confirmDeletionHistory(db, { runId, catalogId, retailerIds }) {
  const { error, count } = await db.from("meta_catalog_sync_deletions").update({ confirmed_at: (/* @__PURE__ */ new Date()).toISOString() }, { count: "exact" }).eq("run_id", runId).eq("catalog_id", catalogId).in("retailer_id", retailerIds);
  if (error || count !== retailerIds.length) {
    throw new Error("A Meta confirmou a exclus\xE3o, mas o hist\xF3rico ainda n\xE3o p\xF4de ser atualizado.");
  }
}

// erp/api/_lib/metaCatalogReconciliation/run.ts
var MAX_CATALOG_DELETIONS = 50;
var MIN_DELETIONS_FOR_RATIO_GUARD = 10;
var MAX_CATALOG_DELETION_SHARE = 0.25;
var CATALOG_READ_BACK_DELAYS = [0, 700, 1400, 2800];
var PUBLICATION_FIELDS = "id,retailer_id,visibility,is_hidden,availability,quantity_to_sell_on_facebook,custom_label_4";
var MetaCatalogSyncBusy = class extends Error {
};
function serviceDb(signal) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("Acesso servidor ao cat\xE1logo do ERP indispon\xEDvel.");
  return (0, import_supabase_js2.createClient)(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, {
        ...init,
        signal: AbortSignal.any([AbortSignal.timeout(1e4), ...[signal, init?.signal].filter(
          (item) => Boolean(item)
        )])
      })
    }
  });
}
async function catalogConfig(db) {
  const { data, error } = await db.from("settings").select("catalogId:data->whatsappConfig->>catalogId,description:data->channelBaseDescriptions->>whatsapp").eq("id", "app").maybeSingle();
  if (error || !data) throw new Error("N\xE3o foi poss\xEDvel ler a configura\xE7\xE3o do Cat\xE1logo Meta.");
  const whatsappId = typeof data.catalogId === "string" ? data.catalogId.trim() : "";
  if (![META_WHATSAPP_CATALOG_ID, META_ADS_CREATIVE_CATALOG_ID].includes(whatsappId)) {
    throw new Error("O Cat\xE1logo do WhatsApp precisa estar entre os destinos gerenciados pelo ERP.");
  }
  const catalogs = [{ id: whatsappId, target: "whatsapp" }];
  if (whatsappId !== META_ADS_CREATIVE_CATALOG_ID) {
    catalogs.push({ id: META_ADS_CREATIVE_CATALOG_ID, target: "ads" });
  }
  return { catalogs, description: data.description };
}
async function verifyDeletions(graph, catalog, retailerIds) {
  let remaining = retailerIds;
  for (const delay of CATALOG_READ_BACK_DELAYS) {
    if (!remaining.length) break;
    if (delay) await graph.sleep(delay);
    const products = await graph.readRetailers(catalog.id, remaining, "id,retailer_id");
    remaining = products.map(({ retailer_id }) => retailer_id);
  }
  return new Set(remaining);
}
async function readScope(graph, catalog, verified, retailerIds, productId) {
  const label = productId ? ownershipLabel(productId) : null;
  const [explicitRetailers, tagged] = await Promise.all([
    graph.readRetailers(catalog.id, [.../* @__PURE__ */ new Set([...retailerIds, ...verified.keys()])]),
    label ? graph.readProducts(catalog.id, { custom_label_4: { eq: label } }) : []
  ]);
  return [...explicitRetailers, ...tagged.filter((item) => item.custom_label_4 === label)];
}
async function getLastMetaCatalogRun() {
  const { data, error } = await serviceDb().from("meta_catalog_sync_state").select("last_run").eq("singleton", true).maybeSingle();
  if (error) throw new Error("N\xE3o foi poss\xEDvel consultar a \xFAltima sincroniza\xE7\xE3o do cat\xE1logo.");
  return data?.last_run ?? null;
}
async function runMetaCatalogReconciliation(scope) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const full = scope.trigger === "manual" || scope.trigger === "hourly";
  const service = serviceDb();
  const leaseToken = (0, import_node_crypto5.randomUUID)();
  let claimed = false;
  for (const delay of full ? [0] : [0, 300, 700, 1200]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const { data, error } = await service.rpc("claim_meta_catalog_sync", { p_token: leaseToken });
    if (error) throw new Error("N\xE3o foi poss\xEDvel obter a trava de sincroniza\xE7\xE3o do cat\xE1logo.");
    claimed = data === true;
    if (claimed) break;
  }
  if (claimed !== true) throw new MetaCatalogSyncBusy("O Cat\xE1logo Meta j\xE1 est\xE1 em sincroniza\xE7\xE3o. Altera\xE7\xF5es pendentes ser\xE3o conferidas na pr\xF3xima execu\xE7\xE3o.");
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  const signal = AbortSignal.timeout(full ? 26e4 : 45e3);
  const db = serviceDb(signal);
  const graph = createCatalogGraph(accessToken, signal);
  const counters = { created: 0, updated: 0, deleted: 0, unchanged: 0, errors: 0 };
  const issues = [];
  let retainLease = false;
  function recordIssue(reason, catalog, retailerId) {
    counters.errors++;
    if (issues.length < 100) issues.push({ catalog, retailerId, reason });
  }
  async function confirmWrites(catalog, pending, failures, unconfirmed) {
    for (const delay of CATALOG_READ_BACK_DELAYS) {
      if (!pending.length) break;
      try {
        if (delay) await graph.sleep(delay);
        const products = await graph.readRetailers(
          catalog.id,
          pending.map(({ retailer_id }) => retailer_id),
          unconfirmed ? void 0 : PUBLICATION_FIELDS
        );
        const matches = /* @__PURE__ */ new Map();
        for (const item of products) {
          matches.set(item.retailer_id, matches.has(item.retailer_id) ? null : item);
        }
        pending = pending.filter(({ retailer_id, data }) => {
          const observed = matches.get(retailer_id);
          const issue = publicationIssue(data, observed, unconfirmed);
          if (issue) failures.set(retailer_id, issue);
          else failures.delete(retailer_id);
          return Boolean(issue);
        });
      } catch (error) {
        const reason = `A consulta de confirma\xE7\xE3o do SKU falhou: ${safeReason(error)}`;
        for (const { retailer_id } of pending) failures.set(retailer_id, reason);
        if (signal.aborted) break;
      }
    }
  }
  async function applyChanges(catalog, changes) {
    for (let offset = 0; offset < changes.length; offset += META_CATALOG_BATCH_LIMIT) {
      let batch = changes.slice(offset, offset + META_CATALOG_BATCH_LIMIT);
      let retailerIds = batch.filter(({ method }) => method === "DELETE").map(({ retailer_id }) => retailer_id);
      if (retailerIds.length) {
        try {
          await recordDeletionAttempts(db, {
            runId: leaseToken,
            catalogId: catalog.id,
            retailerIds,
            trigger: scope.trigger
          });
        } catch (error) {
          for (const id of retailerIds) recordIssue(safeReason(error), catalog.target, id);
          batch = batch.filter(({ method }) => method !== "DELETE");
          retailerIds = [];
        }
      }
      if (!batch.length) continue;
      let failures;
      let unconfirmed = false;
      let rejected;
      try {
        signal.throwIfAborted();
        failures = await graph.submit(catalog.id, batch);
      } catch (error) {
        if (error instanceof GraphBatchUnconfirmed) {
          unconfirmed = true;
          rejected = error.rejected;
        }
        failures = new Map(batch.map(({ retailer_id }) => [retailer_id, rejected?.get(retailer_id) ?? safeReason(error)]));
      }
      const writes = batch.filter(({ method, retailer_id }) => method !== "DELETE" && !(unconfirmed ? rejected?.has(retailer_id) : failures.has(retailer_id)));
      await confirmWrites(catalog, writes, failures, unconfirmed);
      if (retailerIds.length) {
        let confirmed = [];
        try {
          const remaining = await verifyDeletions(graph, catalog, retailerIds);
          confirmed = retailerIds.filter((id) => !remaining.has(id));
          for (const id of confirmed) failures.delete(id);
          for (const id of remaining) {
            if (!failures.has(id)) failures.set(id, "A exclus\xE3o ainda n\xE3o foi confirmada na Meta para este SKU.");
          }
        } catch (error) {
          for (const id of retailerIds) {
            const batchFailure = failures.get(id);
            failures.set(id, batchFailure ? `${batchFailure} A consulta de confirma\xE7\xE3o tamb\xE9m falhou: ${safeReason(error)}` : `Exclus\xE3o n\xE3o confirmada. ${safeReason(error)}`);
          }
        }
        if (confirmed.length) {
          try {
            await confirmDeletionHistory(db, { runId: leaseToken, catalogId: catalog.id, retailerIds: confirmed });
          } catch (error) {
            for (const id of confirmed) recordIssue(safeReason(error), catalog.target, id);
          }
        }
      }
      retainLease ||= unconfirmed && [...failures.keys()].some((retailerId) => !rejected?.has(retailerId));
      for (const change of batch) {
        const failure = failures.get(change.retailer_id);
        if (failure) recordIssue(failure, catalog.target, change.retailer_id);
        else if (change.method === "CREATE") counters.created++;
        else if (change.method === "UPDATE") counters.updated++;
        else counters.deleted++;
      }
    }
  }
  try {
    if (!accessToken) throw new Error("Integra\xE7\xE3o Meta n\xE3o configurada no servidor.");
    const { catalogs, description } = await catalogConfig(db);
    const requested = scope.trigger === "legacy" ? new Map(scope.requests.map((request) => [request.retailer_id, request.method])) : void 0;
    const productId = scope.trigger === "product" ? scope.productId : void 0;
    const appId = process.env.WHATSAPP_APP_ID?.trim() ?? "";
    const [completeDesired, productDesired, destinations] = await Promise.all([
      full ? loadDesiredCatalog(db, description) : null,
      productId ? loadDesiredCatalog(db, description, [productId], productId) : null,
      Promise.all(catalogs.map(async (catalog) => ({
        catalog,
        exclusive: await graph.isExclusiveCatalog(catalog.id, appId)
      })))
    ]);
    let candidates = productDesired?.candidateRetailers ?? null;
    if (productId && candidates === null) candidates = await loadCandidateRetailers(db, productId);
    const retailerIds = requested ? [...requested.keys()] : candidates ?? [];
    const verified = !full || destinations.some(({ exclusive }) => !exclusive) ? await loadVerifiedItems(db, catalogs.map(({ id }) => id), {
      productId,
      retailerIds: requested ? retailerIds : void 0
    }) : [];
    const snapshots = await Promise.all(destinations.map(async ({ catalog, exclusive }) => {
      const trusted = new Map(verified.filter((item) => item.catalog_id === catalog.id).map((item) => [item.retailer_id, item]));
      const remote = full ? await graph.readProducts(catalog.id) : await readScope(graph, catalog, trusted, retailerIds, productId);
      return { catalog, exclusive, trusted, remote };
    }));
    const retailerOwners = full ? void 0 : await loadRetailerOwners(db, [.../* @__PURE__ */ new Set([
      ...retailerIds,
      ...snapshots.flatMap(({ remote }) => remote.map((item) => item.retailer_id))
    ])]);
    const scopedProductIds = new Set(productId ? [productId] : []);
    if (retailerOwners) for (const owners of retailerOwners.values()) {
      for (const id of owners) scopedProductIds.add(id);
    }
    if (requested) for (const { remote, trusted } of snapshots) {
      for (const item of remote) {
        const id = ownerOf(item, trusted);
        if (id) scopedProductIds.add(id);
      }
    }
    const additionalProductIds = productDesired ? [...scopedProductIds].filter((id) => id !== productId) : [...scopedProductIds];
    const desired = completeDesired ?? productDesired ?? await loadDesiredCatalog(db, description, additionalProductIds);
    if (!completeDesired && productDesired && additionalProductIds.length > 0) {
      const additionalDesired = await loadDesiredCatalog(db, description, additionalProductIds);
      for (const [retailerId, reason] of additionalDesired.blocked) {
        desired.items.delete(retailerId);
        desired.blocked.set(retailerId, reason);
      }
      for (const [retailerId, item] of additionalDesired.items) {
        if (desired.blocked.has(retailerId)) continue;
        if (desired.items.has(retailerId)) {
          desired.items.delete(retailerId);
          desired.blocked.set(retailerId, "Identificador compartilhado por mais de um item do ERP.");
        } else {
          desired.items.set(retailerId, item);
        }
      }
    }
    if (requested) {
      for (const retailerId of desired.items.keys()) {
        const method = requested.get(retailerId);
        if (method === "DELETE") {
          desired.blocked.set(retailerId, "O SKU ainda est\xE1 publicado no ERP e n\xE3o pode ser removido por um lote anterior.");
        }
        if (!method || method === "DELETE") desired.items.delete(retailerId);
      }
      for (const retailerId of desired.blocked.keys()) {
        if (!requested.has(retailerId)) desired.blocked.delete(retailerId);
      }
      for (const [retailerId, method] of requested) {
        if (method !== "DELETE" && !desired.items.has(retailerId) && !desired.blocked.has(retailerId)) {
          desired.blocked.set(retailerId, "O SKU solicitado n\xE3o corresponde a um item publicado no ERP.");
        }
      }
    }
    const plans = snapshots.map(({ catalog, exclusive, trusted, remote }) => {
      const plan = planCatalogChanges(desired, remote, trusted, {
        scope: productId ? /* @__PURE__ */ new Set([productId]) : void 0,
        completeSnapshot: full,
        exclusive,
        retailerOwners,
        explicitRetailers: full ? void 0 : new Set(retailerIds)
      });
      const deleteCount = plan.changes.filter(({ method }) => method === "DELETE").length;
      const exceedsShare = full && deleteCount >= MIN_DELETIONS_FOR_RATIO_GUARD && deleteCount > remote.length * MAX_CATALOG_DELETION_SHARE;
      if (deleteCount > MAX_CATALOG_DELETIONS || exceedsShare) {
        recordIssue(`Exclus\xE3o em massa bloqueada. A execu\xE7\xE3o planejou remover ${deleteCount} de ${remote.length} itens consultados.`, catalog.target);
        plan.changes = plan.changes.filter(({ method }) => method !== "DELETE");
      }
      const pendingWrites = new Set(plan.changes.map((change) => change.retailer_id));
      for (const item of remote) {
        if (pendingWrites.has(item.retailer_id) || !desired.items.has(item.retailer_id)) continue;
        const issue = firstMetaItemError(item) ? `A Meta reportou erro no SKU: ${firstMetaItemError(item)}` : hasMetaImageCdnFailure(item) ? "A Meta n\xE3o conseguiu processar uma das imagens do SKU para o WhatsApp (foto acima do limite ou recusada)." : null;
        if (issue) recordIssue(issue, catalog.target, item.retailer_id);
      }
      return { catalog, plan };
    });
    await Promise.all(plans.map(async ({ catalog, plan }) => {
      try {
        counters.unchanged += plan.unchanged;
        for (const [retailerId, reason] of plan.errors) recordIssue(reason, catalog.target, retailerId);
        await applyChanges(catalog, plan.changes);
      } catch (error) {
        recordIssue(safeReason(error), catalog.target);
      }
    }));
  } catch (error) {
    recordIssue(safeReason(error));
  }
  const success = counters.errors === 0;
  const result = {
    success,
    ...counters,
    count: counters.created + counters.updated + counters.deleted,
    startedAt,
    finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...success ? {} : { error: `${counters.errors} falha(s) na sincroniza\xE7\xE3o. A pr\xF3xima reconcilia\xE7\xE3o verificar\xE1 as pend\xEAncias. ${issues[0].reason}` }
  };
  const { data: finished, error: finishError } = await service.rpc("finish_meta_catalog_sync", {
    p_token: leaseToken,
    p_full: full,
    p_failed: !success,
    p_run: { ...result, trigger: scope.trigger, issues },
    p_retain_lease: retainLease
  });
  if (!success) console.warn("[MetaCatalog] Reconcilia\xE7\xE3o com pend\xEAncias.", { ...result, trigger: scope.trigger, issues });
  if (finishError || finished !== true) throw new Error("N\xE3o foi poss\xEDvel registrar o resultado da sincroniza\xE7\xE3o.");
  return result;
}
function hasMetaImageCdnFailure(item) {
  const entries = [
    item.image_cdn_urls,
    ...Array.isArray(item.additional_image_cdn_urls) ? item.additional_image_cdn_urls : []
  ];
  return entries.some(
    (entry) => Array.isArray(entry) && entry.some(
      (part) => part && typeof part === "object" && typeof part.value === "string" && part.value.includes("external.whatsapp.net")
    )
  );
}
function firstMetaItemError(item) {
  if (!Array.isArray(item.errors) || item.errors.length === 0) return null;
  const first = item.errors[0];
  if (typeof first === "string" && first.trim()) return first.trim();
  if (first && typeof first === "object") {
    const message = first.message ?? first.error_type;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return "Erro reportado pela Meta para este item.";
}
function publicationIssue(data, item, unconfirmed) {
  if (item === null) return "A Meta retornou mais de um item para o SKU.";
  if (!item) return "O SKU ainda n\xE3o aparece no cat\xE1logo da Meta ap\xF3s o lote.";
  if (item.custom_label_4 !== data.custom_label_4) return "O SKU na Meta ainda n\xE3o tem o v\xEDnculo esperado com o ERP.";
  if (!hasMetaPublishedVisibility(item)) return "O SKU est\xE1 presente na Meta sem visibilidade publicada.";
  if (!matchesMetaAvailability(data, item)) return "O SKU na Meta ainda n\xE3o est\xE1 em estoque com a quantidade esperada.";
  const metaError = firstMetaItemError(item);
  if (metaError) return `A Meta reportou erro no SKU: ${metaError}`;
  if (hasMetaImageCdnFailure(item)) return "A Meta n\xE3o conseguiu processar uma das imagens do SKU para o WhatsApp (foto acima do limite ou recusada).";
  if (unconfirmed && !matchesMetaProduct(data, item)) return "A Meta ainda n\xE3o refletiu todos os dados do SKU ap\xF3s o lote sem confirma\xE7\xE3o.";
  return null;
}
function safeReason(error) {
  if (!(error instanceof Error)) return "Falha ao consultar a Meta ou o cat\xE1logo do ERP.";
  if (["TimeoutError", "AbortError"].includes(error.name)) return "Tempo limite excedido.";
  return error.message;
}

// erp/api/_lib/metaCatalogReconciliation/handler.ts
var CONFIRMED_LEGACY_HANDLE = "morantehub-reconciled";
async function handleMetaCatalogCron(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || process.env.VERCEL_ENV !== "production") return res.status(503).end();
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(String(req.headers.authorization || ""));
  if (expected.length !== received.length || !(0, import_node_crypto6.timingSafeEqual)(expected, received)) {
    return res.status(401).end();
  }
  try {
    const result = await runMetaCatalogReconciliation({ trigger: "hourly" });
    return res.status(result.success ? 200 : 502).json(result);
  } catch (error) {
    if (error instanceof MetaCatalogSyncBusy) return res.status(200).json({ skipped: true });
    console.error("[MetaCatalog] A reconcilia\xE7\xE3o hor\xE1ria n\xE3o p\xF4de ser iniciada ou registrada.");
    return res.status(503).json({ error: "Reconcilia\xE7\xE3o do Cat\xE1logo Meta indispon\xEDvel." });
  }
}
async function handleCatalogOperation(body, context, res) {
  const canConfigure = hasErpPermission(context, "productConfig");
  if (body.operation === "reconcile_catalog_status") {
    if (!canConfigure && !hasErpPermission(context, "viewChannelCatalog")) return res.status(403).end();
    const lastRun = await getLastMetaCatalogRun();
    if (!lastRun) return res.status(200).json({ lastRun: null });
    const { startedAt, finishedAt, count, created, updated, deleted, unchanged, errors, success } = lastRun;
    return res.status(200).json({ lastRun: { startedAt, finishedAt, count, created, updated, deleted, unchanged, errors, success } });
  }
  if (!canConfigure) return res.status(403).json({ error: "Sem permiss\xE3o para esta opera\xE7\xE3o Meta." });
  try {
    if (body.operation === "sync_catalog_batch") {
      let requests;
      try {
        planMetaGraphRequest({ operation: "sync_catalog_batch", catalogTarget: "ads", payload: body.payload }, {});
        const input = body.payload.requests;
        requests = input.map(({ retailer_id, method }) => ({ retailer_id, method }));
      } catch {
        return res.status(400).json({ error: "Lote do cat\xE1logo inv\xE1lido." });
      }
      const result2 = await runMetaCatalogReconciliation({ trigger: "legacy", requests });
      if (!result2.success) {
        return res.status(502).json({ error: { message: result2.error }, partial_success: result2.count > 0 });
      }
      return res.status(200).json({ handles: [CONFIRMED_LEGACY_HANDLE] });
    }
    const productId = body.productId;
    if (productId !== void 0 && (typeof productId !== "string" || !UUID.test(productId))) {
      return res.status(400).json({ error: "Identificador do produto inv\xE1lido." });
    }
    if (!productId && !context.roles.includes("administrator")) {
      return res.status(403).json({ error: "Apenas administradores podem reconciliar todo o Cat\xE1logo Meta." });
    }
    const result = await runMetaCatalogReconciliation(productId ? { trigger: "product", productId: productId.toLowerCase() } : { trigger: "manual" });
    return res.status(200).json(result);
  } catch (error) {
    const busy = error instanceof MetaCatalogSyncBusy;
    return res.status(busy ? 409 : 503).json({
      error: busy ? error.message : "Reconcilia\xE7\xE3o do Cat\xE1logo Meta indispon\xEDvel."
    });
  }
}

// erp/api/_lib/secureIntegrations/handlers/metaGraphHandler.ts
function getMetaGraphSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const config = value;
  return {
    phoneNumberId: config.phoneNumberId,
    wabaId: config.wabaId,
    catalogId: config.catalogId
  };
}
async function fetchMetaCatalogRequest(url, init, signal) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal });
      if (response.status < 500 || attempt === 1) return response;
      try {
        await response.body?.cancel();
      } catch {
      }
      lastError = new Error(`Meta Graph retornou HTTP ${response.status}.`);
    } catch (error) {
      if (signal.aborted || attempt === 1) throw error;
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw lastError instanceof Error ? lastError : new Error("Falha tempor\xE1ria na solicita\xE7\xE3o Meta Graph.");
}
async function handleMetaGraph(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "M\xE9todo n\xE3o permitido." });
  const metaToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (bodySize(req.body) > MAX_META_REQUEST_BYTES) {
    return res.status(413).json({ error: "Solicita\xE7\xE3o excede o tamanho permitido." });
  }
  const catalogOperation = ["reconcile_catalog", "reconcile_catalog_status", "sync_catalog_batch"].includes(req.body?.operation);
  if (!catalogOperation && !metaToken) return res.status(503).json({ error: "Integra\xE7\xE3o Meta n\xE3o configurada no servidor." });
  const context = await authenticateErpRequest(req, res, {
    includeWhatsAppConfig: !catalogOperation && req.body?.operation !== "verify_app_credentials" && req.body?.operation !== "ensure_smb_message_echoes_subscription"
  });
  if (!context) return;
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "Solicita\xE7\xE3o inv\xE1lida." });
  }
  if (catalogOperation) return handleCatalogOperation(body, context, res);
  if (!metaToken) return res.status(503).json({ error: "Integra\xE7\xE3o Meta n\xE3o configurada no servidor." });
  if (body.operation === "check_catalog_batch" && body.handle === CONFIRMED_LEGACY_HANDLE) {
    if (!hasErpPermission(context, "productConfig")) return res.status(403).end();
    return res.status(200).json({ data: [{ handle: body.handle, status: "finished", errors_total_count: 0, errors: [] }] });
  }
  if (body.operation === "verify_app_credentials") {
    if (!hasErpPermission(context, "manageSettings")) {
      return res.status(403).json({ error: "Sem permiss\xE3o para verificar a configura\xE7\xE3o Meta." });
    }
    const appId = process.env.WHATSAPP_APP_ID?.trim() || "";
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";
    if (!appId || !appSecret) {
      return res.status(503).json({ error: "Verifica\xE7\xE3o de credenciais Meta indispon\xEDvel no servidor." });
    }
    const controller2 = new AbortController();
    const timeout2 = setTimeout(() => controller2.abort(), 2e4);
    try {
      const result = await verifyMetaAppCredentials({
        appId,
        appSecret,
        accessToken: metaToken,
        graphVersion: GRAPH_VERSION,
        signal: controller2.signal
      });
      return res.status(200).json(result);
    } catch {
      return res.status(controller2.signal.aborted ? 504 : 502).json({
        error: controller2.signal.aborted ? "A verifica\xE7\xE3o Meta demorou demais." : "N\xE3o foi poss\xEDvel verificar a configura\xE7\xE3o Meta."
      });
    } finally {
      clearTimeout(timeout2);
    }
  }
  if (body.operation === "verify_waba_subscription") {
    if (!hasErpPermission(context, "manageSettings")) {
      return res.status(403).json({ error: "Sem permiss\xE3o para verificar a inscri\xE7\xE3o do webhook." });
    }
    const appId = process.env.WHATSAPP_APP_ID?.trim() || "";
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";
    if (!appId || !appSecret) {
      return res.status(503).json({ error: "Verifica\xE7\xE3o da inscri\xE7\xE3o do webhook indispon\xEDvel no servidor." });
    }
    const configuredWabaId = getMetaGraphSettings(context.whatsappConfig).wabaId;
    if (typeof configuredWabaId !== "string" || !configuredWabaId.trim()) {
      return res.status(503).json({ error: "WABA n\xE3o configurado no sistema." });
    }
    const controller2 = new AbortController();
    const timeout2 = setTimeout(() => controller2.abort(), 2e4);
    try {
      const result = await verifyWhatsAppWebhookSubscription({
        appId,
        appSecret,
        accessToken: metaToken,
        wabaId: configuredWabaId,
        graphVersion: GRAPH_VERSION,
        signal: controller2.signal
      });
      return res.status(200).json(result);
    } catch {
      return res.status(controller2.signal.aborted ? 504 : 502).json({
        error: controller2.signal.aborted ? "A verifica\xE7\xE3o do webhook demorou demais." : "N\xE3o foi poss\xEDvel verificar a inscri\xE7\xE3o do webhook."
      });
    } finally {
      clearTimeout(timeout2);
    }
  }
  if (body.operation === "ensure_smb_message_echoes_subscription") {
    if (!hasErpPermission(context, "manageSettings")) {
      return res.status(403).json({ error: "Sem permiss\xE3o para alterar a inscri\xE7\xE3o do webhook." });
    }
    const appId = process.env.WHATSAPP_APP_ID?.trim() || "";
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "";
    if (!appId || !appSecret || !verifyToken) {
      return res.status(503).json({ error: "Atualiza\xE7\xE3o da inscri\xE7\xE3o do webhook indispon\xEDvel no servidor." });
    }
    const controller2 = new AbortController();
    const timeout2 = setTimeout(() => controller2.abort(), 3e4);
    try {
      const result = await ensureWhatsAppEchoWebhookSubscription({
        appId,
        appSecret,
        verifyToken,
        graphVersion: GRAPH_VERSION,
        signal: controller2.signal
      });
      if (result.valid) return res.status(200).json(result);
      const status = result.reason === "messages_not_subscribed" || result.reason === "subscription_inactive" || result.reason === "callback_not_allowed" || result.reason === "subscription_not_found" ? 409 : result.reason === "invalid_input" || result.reason === "verify_token_missing" ? 503 : 502;
      return res.status(status).json(result);
    } catch {
      return res.status(controller2.signal.aborted ? 504 : 502).json({
        error: controller2.signal.aborted ? "A atualiza\xE7\xE3o do webhook demorou demais." : "N\xE3o foi poss\xEDvel atualizar a inscri\xE7\xE3o do webhook."
      });
    } finally {
      clearTimeout(timeout2);
    }
  }
  let planEntries;
  try {
    const metaSettings = getMetaGraphSettings(context.whatsappConfig);
    if (body.operation === "check_catalog_batch") {
      const batch = parseMetaCatalogBatchHandle(body.handle);
      planEntries = batch.catalogTargets.map((target, index) => ({
        target,
        plan: planMetaGraphRequest({
          ...body,
          handle: batch.handles[index],
          catalogTarget: target
        }, metaSettings)
      }));
    } else {
      planEntries = [{
        target: "whatsapp",
        plan: planMetaGraphRequest(body, metaSettings)
      }];
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Solicita\xE7\xE3o inv\xE1lida.";
    return res.status(message.includes("pol\xEDtica da empresa") ? 403 : 400).json({ error: message });
  }
  planEntries = planEntries.filter(
    (entry, index, all) => all.findIndex((candidate) => candidate.plan.path === entry.plan.path) === index
  );
  const plan = planEntries[0].plan;
  if (!hasErpPermission(context, plan.permission)) {
    return res.status(403).json({ error: "Sem permiss\xE3o para esta opera\xE7\xE3o Meta." });
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2e4);
  try {
    const retryCatalogRequest = body.operation === "check_catalog_batch";
    const outcomes = await Promise.allSettled(planEntries.map(async ({ plan: requestPlan, target }) => {
      const url = `https://graph.facebook.com/${GRAPH_VERSION}/${requestPlan.path}`;
      const requestInit = {
        method: requestPlan.method,
        headers: {
          Authorization: `Bearer ${metaToken}`,
          ...requestPlan.body ? { "Content-Type": "application/json; charset=utf-8" } : {}
        },
        ...requestPlan.body ? { body: JSON.stringify(requestPlan.body) } : {}
      };
      const response = retryCatalogRequest ? await fetchMetaCatalogRequest(url, requestInit, controller.signal) : await fetch(url, { ...requestInit, signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      return { target, response, data };
    }));
    const isCatalogStatusCheck = body.operation === "check_catalog_batch";
    const includePartialResult = isCatalogStatusCheck && planEntries.length > 1;
    const rejectedIndex = outcomes.findIndex((outcome) => outcome.status === "rejected");
    if (rejectedIndex >= 0) {
      const partialSuccess = outcomes.some(
        (outcome) => outcome.status === "fulfilled" && outcome.value.response.ok && !outcome.value.data?.error
      );
      return res.status(controller.signal.aborted ? 504 : 502).json({
        error: {
          message: controller.signal.aborted ? "A solicita\xE7\xE3o \xE0 Meta demorou demais." : "N\xE3o foi poss\xEDvel concluir a opera\xE7\xE3o em um dos cat\xE1logos Meta."
        },
        ...includePartialResult ? { partial_success: partialSuccess, failed_catalog: planEntries[rejectedIndex].target } : {}
      });
    }
    const graphResults = outcomes.flatMap(
      (outcome) => outcome.status === "fulfilled" ? [outcome.value] : []
    );
    const failedIndex = graphResults.findIndex((result) => !result.response.ok || result.data?.error);
    if (failedIndex >= 0) {
      const failed = graphResults[failedIndex];
      const errorPayload = failed.data && typeof failed.data === "object" && !Array.isArray(failed.data) ? failed.data : { error: { message: "A Meta recusou a solicita\xE7\xE3o." } };
      return res.status(failed.response.status).json({
        ...errorPayload,
        ...includePartialResult ? {
          partial_success: graphResults.some(
            (result) => result.response.ok && !result.data?.error
          ),
          failed_catalog: failed.target
        } : {}
      });
    }
    if (isCatalogStatusCheck) {
      const requestedHandle = String(body.handle || "").trim();
      const statusRows = graphResults.flatMap((result) => {
        const responseData = result.data?.data;
        const rows = Array.isArray(responseData) ? responseData : responseData && typeof responseData === "object" ? [responseData] : [result.data];
        return rows.filter((row) => row && typeof row === "object" && !Array.isArray(row));
      });
      const statusValues = statusRows.map((row) => String(row.status || "").toLowerCase());
      const errors = statusRows.flatMap((row) => {
        const rowErrors = row.errors;
        return Array.isArray(rowErrors) ? rowErrors : [];
      });
      const errorsTotal = statusRows.reduce((total, row) => {
        const value = Number(row.errors_total_count ?? 0);
        return total + (Number.isFinite(value) ? value : 0);
      }, 0);
      const failedStatus = statusValues.find(
        (status2) => ["failed", "error", "cancelled", "canceled", "expired"].includes(status2)
      );
      const pendingStatus = statusValues.find((status2) => status2 && status2 !== "finished");
      const allFinished = statusValues.length === planEntries.length && statusValues.every((value) => value === "finished");
      const status = failedStatus || (allFinished ? "finished" : pendingStatus || "in_progress");
      return res.status(200).json({
        data: [{
          handle: requestedHandle,
          status,
          errors_total_count: errorsTotal,
          errors
        }]
      });
    }
    return res.status(graphResults[0].response.status).json(graphResults[0].data);
  } catch {
    return res.status(controller.signal.aborted ? 504 : 502).json({
      error: controller.signal.aborted ? "A solicita\xE7\xE3o \xE0 Meta demorou demais." : "N\xE3o foi poss\xEDvel consultar a Meta."
    });
  } finally {
    clearTimeout(timeout);
  }
}

// erp/api/_lib/secureIntegrations/aiQuotaBridge.ts
var import_supabase_js3 = __toESM(require_dist(), 1);
var quotaServiceDb = null;
function getQuotaServiceDb() {
  if (quotaServiceDb) return quotaServiceDb;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SERVICE_ROLE_KEY || "";
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Credenciais internas de banco indispon\xEDveis.");
  quotaServiceDb = (0, import_supabase_js3.createClient)(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return quotaServiceDb;
}
async function checkAiQuotaOrReject(_userDb, provider, service, estimatedTokens, moduleSource, res) {
  try {
    const quotaFunction = moduleSource === "whatsapp_ai_simulator" ? "customer_support_reserve_ai_quota" : "check_and_reserve_ai_quota";
    const { data: quotaCheck, error } = await getQuotaServiceDb().rpc(quotaFunction, {
      p_provider: provider,
      p_service: service,
      p_estimated_tokens: estimatedTokens,
      p_module_source: moduleSource
    });
    if (error || !quotaCheck || typeof quotaCheck.allowed !== "boolean") {
      throw new Error(error?.message || "Resposta inv\xE1lida da reserva de cota.");
    }
    if (quotaCheck && !quotaCheck.allowed) {
      res.status(429).json({
        error: quotaCheck.reason || "Limite de cota de IA excedido para este per\xEDodo.",
        quotaBlocked: true,
        quota: quotaCheck
      });
      return { allowed: false, quotaCheck };
    }
    if (!quotaCheck.reservation_id) {
      throw new Error("A reserva de cota n\xE3o foi confirmada.");
    }
    return {
      allowed: true,
      reservationId: quotaCheck.reservation_id || void 0,
      quotaCheck
    };
  } catch (quotaErr) {
    console.error("[secure-integrations] N\xE3o foi poss\xEDvel reservar a cota de IA:", quotaErr);
    res.status(503).json({ error: "N\xE3o foi poss\xEDvel validar a cota de IA. Tente novamente." });
    return { allowed: false };
  }
}
async function releaseAiReservationSafe(_userDb, reservationId) {
  if (!reservationId) return;
  try {
    const { error } = await getQuotaServiceDb().rpc("release_ai_reservation", { p_reservation_id: reservationId });
    if (error) console.error("[secure-integrations] N\xE3o foi poss\xEDvel liberar a reserva de IA:", error.message);
  } catch (error) {
    console.error("[secure-integrations] N\xE3o foi poss\xEDvel liberar a reserva de IA:", error);
  }
}
async function recordAiUsageTokensSafe(_userDb, params) {
  try {
    const { error } = await getQuotaServiceDb().rpc("record_ai_token_usage", {
      p_provider: params.provider,
      p_service: params.service,
      p_operation: params.operation,
      p_prompt_tokens: params.promptTokens,
      p_completion_tokens: params.completionTokens,
      p_total_tokens: params.totalTokens,
      p_module_source: params.moduleSource,
      p_environment: process.env.VERCEL_ENV || "production",
      p_response_time_ms: params.responseTimeMs,
      p_status: params.ok ? "SUCCESS" : "ERROR",
      p_reservation_id: params.reservationId || null,
      p_cached_tokens: params.cachedTokens || 0
    });
    if (error) {
      console.error("[secure-integrations] N\xE3o foi poss\xEDvel registrar o consumo de IA:", error.message);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[secure-integrations] N\xE3o foi poss\xEDvel registrar o consumo de IA:", error);
    return false;
  }
}

// shared-utils/ai-agent/openAiAgentAdapter.ts
var schemaTypes = {
  OBJECT: "object",
  STRING: "string",
  NUMBER: "number",
  INTEGER: "integer",
  BOOLEAN: "boolean",
  ARRAY: "array"
};
function toJsonSchema(schema) {
  const type = schemaTypes[String(schema.type || "").toUpperCase()] || "object";
  return {
    type,
    ...schema.description ? { description: schema.description } : {},
    ...schema.enum ? { enum: schema.enum } : {},
    ...schema.properties ? { properties: Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toJsonSchema(value)])) } : {},
    ...schema.required ? { required: schema.required } : {},
    ...schema.items ? { items: toJsonSchema(schema.items) } : {}
  };
}
function toOpenAiTools(tools = []) {
  return tools.flatMap(
    (tool) => (tool?.functionDeclarations || []).map((declaration) => ({
      type: "function",
      name: declaration.name,
      description: declaration.description,
      parameters: toJsonSchema(declaration.parameters || { type: "OBJECT" })
    }))
  );
}
function buildOpenAiAgentRequest(payload) {
  const input = [];
  const pendingCallIds = /* @__PURE__ */ new Map();
  let callIndex = 0;
  for (const content of payload?.contents || []) {
    const role = content?.role === "model" || content?.role === "assistant" ? "assistant" : "user";
    const textParts = [];
    const functionItems = [];
    for (const part of content?.parts || []) {
      if (typeof part?.text === "string" && part.text) textParts.push(part.text);
      if (part?.functionCall?.name) {
        const name = part.functionCall.name;
        const callId = `history_call_${++callIndex}`;
        const queue = pendingCallIds.get(name) || [];
        queue.push(callId);
        pendingCallIds.set(name, queue);
        functionItems.push({
          type: "function_call",
          call_id: callId,
          name,
          arguments: JSON.stringify(part.functionCall.args || {})
        });
      }
      if (part?.functionResponse?.name) {
        const name = part.functionResponse.name;
        const callId = pendingCallIds.get(name)?.shift();
        if (callId) {
          functionItems.push({
            type: "function_call_output",
            call_id: callId,
            output: JSON.stringify(part.functionResponse.response || {})
          });
        }
      }
    }
    if (textParts.length) {
      input.push({
        role,
        content: role === "assistant" ? textParts.join("\n") : [{ type: "input_text", text: textParts.join("\n") }]
      });
    }
    input.push(...functionItems);
  }
  const tools = toOpenAiTools(payload?.tools);
  const callMode = payload?.toolConfig?.functionCallingConfig?.mode;
  const allowedNames = payload?.toolConfig?.functionCallingConfig?.allowedFunctionNames;
  let toolChoice = callMode === "ANY" ? "required" : callMode === "NONE" ? "none" : "auto";
  if (Array.isArray(allowedNames) && allowedNames.length && callMode !== "NONE") {
    toolChoice = {
      type: "allowed_tools",
      mode: callMode === "ANY" ? "required" : "auto",
      tools: allowedNames.map((name) => ({ type: "function", name }))
    };
  }
  const instructions = (payload?.systemInstruction?.parts || []).map((part) => typeof part?.text === "string" ? part.text : "").filter(Boolean).join("\n");
  return {
    model: "gpt-6-luna",
    input,
    ...instructions ? { instructions } : {},
    ...tools.length ? { tools, tool_choice: toolChoice } : {},
    reasoning: { effort: "low" },
    max_output_tokens: 2048
  };
}
function parseOpenAiAgentResponse(response) {
  const parts = [];
  for (const item of response?.output || []) {
    if (item?.type === "message") {
      for (const content of item?.content || []) {
        if (content?.type === "output_text" && typeof content.text === "string") {
          parts.push({ text: content.text });
        }
      }
    } else if (item?.type === "function_call" && typeof item.name === "string") {
      let args = {};
      try {
        const parsed = JSON.parse(item.arguments || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) args = parsed;
      } catch {
        args = {};
      }
      parts.push({ functionCall: { name: item.name, args } });
    }
  }
  return {
    candidates: [
      {
        content: { role: "model", parts },
        finishReason: parts.some((part) => "functionCall" in part) ? "TOOL_CALLS" : "STOP"
      }
    ],
    usageMetadata: {
      promptTokenCount: Number(response?.usage?.input_tokens || 0),
      candidatesTokenCount: Number(response?.usage?.output_tokens || 0),
      totalTokenCount: Number(response?.usage?.total_tokens || 0)
    }
  };
}

// erp/api/_lib/secureIntegrations/handlers/openAiHandler.ts
var EMBEDDING_CACHE_TTL_MS = 24 * 60 * 60 * 1e3;
var EMBEDDING_CACHE_MAX_ENTRIES = 500;
var MAX_EMBEDDING_BATCH_SIZE = 128;
var ALLOWED_RESPONSES_KEYS = /* @__PURE__ */ new Set([
  "model",
  "input",
  "instructions",
  "tools",
  "tool_choice",
  "text",
  "reasoning",
  "max_output_tokens",
  "temperature",
  "prompt_cache_key"
]);
var embeddingServerCache = /* @__PURE__ */ new Map();
function normalizeEmbeddingKey(model, text) {
  return `${model}::${text.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR")}`;
}
function getCachedEmbedding(key, now) {
  const entry = embeddingServerCache.get(key);
  if (!entry) return null;
  if (now - entry.timestamp >= EMBEDDING_CACHE_TTL_MS) {
    embeddingServerCache.delete(key);
    return null;
  }
  return entry.embedding;
}
function setCachedEmbedding(key, embedding, now) {
  if (!embeddingServerCache.has(key) && embeddingServerCache.size >= EMBEDDING_CACHE_MAX_ENTRIES) {
    const oldestKey = embeddingServerCache.keys().next().value;
    if (oldestKey) embeddingServerCache.delete(oldestKey);
  }
  embeddingServerCache.set(key, { embedding, timestamp: now });
}
function planEmbeddingBatch(model, input) {
  const isSingleInput = typeof input === "string";
  const rawInputs = isSingleInput ? [input] : input;
  if (rawInputs.length === 0 || rawInputs.length > MAX_EMBEDDING_BATCH_SIZE) return null;
  if (rawInputs.some((item) => typeof item !== "string" || !item.trim())) return null;
  const now = Date.now();
  const resolved = new Array(rawInputs.length).fill(null);
  const missingUniqueKeys = [];
  const missingUniqueTexts = [];
  const keyToOriginalIndices = /* @__PURE__ */ new Map();
  rawInputs.forEach((rawText, index) => {
    const key = normalizeEmbeddingKey(model, rawText);
    const cached = getCachedEmbedding(key, now);
    if (cached) {
      resolved[index] = cached;
      return;
    }
    const existingIndices = keyToOriginalIndices.get(key);
    if (existingIndices) {
      existingIndices.push(index);
    } else {
      keyToOriginalIndices.set(key, [index]);
      missingUniqueKeys.push(key);
      missingUniqueTexts.push(rawText.trim());
    }
  });
  return {
    isSingleInput,
    rawInputs,
    resolved,
    missingUniqueKeys,
    missingUniqueTexts,
    keyToOriginalIndices
  };
}
async function handleOpenAi(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "M\xE9todo n\xE3o permitido." });
  const openAiApiKey = process.env.OPENAI_API_KEY?.trim();
  if (!openAiApiKey) return res.status(503).json({ error: "OpenAI indispon\xEDvel no servidor." });
  if (bodySize(req.body) > MAX_OPENAI_REQUEST_BYTES) {
    return res.status(413).json({ error: "Solicita\xE7\xE3o excede o tamanho permitido." });
  }
  const context = await authenticateErpRequest(req, res);
  if (!context) return;
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "Solicita\xE7\xE3o inv\xE1lida." });
  }
  const action = typeof body.action === "string" ? body.action : "chat_completions";
  let requestBody = body.request && typeof body.request === "object" && !Array.isArray(body.request) ? body.request : body;
  const isAgentCompat = action === "agent_compat";
  if (isAgentCompat) {
    if (!body.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) {
      return res.status(400).json({ error: "Conte\xFAdo do assistente inv\xE1lido." });
    }
    requestBody = buildOpenAiAgentRequest(body.payload);
  }
  const model = typeof requestBody.model === "string" ? requestBody.model.trim() : "gpt-6-luna";
  const isEmbeddings = action === "embeddings";
  const isResponses = action === "responses" || isAgentCompat;
  const isChatCompletions = action === "chat_completions";
  if (!isEmbeddings && !isResponses && !isChatCompletions) {
    return res.status(400).json({ error: "Opera\xE7\xE3o OpenAI n\xE3o permitida." });
  }
  if (isEmbeddings ? !OPENAI_EMBEDDING_MODEL_PATTERN.test(model) : !OPENAI_MODEL_PATTERN.test(model)) {
    return res.status(400).json({ error: "Modelo OpenAI n\xE3o permitido." });
  }
  if (isEmbeddings && !(typeof requestBody.input === "string" || Array.isArray(requestBody.input))) {
    return res.status(400).json({ error: "Entrada de embedding inv\xE1lida." });
  }
  if (isResponses && (requestBody.input === void 0 || requestBody.input === null)) {
    return res.status(400).json({ error: "Entrada de resposta inv\xE1lida." });
  }
  if (isChatCompletions && !Array.isArray(requestBody.messages)) {
    return res.status(400).json({ error: "Mensagens inv\xE1lidas para a OpenAI." });
  }
  if (isResponses && Object.keys(requestBody).some((key) => !ALLOWED_RESPONSES_KEYS.has(key))) {
    return res.status(400).json({ error: "Campo n\xE3o permitido na solicita\xE7\xE3o OpenAI." });
  }
  if (isResponses && requestBody.prompt_cache_key !== void 0 && (typeof requestBody.prompt_cache_key !== "string" || !/^[a-z0-9_.:-]{1,128}$/i.test(requestBody.prompt_cache_key))) {
    return res.status(400).json({ error: "Chave de cache de prompt inv\xE1lida." });
  }
  let embeddingPlan = null;
  if (isEmbeddings) {
    embeddingPlan = planEmbeddingBatch(model, requestBody.input);
    if (!embeddingPlan) {
      return res.status(400).json({ error: "Entrada de embedding inv\xE1lida." });
    }
    if (embeddingPlan.missingUniqueTexts.length === 0) {
      return res.status(200).json({
        object: "list",
        data: embeddingPlan.resolved.map((embedding, index) => ({
          object: "embedding",
          index,
          embedding
        })),
        model,
        usage: { prompt_tokens: 0, total_tokens: 0 },
        cached: true
      });
    }
    requestBody = {
      model,
      input: embeddingPlan.isSingleInput && embeddingPlan.missingUniqueTexts.length === 1 ? embeddingPlan.missingUniqueTexts[0] : embeddingPlan.missingUniqueTexts
    };
  }
  const moduleSource = typeof body.moduleSource === "string" && /^[a-z0-9_.:-]{1,80}$/i.test(body.moduleSource) ? body.moduleSource : "openai_proxy";
  const isSupportSimulator = moduleSource === "whatsapp_ai_simulator" && isResponses;
  if (isSupportSimulator) {
    const requestedOutput = Number(requestBody.max_output_tokens);
    requestBody = { ...requestBody, max_output_tokens: Number.isInteger(requestedOutput) && requestedOutput > 0 ? Math.min(requestedOutput, 2048) : 2048 };
  }
  const estimatedTokens = isSupportSimulator ? Math.max(
    3072,
    Math.ceil(bodySize(requestBody) / 3) + Number(requestBody.max_output_tokens || 2048)
  ) : isEmbeddings ? Math.max(100, Math.min(2e4, Math.ceil(bodySize(requestBody) / 3))) : 1500;
  const quota = await checkAiQuotaOrReject(
    context.userDb,
    "openai",
    "openai_gpt",
    estimatedTokens,
    moduleSource,
    res
  );
  if (!quota.allowed) return;
  const reservationId = quota.reservationId;
  let committed = false;
  let upstreamResponseReceived = false;
  const startTime = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45e3);
  try {
    const endpoint = isResponses ? "responses" : isEmbeddings ? "embeddings" : "chat/completions";
    const upstreamBody = isResponses || isEmbeddings ? requestBody : { ...requestBody, model };
    const response = await fetch(`https://api.openai.com/v1/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openAiApiKey}`
      },
      body: JSON.stringify(upstreamBody),
      signal: controller.signal
    });
    upstreamResponseReceived = true;
    const data = await response.json().catch(() => ({}));
    const usage = data?.usage;
    if (isSupportSimulator && response.ok && (!Number.isFinite(usage?.input_tokens) || !Number.isFinite(usage?.output_tokens))) {
      return res.status(502).json({ error: "O consumo da chamada n\xE3o foi confirmado." });
    }
    if (isSupportSimulator && !response.ok && response.status >= 500) {
      return res.status(response.status).json(data);
    }
    const promptTokens = Number(usage?.input_tokens ?? usage?.prompt_tokens ?? 0);
    const completionTokens = Number(usage?.output_tokens ?? usage?.completion_tokens ?? 0);
    const totalTokens = Number(usage?.total_tokens || 0) || promptTokens + completionTokens;
    const cachedTokens = Number(usage?.input_tokens_details?.cached_tokens ?? usage?.prompt_tokens_details?.cached_tokens ?? usage?.cached_tokens ?? 0);
    committed = true;
    const usageRecorded = await recordAiUsageTokensSafe(context.userDb, {
      provider: "openai",
      service: "openai_gpt",
      operation: endpoint,
      promptTokens,
      completionTokens,
      totalTokens,
      moduleSource,
      responseTimeMs: Date.now() - startTime,
      ok: response.ok,
      reservationId,
      cachedTokens
    });
    if (!usageRecorded) {
      return res.status(502).json({
        error: "A resposta foi gerada, mas o registro de consumo n\xE3o foi confirmado. Confira o hist\xF3rico antes de repetir."
      });
    }
    if (isEmbeddings && embeddingPlan && response.ok && Array.isArray(data?.data)) {
      const now = Date.now();
      const returnedRows = [...data.data].sort(
        (a, b) => Number(a?.index ?? 0) - Number(b?.index ?? 0)
      );
      returnedRows.forEach((row, idx) => {
        const key = embeddingPlan.missingUniqueKeys[idx];
        if (!key || !Array.isArray(row?.embedding)) return;
        setCachedEmbedding(key, row.embedding, now);
        const targetIndices = embeddingPlan.keyToOriginalIndices.get(key) || [];
        targetIndices.forEach((origIndex) => {
          embeddingPlan.resolved[origIndex] = row.embedding;
        });
      });
      if (embeddingPlan.resolved.every((item) => Array.isArray(item))) {
        return res.status(response.status).json({
          ...data,
          object: "list",
          model: data?.model || model,
          data: embeddingPlan.resolved.map((embedding, index) => ({
            object: "embedding",
            index,
            embedding
          }))
        });
      }
    }
    return res.status(response.status).json(isAgentCompat ? parseOpenAiAgentResponse(data) : data);
  } catch {
    return res.status(controller.signal.aborted ? 504 : 502).json({ error: "N\xE3o foi poss\xEDvel consultar a OpenAI." });
  } finally {
    clearTimeout(timeout);
    if (!isSupportSimulator && !upstreamResponseReceived && !committed && reservationId) {
      await releaseAiReservationSafe(context.userDb, reservationId);
    }
  }
}

// erp/api/_lib/secureIntegrations/handlers/geminiHandler.ts
async function handleGemini(req, res) {
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "M\xE9todo n\xE3o permitido." });
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body) || body.action !== "generateContent") {
    return res.status(410).json({ error: "O endpoint Gemini foi desativado. Atualize o aplicativo." });
  }
  req.body = {
    action: "agent_compat",
    payload: body.payload,
    moduleSource: "legacy_gemini_proxy"
  };
  return handleOpenAi(req, res);
}

// erp/api/_lib/secureIntegrations/handlers/googleRoutesHandler.ts
var SERVER_ROUTE_CACHE_TTL_MS = 6 * 60 * 60 * 1e3;
var MAX_CACHE_ENTRIES = 500;
var ROUTES_SUMMARY_FIELD_MASK = "routes.distanceMeters,routes.duration";
var routeCache = /* @__PURE__ */ new Map();
var inFlightRouteRequests = /* @__PURE__ */ new Map();
function validPoint(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const point = value;
  return typeof point.latitude === "number" && Number.isFinite(point.latitude) && point.latitude >= -90 && point.latitude <= 90 && typeof point.longitude === "number" && Number.isFinite(point.longitude) && point.longitude >= -180 && point.longitude <= 180;
}
function getCacheKey(origin, destination) {
  return `${origin.latitude.toFixed(3)},${origin.longitude.toFixed(3)}->${destination.latitude.toFixed(3)},${destination.longitude.toFixed(3)}`;
}
function saveRouteCache(key, data, hasPolyline) {
  const existing = routeCache.get(key);
  if (existing && existing.hasPolyline && !hasPolyline && Date.now() < existing.expiresAt) {
    return;
  }
  if (routeCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = routeCache.keys().next().value;
    if (oldestKey) routeCache.delete(oldestKey);
  }
  routeCache.set(key, { data, hasPolyline, expiresAt: Date.now() + SERVER_ROUTE_CACHE_TTL_MS });
}
async function handleGoogleRoutes(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "M\xE9todo n\xE3o permitido." });
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) return res.status(503).json({ error: "C\xE1lculo de rota indispon\xEDvel no servidor." });
  if (bodySize(req.body) > MAX_ROUTE_REQUEST_BYTES) {
    return res.status(413).json({ error: "Solicita\xE7\xE3o excede o tamanho permitido." });
  }
  const context = await authenticateErpRequest(req, res);
  if (!context) return;
  if (!hasErpPermission(context, "viewDeliverySchedule")) {
    return res.status(403).json({ error: "Sem permiss\xE3o para calcular rotas." });
  }
  const { origin, destination, includePolyline } = req.body || {};
  if (!validPoint(origin) || !validPoint(destination)) {
    return res.status(400).json({ error: "Coordenadas de rota inv\xE1lidas." });
  }
  const wantPolyline = includePolyline !== false;
  const cacheKey = getCacheKey(origin, destination);
  const cached = routeCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt && (!wantPolyline || cached.hasPolyline)) {
    res.setHeader("Cache-Control", "private, max-age=3600");
    return res.status(200).json(cached.data);
  }
  const inFlightKey = `${cacheKey}|${wantPolyline ? "full" : "summary"}`;
  let pending = inFlightRouteRequests.get(inFlightKey);
  if (!pending && !wantPolyline) {
    pending = inFlightRouteRequests.get(`${cacheKey}|full`);
  }
  if (!pending) {
    pending = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2e4);
      try {
        const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": wantPolyline ? ROUTES_FIELD_MASK : ROUTES_SUMMARY_FIELD_MASK
          },
          body: JSON.stringify({
            origin: {
              location: {
                latLng: { latitude: origin.latitude, longitude: origin.longitude }
              }
            },
            destination: {
              location: {
                latLng: { latitude: destination.latitude, longitude: destination.longitude }
              }
            },
            travelMode: "DRIVE",
            routingPreference: "TRAFFIC_UNAWARE",
            computeAlternativeRoutes: false,
            languageCode: "pt-BR",
            units: "METRIC"
          }),
          signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok && Array.isArray(data.routes) && data.routes.length > 0) {
          saveRouteCache(cacheKey, data, wantPolyline);
        }
        return { status: response.status, data };
      } catch {
        return {
          status: controller.signal.aborted ? 504 : 502,
          data: { error: "N\xE3o foi poss\xEDvel calcular a rota." }
        };
      } finally {
        clearTimeout(timeout);
      }
    })();
    inFlightRouteRequests.set(inFlightKey, pending);
    pending.finally(() => {
      if (inFlightRouteRequests.get(inFlightKey) === pending) {
        inFlightRouteRequests.delete(inFlightKey);
      }
    });
  }
  const result = await pending;
  if (result.status === 200) {
    res.setHeader("Cache-Control", "private, max-age=3600");
  }
  return res.status(result.status).json(result.data);
}

// erp/api/_lib/secureIntegrations/handler.ts
var operations = {
  "meta-graph": handleMetaGraph,
  "meta-catalog-cron": handleMetaCatalogCron,
  "gemini-proxy": handleGemini,
  "openai-proxy": handleOpenAi,
  "google-routes": handleGoogleRoutes
};
async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(200).end();
  const operation = getOperation(req);
  if (!Object.prototype.hasOwnProperty.call(operations, operation)) {
    return res.status(404).json({ error: "Opera\xE7\xE3o segura n\xE3o encontrada." });
  }
  const operationHandler = operations[operation];
  try {
    return await operationHandler(req, res);
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`[SecureIntegrations] Unhandled ${operation} error (${errorName}).`);
    if (res.headersSent) return;
    const message = operation === "meta-graph" ? "Falha interna ao processar a integra\xE7\xE3o Meta. Tente novamente." : "Falha interna ao processar a integra\xE7\xE3o segura. Tente novamente.";
    return res.status(500).json({ error: message });
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  checkAiQuotaOrReject,
  getOperation,
  handleGemini,
  handleGoogleRoutes,
  handleMetaGraph,
  handleOpenAi,
  recordAiUsageTokensSafe,
  releaseAiReservationSafe
});
