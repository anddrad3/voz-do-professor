import { z } from 'zod';
import sharp from 'sharp';
import { idleMinutes } from './admin-session.js';
import { IDLE_MINUTES, DEFAULT_IDLE_MINUTES } from '../../shared/admin-session.js';
export const ownerProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    idleMinutes: z
      .number()
      .int()
      .refine((value) => IDLE_MINUTES.includes(value), 'Escolha um prazo disponível.')
      .default(DEFAULT_IDLE_MINUTES),
    avatar: z
      .string()
      .max(440000)
      .refine((value) => {
        if (!value) return true;
        if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value)) return false;
        const bytes = Buffer.from(value.split(',')[1], 'base64');
        return (
          bytes.length < 67500 &&
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes.at(-2) === 255 &&
          bytes.at(-1) === 217
        );
      }, 'Foto inválida. Use o seletor de imagens do painel.'),
  })
  .strict();
export function ownerProfile(db, user) {
  return {
    name: user.name,
    idleMinutes: idleMinutes(db, user.id),
    avatar:
      db.prepare('SELECT value FROM metadata WHERE key=?').get('owner-avatar:' + user.id)?.value ||
      '',
  };
}
export async function sanitizeOwnerProfile(input) {
  const profile = ownerProfileSchema.parse(input);
  if (!profile.avatar) return profile;
  try {
    const bytes = Buffer.from(profile.avatar.split(',')[1], 'base64');
    const image = sharp(bytes, { limitInputPixels: 1000000, failOn: 'warning' });
    const info = await image.metadata();
    if (info.format !== 'jpeg' || !info.width || !info.height) throw new Error();
    const clean = await image
      .rotate()
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer();
    profile.avatar = 'data:image/jpeg;base64,' + clean.toString('base64');
    return ownerProfileSchema.parse(profile);
  } catch {
    throw Object.assign(new Error('Foto inválida. Selecione uma imagem JPEG válida.'), {
      status: 400,
    });
  }
}
export function saveOwnerProfile(db, user, data) {
  const profile = ownerProfileSchema.parse(data);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE admin_users SET name=? WHERE id=?').run(profile.name, user.id);
    db.prepare(
      'INSERT INTO metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    ).run('owner-avatar:' + user.id, profile.avatar);
    db.prepare(
      'INSERT INTO metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    ).run('owner-idle:' + user.id, String(profile.idleMinutes));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return profile;
}
