/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The loader register-css.mjs registers: any .css file is an empty module.

export async function load(url, context, next) {
  if (url.endsWith(".css")) return { format: "module", source: "export default {};", shortCircuit: true };
  return next(url, context);
}
