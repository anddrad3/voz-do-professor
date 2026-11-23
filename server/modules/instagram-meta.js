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
  version = process.env.INSTAGRAM_API_VERSION || 'v27.0',
  credentials,
  fetcher = fetch,
} = {}) {
  if (!/^v\d+\.0$/.test(version)) throw new Error('Versão inválida da API Meta.');
  const current = () => (credentials ? credentials.get() : { token, userId });
  const configured = () => !!current()?.token && /^\d+$/.test(current()?.userId || '');
  const accountId = () => current()?.userId || '';
  async function call(path, body) {
    if (!configured())
      throw new MetaError('API oficial não configurada. A conta precisa ser profissional.');
    let response;
    try {
      response = await fetcher(`https://graph.instagram.com/${version}/${path}`, {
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
    account: () => call(`${accountId()}?fields=id,username,account_type`),
    followers: () => call(`${accountId()}?fields=followers_count`),
    insights: (id) =>
      call(
        `${encodeURIComponent(id)}/insights?metric=reach,views,shares,saved,profile_visits,total_interactions`,
      ),
    limit: () => call(`${accountId()}/content_publishing_limit?fields=config,quota_usage`),
    create: (imageUrl, caption, altText) =>
      call(`${accountId()}/media`, { image_url: imageUrl, caption, alt_text: altText }),
    status: (id) => call(`${encodeURIComponent(id)}?fields=status_code`),
    publish: (id) => call(`${accountId()}/media_publish`, { creation_id: id }),
    media: (id) => call(`${encodeURIComponent(id)}?fields=id,permalink,timestamp`),
    recent: () => call(`${accountId()}/media?fields=id,caption,permalink,timestamp&limit=25`),
  };
}
