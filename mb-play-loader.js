(function () {
  var root=document.getElementById('root'), splash=document.getElementById('mb-initial-loading');
  var installed=window.mbMobileDevice===true&&((window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true);
  var observer,done=false,scheduled=false,watchdog;
  function hide(){if(done)return;done=true;clearTimeout(watchdog);if(observer)observer.disconnect();if(splash)splash.remove();}
  function mounted(){
    if(done||scheduled||!root.firstElementChild)return;
    scheduled=true;if(observer)observer.disconnect();
    if(!installed){hide();return;}
    function show(){
      if(document.visibilityState==='hidden'){document.addEventListener('visibilitychange',function visible(){if(document.visibilityState!=='hidden'){document.removeEventListener('visibilitychange',visible);show();}});return;}
      requestAnimationFrame(function(){requestAnimationFrame(function(){setTimeout(hide,850);});});
    }
    show();
  }
  observer=new MutationObserver(mounted);observer.observe(root,{childList:true});
  watchdog=setTimeout(function(){hide();if(!root.firstChild)root.textContent='Chargement impossible. Actualise la page.';},20000);
  var desktop=window.matchMedia&&window.matchMedia('(min-width: 1100px)').matches;
  var script=document.createElement('script');script.src=desktop?'./app-splash-desktop.js':'./app-splash-mobile.js';script.async=false;
  script.onerror=function(){hide();root.textContent='Chargement impossible. Actualise la page.';};
  document.body.appendChild(script);
})();