// Outbound HTTP for server code — always undici's spec-compliant fetch.
//
// In production remix-serve replaces globalThis.fetch with the
// @remix-run/web-fetch polyfill (installGlobals without nativeFetch, because
// v3_singleFetch is off). That polyfill's abort path calls
// `request.body.cancel()` on a stream that already has a reader, which
// returns a rejected promise nobody awaits. So any fetch carrying an
// AbortSignal.timeout() that actually fires becomes an unhandledRejection
// and kills the whole Node process ("Cannot cancel a stream that already has
// a reader"). That took production down in Dec 2026.
//
// Every module that passes a `signal` to fetch MUST import fetch from here
// instead of using the global.
import { fetch as undiciFetch } from "undici";

// Typed as the global fetch so callers keep the DOM lib's Response typings
// (undici's own types make `res.json()` return `unknown`).
/** @type {typeof globalThis.fetch} */
export const fetch = /** @type {any} */ (undiciFetch);
