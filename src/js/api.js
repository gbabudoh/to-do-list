/**
 * IPC client for the renderer. Thin, typed-by-convention wrapper around the
 * preload bridge; keeping it isolated means views never reference
 * window.api directly.
 */

export const api = window.api;

if (!api) {
  console.error('Renderer API is missing — preload bridge did not load.');
}
