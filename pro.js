'use strict';
(() => {
const app=document.querySelector('#app'), feedback=document.querySelector('#feedback');
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const categories=['Animalerie','Vétérinaire','Toilettage','Éducation canine','Pension / garde','Association / refuge','Éleveur','Autre'];
const statuses={pending:'En attente de validation',approved:'Partenaire vérifié',rejected:'Demande à corriger',suspended:'Suspendu'};
const kinds={promotion:'Promotion',event:'Événement',news:'Actualité'};
const metrics={impression:'Affichages',visit:'Visites de fiche',click:'Clics de contact',contact:'Conversations ouvertes',promotion:'Promotions consultées'};
const slots=['logo','cover',...Array.from({length:10},(_,i)=>'gallery'+(i+1))];
if(!window.supabase?.createClient){app.innerHTML='<div class="error">La connexion à MaBebete est indisponible. Actualisez la page.</div>';return}
const db=window.supabase.createClient(window.MABEBETE_PRO_CONFIG.url,window.MABEBETE_PRO_CONFIG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let user=null, own=null, admin=false, member=false, page='directory', selected=null, currentThread=null, generation=0, refreshTimer=null;
let accountSection='home', adminSection='pending', authMode='login', authTarget='account';
let captchaHandle=null,captchaToken=null;
function destroyCaptcha(){captchaHandle?.destroy();captchaHandle=null;captchaToken=null}
function mountCaptcha(){const host=app.querySelector('#pro-captcha'),label=app.querySelector('#pro-captcha-status'),retry=app.querySelector('#pro-captcha-retry');if(!host||!label)return;const setStatus=s=>{label.textContent=s==='verified'?'✓ Vérification anti-robot réussie':s==='error'?'Vérification indisponible. Réessayez.':'Vérification anti-robot…';retry.hidden=s!=='error'};if(!window.MBCaptcha){setStatus('error');return}captchaHandle=window.MBCaptcha.mount(host,t=>{captchaToken=t},setStatus);retry.addEventListener('click',()=>captchaHandle?.reset())}
function takeCaptcha(){if(!captchaToken)throw Error('Terminez la vérification anti-robot.');const token=captchaToken,handle=captchaHandle;captchaToken=null;return {token,reset:()=>handle?.reset()}}
const filters={query:'',city:'',category:'',radius:'',origin:null};
const bucket=db.storage.from('mabebete-pro');
const checked=r=>{if(r.error)throw new Error(r.error.message);return r.data};
const msg=(s,type='success')=>{feedback.textContent=s;feedback.className=s?type:''};
const empty=s=>'<div class="empty muted">'+E(s)+'</div>';
const opt=(values,sel='')=>values.map(v=>'<option value="'+E(v)+'" '+(v===sel?'selected':'')+'>'+E(v)+'</option>').join('');
const field=(name,label,value='',attrs='',type='text')=>'<label class="field"><span>'+E(label)+'</span><input name="'+name+'" type="'+type+'" value="'+E(value)+'" '+attrs+'></label>';
const area=(name,label,value='',max=1500)=>'<label class="field"><span>'+E(label)+'</span><textarea name="'+name+'" maxlength="'+max+'">'+E(value)+'</textarea></label>';
const date=s=>s?new Date(s).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}):'';
const initials=s=>String(s||'P').split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('');
const action=(label,name,id='',cls='secondary')=>'<button type="button" class="'+cls+'" data-act="'+name+'" data-id="'+E(id)+'">'+E(label)+'</button>';
const badge=p=>'<span class="tag '+(p.status==='approved'?'verified':'')+'">'+E(statuses[p.status]||p.status)+'</span>';
const textblock=s=>'<p class="textblock">'+E(s)+'</p>';
const link=(url,label,id)=>safeUrl(url)?'<a class="btn secondary" data-track="'+E(id)+'" href="'+E(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+E(label)+'</a>':'';
async function sync(){
  const session=checked(await db.auth.getSession());user=session.session?.user||null; own=null;admin=false;member=false;
  if(user){
    const results=await Promise.all([db.from('pro_profiles').select('*').eq('user_id',user.id).maybeSingle(),db.from('admin_members').select('user_id').eq('user_id',user.id).maybeSingle(),db.from('profiles').select('id').eq('id',user.id).maybeSingle()]);
    own=checked(results[0]);admin=!!checked(results[1]);member=!!checked(results[2]);
  }
  document.querySelector('#identity').textContent=user?'Connecté':'';
  document.querySelector('[data-page="admin"]').hidden=!admin;
  document.querySelector('#authButton').textContent=user?'Déconnexion':'Connexion';
}
function stats(id,metric){if(user&&user.id!==id)return db.from('pro_stats').insert({pro_id:id,metric}).then(()=>{}).catch(()=>{});return Promise.resolve()}
function setNav(){
 document.body.dataset.page=page;
 const active=page==='detail'?'directory':page==='admin-detail'?'admin':page==='thread'?'messages':page;
 document.querySelectorAll('.nav button').forEach(b=>{const on=b.dataset.page===active;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
}
async function navigate(p,id=null){clearInterval(refreshTimer);refreshTimer=null;
 if(p==='auth'&&page!=='auth')authTarget=['admin','admin-detail'].includes(page)?'admin':page==='messages'||page==='thread'?'messages':'account';
 page=p;selected=id;generation++;msg('');setNav();window.scrollTo(0,0);
 const route=['directory','account','messages','admin'].includes(p)?p:p==='admin-detail'?'admin':null;
 if(route){const u=new URL(location.href);if(route==='directory')u.searchParams.delete('view');else u.searchParams.set('view',route);history.replaceState(null,'',u)}
 await render()
}
async function render(){const g=++generation;destroyCaptcha();app.innerHTML='<p class="muted">Chargement…</p>';try{
 let html;
 if(page==='directory') html=await directory();
 else if(page==='detail')html=await detail(selected);
 else if(page==='account')html=await account();
 else if(page==='messages')html=await messages();
 else if(page==='thread')html=await conversation(selected);
 else if(page==='admin')html=await adminPage();
 else if(page==='admin-detail')html=await adminDetail(selected);
 else html=auth();
 if(g!==generation)return;
 app.innerHTML=html;mountCaptcha();hydratePhotos(g);
 if(page==='thread'){const box=app.querySelector('.thread');if(box)box.scrollTop=box.scrollHeight;refreshTimer=setInterval(()=>refreshThread(g),12000)}
 }catch(e){if(g===generation)app.innerHTML='<div class="error">'+E(e.message||'Une erreur est survenue.')+'</div>'+action('Réessayer','reload')}
}
async function hydratePhotos(g){for(const img of app.querySelectorAll('[data-photo]')){
 const path=img.dataset.photo;if(!path)continue;
 bucket.createSignedUrl(path,300).then(r=>{if(g===generation&&!r.error&&r.data?.signedUrl&&img.isConnected){const pic=document.createElement('img');pic.alt=img.dataset.alt||'Photo professionnelle';pic.src=r.data.signedUrl;pic.loading='lazy';pic.onerror=()=>pic.remove();img.replaceChildren(pic)}}).catch(()=>{});
}}
function avatar(p){return '<div class="avatar" data-photo="'+E(p.user_id)+'/logo.jpg" data-alt="Logo">'+E(initials(p.business_name))+'</div>'}
async function photos(id){const r=await bucket.list(id,{limit:30});return r.error?[]:r.data.map(x=>x.name)}
async function geocode(postcode,city){
 try{const u=new URL('https://geo.api.gouv.fr/communes');u.searchParams.set(postcode?'codePostal':'nom',postcode||city);u.searchParams.set('fields','nom,centre,codesPostaux');const res=await fetch(u);if(!res.ok)return null;const arr=await res.json();const normal=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();const c=arr.find(x=>normal(x.nom)===normal(city))||(arr.length===1?arr[0]:null);const xy=c?.centre?.coordinates;return xy?{latitude:xy[1],longitude:xy[0]}:null}catch{return null}
}
function distance(a,b){const rad=Math.PI/180,dlat=(b.latitude-a.latitude)*rad,dlon=(b.longitude-a.longitude)*rad;return 6371*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dlon/2)**2)))}
function hash(v){let h=2166136261;for(let i=0;i<v.length;i++)h=Math.imul(h^v.charCodeAt(i),16777619);h=Math.imul(h^(h>>>16),2246822507);return (h^(h>>>13))>>>0}
async function directory(){
 const rows=checked(await db.from('pro_profiles').select('*').eq('status','approved').order('business_name').limit(1000));
 const q=filters.query.toLowerCase(), city=filters.city.toLowerCase();
 let list=rows.filter(p=>(!q||[p.business_name,p.description,p.services].some(x=>(x||'').toLowerCase().includes(q)))&&(!filters.category||p.category===filters.category)&&(!city||filters.radius||p.city.toLowerCase().includes(city)||p.postcode.includes(city)));
 if(filters.radius&&filters.origin)list=list.filter(p=>p.latitude!=null&&p.longitude!=null&&distance(filters.origin,p)<=Number(filters.radius)).sort((a,b)=>distance(filters.origin,a)-distance(filters.origin,b));
 else{const seed=Math.floor(Date.now()/86400000);list.sort((a,b)=>hash(seed+':'+a.user_id)-hash(seed+':'+b.user_id))}
 list=list.slice(0,100);
 list.forEach(p=>stats(p.user_id,'impression'));
 const search='<section class="card directory-filter"><h2>Rechercher un professionnel</h2><form id="filters"><div class="directory-fields">'+field('query','Nom ou service',filters.query,'placeholder="Toilettage, vétérinaire…"')+field('city','Ville ou code postal',filters.city,'placeholder="Valenciennes ou 59300"')+'<label class="field">Type de professionnel<select name="category"><option value="">Tous les métiers</option>'+opt(categories,filters.category)+'</select></label><label class="field">Rayon de recherche<select name="radius"><option value="">Ville uniquement / toutes</option>'+['5','10','25','50','100'].map(v=>'<option value="'+v+'" '+(v===filters.radius?'selected':'')+'>'+v+' km</option>').join('')+'</select></label></div><div class="search-actions"><button>Rechercher</button>'+action('Réinitialiser','resetfilters')+'</div></form></section>';
 const proCallout='<aside class="card pro-callout"><h3>Vous êtes professionnel ?</h3><p class="muted">Présentez gratuitement votre établissement aux propriétaires d’animaux.</p>'+action('Créer ou gérer ma fiche pro','account','','secondary')+'</aside>';
 const result='<section class="directory-results"><div class="results-heading"><div><h2>Professionnels vérifiés</h2><p class="muted">'+(list.length===1?'1 professionnel trouvé':list.length+' professionnels trouvés')+(filters.radius&&filters.origin?' · distance à vol d’oiseau':'')+'</p></div></div><div class="grid directory-cards">'+(list.length?list.map(p=>'<article class="card professional-card"><div class="row">'+avatar(p)+'<div><h3>'+E(p.business_name)+'</h3>'+badge(p)+'</div></div><p class="muted">'+E(p.category)+' · '+E(p.city)+(filters.origin&&filters.radius?' · '+Math.round(distance(filters.origin,p))+' km':'')+'</p><p>'+E((p.description||p.services||'Découvrez ce professionnel.').slice(0,155))+'</p>'+action('Voir la fiche professionnelle','detail',p.user_id,'')+'</article>').join(''):empty(rows.length?'Aucun professionnel ne correspond à ces critères. Essayez une autre ville ou élargissez votre recherche.':'Aucun professionnel vérifié n’est encore inscrit.'))+'</div></section>';
 return '<div class="directory-layout"><div class="directory-sidebar">'+search+proCallout+'</div>'+result+'</div>';
}
async function detail(id){
 const p=checked(await db.from('pro_profiles').select('*').eq('user_id',id).maybeSingle());if(!p||p.status!=='approved')return empty('Cette fiche n’est pas publiée.')+action('Retour','directory');
 const posts=checked(await db.from('pro_posts').select('*').eq('pro_id',id).order('created_at',{ascending:false}));
 const images=await photos(id), gallery=images.filter(n=>/^gallery(?:[1-9]|10)\.jpg$/.test(n)).sort((a,b)=>parseInt(a.slice(7))-parseInt(b.slice(7)));
 const joined=user&&member?checked(await db.from('pro_event_attendees').select('post_id').eq('member_id',user.id)):[];
 stats(id,'visit');
 return action('← Trouver un professionnel','directory')+'<article class="card" style="margin-top:14px">'+(images.includes('cover.jpg')?'<div class="cover" data-photo="'+E(id)+'/cover.jpg"></div>':'')+'<div class="row">'+avatar(p)+'<div><h2>'+E(p.business_name)+'</h2>'+badge(p)+'</div></div><p class="muted">'+E(p.category)+' · '+E(p.city)+' '+E(p.postcode)+' · SIRET '+E(p.siret)+'</p>'+textblock(p.description)+'<div class="row">'+action('Contacter','contact',id,'')+link(p.website,'Site internet',id)+link(p.social,'Réseaux sociaux',id)+(p.phone?'<a class="btn secondary" data-track="'+E(id)+'" href="tel:'+E(p.phone.replace(/[^+0-9]/g,''))+'">'+E(p.phone)+'</a>':'')+'</div></article><div class="grid"><section class="card"><h3>Prestations et tarifs</h3>'+textblock(p.services||'Non renseignés')+'</section><section class="card"><h3>Horaires et adresse</h3>'+textblock(p.hours||'Horaires non renseignés')+textblock(p.address||p.city)+'</section></div>'+(gallery.length?'<section class="card" style="margin-top:16px"><h3>Galerie</h3><div class="photogrid">'+gallery.map(n=>'<div class="photo" data-photo="'+E(id+'/'+n)+'"></div>').join('')+'</div></section>':'')+'<section class="card" style="margin-top:16px"><h3>Promotions, événements et actualités</h3>'+(posts.filter(x=>!x.ends_at||new Date(x.ends_at)>new Date()).filter(x=>x.kind!=='event'||new Date(x.starts_at)>new Date()).map(x=>postCard(x,false,joined.some(j=>j.post_id===x.id))).join('')||'<p class="muted">Aucune publication pour le moment.</p>')+'</section>'+(user&&user.id!==id?'<details class="card"><summary>Signaler cette fiche</summary><form id="report" data-id="'+E(id)+'">'+area('reason','Motif','',1000)+'<button>Envoyer le signalement</button></form></details>':'');
}
function postCard(x,edit=false,joined=false){return '<div class="card"><div class="row spread"><span class="tag">'+E(kinds[x.kind])+'</span><span class="muted">'+E(date(x.created_at))+'</span></div><h3 style="margin-top:9px">'+E(x.title)+'</h3>'+textblock(x.body)+(x.starts_at?'<p class="muted">Début : '+E(date(x.starts_at))+'</p>':'')+(x.ends_at?'<p class="muted">Fin : '+E(date(x.ends_at))+'</p>':'')+(x.location?'<p>Lieu : '+E(x.location)+'</p>':'')+(edit?action('Supprimer','deletepost',x.id,'danger')+(x.kind==='event'?action('Participants','attendees',x.id):''):(x.kind==='event'&&new Date(x.starts_at)>new Date()?action(joined?'Annuler ma participation':'Participer',joined?'leave':'join',x.id,''):'')+(x.kind==='promotion'?action('Conditions de l’offre','promotion',x.pro_id):''))+'</div>'}
function auth(target=authTarget){
 authTarget=target;
 const restricted=target==='admin';
 const signup=!restricted&&authMode==='signup';
 return '<section class="card limit auth-card"><h2>'+(restricted?'Connexion administrateur':signup?'Créer mon compte':'Connexion à MaBebete')+'</h2><p class="muted">'+(restricted?'Connectez-vous avec votre compte administrateur habituel.':signup?'Votre compte professionnel est gratuit.':'Utilisez votre compte MaBebete habituel.')+'</p>'+(restricted?'':'<div class="switcher" aria-label="Connexion ou inscription">'+action('Connexion','authmode','login',!signup?'selected':'secondary')+action('Inscription','authmode','signup',signup?'selected':'secondary')+'</div>')+'<form id="login">'+field('email','Adresse e-mail','','required autocomplete="email"','email')+field('password','Mot de passe','','required '+(signup?'minlength="8" autocomplete="new-password"':'autocomplete="current-password"'),'password')+(signup?'<label class="check"><input type="checkbox" name="accept" required><span>J’ai 18 ans ou plus et j’accepte les <a href="./cgu.html" target="_blank" rel="noopener">CGU</a> et la <a href="./confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>.</span></label>':'')+'<div id="pro-captcha" style="width:100%"></div><p id="pro-captcha-status" class="muted" aria-live="polite">Vérification anti-robot…</p><button id="pro-captcha-retry" type="button" class="secondary" hidden>Réessayer la vérification</button><button class="full" name="mode" value="'+(signup?'signup':'login')+'">'+(signup?'Créer mon compte':'Se connecter')+'</button></form></section>';
}
function profileForm(p={}){
 const existing=!!p.user_id;
 const identity='<div class="fields">'+field('business_name','Nom de l’établissement',p.business_name,'required minlength="2" maxlength="100"')+field('siret','SIRET (14 chiffres)',p.siret,'required pattern="[0-9]{14}" inputmode="numeric"')+'<label class="field">Métier<select name="category" required><option value="" disabled '+(!p.category?'selected':'')+'>Choisir un métier</option>'+opt(categories,p.category)+'</select></label>'+field('city','Ville',p.city,'required maxlength="100"')+field('postcode','Code postal',p.postcode,'required pattern="[0-9]{5}" inputmode="numeric"')+'</div>';
 const more=existing?'<h3 class="form-group-title">Coordonnées publiques</h3><div class="fields">'+field('address','Adresse professionnelle',p.address,'maxlength="200"')+field('phone','Téléphone professionnel',p.phone,'maxlength="40"','tel')+field('website','Site web',p.website,'maxlength="300"','url')+field('social','Lien vers un réseau social',p.social,'maxlength="300"','url')+'</div><h3 class="form-group-title">À propos de votre activité</h3>'+area('description','Présentation publique',p.description)+area('services','Prestations et tarifs',p.services)+area('hours','Horaires',p.hours,600):'';
 return '<form id="profile">'+identity+more+'<label class="check"><input name="professional" type="checkbox" required '+(existing?'checked':'')+'><span>Je représente cette entreprise, j’ai 18 ans ou plus et je m’engage à publier des informations exactes et à respecter les autres professionnels.</span></label><button class="full">'+(existing?'Enregistrer les modifications':'Envoyer ma demande')+'</button></form>';
}
const accountSections=[['home','Accueil'],['profile','Ma fiche'],['photos','Photos'],['posts','Publications'],['stats','Statistiques']];
function subnav(sections,current,act){return '<div class="section-nav" aria-label="Rubriques">'+sections.map(([key,label])=>'<button type="button" class="'+(key===current?'selected':'secondary')+'" data-act="'+act+'" data-id="'+E(key)+'" '+(key===current?'aria-current="page"':'')+'>'+E(label)+'</button>').join('')+'</div>'}
function shortcut(title,description,key,act='accountsection'){return '<button class="shortcut" type="button" data-act="'+act+'" data-id="'+E(key)+'"><span><strong>'+E(title)+'</strong><small>'+E(description)+'</small></span><span class="arrow" aria-hidden="true">›</span></button>'}
function statusInfo(p){
 if(p.status==='approved')return '<div class="statusline approved"><span class="status-dot"></span><div><strong>Votre fiche est publiée</strong><small>Les membres peuvent vous trouver et vous contacter.</small></div></div>';
 if(p.status==='rejected')return '<div class="statusline pending"><span class="status-dot"></span><div><strong>Demande à corriger</strong><small>Vérifiez votre SIRET et les informations de votre fiche, puis enregistrez-la pour une nouvelle validation.</small></div></div>';
 return '<div class="statusline pending"><span class="status-dot"></span><div><strong>En attente de validation</strong><small>Votre fiche est privée pour le moment. Vous pouvez déjà la compléter.</small></div></div>';
}
async function account(){
 if(!user)return auth('account');
 if(!own)return '<section class="card limit"><h2>Inscrire mon entreprise</h2><p class="muted">Renseignez ces cinq informations. Vous pourrez compléter votre fiche et vos photos ensuite.</p>'+profileForm()+'</section>';
 if(own.status==='suspended')return '<div class="card warning"><h2>Compte suspendu</h2><p>Votre fiche n’est plus visible. Contactez l’administration du site.</p></div>';
 let result='<section class="account-heading"><div class="row spread"><div><p class="eyebrow">Mon espace professionnel</p><h2>'+E(own.business_name)+'</h2></div>'+(own.status==='approved'?action('Voir ma fiche publique','detail',own.user_id):'')+'</div>'+statusInfo(own)+'</section>'+(accountSection==='home'?'':subnav(accountSections,accountSection,'accountsection'));
 const approved=own.status==='approved';
 if(accountSection==='home'){
  result+='<div class="shortcut-grid">'+shortcut('Ma fiche','Coordonnées, présentation, horaires et tarifs','profile')+shortcut('Photos','Logo, couverture et galerie','photos')+shortcut('Publications','Actualités, promotions et événements','posts')+shortcut('Messages','Lire et répondre aux membres','','messages')+shortcut('Statistiques','Visites, affichages et contacts','stats')+'</div>';

 }
 if(accountSection==='profile') result+='<section class="card"><h3>Ma fiche</h3><p class="muted">Un changement de nom ou de SIRET déclenche une nouvelle validation.</p>'+profileForm(own)+'</section><details class="card"><summary>Supprimer mon espace professionnel</summary><p class="muted">Cette action supprime la fiche et ses publications, statistiques et conversations pro. Le compte membre reste disponible.</p>'+action('Supprimer ma fiche','deleteprofile','','danger')+'</details>';
 if(accountSection==='photos'){
   const images=await photos(own.user_id);
   result+='<section class="card"><h3>Mes photos</h3><p class="muted">JPEG, PNG ou WebP. Les images sont automatiquement redimensionnées.</p><div class="photogrid">'+slots.map((s,i)=>'<div class="photoslot"><div class="photo" '+(images.includes(s+'.jpg')?'data-photo="'+E(user.id+'/'+s+'.jpg')+'"':'')+'>'+E(s==='logo'?'Logo':s==='cover'?'Couverture':'Photo '+(i-1))+'</div><label class="field"><span>'+E(s==='logo'?'Logo':s==='cover'?'Couverture':'Photo '+(i-1))+'</span><input type="file" accept="image/jpeg,image/png,image/webp" data-slot="'+s+'"></label>'+(images.includes(s+'.jpg')?action('Retirer','removephoto',s,'danger'):'')+'</div>').join('')+'</div></section>';
 }
 if(accountSection==='posts'){
  if(!approved)result+=empty('Vous pourrez publier des offres, des événements et des actualités après la validation de votre fiche.');
  else{
   const posts=checked(await db.from('pro_posts').select('*').eq('pro_id',user.id).order('created_at',{ascending:false}));
   result+='<section class="card"><h3>Nouvelle publication</h3><form id="post"><div class="fields"><label class="field">Type<select name="kind">'+Object.entries(kinds).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'+field('title','Titre','','required minlength="3" maxlength="100"')+'</div>'+area('body','Description','',2000)+'<details class="optional-fields"><summary>Dates et lieu</summary><div class="fields">'+field('starts_at','Début (obligatoire pour un événement)','','','datetime-local')+field('ends_at','Fin (facultative)','','','datetime-local')+field('location','Lieu','','maxlength="200"')+'</div></details><button class="full">Publier</button></form></section><h3>Mes publications</h3>'+(posts.map(x=>postCard(x,true)).join('')||empty('Pas encore de publication.'));
  }
 }
 if(accountSection==='stats'){
  if(!approved)result+=empty('Les statistiques seront disponibles après la validation de votre fiche.');
  else{
   const counts=checked(await db.from('pro_metric_totals').select('metric,total').eq('pro_id',user.id));
   const totals=Object.fromEntries(counts.map(x=>[x.metric,x.total]));
   result+='<section class="card"><h3>Statistiques de ma fiche</h3><p class="muted">Interactions de membres connectés, uniques par type et par jour.</p><div class="stats">'+Object.entries(metrics).map(([k,v])=>'<div class="stat"><strong>'+E(totals[k]||0)+'</strong><span class="muted">'+E(v)+'</span></div>').join('')+'</div></section>';
  }
 }
 return result;
}
async function messages(){
 if(!user)return auth('messages');
 const threads=checked(await db.from('pro_threads').select('id,pro_id,member_id,created_at').order('created_at',{ascending:false}));
 if(!threads.length)return '<h2>Messagerie professionnelle</h2>'+empty('Aucune conversation. Les membres peuvent contacter les partenaires depuis leur fiche.')+action('Trouver un professionnel','directory');
 const partners=checked(await db.from('pro_profiles').select('user_id,business_name').in('user_id',[...new Set(threads.map(t=>t.pro_id))]));
 const members=checked(await db.from('profiles').select('id,display_name').in('id',[...new Set(threads.map(t=>t.member_id))]));
 return '<h2>Messagerie professionnelle</h2>'+threads.map(t=>'<div class="card row spread"><div><h3>'+E(t.pro_id===user.id?members.find(m=>m.id===t.member_id)?.display_name||'Membre':partners.find(p=>p.user_id===t.pro_id)?.business_name||'Partenaire')+'</h3><span class="muted">'+E(date(t.created_at))+'</span></div>'+action('Ouvrir','thread',t.id,'')+'</div>').join('');
}
async function loadMessages(id){return checked(await db.from('pro_messages').select('id,sender_id,body,created_at').eq('thread_id',id).order('created_at',{ascending:false}).limit(150)).reverse()}
function bubbles(rows){return rows.map(x=>'<div class="bubble '+(x.sender_id===user.id?'mine':'')+'">'+E(x.body)+'<small>'+E(date(x.created_at))+'</small></div>').join('')||'<p class="muted">Envoyez votre premier message.</p>'}
async function conversation(id){if(!user)return auth('messages');const t=checked(await db.from('pro_threads').select('*').eq('id',id).maybeSingle());if(!t)return empty('Cette conversation n’est plus disponible.');const rows=await loadMessages(id);currentThread=id;return action('← Messages','messages')+'<section class="card" style="margin-top:14px"><h2>Conversation privée</h2><div class="thread">'+bubbles(rows)+'</div><form id="send" data-id="'+E(id)+'">'+field('body','Votre message','','required maxlength="2000" placeholder="Écrivez votre message…"')+'<button>Envoyer</button> '+action('Actualiser','refreshthread')+'</form></section>'}
async function refreshThread(g=generation){try{if(page!=='thread'||g!==generation)return;const rows=await loadMessages(currentThread);const box=app.querySelector('.thread');if(box&&g===generation){const wasBottom=box.scrollHeight-box.scrollTop-box.clientHeight<60;const html=bubbles(rows);if(html!==box.innerHTML){box.innerHTML=html;if(wasBottom)box.scrollTop=box.scrollHeight}}}catch{}}
function adminActions(x){
 const list=[];
 if(x.status==='pending'){list.push(action('Valider la fiche','approve',x.user_id,''),action('Refuser la fiche','reject',x.user_id,'secondary'))}
 else if(x.status==='approved')list.push(action('Suspendre la fiche','suspend',x.user_id,'danger'));
 else if(x.status==='rejected'||x.status==='suspended')list.push(action('Valider / réactiver','approve',x.user_id,''));
 return '<div class="row">'+list.join('')+'</div>';
}
function verifyLink(x){return '<a class="btn secondary" target="_blank" rel="noopener noreferrer" href="https://annuaire-entreprises.data.gouv.fr/rechercher?terme='+E(x.siret)+'">Vérifier le SIRET</a>'}
async function adminPage(){
 if(!user)return auth('admin');
 if(!admin)return '<div class="card"><h2>Accès réservé à l’administration</h2><p>Utilisez votre compte administrateur MaBebete.</p><a class="btn secondary" href="./">Retour à mon compte</a></div>';
 const [pros,reportResult]=await Promise.all([db.from('pro_profiles').select('*').order('created_at',{ascending:false}),db.from('pro_reports').select('*').order('created_at',{ascending:false})]);
 const p=checked(pros),r=checked(reportResult);
 const groups=[['pending','À valider'],['approved','Validées'],['rejected','Refusées'],['suspended','Suspendues'],['reports','Signalements']];
 const counts=Object.fromEntries(groups.map(([key])=>[key,key==='reports'?r.filter(x=>x.status==='pending').length:p.filter(x=>x.status===key).length]));
 const label=groups.find(([key])=>key===adminSection)?.[1]||'À valider';
 let result='<section class="account-heading"><p class="eyebrow">Administration</p><div class="row spread"><h2>Gestion des professionnels</h2><a class="btn secondary" href="./">Admin des membres</a></div><div class="statusline '+(counts.pending?'pending':'approved')+'"><span class="status-dot"></span><div><strong>'+counts.pending+' fiche'+(counts.pending!==1?'s':'')+' à valider</strong><small>'+(counts.pending?'Ouvrez une demande pour vérifier les informations et décider.':'Aucune demande en attente.')+'</small></div></div></section>'+subnav(groups.map(([key,name])=>[key,name+' ('+counts[key]+')']),adminSection,'adminsection')+'<h3 class="section-title">'+E(label)+'</h3>';
 if(adminSection==='reports'){
  const reports=r.slice().sort((a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1));
  return result+(reports.length?reports.map(x=>'<article class="card"><div class="row spread"><h3>'+E(p.find(y=>y.user_id===x.pro_id)?.business_name||'Fiche')+'</h3><span class="tag">'+E(x.status==='pending'?'À traiter':'Clôturé')+'</span></div>'+textblock(x.reason)+'<p class="muted">'+E(date(x.created_at))+'</p>'+action('Voir la fiche','admin-detail',x.pro_id)+(x.status==='pending'?action('Clôturer','closereport',x.id,''):'')+'</article>').join(''):empty('Aucun signalement professionnel.'));
 }
 const list=p.filter(x=>x.status===adminSection);
 return result+(list.length?list.map(x=>'<article class="card review-card"><div class="row spread"><div class="row">'+avatar(x)+'<div><h3>'+E(x.business_name)+'</h3><span class="muted">'+E(x.category)+' · '+E(x.city)+' '+E(x.postcode)+'</span></div></div>'+badge(x)+'</div><p class="muted">SIRET '+E(x.siret)+' · Demande du '+E(date(x.created_at))+'</p><div class="row">'+action(adminSection==='pending'?'Examiner et valider':'Examiner la fiche','admin-detail',x.user_id,'')+verifyLink(x)+'</div></article>').join(''):empty(adminSection==='pending'?'Toutes les demandes ont été traitées.':'Aucune fiche dans cette rubrique.'));
}
async function adminDetail(id){
 if(!user)return auth('admin');
 if(!admin)return empty('Accès réservé à l’administration.');
 const x=checked(await db.from('pro_profiles').select('*').eq('user_id',id).maybeSingle());
 if(!x)return empty('Cette fiche n’existe plus.')+action('Retour aux demandes','admin');
 const images=await photos(id);
 const info=[['SIRET',x.siret],['Métier',x.category],['Ville',x.city+' '+x.postcode],['Adresse',x.address],['Téléphone',x.phone],['Site web',x.website],['Réseaux sociaux',x.social],['Présentation',x.description],['Prestations / tarifs',x.services],['Horaires',x.hours]];
 return action('Retour aux demandes','admin')+'<section class="card review-detail"><div class="row spread"><div class="row">'+avatar(x)+'<div><h2>'+E(x.business_name)+'</h2>'+badge(x)+'</div></div>'+verifyLink(x)+'</div><p class="muted">Demande du '+E(date(x.created_at))+'</p><div class="detail-grid">'+info.map(([k,v])=>'<div><strong>'+E(k)+'</strong><p class="textblock">'+E(v||'Non renseigné')+'</p></div>').join('')+'</div>'+(images.length?'<h3>Photos de la fiche</h3><div class="photogrid">'+images.filter(n=>/^(logo|cover|gallery(?:[1-9]|10))\.jpg$/.test(n)).map(n=>'<div class="photo" data-photo="'+E(id+'/'+n)+'"></div>').join('')+'</div>':'<p class="muted">Aucune photo ajoutée.</p>')+'</section><section class="card"><h3>Décision</h3><p class="muted">Vérifiez le SIRET et l’activité de l’établissement avant de valider. La fiche validée apparaît dans la liste des professionnels.</p>'+adminActions(x)+'</section>';
}
async function imageBlob(f){if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>20*1024*1024)throw Error('Choisissez une image JPG, PNG ou WebP de moins de 20 Mo.');const url=URL.createObjectURL(f);try{const im=await new Promise((ok,no)=>{const a=new Image();a.onload=()=>ok(a);a.onerror=()=>no(Error('Image illisible.'));a.src=url});if(im.naturalWidth*im.naturalHeight>50000000)throw Error('Image trop grande.');const c=document.createElement('canvas'),s=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight));c.width=Math.round(im.naturalWidth*s);c.height=Math.round(im.naturalHeight*s);const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.8));if(!blob||blob.size>2097152)throw Error('Image trop volumineuse.');return blob}finally{URL.revokeObjectURL(url)}}
function homeUrl(){return new URL('./',location.href).href}
async function handleSubmit(form,submitter){
 const f=Object.fromEntries(new FormData(form));switch(form.id){
 case 'filters':{filters.query=f.query.trim();filters.city=f.city.trim();filters.category=f.category;filters.radius=f.radius;filters.origin=null;if(f.radius){if(!filters.city)throw Error('Indiquez une ville ou un code postal pour la distance.');const code=/^\d{5}$/.test(filters.city);filters.origin=await geocode(code?filters.city:'',code?'':filters.city);if(!filters.origin){filters.radius='';throw Error('Ville introuvable ou service de localisation indisponible. Essayez un code postal.')}}await render();break}
 case 'login':{const challenge=takeCaptcha();try{if(submitter?.value==='signup'||(!submitter&&authTarget!=='admin'&&authMode==='signup')){if(!f.accept)throw Error('Confirmez votre majorité et l’acceptation des conditions.');const r=checked(await db.auth.signUp({email:f.email,password:f.password,options:{emailRedirectTo:homeUrl(),captchaToken:challenge.token}}));if(!r.session){authMode='login';await render();msg('Vérifiez votre boîte e-mail pour confirmer le compte, puis revenez ici pour vous connecter.');return}}else checked(await db.auth.signInWithPassword({email:f.email,password:f.password,options:{captchaToken:challenge.token}}));await sync();accountSection='home';await navigate(authTarget==='admin'?'admin':authTarget==='messages'?'messages':'account');}finally{challenge.reset()}break}
 case 'profile':{if(!f.professional)throw Error('Confirmez votre engagement professionnel.');delete f.professional;const coords=await geocode(f.postcode,f.city);f.latitude=coords?.latitude??null;f.longitude=coords?.longitude??null;for(const k of ['website','social'])if(f[k]&&!safeUrl(f[k]))throw Error('Utilisez une adresse web commençant par https://.');const first=!own;if(own){checked(await db.from('pro_profiles').update(f).eq('user_id',user.id))}else checked(await db.from('pro_profiles').insert(f));await sync();if(!own)throw Error('La fiche n’a pas pu être enregistrée.');if(first)accountSection='home';await render();msg(first?'Demande envoyée. Votre fiche est en attente de validation.':'Fiche enregistrée.'+(own.status==='pending'?' Elle est en attente de validation.':''));break}
 case 'post':{if(f.kind==='event'&&!f.starts_at)throw Error('Indiquez une date pour l’événement.');if(f.kind==='event'&&new Date(f.starts_at)<=new Date())throw Error('Choisissez une date future.');f.starts_at=f.starts_at?new Date(f.starts_at).toISOString():null;f.ends_at=f.ends_at?new Date(f.ends_at).toISOString():null;if(f.ends_at&&f.starts_at&&f.ends_at<f.starts_at)throw Error('La fin doit être après le début.');checked(await db.from('pro_posts').insert(f));await render();msg('Publication enregistrée.');break}
 case 'send':checked(await db.from('pro_messages').insert({thread_id:form.dataset.id,body:f.body}));form.reset();await refreshThread();{const box=app.querySelector('.thread');if(box)box.scrollTop=box.scrollHeight}msg('Message envoyé.');break;
 case 'report':checked(await db.from('pro_reports').insert({pro_id:form.dataset.id,reason:f.reason}));form.reset();msg('Signalement transmis à l’administration.');break;
 }}
async function handleAction(act,id){
 if(['directory','account','messages','admin','admin-detail','detail','thread','auth'].includes(act)){await navigate(act,id);return}
 switch(act){
 case 'authmode':authMode=id==='signup'?'signup':'login';await render();break;
 case 'accountsection':if(accountSections.some(([key])=>key===id)){accountSection=id;await navigate('account')}break;
 case 'adminsection':if(['pending','approved','rejected','suspended','reports'].includes(id)){adminSection=id;await navigate('admin')}break;
 case 'reload':await sync();setNav();await render();break;
 case 'resetfilters':Object.assign(filters,{query:'',city:'',category:'',radius:'',origin:null});await render();break;
 case 'resetpass':{const email=app.querySelector('input[name=email]')?.value;if(!email)throw Error('Indiquez votre adresse e-mail.');const challenge=takeCaptcha();try{checked(await db.auth.resetPasswordForEmail(email,{redirectTo:homeUrl(),captchaToken:challenge.token}));}finally{challenge.reset()}msg('Si le compte existe, un e-mail de réinitialisation vous sera envoyé.');break}
 case 'contact':{if(!user){await navigate('auth');msg('Connectez-vous pour contacter un professionnel.','warning');return}if(!member)throw Error('Créez d’abord votre profil membre depuis la page principale.');if(id===user.id)throw Error('C’est votre propre fiche.');let t=checked(await db.from('pro_threads').select('id').eq('pro_id',id).eq('member_id',user.id).maybeSingle());if(!t){const r=await db.from('pro_threads').insert({pro_id:id}).select('id').single();if(r.error&&r.error.code==='23505')t=checked(await db.from('pro_threads').select('id').eq('pro_id',id).eq('member_id',user.id).single());else t=checked(r);await stats(id,'contact')}await navigate('thread',t.id);break}
 case 'join':if(!user||!member)throw Error('Connectez-vous avec un profil membre pour participer.');checked(await db.from('pro_event_attendees').insert({post_id:id,member_id:user.id}));await render();msg('Participation enregistrée.');break;
 case 'leave':checked(await db.from('pro_event_attendees').delete().eq('post_id',id).eq('member_id',user.id));await render();msg('Participation annulée.');break;
 case 'promotion':await stats(id,'promotion');msg('Vous pouvez contacter le professionnel pour les conditions de l’offre.');break;
 case 'refreshthread':await refreshThread();break;
 case 'deletepost':if(confirm('Supprimer cette publication ?')){checked(await db.from('pro_posts').delete().eq('id',id));await render();msg('Publication supprimée.')}break;
 case 'attendees':{const r=checked(await db.from('pro_event_attendees').select('member_id').eq('post_id',id));let names=[];if(r.length)names=checked(await db.from('profiles').select('display_name').in('id',r.map(x=>x.member_id))).map(x=>x.display_name);msg(r.length+' participant(s)'+(names.length?' : '+names.join(', '):''));break}
 case 'removephoto':if(confirm('Retirer cette photo ?')){checked(await bucket.remove([user.id+'/'+id+'.jpg']));await render();msg('Photo retirée.')}break;
 case 'deleteprofile':if(confirm('Supprimer définitivement votre fiche professionnelle et ses données ?')){const files=await photos(user.id);if(files.length)checked(await bucket.remove(files.map(x=>user.id+'/'+x)));checked(await db.from('pro_profiles').delete().eq('user_id',user.id));await sync();accountSection='home';await render();msg('Espace professionnel supprimé.')}break;
 case 'approve':case 'reject':case 'suspend':if(admin&&confirm({approve:'Valider et rendre cette fiche publique ?',reject:'Refuser cette demande ?',suspend:'Suspendre cette fiche et la retirer de l’annuaire ?'}[act])){const status={approve:'approved',reject:'rejected',suspend:'suspended'}[act];const updated=checked(await db.from('pro_profiles').update({status}).eq('user_id',id).select('user_id,status').maybeSingle());if(!updated||updated.status!==status)throw Error('Décision non enregistrée. Actualisez la page.');await navigate('admin');msg({approved:'Fiche validée et publiée.',rejected:'Demande refusée.',suspended:'Fiche suspendue.'}[status])}break;
 case 'closereport':if(admin){checked(await db.from('pro_reports').update({status:'closed'}).eq('id',id));await render();msg('Signalement clôturé.')}break;
 }}
let busy=false;
async function run(fn,el){if(busy)return;busy=true;if(el)el.disabled=true;msg('');try{await fn()}catch(e){msg(e.message||'Une erreur est survenue.','error')}finally{busy=false;if(el?.isConnected)el.disabled=false}}
document.addEventListener('submit',e=>{if(!e.target.id)return;e.preventDefault();run(()=>handleSubmit(e.target,e.submitter),e.submitter)});
document.addEventListener('click',e=>{const btn=e.target.closest('button[data-act],button[data-page]');if(btn){run(async()=>{if(btn.dataset.page==='auth'&&user){checked(await db.auth.signOut());await sync();accountSection='home';adminSection='pending';authMode='login';await navigate('directory')}else if(btn.dataset.page){if(btn.dataset.page==='account')accountSection='home';if(btn.dataset.page==='admin')adminSection='pending';await navigate(btn.dataset.page);}else await handleAction(btn.dataset.act,btn.dataset.id)},btn);return}const target=e.target.closest('[data-track]');if(target)stats(target.dataset.track,'click')});
document.addEventListener('change',e=>{if(e.target.name==='kind'&&e.target.closest('#post')){const form=e.target.closest('#post');const details=form.querySelector('details');const dateField=form.elements.starts_at;dateField.required=e.target.value==='event';if(dateField.required)details.open=true;return}const slot=e.target.dataset.slot;if(!slot||!e.target.files?.[0])return;const file=e.target.files[0];run(async()=>{const blob=await imageBlob(file);checked(await bucket.upload(user.id+'/'+slot+'.jpg',blob,{upsert:true,contentType:'image/jpeg'}));await render();msg('Photo enregistrée.')},e.target)});
(async()=>{try{await sync();const target=new URL(location.href).searchParams.get('view');await navigate(['account','admin','messages'].includes(target)?target:'directory')}catch(e){msg(e.message,'error');app.innerHTML=action('Réessayer','reload')}})();
})();

