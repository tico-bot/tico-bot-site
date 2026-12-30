'use strict';
(function(root) {
 const IDS = ['basic', 'support', 'community'];
 const MONTHS = [1, 2, 3, 6, 12];
 // Registry for all signed-in destinations. The legacy CheckoutNavigation
 // name remains an alias so checkout/subscriptions and earlier links keep working.
 const ROUTES = Object.freeze(Object.fromEntries([
  ['ranking','index.html','Ranking','chart-no-axes-combined','member','primary'],
  ['perfil','perfil.html','Perfil','user-round','member','primary'],
  ['buscar','buscar.html','Buscar','search','member','primary'],
  ['ppp','ppp.html','PPP','heart','member','primary'],
  ['jogos','Jogos/cassino.html','Jogos','gamepad-2','member','primary'],
  ['ticobox','ticobox.html','TicoBox','message-square','account','social'],
  ['criaturas','criaturas.html','Tico Criaturas','paw-print','account','social'],
  ['studio','studio.html','Tico Studio','image','account','social'],
  ['galeria','galeria.html','Galeria de figurinhas','image','account','social'],
  ['agenda','agenda.html','Minha agenda','clock-3','account','account'],
  ['progresso','progresso.html','Meu progresso','trophy','account','account'],
  ['grupos','grupos.html','Meus grupos','users-round','account','account'],
  ['assinaturas','assinaturas.html','Assinaturas','wallet','account','account'],
  ['suporte','suporte.html','Suporte','message-circle-heart','account','account'],
  ['contratar','contratar.html','Contratar','wallet','account','destination'],
  ['corrida','Jogos/corrida.html','Corrida','gamepad-2','member','destination'],
  ['minas','Jogos/minas.html','Minas','gamepad-2','member','destination'],
  ['slots','Jogos/slots.html','Slots','gamepad-2','member','destination'],
  ['cara-ou-coroa','Jogos/cara-ou-coroa.html','Cara ou Coroa','gamepad-2','member','destination'],
  ['admin','admin.html','Admin','shield-check','admin','admin'],
  ['apresentacao','tico.html','Conheça o Tico','bot','public','public'],
  ['funcionalidades','funcionalidades.html','Funcionalidades','sliders-horizontal','public','public'],
  ['comandos','comandos.html','Comandos','message-square','public','public'],
  ['planos','planos.html','Planos','wallet','public','public'],
  ['status','status.html','Status do Tico','clock-3','public','public'],
  ['experimentar','experimentar.html','Experimente o Tico','play','public','public'],
  ['novidades','novidades.html','Novidades','clock-3','public','public'],
  ['juridico','juridico.html','Central Jurídica','shield-check','public','public'],
  ['termos','termos.html','Termos de Uso','shield-check','public','destination'],
  ['privacidade','privacidade.html','Política de Privacidade','shield-check','public','destination'],
  ['politica-assinaturas','politica-assinaturas.html','Política de Assinaturas','wallet','public','destination'],
  ['diretrizes','diretrizes.html','Diretrizes da Comunidade','users-round','public','destination'],
  ['cookies','cookies.html','Cookies e Armazenamento','sliders-horizontal','public','destination'],
  ['seguranca','seguranca.html','Segurança e Proteção de Menores','shield-check','public','destination'],
 ].map(([key,href,label,icon,access,section])=>[key,Object.freeze({key,href,label,icon,access,section})])));
 const primaryRoutes = Object.freeze(Object.values(ROUTES).filter(r=>r.section==='primary'));
 const menuRoutes = Object.freeze(Object.values(ROUTES).filter(r=>['social','account','admin','public'].includes(r.section)));
 function routeForPath(pathname) {
  const path = String(pathname||'').toLowerCase();
  const route = Object.values(ROUTES).find(r=>path==='/' + r.href.toLowerCase() || path.endsWith('/'+r.href.toLowerCase()) || path===r.href.toLowerCase());
  return route || (path.endsWith('/') ? ROUTES.ranking : null);
 }
 function inGames(pathname) { return /(?:^|\/)jogos\//i.test(String(pathname||'')); }
 function relativeHref(pathname, routeKey) {
  if (!Object.hasOwn(ROUTES,routeKey)) return null;
  return (inGames(pathname)?'../':'')+ROUTES[routeKey].href;
 }
 function returnable(key){ return Object.hasOwn(ROUTES,key) && ['member','account'].includes(ROUTES[key].access); }
 function loginForPage(pathname,search) {
  const route = routeForPath(pathname);
  const prefix=inGames(pathname)?'../':'';
  if(!route || !returnable(route.key)) return prefix+'login.html';
  if(route.key==='contratar') return prefix+login(search);
  if(route.key==='assinaturas') return prefix+subscriptionsLogin();
  return prefix+'login.html?continuar='+encodeURIComponent(route.key);
 }
 function authLink(page,search){
  if(!['login.html','cadastro.html','recuperar.html'].includes(page))return 'login.html';
  const key=new URLSearchParams(search||'').get('continuar');
  if(!returnable(key))return page;
  if(key==='contratar')return login(search,forceLogin(search)).replace(/^login\.html/,page);
  if(key==='assinaturas')return subscriptionsLogin(forceLogin(search)).replace(/^login\.html/,page);
  return page+'?continuar='+encodeURIComponent(key);
 }
 function connectAuthLinks(doc,search){
  for(const page of ['login.html','cadastro.html','recuperar.html']){
   for(const link of doc.querySelectorAll('a[href="'+page+'"]')) link.setAttribute('href',authLink(page,search));
  }
 }
 function navVisibility(route,state,normalAccount){
  if(route.access==='admin')return state.admin===true;
  if(route.access==='public')return true;
  if(route.access==='account')return state.member===true&&normalAccount===true;
  // A sessão admin isolada mantém os cinco atalhos de navegação.
  // A visibilidade de links não concede sessão de membro nem altera a autorização das APIs.
  if(route.section==='primary')return state.member===true||state.admin===true;
  return state.member===true;
 }
 function selection(search) {
  const params = new URLSearchParams(search || '');
  const plan = params.get('plano'), months = Number(params.get('periodo'));
  return {plan: IDS.includes(plan) ? plan : 'basic', months: MONTHS.includes(months) ? months : 1};
 }
 function orderId(search) {
  const id=new URLSearchParams(search||'').get('pedido');
  return typeof id==='string'&&/^TK-[A-Z0-9]{8}$/.test(id)?id:null;
 }
 function orderHref(id) { return orderId('?pedido='+encodeURIComponent(id))?'contratar.html?pedido='+encodeURIComponent(id):null; }
 function checkout(search) {
  const order=orderId(search);if(order)return orderHref(order);
  const {plan, months} = selection(search);
  return 'contratar.html?plano=' + plan + '&periodo=' + months;
 }
 function login(search, force = false) {
  const order=orderId(search);if(order)return 'login.html?continuar=contratar&pedido='+encodeURIComponent(order)+(force?'&reauth=1':'');
  const {plan, months} = selection(search);
  return 'login.html?continuar=contratar&plano=' + plan + '&periodo=' + months + (force ? '&reauth=1' : '');
 }
 function continuation(search) {
  const params = new URLSearchParams(search || '');
  const key=params.get('continuar');
  if(key==='contratar')return checkout(search);
  return returnable(key)?ROUTES[key].href:'perfil.html';
 }
 function forceLogin(search) {
  const params = new URLSearchParams(search || '');
  return ['contratar','assinaturas'].includes(params.get('continuar')) && params.get('reauth') === '1';
 }
 function subscriptionsLogin(force=false){return 'login.html?continuar=assinaturas'+(force?'&reauth=1':'');}
 async function stableKey(win,selection){
  const fingerprint=Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(selection))))).map(n=>n.toString(16).padStart(2,'0')).join('');
  const storeKey='tico_checkout_req_'+fingerprint;
  let key=null;try{key=win.sessionStorage.getItem(storeKey)}catch{}
  if(!key){
   const random=win.crypto.getRandomValues(new Uint8Array(16));
   key=Array.from(random).map(n=>n.toString(16).padStart(2,'0')).join('');
   try{win.sessionStorage.setItem(storeKey,key)}catch{}
  }
  return {key,storeKey};
 }
 const api = Object.freeze({selection, checkout, login, continuation, forceLogin,orderId,orderHref,subscriptionsLogin,stableKey,ROUTES,primaryRoutes,menuRoutes,routeForPath,relativeHref,loginForPage,authLink,connectAuthLinks,navVisibility});
 if(typeof module === 'object' && module.exports) module.exports = api;
 else { root.TicoNavigation = api; root.TicoCheckoutNavigation = api; }
})(typeof window !== 'undefined' ? window : null);
