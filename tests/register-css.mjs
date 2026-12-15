/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// Loaded before the tests (npm test): a stylesheet a screen imports is read as an empty module,
// since the tests draw the screens' words, not their looks.

import { register } from "node:module";

register("./css-loader.mjs", import.meta.url);
