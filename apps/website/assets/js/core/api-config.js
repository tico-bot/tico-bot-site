/* Configuração central da API do Tico Bot.
 * O site pode usar a instância do Render ou o bot em execução neste computador.
 * O acesso à API local é sempre iniciado por uma ação explícita do utilizador.
 */
(() => {
  'use strict';

  const API_PRODUCAO = 'https://tico-bot-mt64.onrender.com/api';
  // Recursos sociais do website e mídia são servidos pelo mesmo Tico Media API.
  // O website usa a API própria na porta 3101. Ela conversa com o processo
  // WhatsApp local pela ponte interna da porta 3000; a porta 3000 não expõe
  // autenticação social nem deve ser usada directamente pelo frontend.
  const API_LOCAL = 'http://127.0.0.1:3101/api';
  const API_LOCAL_ROOT = 'http://127.0.0.1:3101/health';
  const API_MEDIA_LOCAL = API_LOCAL;
  // Fotos e histórico de visualizações usam a API dedicada que compartilha o banco
  // principal do Tico e mantém as imagens no cluster Social-Tico.
  const API_MEDIA_PRODUCAO_CONFIGURADA = String(window.TICO_MEDIA_API_PRODUCTION || '').trim();
  const API_MEDIA_PRODUCAO = API_MEDIA_PRODUCAO_CONFIGURADA
    || 'https://tico-media-api.onrender.com/api';
  const CHAVE_API = 'tico_api_base';
  const CHAVE_MODO = 'tico_api_mode';

  // Todas as chamadas feitas pelos módulos do site à API local precisam declarar
  // o espaço de endereço loopback para o controlo de acesso local do Chromium.
  const fetchOriginal = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  if (fetchOriginal) {
    const apiLocalOrigin = new URL(API_LOCAL).origin;
    window.fetch = (resource, init) => {
      const requestUrl = typeof resource === 'string' ? resource : resource?.url;
      if (typeof requestUrl === 'string'
          && (requestUrl === apiLocalOrigin || requestUrl.startsWith(apiLocalOrigin + '/'))) {
        return fetchOriginal(resource, { ...(init || {}), targetAddressSpace: 'loopback' });
      }
      return fetchOriginal(resource, init);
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
          error: 'O navegador bloqueou a Rede de loopback. Abra as permissões do site para https://tico-bot.github.io e permita Rede de loopback.',
        };
      }

      try {
        const resposta = await window.fetch(API_LOCAL_ROOT, {
          method: 'GET',
          mode: 'cors',
          cache: 'no-store',
          credentials: 'omit',
          targetAddressSpace: 'loopback',
        });
        const conteudo = await resposta.json().catch(() => ({}));
        if (!resposta.ok || conteudo.status !== 'ok' || conteudo.service !== 'tico-media-api') {
          return {
            ok: false,
            error: 'O Tico Media API local não respondeu na porta 3101. Inicie o serviço e tente novamente.',
          };
        }
      } catch {
        return {
          ok: false,
          error: 'Não foi possível aceder ao Tico Media API local. Confirme se o serviço está ativo na porta 3101 e permita Rede de loopback nas permissões do site no navegador.',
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
        : 'Conectar este site ao Tico em execução neste computador');
      container.dataset.mode = usandoLocal ? 'local' : 'render';
    }

    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      status.hidden = false;

      const novoModo = window.TICO_API_MODE === 'local' ? 'render' : 'local';
      status.textContent = novoModo === 'local'
        ? 'A verificar a API local do site. O navegador poderá pedir permissão para aceder à rede local.'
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

    painelAdmin.appendChild(container);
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
