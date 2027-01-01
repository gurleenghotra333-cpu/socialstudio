/* SocialStudio account integration. No service-role credentials, fake accounts, or passwords stored by application code. */
'use strict';
const SS_GUEST_KEY='socialstudio-v1',SS_MAX_SYNC=3_500_000;
const SS_SYNC_KEYS=['brands','activeBrand','posts','metrics','campaigns','feed','marketingLeads','marketingPlans','socialProfiles'];
const cloud={client:null,user:null,googleStatus:'checking',googleCheck:null,mode:'login',available:false,busy:false,ready:false,revision:0,dirty:false,conflict:false,conflictRow:null,writing:false,timer:null,version:0,status:'Guest workspace',detail:'Your work is stored on this device.',notice:'',recovery:false,booted:false,setupText:'Cloud accounts have not been connected by the site owner yet. You can still use the guest workspace.'};
const cloudEl=id=>document.getElementById(id);
const cloudPilot=()=>window.SOCIALSTUDIO_CLOUD?.pilotMode===true;
const cloudPilotNotice=()=>cloudPilot()?'Email-and-password accounts are in limited testing: verification and reset emails work only for eligible project-team addresses. Use Google sign-in when available, or continue as a guest.':'';
function cloudRead(key,fallback=null){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function cloudWrite(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
function cloudMetaKey(){return storageKey+':cloud-meta'}
function cloudMeta(){return cloudRead(cloudMetaKey(),{revision:0,dirty:false})}
function saveCloudMeta(){cloudWrite(cloudMetaKey(),{revision:cloud.revision,dirty:cloud.dirty})}
function cloudConfig(){
  const c=window.SOCIALSTUDIO_CLOUD||{};
  if(c.releaseReady===false){cloud.setupText='Private cloud storage is ready. Sign-in will open once email verification and account safety checks are complete. Guest mode remains available.';return null;}
  // Hosted Supabase endpoints only. Browser publishable key required; reject all secret/role keys.
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.projectUrl||'')||!/^sb_publishable_[A-Za-z0-9_-]{15,}$/.test(c.publishableKey||''))return null;
  return {url:c.projectUrl.replace(/\/$/,''),key:c.publishableKey};
}
function cloudSnapshot(value=state){
  const out={};for(const k of SS_SYNC_KEYS)out[k]=structuredClone(value[k]??defaults[k]);
  // Original media, reel clips, assistant chat history, and generated-image IndexedDB data are intentionally not collected here.
  return out;
}
function cloudValidSnapshot(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||!Array.isArray(value.brands)||!value.brands.length)return false;
  const idOk=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(id);
  if(!value.brands.every(b=>b&&idOk(b.id)&&typeof b.name==='string'))return false;
  if(!idOk(value.activeBrand)||!value.brands.some(b=>b.id===value.activeBrand))return false;
  for(const key of ['posts','metrics','campaigns','feed','marketingLeads'])if(value[key]!=null&&(!Array.isArray(value[key])||value[key].some(x=>!x||typeof x!=='object'||(x.id!=null&&!idOk(x.id)))))return false;
  for(const key of ['marketingPlans','socialProfiles'])if(value[key]!=null&&(!value[key]||typeof value[key]!=='object'||Array.isArray(value[key])))return false;
  return true;
}
function cloudStateFrom(value,local){
  const next=structuredClone(defaults);
  if(cloudValidSnapshot(value)){for(const key of SS_SYNC_KEYS)if(value[key]!==undefined)next[key]=structuredClone(value[key])}
  else{const id=uid();next.brands=[{id,name:'My creative studio',industry:'Creative content',audience:'Your audience',benefit:'Useful, original content',tone:'Friendly',cta:'Follow for updates',kind:'App / business'}];next.activeBrand=id}
  next.assistantChats=local?.assistantChats&&typeof local.assistantChats==='object'?local.assistantChats:{};
  return next;
}
function cloudLocalState(){const x=cloudRead(storageKey);return cloudValidSnapshot(x)?x:null}
function cloudStoreState(){return cloudWrite(storageKey,state)}
function cloudHasWork(s){
  if(!s||!cloudValidSnapshot(s))return false;
  return s.brands.length>1||s.brands[0].name!=='Travel concept'||['posts','metrics','campaigns','feed','marketingLeads'].some(k=>(s[k]?.length||0)>0)||Object.keys(s.socialProfiles||{}).length>0||Object.keys(s.marketingPlans||{}).length>0;
}
function cloudMessage(message='',error=false){cloud.notice=message;const el=cloudEl('cloudAccountNotice');if(el){el.textContent=message;el.classList.toggle('error',error)}}
function cloudStatus(title,detail){
  cloud.status=title;cloud.detail=detail;cloudPaint();
}
function cloudPaint(){
  const account=!!cloud.user;
  const chip=cloudEl('cloudWorkspacePill');if(chip)chip.textContent=account?(cloud.conflict?'Sync conflict':cloud.dirty?'Changes pending':cloud.ready?'Cloud workspace':'Local account cache'):'Local workspace';
  const b=cloudEl('cloudAccountButton');if(b)b.textContent=account?'My account':'Account';
  const w=cloudEl('cloudWelcomeAccountButton');if(w)w.textContent=account?'My account':'Sign up / Log in';
  cloudEl('cloudAuthPanel').hidden=account&&!cloud.recovery;
  cloudEl('cloudSignedInPanel').hidden=!account||cloud.recovery;
  if(account){
    cloudEl('cloudAccountEmail').textContent=cloud.user.email||'Signed in';
    cloudEl('cloudSyncTitle').textContent=cloud.status;
    cloudEl('cloudSyncDetail').textContent=cloud.detail;
    cloudEl('cloudConflictBox').hidden=!cloud.conflict;
    const guest=cloudRead(SS_GUEST_KEY);
    cloudEl('cloudImportGuest').hidden=!cloudHasWork(guest)||cloud.conflict;
  }
  const usable=cloud.available&&!cloud.busy;
  for(const id of ['cloudEmail','cloudPassword','cloudAuthSubmit','cloudConsent'])if(cloudEl(id))cloudEl(id).disabled=!usable;
  cloudPaintGoogle();
  if(cloudEl('cloudAuthSubmit'))cloudEl('cloudAuthSubmit').textContent=cloud.busy?'Please wait…':({login:'Log in',signup:'Create account',reset:'Send reset link',recovery:'Update password'}[cloud.mode]||'Log in');
}
function cloudPaintGoogle(){
  const panel=cloudEl('cloudGoogleRegion'),button=cloudEl('cloudGoogleButton'),consent=cloudEl('cloudGoogleConsent'),row=cloudEl('cloudGoogleConsentRow'),status=cloudEl('cloudGoogleStatus');
  if(!panel||!button||!consent||!row||!status)return;
  panel.hidden=cloud.recovery||!['login','signup'].includes(cloud.mode)||!!cloud.user;
  const enabled=cloud.available&&cloud.googleStatus==='enabled';
  row.hidden=!enabled;consent.disabled=!enabled||cloud.busy;
  button.disabled=!enabled||cloud.busy||!consent.checked;
  button.textContent=cloud.busy?'Please wait…':'Continue with Google';
  status.textContent=enabled?'Use your Google identity to sign in or create an account. No access to Gmail, Drive or social feeds.':cloud.googleStatus==='checking'?'Checking Google sign-in availability…':cloud.googleStatus==='unavailable'?'Google sign-in availability could not be checked. Reopen this window to retry.':'Google sign-in is not enabled yet. Guest access is available.';
}
async function cloudCheckGoogle(){
  if(cloud.googleCheck)return cloud.googleCheck;
  const cfg=cloudConfig();if(!cfg||!cloud.available){cloud.googleStatus='unavailable';cloudPaintGoogle();return}
  cloud.googleStatus='checking';cloudPaintGoogle();
  cloud.googleCheck=(async()=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
    try{
      const response=await fetch(cfg.url+'/auth/v1/settings',{headers:{apikey:cfg.key},cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('Provider availability unavailable');
      const settings=await response.json();
      cloud.googleStatus=settings?.external?.google===true?'enabled':'disabled';
    }catch{cloud.googleStatus='unavailable'}
    finally{clearTimeout(timer);cloud.googleCheck=null;cloudPaintGoogle()}
  })();
  return cloud.googleCheck;
}
async function cloudGoogleStart(){
  if(!cloud.available||!cloud.client||cloud.googleStatus!=='enabled'||cloud.busy)return;
  if(!cloudEl('cloudGoogleConsent').checked){cloudMessage('Please confirm your private workspace storage preference.',true);return}
  cloud.busy=true;cloudPaint();cloudMessage('Opening Google sign-in…');
  try{
    try{sessionStorage.setItem('socialstudio-google-flow','1')}catch{}
    const {data,error}=await cloud.client.auth.signInWithOAuth({provider:'google',options:{redirectTo:cloudRedirect(),scopes:'openid email profile',queryParams:{prompt:'select_account'}}});
    if(error||!data?.url)throw error||Error('Sign-in URL unavailable');
    // The browser client redirects to the configured provider; no Google tokens or secrets are requested here.
  }catch{
    try{sessionStorage.removeItem('socialstudio-google-flow')}catch{}
    cloud.busy=false;cloudPaint();cloudMessage('Google sign-in could not start. Check your connection or try guest mode.',true);
  }
}
function cloudMode(mode){
  if(!['login','signup','reset','recovery'].includes(mode))return;
  cloud.mode=mode;
  cloudEl('cloudLoginTab').classList.toggle('active',mode==='login');cloudEl('cloudSignupTab').classList.toggle('active',mode==='signup');
  cloudEl('cloudLoginTab').hidden=cloud.recovery;cloudEl('cloudSignupTab').hidden=cloud.recovery;
  cloudEl('cloudEmail').hidden=mode==='recovery';cloudEl('cloudEmail').required=mode!=='recovery';
  document.querySelector('label[for="cloudEmail"]').hidden=mode==='recovery';
  const pwd=cloudEl('cloudPassword');pwd.value='';pwd.required=mode!=='reset';pwd.minLength=mode==='signup'||mode==='recovery'?10:0;pwd.autocomplete=mode==='signup'||mode==='recovery'?'new-password':'current-password';
  cloudEl('cloudPasswordLabel').textContent=mode==='recovery'?'New password':'Password';
  cloudEl('cloudPasswordGroup').hidden=mode==='reset';
  cloudEl('cloudConsentRow').hidden=mode!=='signup';cloudEl('cloudConsent').required=mode==='signup';cloudEl('cloudConsent').checked=false;
  cloudEl('cloudForgot').hidden=mode!=='login';cloudEl('cloudBackLogin').hidden=mode==='login'||mode==='recovery';
  cloudMessage(!cloud.available?cloud.setupText:cloudPilotNotice());
  cloudPaint();
}
function openCloudAccount(){
  if(cloud.recovery)cloudMode('recovery');else if(!cloud.user)cloudMode('login');else{cloudMessage('');cloudPaint()}
  if(!cloudEl('cloudAccountDialog').open){cloudEl('cloudAccountDialog').showModal();if(!cloud.user&&!cloud.recovery){cloudEl('cloudGoogleConsent').checked=false;cloudCheckGoogle();}}
}
function closeCloudAccount(){
  if(cloud.busy)return;
  if(cloud.recovery){cloudMessage('Complete the password reset, or close this tab and use the recovery link again.');return}
  const d=cloudEl('cloudAccountDialog');if(d?.open)d.close();
  cloudEl('cloudPassword').value='';cloudEl('cloudGoogleConsent').checked=false;cloudPaintGoogle();
}
function cloudRedirect(){
  // Use the site's directory URL, never an untrusted redirect supplied by a visitor.
  const u=new URL('./',location.href);u.hash='';u.search='';return u.href;
}
function cloudAuthError(e){
  const m=String(e?.message||'').toLowerCase();
  if(m.includes('email')&&m.includes('not confirmed'))return 'Check your email and confirm your account before logging in.';
  if(m.includes('invalid login')||m.includes('invalid credentials'))return 'Could not log in. Check your email and password.';
  if(m.includes('email address not authorized'))return 'Public confirmation email delivery has not been configured yet.';
  if(m.includes('rate limit')||m.includes('too many'))return 'Too many requests. Please wait and try again later.';
  if(m.includes('password'))return 'The password could not be accepted. Use at least 10 characters for a new password.';
  return 'The account request did not complete. Check your internet connection and try again.';
}
async function cloudSubmitAuth(){
  if(!cloud.available||!cloud.client||cloud.busy){cloudMessage(cloud.setupText,true);return}
  const mode=cloud.mode,email=cloudEl('cloudEmail').value.trim(),password=cloudEl('cloudPassword').value;
  if(mode==='signup'&&(!cloudEl('cloudConsent').checked||password.length<10)){cloudMessage('Confirm your cloud storage preference and choose a password of at least 10 characters.',true);return}
  cloud.busy=true;cloudPaint();cloudMessage('Contacting the account service…');
  try{
    if(mode==='login'){
      const {data,error}=await cloud.client.auth.signInWithPassword({email,password});if(error)throw error;
      if(!data?.session)throw Error('Session not established');
      cloudMessage('Signed in. Opening your workspace…');location.reload();return;
    }
    if(mode==='signup'){
      const {data,error}=await cloud.client.auth.signUp({email,password,options:{emailRedirectTo:cloudRedirect()}});if(error)throw error;
      if(data?.session){cloudMessage('Account created. Opening your workspace…');location.reload();return}
      cloudMode('login');cloudMessage('If your address is eligible, open the email verification link in this same browser, then return to log in. Public email delivery is not yet enabled in pilot mode.');
    }else if(mode==='reset'){
      const {error}=await cloud.client.auth.resetPasswordForEmail(email,{redirectTo:cloudRedirect()});if(error)throw error;
      cloudMessage('If an eligible account exists, open the password reset link in this same browser.');
    }else if(mode==='recovery'){
      if(password.length<10)throw Error('password too short');
      const {error}=await cloud.client.auth.updateUser({password});if(error)throw error;
      cloud.recovery=false;cloudMessage('Password updated. Opening your workspace…');location.reload();return;
    }
  }catch(e){cloudMessage(cloudAuthError(e),true)}
  finally{cloud.busy=false;cloudEl('cloudPassword').value='';cloudPaint()}
}
async function cloudLoadSDK(){
  if(window.supabase?.createClient)return window.supabase;
  return await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0';script.async=true;script.crossOrigin='anonymous';
    const timer=setTimeout(()=>{script.remove();reject(Error('Authentication library timed out'))},12000);
    script.onload=()=>{clearTimeout(timer);window.supabase?.createClient?resolve(window.supabase):reject(Error('Authentication library unavailable'))};
    script.onerror=()=>{clearTimeout(timer);reject(Error('Authentication library unavailable'))};document.head.appendChild(script);
  });
}
async function fetchCloudRow(){
  if(!cloud.user||!cloud.client)throw Error('No signed-in account');
  const {data,error}=await cloud.client.from('socialstudio_workspaces').select('payload,revision,updated_at').eq('owner_id',cloud.user.id).maybeSingle();
  if(error)throw error;
  if(data&&(!cloudValidSnapshot(data.payload)||!Number.isInteger(data.revision)||data.revision<1))throw Error('Invalid cloud workspace');
  return data||null;
}
function cloudApply(row,local=cloudLocalState()){
  state=cloudStateFrom(row?.payload||null,local);
  cloud.revision=row?.revision||0;cloud.dirty=false;cloud.conflict=false;cloud.conflictRow=null;cloud.ready=true;
  cloudStoreState();saveCloudMeta();
}
async function cloudAttachUser(user){
  cloud.user=user;storageKey=SS_GUEST_KEY+':user:'+user.id;welcomePrefsKey='socialstudio-onboarding-v1:user:'+user.id;
  const local=cloudLocalState(),meta=cloudMeta();cloud.revision=Number.isInteger(meta.revision)?meta.revision:0;cloud.dirty=!!meta.dirty&&!!local;
  try{
    const row=await fetchCloudRow();const remoteRevision=row?.revision||0;
    if(cloud.dirty){
      state=cloudStateFrom(local,local);cloud.ready=true;
      if(remoteRevision!==cloud.revision){cloud.conflict=true;cloud.conflictRow=row;cloudStatus('Sync conflict','Another device has a different workspace version. Choose which copy to keep in Account.');}
      else{cloudStatus('Changes pending','Saving your previously unsynchronised changes.');setTimeout(()=>cloudSyncNow(false),500)}
    }else if(row){cloudApply(row,local);cloudStatus('Synced','Latest cloud workspace loaded.')}
    else if(local&&cloud.revision>0){
      // An absent remote record must not silently erase the local one.
      state=cloudStateFrom(local,local);cloud.ready=true;cloud.dirty=true;cloud.conflict=true;cloud.conflictRow=null;cloudStatus('Sync conflict','The previous cloud workspace no longer exists. Choose whether to restore this device’s copy.');saveCloudMeta();
    }else{state=cloudStateFrom(local,local);cloud.revision=0;cloud.ready=true;cloudStoreState();saveCloudMeta();cloudStatus('Ready to sync','Changes will be saved to your private account.')}
  }catch{
    state=cloudStateFrom(local,local);cloud.ready=false;cloudStoreState();
    cloudStatus('Cloud unavailable','Your verified account is open locally. Sync is paused until the protected database can be reached. Use Refresh from cloud to retry.');
  }
}
function queueCloudState(){
  if(!cloud.user||!cloud.available)return;
  cloud.version++;cloud.dirty=true;saveCloudMeta();
  if(cloud.conflict){cloudPaint();return}
  cloudStatus('Changes pending',cloud.ready?'Saving when your connection is available.':'Stored locally; reconnect to the protected database to sync.');
  clearTimeout(cloud.timer);if(cloud.ready)cloud.timer=setTimeout(()=>cloudSyncNow(false),1500);
}
function cloudDownloadLocal(){downloadBackup()}
async function cloudSyncNow(foreground=true){
  if(!cloud.user||!cloud.client)return;
  if(cloud.writing){if(foreground)cloudMessage('A save is already in progress.');return}
  if(cloud.conflict){if(foreground)cloudMessage('Choose which version to keep before syncing.',true);return}
  if(!cloud.ready){if(foreground)cloudMessage('Refresh from cloud first to reconnect safely.',true);return}
  if(!cloud.dirty&&cloud.revision>0){if(foreground)cloudMessage('Your last saved version is already synced. Refresh to check for changes on other devices.');return}
  const payload=cloudSnapshot(),bytes=new TextEncoder().encode(JSON.stringify(payload)).length;
  if(!cloudValidSnapshot(payload)||bytes>SS_MAX_SYNC){cloudStatus('Workspace too large to sync','Your work remains on this device. Export a backup and reduce stored image previews before trying again.');if(foreground)cloudMessage('Cloud sync is paused because the workspace exceeds its 3.5 MB snapshot limit.',true);return}
  const userId=cloud.user.id,revision=cloud.revision,atVersion=cloud.version;cloud.writing=true;clearTimeout(cloud.timer);cloudStatus('Saving…','Sending your workspace to your private account.');
  try{
    let res;
    if(revision===0)res=await cloud.client.from('socialstudio_workspaces').insert({owner_id:userId,payload,revision:1}).select('revision,updated_at').single();
    else res=await cloud.client.from('socialstudio_workspaces').update({payload,revision:revision+1}).eq('owner_id',userId).eq('revision',revision).select('revision,updated_at').maybeSingle();
    if(cloud.user?.id!==userId)return;
    if(res.error&&res.error.code!=='23505')throw res.error;
    if(!res.data||res.error?.code==='23505'){
      const row=await fetchCloudRow();cloud.conflict=true;cloud.conflictRow=row;cloud.dirty=true;saveCloudMeta();cloudStatus('Sync conflict','Another device saved a newer version. Neither version was overwritten.');if(foreground)cloudMessage('Choose which workspace to keep.',true);return;
    }
    cloud.revision=res.data.revision;cloud.dirty=cloud.version!==atVersion;saveCloudMeta();
    cloudStatus(cloud.dirty?'Changes pending':'Synced',cloud.dirty?'New edits will be saved shortly.':'Saved to your private account. You can open it on another device.');
    if(foreground)cloudMessage(cloud.dirty?'Saved one version; newer edits are pending.':'Workspace synced.');
  }catch{cloud.dirty=true;saveCloudMeta();cloudStatus('Save not completed','Your work remains on this device. Reconnect and select Sync now to retry.');if(foreground)cloudMessage('The cloud save did not complete. Local work is preserved.',true)}
  finally{cloud.writing=false;if(cloud.version!==atVersion&&cloud.dirty&&!cloud.conflict&&cloud.ready){clearTimeout(cloud.timer);cloud.timer=setTimeout(()=>cloudSyncNow(false),1500)}cloudPaint()}
}
async function cloudRefresh(){
  if(!cloud.user||cloud.writing)return;
  cloudMessage('Checking for changes from your other devices…');
  try{
    const row=await fetchCloudRow();let rev=row?.revision||0;
    cloud.ready=true;
    if(cloud.dirty&&rev!==cloud.revision){cloud.conflict=true;cloud.conflictRow=row;cloudStatus('Sync conflict','A different cloud version is available.');cloudMessage('Choose which version to keep.',true);return}
    if(cloud.dirty){await cloudSyncNow();return}
    if(!row&&cloud.revision>0){cloud.conflict=true;cloud.dirty=true;cloud.conflictRow=null;saveCloudMeta();cloudStatus('Sync conflict','Your previous cloud snapshot is missing.');return}
    if(row&&rev!==cloud.revision){cloudApply(row);result=null;feedSelected=null;render();paintStudioTour()}
    cloudStatus('Synced','Workspace is up to date on this device.');cloudMessage('Workspace refreshed.');
  }catch{cloudMessage('Could not reach the protected database. Local work is unchanged.',true);cloudStatus('Cloud unavailable','Check your connection and try again.')}
}
async function cloudResolve(choice){
  if(!cloud.conflict||cloud.writing)return;
  const prompt=choice==='remote'?'Replace this device’s saved workspace with the latest cloud version? Export a backup first if you want to preserve local changes.':'Replace the latest cloud workspace with this device’s version? Other devices will see your chosen version when they refresh.';
  if(!confirm(prompt))return;
  try{
    const row=await fetchCloudRow();
    if(choice==='remote'){cloudApply(row);result=null;feedSelected=null;render();paintStudioTour();cloudStatus('Synced','Latest cloud version loaded.');cloudMessage('Cloud version is now open.')}
    else{cloud.revision=row?.revision||0;cloud.ready=true;cloud.conflict=false;cloud.conflictRow=null;cloud.dirty=true;cloud.version++;saveCloudMeta();await cloudSyncNow()}
  }catch{cloudMessage('Could not resolve the conflict. Both versions are preserved.',true)}
}
function cloudImportGuest(){
  if(!cloud.user||cloud.conflict||cloud.writing)return;
  const guest=cloudRead(SS_GUEST_KEY);if(!cloudHasWork(guest))return;
  if(!confirm('Copy the guest workspace from this browser into your signed-in account? This replaces the current account workspace (not the original guest copy) and uploads its saved drafts and resized photo previews. Export your account backup first if you want to keep both.'))return;
  const payload=cloudSnapshot(guest);if(!cloudValidSnapshot(payload)){cloudMessage('The guest workspace could not be imported.',true);return}
  state=cloudStateFrom(payload,cloudLocalState());result=null;feedSelected=null;cloudStoreState();queueCloudState();render();paintStudioTour();cloudMessage('Guest workspace copied into this account. The original guest data stays on this device.');
}
async function cloudSignOut(){
  if(!cloud.user||cloud.busy||cloud.writing)return;
  if(cloud.dirty&&!cloud.conflict&&cloud.ready)await cloudSyncNow(false);
  if(cloud.dirty&&!confirm('Some changes have not synced. Sign out anyway? The saved account cache stays on this device. Download a backup first if needed.'))return;
  cloud.busy=true;cloudPaint();
  try{
    const {error}=await cloud.client.auth.signOut({scope:'local'});if(error)throw error;
    clearTimeout(cloud.timer);
    // Retain the isolated device cache, including local-only assistant history. Guest mode never reads this account key.
    location.reload();
  }catch{cloud.busy=false;cloudPaint();cloudMessage('Could not sign out. Please try again.',true)}
}
function cloudRenderApp(){
  cloudEl('cloudBoot').hidden=true;cloudEl('studioWorkspace').hidden=false;
  render();syncAppInstall();initStudioWelcome();cloudPaint();cloud.booted=true;
  if(cloud.recovery){openCloudAccount();cloudMessage('Choose a new password for your account.')}
}
async function cloudBootstrap(){
  const cfg=cloudConfig();if(!cfg){cloudRenderApp();return}
  cloudEl('studioWorkspace').hidden=true;cloudEl('studioWelcome').hidden=true;cloudEl('cloudBoot').hidden=false;
  let googleReturn=false;try{googleReturn=sessionStorage.getItem('socialstudio-google-flow')==='1'}catch{}
  let googleReturnFailed=false;
  try{
    const rawHash=new URLSearchParams(location.hash.slice(1));const isRecovery=rawHash.get('type')==='recovery';
    const sdk=await cloudLoadSDK();
    cloud.client=sdk.createClient(cfg.url,cfg.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
    cloud.available=true;
    cloud.client.auth.onAuthStateChange((event)=>{
      if(event==='PASSWORD_RECOVERY'){cloud.recovery=true;if(cloud.booted)setTimeout(()=>{openCloudAccount();cloudMessage('Choose a new password for your account.')},0)}
      if(event==='SIGNED_OUT'&&cloud.user&&cloud.booted&&!cloud.busy)setTimeout(()=>location.reload(),0);
    });
    const {data,error}=await cloud.client.auth.getSession();if(error)throw error;
    if(googleReturn&&!data?.session)googleReturnFailed=true;
    if(data?.session){
      const result=await cloud.client.auth.getUser();
      if(result.error||!result.data?.user){cloud.setupText='The current session could not be verified. Please log in again when connected.';cloud.available=true}
      else{cloud.recovery=cloud.recovery||isRecovery;await cloudAttachUser(result.data.user)}
    }
  }catch{cloud.setupText='The account service could not be reached. Guest mode is available; try again after reconnecting.';cloud.available=false;googleReturnFailed=googleReturn}
  finally{
    if(googleReturn){try{sessionStorage.removeItem('socialstudio-google-flow')}catch{};if(googleReturnFailed){const clean=new URL(location.href);clean.searchParams.delete('error');clean.searchParams.delete('error_code');clean.searchParams.delete('error_description');clean.searchParams.delete('code');clean.hash='';history.replaceState(null,'',clean.href)}}
    cloudRenderApp();
    if(googleReturnFailed){openCloudAccount();cloudMessage('Google sign-in did not complete. You can try again or continue as a guest.',true)}
  }
}
window.addEventListener('online',()=>{if(cloud.user&&cloud.dirty&&cloud.ready&&!cloud.conflict)cloudSyncNow(false)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&cloud.user&&cloud.dirty&&cloud.ready&&!cloud.conflict)cloudSyncNow(false)});
function cloudEnsureGoogleMarkup(){
  if(cloudEl('cloudGoogleRegion'))return;
  const form=cloudEl('cloudAuthForm');
  if(!form)return;
  const style=document.createElement('style');style.textContent='.cloud-google-region{margin:0 0 14px}.cloud-google-button{width:100%;background:white;border-color:#cfbda3;min-height:45px}.cloud-google-status{font-size:13px;color:#75624b;line-height:1.4;margin:8px 0 10px}.cloud-google-separator{display:flex;align-items:center;gap:9px;color:#887969;font-size:12px;margin:15px 0 6px}.cloud-google-separator:before,.cloud-google-separator:after{content:"";flex:1;height:1px;background:#e5d8c9}.cloud-google-region[hidden],#cloudGoogleConsentRow[hidden]{display:none!important}';document.head.appendChild(style);
  form.insertAdjacentHTML('beforebegin','<div id="cloudGoogleRegion" class="cloud-google-region" aria-label="Google sign-in">\n    <button type="button" class="cloud-secondary cloud-google-button" id="cloudGoogleButton" disabled onclick="cloudGoogleStart()">Continue with Google</button>\n    <p id="cloudGoogleStatus" class="cloud-google-status" role="status" aria-live="polite">Checking Google sign-in availability…</p>\n    <div id="cloudGoogleConsentRow" class="cloud-consent" hidden><input type="checkbox" id="cloudGoogleConsent"><label for="cloudGoogleConsent">Save my workspace and resized photo previews to my private cloud account. Chats, original images and videos stay on this device.</label></div>\n    <div class="cloud-google-separator">Email &amp; password</div>\n  </div>');
}
cloudEnsureGoogleMarkup();
cloudEl('cloudGoogleConsent')?.addEventListener('change',cloudPaintGoogle);
cloudEl('cloudAccountDialog').addEventListener('cancel',event=>{if(cloud.recovery||cloud.busy)event.preventDefault();else cloudEl('cloudPassword').value=''});
