/* MaBebete — Turnstile client. The private key is configured only in Supabase. */
(function(){
 'use strict';
 const sitekey='0x4AAAAAAG4KAR-eVSBIqKix';
 let loading=null;
 function load(){
  if(window.turnstile?.render)return Promise.resolve(window.turnstile);
  if(loading)return loading;
  loading=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
   script.async=true;
   const timer=setTimeout(()=>{script.remove();reject(new Error('Délai de vérification dépassé.'))},20000);
   script.onload=()=>{clearTimeout(timer);if(window.turnstile?.render)resolve(window.turnstile);else reject(new Error('Vérification indisponible.'))};
   script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('Vérification indisponible.'))};
   document.head.appendChild(script);
  }).catch(e=>{loading=null;throw e});
  return loading;
 }
 function mount(container,onToken,onStatus){
  let active=true,widget=null,attempt=0;
  function status(s){if(active)onStatus(s)}
  function token(t){if(active)onToken(t)}
  function reset(){
   if(!active)return;
   token(null);status('loading');
   if(widget!==null){try{window.turnstile.reset(widget);return}catch{}}
   start();
  }
  async function start(){
   const seq=++attempt;token(null);status('loading');
   try{
    const api=await load();
    if(!active||seq!==attempt||!container.isConnected)return;
    if(widget!==null){try{api.remove(widget)}catch{}widget=null}
    widget=api.render(container,{
     sitekey, theme:'light', size:container.clientWidth>=300?'flexible':'compact',
     'response-field':false,
     callback:t=>{if(seq===attempt){token(t);status('verified')}},
     'expired-callback':()=>{if(seq===attempt){token(null);status('loading')}},
     'error-callback':()=>{if(seq===attempt){token(null);status('error')}},
     'timeout-callback':()=>{if(seq===attempt){token(null);status('error')}}
    });
   }catch{if(seq===attempt){token(null);status('error')}}
  }
  start();
  return {reset,destroy(){active=false;attempt++;if(widget!==null){try{window.turnstile.remove(widget)}catch{}}widget=null}};
 }
 window.MBCaptcha=Object.freeze({mount});
})();
