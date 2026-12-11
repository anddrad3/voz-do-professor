export class MetaError extends Error {
  constructor(message, { ambiguous = false, retryable = false } = {}) {
    super(message);
    this.ambiguous = ambiguous;
    this.retryable = retryable;
  }
}
export function createMeta({
  token = process.env.INSTAGRAM_ACCESS_TOKEN,
  userId = process.env.INSTAGRAM_USER_ID,
  mode = process.env.INSTAGRAM_LOGIN_MODE || 'instagram',
  version = process.env.INSTAGRAM_API_VERSION || 'v27.0',
  credentials,
  fetcher = fetch,
} = {}) {
  if (!/^v\d+\.0$/.test(version)) throw new Error('Versão inválida da API Meta.');
  if (!['instagram', 'unified'].includes(mode)) throw new Error('Fluxo Meta inválido.');
  const current = () => (credentials ? credentials.get() : { token, userId, mode });
  const unified = () => current()?.mode === 'unified';
  const configured = () => !!current()?.token && /^\d+$/.test(current()?.userId || '');
  const accountId = () => current()?.userId || '';
  async function call(path, body) {
    if (!configured())
      throw new MetaError('API oficial não configurada. A conta precisa ser profissional.');
    let response;
    try {
      const host = unified() ? 'graph.facebook.com' : 'graph.instagram.com';
      response = await fetcher(`https://${host}/${version}/${path}`, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: `Bearer ${current().token}`,
          ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        body: body ? new URLSearchParams(body) : undefined,
      });
    } catch {
      throw new MetaError('Meta não confirmou a resposta. Verifique o estado antes de repetir.', {
        ambiguous: !!body,
        retryable: !body,
      });
    }
    let data;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 200000) throw 0;
        chunks.push(chunk);
      }
      data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new MetaError('Resposta da Meta não pôde ser validada.', { ambiguous: !!body });
    }
    if (Number(data.error?.code) === 190) credentials?.revoke();
    if (!response.ok || data.error)
      throw new MetaError(
        `Meta recusou a operação (${response.status}; código ${Number(data.error?.code) || 0}). Verifique permissões, token e cota.`,
        {
          ambiguous: !!body && response.status >= 500,
          retryable: response.status === 429 || response.status >= 500,
        },
      );
    return data;
  }
  return {
    get configured() {
      return configured();
    },
    credentialsStatus: () =>
      credentials?.status() || { managed: false, state: configured() ? 'external' : 'missing' },
    refreshCredentials: () => credentials?.refresh(),
    account: async () => {
      if (!unified()) return call(`${accountId()}?fields=id,username,account_type`);
      const result = await call('me/assigned_instagram_accounts?fields=id,username&limit=100');
      const account = result.data?.find((item) => item.id === accountId());
      if (!account) throw new MetaError('Conta profissional não atribuída a esta autorização.');
      // This endpoint only returns professional accounts shared with the business integration.
      return { ...account, account_type: 'PROFESSIONAL' };
    },
    assignedAccounts: () => call('me/assigned_instagram_accounts?fields=id,username&limit=100'),
    business: () => call('me?fields=client_business_id'),
    followers: () => call(`${accountId()}?fields=followers_count`),
    profile: () =>
      call(
        `${accountId()}?fields=id,username,name,biography,profile_picture_url,followers_count,media_count`,
      ),
    feed: (after = '') =>
      call(
        `${accountId()}/media?fields=id,caption,permalink,timestamp,media_type,media_url,thumbnail_url,like_count,comments_count&limit=50${after ? '&after=' + encodeURIComponent(after) : ''}`,
      ),
    insights: (id) =>
      call(
        `${encodeURIComponent(id)}/insights?metric=reach,views,shares,saved,profile_visits,total_interactions`,
      ),
    limit: () => call(`${accountId()}/content_publishing_limit?fields=config,quota_usage`),
    create: (imageUrl, caption, altText) =>
      call(`${accountId()}/media`, { image_url: imageUrl, caption, alt_text: altText }),
    createReel: (videoUrl, caption) =>
      call(`${accountId()}/media`, {
        media_type: 'REELS',
        video_url: videoUrl,
        caption,
        share_to_feed: 'true',
      }),
    status: (id) => call(`${encodeURIComponent(id)}?fields=status_code`),
    publish: (id) => call(`${accountId()}/media_publish`, { creation_id: id }),
    media: (id) => call(`${encodeURIComponent(id)}?fields=id,permalink,timestamp`),
    recent: () => call(`${accountId()}/media?fields=id,caption,permalink,timestamp&limit=25`),
  };
}
