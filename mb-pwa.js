(function(){
  window.addEventListener('beforeinstallprompt', function(event){
    event.preventDefault();
    window.mbInstallPrompt=event;
    window.dispatchEvent(new Event('mb-install-ready'));
  });
  window.addEventListener('appinstalled',function(){window.mbInstallPrompt=null;window.dispatchEvent(new Event('mb-install-ready'));});
  if('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./mb-sw.js',{scope:'./'}).catch(function(){});
  }
})();
