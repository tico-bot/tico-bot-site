'use strict';

(() => {
  const currentScriptUrl = document.currentScript?.src
    || new URL('assets/js/core/floating-nav.js', window.location.href).href;
  function loadNotificationsModule() {
    if (window.__ticoNotificationsScriptRequested) return;
    window.__ticoNotificationsScriptRequested = true;
    const notificationsScript = document.createElement('script');
    notificationsScript.src = new URL('notifications.js?v=20261228-account-nav', currentScriptUrl).href;
    notificationsScript.defer = true;
    document.head.append(notificationsScript);
  }

  // A camada de cache de sessão também é usada pela central de notificações.
  // Páginas antigas que ainda não a declaram carregam o helper antes dela.
  if (window.TicoSessionCache) loadNotificationsModule();
  else {
    const cacheScript = document.createElement('script');
    cacheScript.src = new URL('session-cache.js?v=20261228-privacy', currentScriptUrl).href;
    cacheScript.onload = loadNotificationsModule;
    cacheScript.onerror = loadNotificationsModule;
    document.head.append(cacheScript);
  }

  const nav = document.querySelector('.tico-floating-nav');
  if (!nav) return;

  // Prepara a próxima página ao passar o cursor, focar ou tocar num link.
  // O pré-carregamento só ocorre para páginas HTML internas e não consome
  // dados em ligações marcadas pelo navegador como lentas ou limitadas.
  const prefetchedPages = new Set();
  const connection = window.navigator.connection;
  const networkIsLimited = Boolean(
    connection?.saveData || /^(slow-2g|2g)$/i.test(connection?.effectiveType || ''),
  );

  function prefetchPage(anchor) {
    if (networkIsLimited || !anchor || anchor.target || anchor.hasAttribute('download')) return;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.search || url.hash
          || !/\.html$/i.test(url.pathname) || url.href === window.location.href
          || prefetchedPages.has(url.href)) return;

      prefetchedPages.add(url.href);
      const hint = document.createElement('link');
      hint.rel = 'prefetch';
      hint.as = 'document';
      hint.href = url.href;
      hint.dataset.ticoNavigationPrefetch = 'true';
      document.head.append(hint);
    } catch {}
  }

  nav.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const anchor = event.target.closest?.('a[href]');
    if (anchor && nav.contains(anchor)) prefetchPage(anchor);
  });
  nav.addEventListener('focusin', event => {
    const anchor = event.target.closest?.('a[href]');
    if (anchor && nav.contains(anchor)) prefetchPage(anchor);
  });
  nav.addEventListener('touchstart', event => {
    const anchor = event.target.closest?.('a[href]');
    if (anchor && nav.contains(anchor)) prefetchPage(anchor);
  }, { passive: true });

  // Deixa até duas páginas vizinhas prontas sem competir com o primeiro ecrã.
  if (!networkIsLimited) {
    const nearbyPages = [...nav.querySelectorAll('a[href]')].filter(anchor => (
      !anchor.target && !anchor.hasAttribute('download')
    ));
    const prefetchNearbyPages = () => nearbyPages.slice(0, 2).forEach(prefetchPage);
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(prefetchNearbyPages, { timeout: 5000 });
    } else {
      window.setTimeout(prefetchNearbyPages, 1400);
    }
  }

  // Mantém Buscar sempre na mesma posição, independentemente da página atual.
  const searchLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'Buscar');
  const pppLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'PPP');
  if (searchLink && pppLink) nav.insertBefore(searchLink, pppLink);

  function publishAuthState(member, admin, verifying = false) {
    const state = { member: Boolean(member), admin: Boolean(admin), verifying: Boolean(verifying) };
    window.TICO_AUTH_STATE = state;
    window.dispatchEvent(new CustomEvent(
      verifying ? 'tico-session-verifying' : 'tico-auth-state-change',
      { detail: state },
    ));
  }

  let adminLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'Admin');

  // The route registry supplies the same links on every authenticated page.
  // Keep the existing navigation controller and its session verification.
  const navigation = window.TicoNavigation || window.TicoCheckoutNavigation;
  let groupLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'Grupos');
  const primaryLinks = [];
  const menuLinks = [];
  let moreButton = null, menuPanel = null;
  const pagePath = window.location.pathname;
  const sprite = new URL('../../icons/tico.svg#', currentScriptUrl).href;
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','tico-icon');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('focusable','false');
    const use = document.createElementNS('http://www.w3.org/2000/svg','use');
    use.setAttribute('href',sprite+name); svg.append(use); return svg;
  }
  function navItem(route, inMenu=false, reused=null) {
    const node = reused || document.createElement('a');
    node.className = inMenu ? 'tico-nav-menu__link' : 'tico-floating-nav__item';
    node.href = navigation.relativeHref(pagePath,route.key);
    node.dataset.navRoute=route.key;
    node.hidden=true;
    const iconWrap=document.createElement('span');
    iconWrap.className='tico-floating-nav__icon'; iconWrap.append(icon(route.icon));
    const label=document.createElement('span');
    label.className='tico-floating-nav__label'; label.textContent=route.label;
    node.replaceChildren(iconWrap,label);
    const current=navigation.routeForPath(pagePath);
    if(current?.key===route.key || (route.key==='jogos' && current?.href.startsWith('Jogos/'))) {
      node.classList.add('is-active');
      node.setAttribute('aria-current',current.key===route.key?'page':'location');
    }else node.removeAttribute('aria-current');
    return node;
  }
  function closeMore(restoreFocus = false) {
    if(!menuPanel || menuPanel.hidden)return;
    menuPanel.hidden=true;moreButton.setAttribute('aria-expanded','false');
    if(restoreFocus && !moreButton.hidden)moreButton.focus();
  }
  if(navigation?.primaryRoutes) {
    const previous=[...nav.querySelectorAll('a.tico-floating-nav__item')];
    const previousByPage=new Map(previous.map(link=>[navigation.routeForPath(new URL(link.href,window.location.href).pathname)?.key,link]));
    nav.replaceChildren();
    for(const route of navigation.primaryRoutes){
      const link=navItem(route,false,previousByPage.get(route.key));nav.append(link);
      primaryLinks.push({route,link});
    }
    moreButton=document.createElement('button');moreButton.type='button';moreButton.className='tico-floating-nav__item tico-nav-more-trigger';
    moreButton.setAttribute('aria-expanded','false');moreButton.setAttribute('aria-controls','tico-navigation-more');
    const moreIcon=document.createElement('span');moreIcon.className='tico-floating-nav__icon';moreIcon.append(icon('menu'));
    const moreLabel=document.createElement('span');moreLabel.className='tico-floating-nav__label';moreLabel.textContent='Mais';
    moreButton.append(moreIcon,moreLabel);
    menuPanel=document.createElement('section');menuPanel.id='tico-navigation-more';menuPanel.className='tico-nav-menu tico-ui-card';menuPanel.hidden=true;
    menuPanel.setAttribute('aria-label','Mais áreas do Tico');
    const heading=document.createElement('div');heading.className='tico-nav-menu__heading';
    const headingText=document.createElement('div');
    const kicker=document.createElement('span');kicker.className='tico-nav-menu__kicker';kicker.textContent='TICO BOT · NAVEGAÇÃO';
    const title=document.createElement('strong');title.textContent='Mais áreas';headingText.append(kicker,title);
    const close=document.createElement('button');close.className='tico-nav-menu__close';close.type='button';close.setAttribute('aria-label','Fechar menu');close.append(icon('x'));
    close.addEventListener('click',()=>closeMore(true));heading.append(headingText,close);menuPanel.append(heading);
    const groupNames={social:'Comunidade',account:'Minha conta',admin:'Administração',public:'Conheça o Tico'};
    for(const [section,name] of Object.entries(groupNames)){
      const box=document.createElement('div');box.className='tico-nav-menu__group';box.dataset.navSection=section;
      const groupTitle=document.createElement('span');groupTitle.className='tico-nav-menu__group-label';groupTitle.textContent=name;
      const grid=document.createElement('div');grid.className='tico-nav-menu__grid';
      for(const route of navigation.menuRoutes.filter(r=>r.section===section)){
        const link=navItem(route,true,previousByPage.get(route.key));grid.append(link);
        menuLinks.push({route,link,box});
        if(route.key==='admin')adminLink=link;
        if(route.key==='grupos')groupLink=link;
      }
      box.append(groupTitle,grid);box.hidden=true;menuPanel.append(box);
    }
    nav.append(moreButton,menuPanel);
    moreButton.addEventListener('click',()=>{
      if(!menuPanel.hidden){closeMore(true);return;}
      menuPanel.hidden=false;moreButton.setAttribute('aria-expanded','true');
      menuPanel.querySelector('a:not([hidden])')?.focus();
    });
    document.addEventListener('click',event=>{if(!nav.contains(event.target))closeMore();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menuPanel.hidden){event.preventDefault();closeMore(true);}});
    // Use the official logo on application headers that already have a brand link.
    const brand=document.querySelector('.top-nav .nav-brand, .gp-topbar .gp-brand');
    if(brand && !brand.querySelector('img')){
      const img=document.createElement('img');img.className='tico-nav-brand-image';img.alt='';img.width=30;img.height=30;
      img.src=new URL('../../../favicon.png',currentScriptUrl).href;brand.prepend(img);
    }
  } else {
    // Older cached pages remain navigable until the new script is loaded.
    if(!groupLink && adminLink && typeof adminLink.cloneNode==='function'){
      groupLink=adminLink.cloneNode(true);
      groupLink.href=adminLink.href.replace(/admin\.html(?:[?#].*)?$/i,'grupos.html');
      groupLink.classList.remove('is-active');groupLink.removeAttribute('aria-current');
      groupLink.querySelector('.tico-floating-nav__label').textContent='Grupos';
      nav.insertBefore(groupLink,adminLink);
    }
  }
  if (groupLink) groupLink.hidden = true;
  nav.hidden = true;
  if (adminLink) adminLink.hidden = true;

  // Public commercial pages use the same verified session with no auth guard.
  // Only server-confirmed state may display "Minha conta"; an offline session
  // stays intact and gets a neutral verification link.
  function syncCommercialEntry(state) {
    const entry=document.querySelector('[data-session-entry]');
    if(!entry)return;
    const label=entry.querySelector('span') || entry;
    const member=state.member===true, admin=state.admin===true;
    const hasToken=Boolean(lerTokens().user);
    entry.dataset.sessionState=member?'member':admin?'admin':hasToken?(state.verifying?'checking':'unconfirmed'):'guest';
    entry.href=member?'perfil.html':admin?'admin.html':hasToken?'perfil.html':'login.html';
    label.textContent=member?'Minha conta':admin?'Painel admin':hasToken?(state.verifying?'Verificando conta…':'Verificar conta'):'Entrar';
  }

  function syncMenu(member,admin) {
    if(!navigation?.navVisibility || !moreButton)return;
    const payload=readJwtPayload(lerTokens().user);
    // A profile-only magic link is not an ordinary account session.
    const normalAccount=Boolean(payload && payload.tokenType === undefined);
    const state={member,admin};
    for(const {route,link} of [...primaryLinks,...menuLinks])link.hidden=!navigation.navVisibility(route,state,normalAccount);
    for(const box of new Set(menuLinks.map(item=>item.box)))box.hidden=!menuLinks.some(item=>item.box===box&&!item.link.hidden);
    moreButton.hidden=!(member||admin);
    moreButton.classList.toggle('is-active',menuLinks.some(item=>!item.link.hidden&&item.link.classList.contains('is-active')));
    if(!(member||admin))closeMore();
  }

  let verificationSequence = 0;
  let expirationTimer = null;
  let authStateResolved = false;
  let lastConfirmedAuthState = { member: false, admin: false };
  let lastConfirmedTokens = { user: null, admin: null };

  function lerTokens() {
    try {
      const legacyToken = window.localStorage.getItem('jwt');
      if (legacyToken && !window.sessionStorage.getItem('piro_jwt')) {
        window.sessionStorage.setItem('piro_jwt', legacyToken);
      }
      if (legacyToken) window.localStorage.removeItem('jwt');

      return {
        user: window.sessionStorage.getItem('piro_jwt'),
        admin: window.sessionStorage.getItem('piro_admin_token'),
      };
    } catch {
      return { user: null, admin: null };
    }
  }

  function limparToken(chave) {
    try {
      if(chave==='piro_jwt')window.TicoSessionCache?.clearSession?.(window.sessionStorage.getItem(chave));
      window.sessionStorage.removeItem(chave);
    } catch {}
  }

  function readJwtPayload(token) {
    try {
      const parte = String(token||'').split('.')[1];
      if (!parte || typeof window.atob !== 'function') return null;
      const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
      const payload = JSON.parse(window.atob(padded));
      return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : null;
    } catch { return null; }
  }

  function obterExpiracaoJwt(token) {
    const expiresAt=Number(readJwtPayload(token)?.exp)*1000;
    return Number.isFinite(expiresAt)&&expiresAt>Date.now()?expiresAt:null;
  }

  function agendarNovaVerificacao(expiracoes) {
    if (expirationTimer) {
      window.clearTimeout(expirationTimer);
      expirationTimer = null;
    }
    const proximas = expiracoes.filter(value => Number.isFinite(value) && value > Date.now());
    if (!proximas.length) return;
    const maisProxima = Math.min(...proximas);
    expirationTimer = window.setTimeout(
      () => verificarSessoes(true),
      Math.min(Math.max(maisProxima - Date.now(), 1000), 2147483647),
    );
  }

  function apiBase() {
    return window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  }

  async function verificarUsuario(api, token) {
    if (!token) return { valid: false, verified: true, expiresAt: null };
    const profileCacheRevision = window.TicoInteligente?.profileCacheRevision?.();
    try {
      const response = await window.fetch(api + '/user/me', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
        signal: typeof window.AbortSignal?.timeout === 'function' ? window.AbortSignal.timeout(8000) : undefined,
      });
      const verified = response.ok || response.status === 401 || response.status === 403;
      if (!response.ok && (response.status === 401 || response.status === 403)) {
        if(lerTokens().user===token)limparToken('piro_jwt');
      }
      const profile=response.ok && typeof response.json==='function' ? await response.json().catch(()=>null) : null;
      if(profile && typeof profile==='object' && !Array.isArray(profile) && lerTokens().user===token
          && profileCacheRevision === window.TicoInteligente?.profileCacheRevision?.()) {
        window.TicoSessionCache?.write('profile-me',api,profile);
      }
      return { valid: response.ok, verified, expiresAt: obterExpiracaoJwt(token), profile, token };
    } catch {
      return { valid: false, verified: false, expiresAt: obterExpiracaoJwt(token) };
    }
  }

  async function verificarAdmin(api, token) {
    if (!token) return { valid: false, verified: true, expiresAt: null };
    try {
      const response = await window.fetch(api + '/admin/verify', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
      });
      const data = await response.json().catch(() => null);
      const expiresAt = Number(data?.expiresAt);
      const valid = response.ok && data?.ok === true
        && Number.isFinite(expiresAt) && expiresAt > Date.now();
      const verified = valid || response.status === 401 || response.status === 403;

      if (!valid && (response.status === 401 || response.status === 403)) {
        if (lerTokens().admin === token) limparToken('piro_admin_token');
      }
      return { valid, verified, expiresAt: valid ? expiresAt : null };
    } catch {
      return { valid: false, verified: false, expiresAt: null };
    }
  }

  function aplicarEstadoAutenticacao(state) {
    if (!state) return;
    const member = Boolean(state.member);
    const admin = Boolean(state.admin);
    nav.hidden = !(member || admin);
    if (adminLink) adminLink.hidden = !admin;
    if (groupLink) groupLink.hidden = !member;
    syncMenu(member,admin);
    syncCommercialEntry(state);

    authStateResolved = true;
    lastConfirmedAuthState = { member, admin };
    lastConfirmedTokens = lerTokens();

    const expiracoes = [];
    if (member) {
      const expiresAt = obterExpiracaoJwt(lastConfirmedTokens.user);
      if (expiresAt) expiracoes.push(expiresAt);
    }
    if (admin) {
      const expiresAt = obterExpiracaoJwt(lastConfirmedTokens.admin);
      if (expiresAt) expiracoes.push(expiresAt);
    }
    agendarNovaVerificacao(expiracoes);
  }

  async function verificarSessoes(force = false) {
    // Em páginas com auth-guard, reutiliza o estado publicado por ele e evita
    // uma segunda ida ao Render durante a mesma navegação.
    if (!force && window.TICO_AUTH_STATE) {
      aplicarEstadoAutenticacao(window.TICO_AUTH_STATE);
      return;
    }

    const sequence = ++verificationSequence;
    if (!authStateResolved) {
      nav.hidden = true;
      if (adminLink) adminLink.hidden = true;
      publishAuthState(false, false, true);
    }

    if (expirationTimer) {
      window.clearTimeout(expirationTimer);
      expirationTimer = null;
    }

    const tokens = lerTokens();
    if (!tokens.user && !tokens.admin) {
      authStateResolved = true;
      lastConfirmedAuthState = { member: false, admin: false };
      lastConfirmedTokens = { user: null, admin: null };
      nav.hidden = true;
      if (adminLink) adminLink.hidden = true;
      syncMenu(false,false);
      syncCommercialEntry({member:false,admin:false});
      publishAuthState(false, false);
      return;
    }

    const api = apiBase();
    const userPromise=verificarUsuario(api,tokens.user);
    window.TICO_USER_PROFILE_PROMISE=userPromise;
    const [userSession, adminSession] = await Promise.all([
      userPromise,
      verificarAdmin(api, tokens.admin),
    ]);

    if (sequence !== verificationSequence) return;
    const current = lerTokens();
    if ((current.user !== tokens.user && !(current.user === null && userSession.verified && !userSession.valid))
        || (current.admin !== tokens.admin && !(current.admin === null && adminSession.verified && !adminSession.valid))) {
      void verificarSessoes(true);
      return;
    }

    // Uma falha temporária/rede indisponível não equivale a logout. Mantém o
    // último estado confirmado apenas para o mesmo token que já foi validado.
    const memberAuthenticated = userSession.verified
      ? userSession.valid
      : Boolean(tokens.user && tokens.user === lastConfirmedTokens.user && lastConfirmedAuthState.member);
    const adminAuthenticated = adminSession.verified
      ? adminSession.valid
      : Boolean(tokens.admin && tokens.admin === lastConfirmedTokens.admin && lastConfirmedAuthState.admin);

    authStateResolved = true;
    lastConfirmedAuthState = { member: memberAuthenticated, admin: adminAuthenticated };
    if (userSession.verified) lastConfirmedTokens.user = userSession.valid ? tokens.user : null;
    if (adminSession.verified) lastConfirmedTokens.admin = adminSession.valid ? tokens.admin : null;

    nav.hidden = !(memberAuthenticated || adminAuthenticated);
    if (adminLink) adminLink.hidden = !adminAuthenticated;
    if (groupLink) groupLink.hidden = !memberAuthenticated;
    syncMenu(memberAuthenticated,adminAuthenticated);
    syncCommercialEntry({member:memberAuthenticated,admin:adminAuthenticated});
    publishAuthState(memberAuthenticated, adminAuthenticated);

    const expiracoes = [];
    if (memberAuthenticated && userSession.expiresAt) expiracoes.push(userSession.expiresAt);
    if (adminAuthenticated && adminSession.expiresAt) expiracoes.push(adminSession.expiresAt);
    agendarNovaVerificacao(expiracoes);
  }

  window.addEventListener('tico-session-verifying', event => {
    aplicarEstadoAutenticacao(event.detail);
  });
  window.addEventListener('tico-auth-state-change', event => {
    aplicarEstadoAutenticacao(event.detail);
  });
  window.addEventListener('tico-auth-session-changed', () => verificarSessoes(true));
  window.addEventListener('tico-admin-session-changed', () => verificarSessoes(true));
  window.addEventListener('pageshow', () => verificarSessoes(false));
  document.addEventListener('visibilitychange', () => {
    // A verificação inicial e o temporizador de expiração já validam o JWT.
    // Focar a aba não deve disparar outra chamada /user/me sem necessidade.
    if (!document.hidden) verificarSessoes(false);
  });

  if (window.TICO_AUTH_STATE) aplicarEstadoAutenticacao(window.TICO_AUTH_STATE);
  else verificarSessoes();
})();
