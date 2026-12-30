/* Configuração central das APIs do site.
 * O painel e as operações próprias do bot usam a API do Tico Bot (Render ou bot local).
 * Os recursos de mídia mantêm a origem dedicada já publicada; não iniciam outro backend local.
 */
(() => {
  'use strict';

  const API_PRODUCAO = 'https://tico-bot-ks6e.onrender.com/api';
  // O processo principal do Tico serve a API e mantém o socket WhatsApp no mesmo runtime.

  const API_LOCAL = 'http://127.0.0.1:3000/api';
  const API_LOCAL_ROOT = 'http://127.0.0.1:3000/';
  // A API própria do bot não substitui os endpoints específicos de mídia.

  // Fotos e histórico de visualizações usam a API dedicada que compartilha o banco
  // principal do Tico e mantém as imagens no cluster Social-Tico.
  const API_MEDIA_PRODUCAO_CONFIGURADA = String(window.TICO_MEDIA_API_PRODUCTION || '').trim();
  const API_MEDIA_PRODUCAO = API_MEDIA_PRODUCAO_CONFIGURADA
    || 'https://tico-media-api.onrender.com/api';
  const API_MEDIA_LOCAL = API_MEDIA_PRODUCAO;
  const CHAVE_API = 'tico_api_base';
  const CHAVE_MODO = 'tico_api_mode';
  // Aplicado aos textos de erro públicos, nunca a conteúdo ou dados de usuários.
  const technicalError = /https?:\/\/|\/api\/|\binternal server error\b|\bat\s+\S+\s*\([^\n]*:\d+:\d+\)|\b(?:mongodb|mongoose|baileys|vercel|cloudflare|openai|gemini|groq|hugging\s*face|ffmpeg|ffprobe|yt-dlp|rapidapi|replica set|localhost|econnrefused|econnreset|etimedout|enotfound|eai_again|enoent|fetch failed|failed to fetch|networkerror|load failed|syntaxerror|typeerror|stack trace|command failed|api[_ -]?key|api (?:local|conectada|selecionada)|proxy ppp|backend)\b|remove\.bg|onrender\.com|vercel\.app|trycloudflare\.com|127\.0\.0\.1|(?:\bporta\s+\d{2,5}\b)|(?:\b(?:api|servidor)\b[^\n]{0,50}\bRender\b)|(?:[A-Z]:\\|\/(?:home|app|usr|var|tmp)\/)|(?:mongodb(?:\+srv)?:\/\/)/i;
  function publicErrorMessage(message, fallback = 'Não foi possível concluir a operação. Tente novamente em instantes.') {
    if (typeof message !== 'string' || !message.trim() || technicalError.test(message) || message.length > 500) return fallback;
    return message.trim();
  }
  window.TicoPublicErrorMessage = publicErrorMessage;


  // A permissão de rede pertence ao endereço real da requisição, não ao modo
  // global: no modo local, a API de mídia continua sendo pública (Render).
  const fetchOriginal = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  if (fetchOriginal) {
    const apiOrigins = new Set([new URL(API_PRODUCAO).origin, new URL(API_MEDIA_PRODUCAO).origin]);
    window.fetch = (resource, init) => {
      let url;
      try {
        const input = typeof resource === 'string' ? resource : resource?.url || resource?.href;
        if (input) url = new URL(input, window.location.href || 'https://' + window.location.hostname + '/');
      } catch {}
      const loopback = url && ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(url.hostname);
      const options = init?.targetAddressSpace === 'loopback' || loopback ? { ...(init || {}) } : init;
      if (loopback) options.targetAddressSpace = 'loopback';
      else if (options?.targetAddressSpace === 'loopback') delete options.targetAddressSpace;

      // Não muda o destino, credenciais, método, sinal de cancelamento ou resposta.
      const knownApi = url && (loopback || apiOrigins.has(url.origin) || /^[a-z0-9-]+\.trycloudflare\.com$/i.test(url.hostname));
      const request = fetchOriginal(resource, options);
      if (!knownApi) return request;
      return request.catch(error => {
        if (error?.name !== 'TypeError' || !/failed to fetch|networkerror|load failed|network request failed/i.test(error.message)) throw error;
        throw new TypeError('Não foi possível estabelecer uma conexão. Tente novamente em instantes.', { cause: error });
      });
    };
  }

  function validarApiTemporaria(valor) {
    if (typeof valor !== 'string' || !valor.trim()) return null;
    try {
      const url = new URL(valor.trim());
      if (url.protocol !== 'https:'
          || !/^[a-z0-9-]+\.trycloudflare\.com$/i.test(url.hostname)
          || url.username || url.password || url.search || url.hash
          || url.pathname.replace(/\/+$/, '') !== '/api') {
        return null;
      }
      return url.origin + '/api';
    } catch {
      return null;
    }
  }

  function lerModoGuardado() {
    try {
      const modo = window.localStorage?.getItem(CHAVE_MODO);
      return modo === 'local' || modo === 'render' ? modo : null;
    } catch {
      return null;
    }
  }

  function guardarModo(modo) {
    try {
      window.localStorage?.setItem(CHAVE_MODO, modo);
      return true;
    } catch {
      return false;
    }
  }

  const params = new URLSearchParams(window.location.search);
  const estaNaPaginaPerfil = /(?:^|\/)perfil\.html$/i.test(window.location.pathname);
  const estaNoLinkMagicoDoPerfil = estaNaPaginaPerfil && params.has('token');
  const apiRecebida = estaNoLinkMagicoDoPerfil
    ? validarApiTemporaria(params.get('api'))
    : null;

  // Túneis Quick Tunnel continuam restritos aos links mágicos do perfil.
  let apiSalva = null;
  try {
    const apiEmCache = validarApiTemporaria(window.sessionStorage?.getItem(CHAVE_API));
    if (estaNaPaginaPerfil) {
      apiSalva = apiEmCache;
    } else {
      window.sessionStorage?.removeItem(CHAVE_API);
    }
    if (!apiEmCache) window.sessionStorage?.removeItem(CHAVE_API);
  } catch {}

  const hostname = window.location.hostname;
  const estaNoLocal = hostname === 'localhost' || hostname === '127.0.0.1'
    || hostname === '::1' || hostname === '[::1]';
  const modoGuardado = lerModoGuardado();
  const modoInicial = modoGuardado || (estaNoLocal ? 'local' : 'render');
  const apiTemporariaPerfil = apiRecebida || (estaNaPaginaPerfil ? apiSalva : null);

  window.TICO_API_PRODUCTION = API_PRODUCAO;
  window.TICO_API_LOCAL = API_LOCAL;
  window.TICO_MEDIA_API_PRODUCTION = API_MEDIA_PRODUCAO;
  window.TICO_SITE_API_PRODUCTION = API_MEDIA_PRODUCAO;
  window.TICO_API_MODE = apiTemporariaPerfil ? 'temporary' : modoInicial;
  window.TICO_API_BASE = apiTemporariaPerfil
    || (modoInicial === 'local' ? API_LOCAL : API_PRODUCAO);
  // TicoBox, recursos sociais do website, avatares e visualizações partilham
  // uma única origem de backend: o Tico Media API.
  window.TICO_MEDIA_API_BASE = window.TICO_MEDIA_API_BASE
    || (modoInicial === 'local' || (estaNoLocal && !API_MEDIA_PRODUCAO_CONFIGURADA)
      ? API_MEDIA_LOCAL
      : API_MEDIA_PRODUCAO);
  window.TICO_SITE_API_BASE = window.TICO_MEDIA_API_BASE;

  window.confirmarApiLocalTico = () => {
    if (!estaNoLinkMagicoDoPerfil || !apiRecebida) return false;
    try {
      window.sessionStorage?.setItem(CHAVE_API, apiRecebida);
      return true;
    } catch {
      return false;
    }
  };

  window.limparApiLocalTico = () => {
    try { window.sessionStorage?.removeItem(CHAVE_API); } catch {}
    window.TICO_API_BASE = modoInicial === 'local' ? API_LOCAL : API_PRODUCAO;
  };

  async function estadoPermissaoLoopback() {
    const permissions = window.navigator?.permissions;
    if (!permissions?.query) return 'prompt';
    try {
      const permission = await permissions.query({ name: 'loopback-network' });
      return permission?.state || 'prompt';
    } catch {
      // Navegadores sem a API de permissão granular ainda podem mostrar o prompt no fetch.
      return 'prompt';
    }
  }

  window.alterarModoApiTico = async modo => {
    if (modo !== 'local' && modo !== 'render') {
      return { ok: false, error: 'Modo de API inválido.' };
    }

    if (modo === 'local') {
      const permissaoLoopback = await estadoPermissaoLoopback();
      if (permissaoLoopback === 'denied') {
        return {
          ok: false,
          error: 'O navegador bloqueou a Rede de loopback. Abra as permissões do site para este site e permita Rede de loopback.',
        };
      }

      try {
        const resposta = await window.fetch(API_LOCAL_ROOT, {
          method: 'GET',
          mode: 'cors',
          cache: 'no-store',
          credentials: 'omit',
        });
        const conteudo = await resposta.text().catch(() => '');
        if (!resposta.ok || !conteudo.includes('Bot Online!')) {
          return {
            ok: false,
            error: 'A API local do Tico Bot não respondeu na porta 3000. Confirme se o processo principal do bot está em execução.',
          };
        }
      } catch {
        return {
          ok: false,
          error: 'Não foi possível aceder à API do Tico Bot na porta 3000. Confirme se o bot está em execução e permita Rede de loopback nas permissões do site no navegador.',
        };
      }
    }

    if (!guardarModo(modo)) {
      return { ok: false, error: 'O navegador não permitiu guardar a preferência.' };
    }

    window.TICO_API_MODE = modo;
    window.TICO_API_BASE = modo === 'local' ? API_LOCAL : API_PRODUCAO;
    window.TICO_MEDIA_API_BASE = modo === 'local'
      ? API_MEDIA_LOCAL
      : (estaNoLocal && !API_MEDIA_PRODUCAO_CONFIGURADA
        ? API_MEDIA_LOCAL
        : API_MEDIA_PRODUCAO);
    window.TICO_SITE_API_BASE = window.TICO_MEDIA_API_BASE;
    return { ok: true, mode: modo, api: window.TICO_API_BASE };
  };

  function montarSeletorDeApi() {
    if (typeof document === 'undefined' || !document.body || apiTemporariaPerfil) return;
    if (!window.location.pathname.toLowerCase().endsWith('/admin.html')) return;

    // O seletor pertence ao painel autenticado: fora dele, inclusive no login,
    // não deve ocupar espaço nem expor o controlo de instância da API.
    const painelAdmin = document.getElementById('painel');
    if (!painelAdmin || document.getElementById('tico-api-connection')) return;

    const container = document.createElement('div');
    container.id = 'tico-api-connection';
    container.className = 'tico-api-connection';
    container.innerHTML =
      '<span class="tico-api-connection__mode" aria-live="polite"></span>' +
      '<button class="tico-api-connection__button" type="button"></button>' +
      '<span class="tico-api-connection__status" role="status" aria-live="polite" hidden></span>';

    const modeLabel = container.querySelector('.tico-api-connection__mode');
    const button = container.querySelector('.tico-api-connection__button');
    const status = container.querySelector('.tico-api-connection__status');

    function atualizarRotulo() {
      const usandoLocal = window.TICO_API_MODE === 'local';
      modeLabel.textContent = usandoLocal ? 'API: Local' : 'API: Render';
      button.textContent = usandoLocal ? 'Voltar ao Render' : 'Conectar Tico local';
      button.setAttribute('aria-label', usandoLocal
        ? 'Voltar a utilizar a API do Render'
        : 'Conectar este site à API do Tico Bot em execução neste computador');
      container.dataset.mode = usandoLocal ? 'local' : 'render';
    }

    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      status.hidden = false;

      const novoModo = window.TICO_API_MODE === 'local' ? 'render' : 'local';
      status.textContent = novoModo === 'local'
        ? 'A verificar a API do Tico Bot na porta 3000. O navegador poderá pedir permissão para aceder à rede local.'
        : 'A mudar para o Render…';

      const resultado = await window.alterarModoApiTico(novoModo);
      if (resultado.ok) {
        status.textContent = 'Modo actualizado. A recarregar o site…';
        window.location.reload();
        return;
      }

      status.textContent = resultado.error;
      button.disabled = false;
    });

    (document.getElementById('admin-api-slot') || painelAdmin).appendChild(container);
    atualizarRotulo();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', montarSeletorDeApi, { once: true });
    } else {
      montarSeletorDeApi();
    }
  }
})();
