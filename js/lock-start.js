// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The app lock comes up first, before the rest of the app has loaded, so opening it never shows the app or a long wait.
import { startLock } from "./features/lock.js";

startLock();
