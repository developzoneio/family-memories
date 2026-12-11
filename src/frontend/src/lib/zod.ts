import * as z from 'zod';

// The content security policy forbids code built from text. Without this, Zod tries it once, and the browser reports it.
z.config({ jitless: true });

export { z };
