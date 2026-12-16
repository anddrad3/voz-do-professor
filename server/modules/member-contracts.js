import { z } from 'zod';
export const b64 = (min, max) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+$/);
export const keyBackupSchema = z
  .object({
    version: z.literal(1),
    iterations: z.literal(600000),
    salt: b64(43, 43),
    iv: b64(16, 16),
    ciphertext: b64(100, 1024),
  })
  .strict();
export const envelopeSchema = z
  .object({
    version: z.literal(1),
    algorithm: z.literal('ECDH-P256-HKDF-SHA256-A256GCM'),
    context: z.string().max(240),
    ephemeral: b64(120, 124),
    salt: b64(43, 43),
    iv: b64(16, 16),
    ciphertext: b64(23, 120024),
  })
  .strict();
