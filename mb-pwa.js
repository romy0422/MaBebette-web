(function(){
  // Offer installation only on phones and tablets, even if a PC window is narrow.
  var nav=window.navigator;
  var mobile=!!(nav.userAgentData&&nav.userAgentData.mobile)||/Android|iPhone|iPad|iPod|Windows Phone/i.test(nav.userAgent||'')||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1);
  window.mbMobileDevice=mobile;
  window.mbInstallPrompt=null;
  window.addEventListener('beforeinstallprompt',function(event){
    event.preventDefault();
    if(mobile){
      window.mbInstallPrompt=event;
      window.dispatchEvent(new Event('mb-install-ready'));
    }
  });
  window.addEventListener('appinstalled',function(){window.mbInstallPrompt=null;window.dispatchEvent(new Event('mb-install-ready'));});
  if(mobile){
    var manifest=document.createElement('link');manifest.rel='manifest';manifest.href='./manifest.webmanifest';document.head.appendChild(manifest);
    var icon=document.createElement('link');icon.rel='apple-touch-icon';icon.href='./mb-icon-192.png';document.head.appendChild(icon);
  }
  if('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./mb-sw.js',{scope:'./',updateViaCache:'none'}).catch(function(){});
  }
})();