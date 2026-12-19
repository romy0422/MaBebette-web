/* The existing member administration screen is rendered by Expo. Expose its
   professional moderation shortcut in the host navigation while that screen
   is displayed. The destination still checks the administrator role via RLS. */
(() => {
  const root=document.getElementById('root');
  const account=document.getElementById('partner-account-link');
  const admin=document.getElementById('partner-admin-link');
  const heading=document.getElementById('partner-nav-title');
  const description=document.getElementById('partner-nav-description');
  if(!root||!account||!admin)return;
  let queued=false;
  function refresh(){
    queued=false;
    const controls=Array.from(root.querySelectorAll('[role="button"],button')).map(node=>(node.textContent||'').trim());
    const inAdministration=controls.some(label=>/^Retour\s+à\s+MaBebett?e$/i.test(label))&&controls.some(label=>/^Déconnexion$/i.test(label));
    admin.hidden=!inAdministration;
    account.hidden=inAdministration;
    if(heading)heading.textContent=inAdministration?'Gestion des professionnels':'Professionnels animaliers';
    if(description)description.textContent=inAdministration?'Examinez et validez les fiches professionnelles.':'Vétérinaires, animaleries, toiletteurs et autres services pour vos animaux.';
  }
  const observer=new MutationObserver(()=>{
    if(queued)return;
    queued=true;
    requestAnimationFrame(refresh);
  });
  observer.observe(root,{childList:true,subtree:true,characterData:true});
  refresh();
})();
