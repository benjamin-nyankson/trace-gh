import { z } from 'zod';

// Zod probes `new Function` to decide whether it can compile faster validators. The probe's
// error is caught, but a strict Content Security Policy still reports it as a violation, so
// the app runs Zod without that optimisation (Phase 11 CSP).
z.config({ jitless: true });
