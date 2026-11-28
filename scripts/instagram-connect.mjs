// Run only on the private server. JSON comes through stdin, never command-line arguments.
import { existsSync } from 'node:fs';
import { createMeta } from '../server/modules/instagram-meta.js';
import { createInstagramCredentials } from '../server/modules/instagram-credentials.js';
if (existsSync('.env')) process.loadEnvFile('.env');
try {
  if (!process.env.INSTAGRAM_CREDENTIALS_PATH) throw new Error('Destino privado não configurado.');
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 12000) throw new Error('Entrada inválida.');
  }
  const { token, userId, expiresIn, mode = 'instagram', businessId, configId } = JSON.parse(input);
  if (
    typeof token !== 'string' ||
    !/^[A-Za-z0-9_.|-]{20,4096}$/.test(token) ||
    typeof userId !== 'string' ||
    !/^\d{1,40}$/.test(userId) ||
    !['instagram', 'unified'].includes(mode) ||
    (!(mode === 'unified' && expiresIn === 0) &&
      (!Number.isFinite(Number(expiresIn)) ||
        Number(expiresIn) < 86400 ||
        Number(expiresIn) > 90 * 86400))
  )
    throw new Error('Entrada inválida.');
  const meta = createMeta({ token, userId, mode });
  const account = await meta.account();
  if (
    account.username !== 'voz.professor' ||
    !['BUSINESS', 'MEDIA_CREATOR', 'CREATOR', 'PROFESSIONAL'].includes(account.account_type)
  )
    throw new Error('Conta diferente da autorizada.');
  const credentials = createInstagramCredentials();
  if (mode === 'unified') {
    const business = await meta.business();
    if (business.client_business_id !== businessId || !/^\d{1,40}$/.test(configId))
      throw new Error('Portfólio ou configuração diferente da autorização.');
  }
  await meta.limit();
  credentials.install({ token, userId, expiresIn, mode, businessId, configId });
  console.log(
    JSON.stringify({
      connected: true,
      username: account.username,
      ...credentials.status(),
      message:
        'Credencial privada salva. Reinicie o serviço antes de ativar publicações no painel.',
    }),
  );
} catch {
  console.error(
    'Não foi possível conectar. Confira a conta, o token de longa duração, sua validade e o destino privado. Nenhuma credencial será exibida.',
  );
  process.exitCode = 1;
}
