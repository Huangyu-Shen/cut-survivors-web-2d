/**
 * Matches a skipped / todo / fixme test call in test source (plan KTD13).
 * Shared by the guard and the full-pool gate so both scan for exactly the same shape.
 * The phrase is assembled from regex pieces, so this file never contains a real test call.
 */
export const SKIP_PATTERN = /\b(?:it|test|describe)\.(?:skip|todo|fixme)\s*\(/g;
