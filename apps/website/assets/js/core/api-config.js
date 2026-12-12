/* Configuração central da API do Tico Bot.
 * O site pode usar a instância do Render ou o bot em execução neste computador.
 * O acesso à API local é sempre iniciado por uma ação explícita do utilizador.
 */
(() => {
  'use strict';

  const API_PRODUCAO = 'https://tico-bot-mt64.onrender.com/api';
  // No modo local, autenticação e recursos do site usam a API principal do Tico,
  // montada em /api pelo processo do bot na porta 3000.
  const API_LOCAL = 'http://127.0.0.1:3000/api';
  const API_LOCAL_ROOT = 'http://127.0.0.1:3000/';
  const API_MEDIA_LOCAL = 'http://127.0.0.1:3101/api';
  // A API pública já serve também as rotas de avatar e liga ao banco Social-Tico.
  // Só usa um host diferente quando TICO_MEDIA_API_PRODUCTION for explicitamente definido.
  const API_MEDIA_PRODUCAO_CONFIGURADA = String(window.TICO_MEDIA_API_PRODUCTION || '').trim();
  const API_MEDIA_PRODUCAO = API_MEDIA_PRODUCAO_CONFIGURADA || API_PRODUCAO;
  const CHAVE_API = 'tico_api_base';
  const CHAVE_MODO = 'tico_api_mode';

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
  const estaNaPaginaAdmin = window.location.pathname.toLowerCase().endsWith('/admin.html');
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
  window.TICO_API_MODE = apiTemporariaPerfil ? 'temporary' : modoInicial;
  window.TICO_API_BASE = apiTemporariaPerfil
    || (modoInicial === 'local' ? API_LOCAL : API_PRODUCAO);
  // Avatares usam esta API HTTP, com armazenamento isolado no banco Social-Tico.
  window.TICO_MEDIA_API_BASE = window.TICO_MEDIA_API_BASE
    || (modoInicial === 'local' || (estaNoLocal && !API_MEDIA_PRODUCAO_CONFIGURADA)
      ? API_MEDIA_LOCAL
      : API_MEDIA_PRODUCAO);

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

  window.alterarModoApiTico = async modo => {
    if (modo !== 'local' && modo !== 'render') {
      return { ok: false, error: 'Modo de API inválido.' };
    }

    if (modo === 'local') {
      try {
        const resposta = await window.fetch(API_LOCAL_ROOT, {
          method: 'GET',
          mode: 'cors',
          cache: 'no-store',
          credentials: 'omit',
          targetAddressSpace: 'loopback',
        });
        const conteudo = await resposta.text();
        if (!resposta.ok || !/Bot Online!/i.test(conteudo)) {
          return {
            ok: false,
            error: 'O Tico local não respondeu na porta 3000. Inicie o bot e tente novamente.',
          };
        }
      } catch {
        return {
          ok: false,
          error: 'Não foi possível aceder ao Tico local. Verifique se o bot está ligado e permita o acesso à rede local no navegador.',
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
    return { ok: true, mode: modo, api: window.TICO_API_BASE };
  };

  function montarSeletorDeApi() {
    if (typeof document === 'undefined' || !document.body || !estaNaPaginaAdmin || apiTemporariaPerfil) return;
    if (document.getElementById('tico-api-connection')) return;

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
        ? 'A verificar o Tico local. O navegador poderá pedir permissão para aceder à rede local.'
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

    document.body.appendChild(container);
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
