import { createMarketResearchLinks } from './research-links.js';

const $ = (id) => document.getElementById(id);
const state = {
  health:null, projects:[], activeProjectId:'', dashboard:null, ideas:[], selectedIdea:null, analysis:null,
  products:[], currentProduct:null, factoryAssets:[], launchPlan:null, marketSearch:null, currentView:'dashboard', recipes:[], pendingPartnerMessage:''
};

const notice = (text, type='info') => {
  const el = $('globalNotice');
  el.textContent = text;
  el.style.borderColor = type === 'error' ? 'rgba(255,123,138,.45)' : type === 'success' ? 'rgba(103,232,165,.35)' : '';
  el.style.color = type === 'error' ? '#ff9ca7' : type === 'success' ? '#88f0b8' : '';
};
async function api(path, options={}) {
  const { timeoutMs, ...requestOptions } = options;
  const timeout = Number.isFinite(timeoutMs) ? timeoutMs : (String(path).startsWith('/api/v2/') && requestOptions.method === 'POST' ? 55000 : 15000);
  const init = { ...requestOptions, headers:{...(requestOptions.body ? {'Content-Type':'application/json'} : {}),...(requestOptions.headers||{})}, signal:AbortSignal.timeout(timeout) };
  const res = await fetch(path,init);
  let data={};
  try { data=await res.json(); } catch {}
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}
const escapeText = (v) => String(v ?? '');
const activeProject = () => state.projects.find(p=>p.id===state.activeProjectId) || state.dashboard?.activeProject || null;
const containsArabic = (value) => /[\u0600-\u06ff]/.test(String(value || ''));
function profileLanguage() {
  const profile=activeProject()?.profile||{};
  return containsArabic([profile.country,profile.skills,profile.payoutMethods].join(' '))?'ar':'en';
}

function showView(name) {
  state.currentView=name;
  document.querySelectorAll('[data-view-panel]').forEach(el=>el.classList.toggle('active',el.dataset.viewPanel===name));
  document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===name));
  const moreToggle=$('mobileMoreToggle'),moreMenu=$('mobileMoreMenu');
  moreToggle?.classList.toggle('active',['reels','brand','leads','saved','business'].includes(name));
  if(moreMenu)moreMenu.classList.add('hidden');
  moreToggle?.setAttribute('aria-expanded','false');
  window.scrollTo({top:0,behavior:'smooth'});
  if (name==='leads') loadLeads();
  if (name==='partner') loadPartner();
}
document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
document.querySelectorAll('[data-go]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.go)));
$('mobileMoreToggle').addEventListener('click',()=>{
  const menu=$('mobileMoreMenu'),open=menu.classList.toggle('hidden')===false;
  $('mobileMoreToggle').setAttribute('aria-expanded',String(open));
  if(open)menu.querySelector('button')?.focus();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('mobileMoreMenu').classList.contains('hidden')){
    $('mobileMoreMenu').classList.add('hidden');$('mobileMoreToggle').setAttribute('aria-expanded','false');$('mobileMoreToggle').focus();
  }
});

function openProjectModal() { $('projectModal').classList.remove('hidden'); $('newCountry').focus(); }
function closeProjectModal() { $('projectModal').classList.add('hidden'); $('projectFormError').textContent=''; }
$('newProjectButton').addEventListener('click',openProjectModal);
$('emptyStart').addEventListener('click',openProjectModal);
$('closeProjectModal').addEventListener('click',closeProjectModal);
$('cancelProject').addEventListener('click',closeProjectModal);
$('projectModal').addEventListener('click',(e)=>{ if(e.target===$('projectModal')) closeProjectModal(); });

function fillProjectSelect() {
  const select=$('projectSelect');
  select.replaceChildren();
  if (!state.projects.length) {
    const option=document.createElement('option'); option.value=''; option.textContent='No project yet'; select.append(option); select.disabled=true; return;
  }
  select.disabled=false;
  state.projects.forEach(p=>{ const o=document.createElement('option'); o.value=p.id; o.textContent=p.name; o.selected=p.id===state.activeProjectId; select.append(o); });
}
$('projectSelect').addEventListener('change',async e=>{
  if(!allowLeadReset()){e.target.value=state.activeProjectId;return;}
  clearLeads();
  state.activeProjectId=e.target.value; state.selectedIdea=null; state.analysis=null; await loadWorkspace(); });

async function refreshProjects() {
  const data=await api('/api/v2/projects');
  state.projects=data.projects||[];
  if (!state.activeProjectId || !state.projects.some(p=>p.id===state.activeProjectId)) state.activeProjectId=state.projects[0]?.id||'';
  fillProjectSelect();
}

function profileChips(project) {
  const p=project?.profile||{};
  const values=[p.country,p.budget,p.skills,p.timeAvailable,p.businessType,p.marketScope,p.payoutMethods].filter(Boolean);
  const root=$('profileSummary'); root.replaceChildren();
  values.forEach(v=>{ const span=document.createElement('span'); span.className='profile-chip'; span.textContent=v; root.append(span); });
}

function renderProgress() {
  const d=state.dashboard||{};
  const steps=[
    ['Profile',Boolean(d.activeProject)],
    ['Research',Boolean(d.research)],
    ['Product',Boolean(d.products?.length)],
    ['Downloadable file',(d.outputs||[]).some(x=>x.type==='digital-product')],
    ['Brand',Boolean(d.brand)],
    ['Ads / Reel',Boolean(d.outputs?.length)],
    ['Launch',d.activeProject?.status==='launched'||d.activeProject?.status==='optimizing'],
    ['Analytics',false],
    ['Optimize',d.activeProject?.status==='optimizing']
  ];
  const grid=$('progressGrid'); grid.replaceChildren();
  steps.forEach(([label,done],i)=>{ const el=document.createElement('div'); el.className=`progress-item ${done?'done':''}`; el.innerHTML=`<strong>${done?'✓ ':''}${label}</strong><span>Step ${i+1}</span>`; grid.append(el); });
}
function bestNextAction() {
  const d=state.dashboard||{};
  if (!d.activeProject) return ['Create a project profile first.','research'];
  if (!d.research) return ['Find and analyze one product idea before building anything.','research'];
  if (!d.products?.length) return ['Turn the selected idea into a priced product offer.','product'];
  if (!(d.outputs||[]).some(x=>x.type==='digital-product')) return ['Build and save the actual downloadable file.','product'];
  if (!d.brand) return ['Create the Brand Profile so future content stays consistent.','brand'];
  const hasAds=(d.outputs||[]).some(x=>x.type==='ad-pack');
  const hasReel=(d.outputs||[]).some(x=>x.type==='reel');
  if (!hasAds) return ['Create four ad angles for the saved product.','ads'];
  if (!hasReel) return ['Create one Reel script to test alongside the ads.','reels'];
  return ['Your validation assets are ready. Review the offer, payment/delivery route and approval gate before any real launch.','partner'];
}
function renderDashboard() {
  const d=state.dashboard;
  const has=Boolean(d?.activeProject);
  $('emptyDashboard').classList.toggle('hidden',has);
  $('dashboardContent').classList.toggle('hidden',!has);
  if (!has) return;
  $('dashboardProjectName').textContent=d.activeProject.name;
  $('projectStatus').textContent=d.activeProject.status;
  $('metricProducts').textContent=String(d.products?.length||0);
  $('metricOutputs').textContent=String(d.outputs?.length||0);
  $('metricTasks').textContent=String(d.tasks?.length||0);
  renderProgress();
  const [text,target]=bestNextAction();
  $('nextActionText').textContent=text;
  $('nextActionButton').onclick=()=>showView(target);
}
function renderPartnerContext() {
  const root=$('partnerContext'); root.replaceChildren();
  const d=state.dashboard||{};
  if (!d.activeProject) { root.textContent='Create a project first.'; return; }
  const dl=document.createElement('dl');
  const entries=[
    ['Project',d.activeProject.name],
    ['Status',d.activeProject.status],
    ['Research',d.research?.ideaName||'Not selected'],
    ['Product',d.products?.[0]?.name||'Not built'],
    ['Brand',d.brand?.name||'Not created'],
    ['Saved packs',String(d.outputs?.length||0)]
  ];
  entries.forEach(([k,v])=>{ const dt=document.createElement('dt');dt.textContent=k;const dd=document.createElement('dd');dd.textContent=v;dl.append(dt,dd); });
  root.append(dl);
}
function syncProductSelectors() {
  state.products=state.dashboard?.products||[];
  ['adsProductSelect','reelProductSelect','brandProductSelect'].forEach(id=>{
    const s=$(id); const old=s.value; s.replaceChildren();
    if (!state.products.length){const o=document.createElement('option');o.value='';o.textContent='Create a product first';s.append(o);s.disabled=true;return;}
    s.disabled=false; state.products.forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.name;o.selected=p.id===old;s.append(o);});
  });
}
function renderSaved() {
  const pRoot=$('savedProjects'); pRoot.replaceChildren();
  state.projects.forEach(p=>{const row=document.createElement('button');row.type='button';row.className='saved-row';row.innerHTML='<strong></strong><span></span>';row.querySelector('strong').textContent=p.name;row.querySelector('span').textContent=`${p.status} · ${new Date(p.updatedAt).toLocaleDateString()}`;row.addEventListener('click',async()=>{state.activeProjectId=p.id;fillProjectSelect();await loadWorkspace();showView('dashboard');});pRoot.append(row);});
  const oRoot=$('savedOutputs'); oRoot.replaceChildren();
  const outputs=state.dashboard?.outputs||[];
  if(!outputs.length){oRoot.textContent='No creative packs saved yet.';return;}
  outputs.forEach(o=>{
    const row=document.createElement('button');row.className='saved-row';row.type='button';row.innerHTML='<strong></strong><span></span>';
    row.querySelector('strong').textContent=o.title;row.querySelector('span').textContent=`${o.type} · ${new Date(o.createdAt).toLocaleDateString()} · Open`;
    row.addEventListener('click',()=>{
      if(o.type==='ad-pack'){renderAds(o.payload);showView('ads');}
      else if(o.type==='reel'){renderReel(o.payload);showView('reels');}
      else if(o.type==='sales-listing'){renderSalesListing(o.payload);showView('product');}
      else if(o.type==='design'){showView('design');}
      else showView('dashboard');
    });
    oRoot.append(row);
  });
}
function renderFactoryAssets() {
  const root=$('factoryAssets');
  if (!root) return;
  root.replaceChildren();
  if (!state.factoryAssets.length) {
    const empty=document.createElement('p'); empty.className='factory-hint'; empty.textContent='No downloadable files saved in this project yet.'; root.append(empty); return;
  }
  const heading=document.createElement('h3'); heading.textContent='Saved product files'; root.append(heading);
  state.factoryAssets.forEach(asset=>{
    const row=document.createElement('div'); row.className='factory-asset';
    const meta=document.createElement('div'); const title=document.createElement('strong'); title.textContent=asset.filename||asset.title;
    const detail=document.createElement('small'); detail.textContent=[asset.type,asset.pages?asset.pages+' pages':'',asset.label||'',new Date(asset.createdAt).toLocaleDateString()].filter(Boolean).join(' · ');
    meta.append(title,detail);
    const link=document.createElement('a'); link.className='secondary'; link.textContent='Download'; link.href='/api/v2/factory/download?projectId='+encodeURIComponent(state.activeProjectId)+'&fileId='+encodeURIComponent(asset.fileId); link.setAttribute('download',asset.filename||'product');
    const actions=document.createElement('div');actions.className='factory-asset-actions';actions.append(link);
    if(asset.previewFileId){const preview=document.createElement('button');preview.className='secondary';preview.type='button';preview.textContent='Preview / edit';preview.addEventListener('click',()=>showFactoryPreview(asset));actions.append(preview);const companion=document.createElement('a');companion.className='secondary';companion.textContent='Download interactive copy';companion.href='/api/v2/factory/download?projectId='+encodeURIComponent(state.activeProjectId)+'&fileId='+encodeURIComponent(asset.previewFileId);companion.setAttribute('download',asset.previewFilename||'interactive.html');actions.append(companion);}
    row.append(meta,actions); root.append(row);
  });
}
function showFactoryPreview(asset){
  const panel=$('factoryPreview')?.closest('.factory-preview');if(!panel||!asset?.previewFileId)return;
  panel.classList.remove('hidden');$('factoryPreviewTitle').textContent=asset.previewFilename||asset.filename||'Product preview';
  const links=$('factoryDownloadLinks');links.replaceChildren();
  for(const [id,name,label] of [[asset.fileId,asset.filename||'product','Download file'],[asset.previewFileId,asset.previewFilename||'interactive.html','Download interactive copy']]){if(!id)continue;const a=document.createElement('a');a.className='secondary';a.textContent=label;a.href='/api/v2/factory/download?projectId='+encodeURIComponent(state.activeProjectId)+'&fileId='+encodeURIComponent(id);a.setAttribute('download',name);links.append(a);}
  $('factoryPreview').src='/api/v2/factory/download?projectId='+encodeURIComponent(state.activeProjectId)+'&fileId='+encodeURIComponent(asset.previewFileId)+'&inline=1';
  panel.scrollIntoView({behavior:'smooth',block:'start'});
}
function renderExistingProduct() {
  const p=state.dashboard?.products?.[0];
  if (!p) { state.currentProduct=null; $('productForm').reset(); $('productForm').querySelector('button[type="submit"]').textContent='Build product'; $('productResult').innerHTML='<div class="placeholder"><strong>No product built yet.</strong><p>Choose an idea in Research, or fill the fields and build.</p></div>'; return; }
  renderProduct(p);
}
function renderProduct(p) {
  state.currentProduct=p;
  $('productNameV2').value=p.name||'';
  $('productAudience').value=p.audience||'';
  $('productProblem').value=p.problem||'';
  $('productOutcome').value=p.outcome||'';
  $('productPrice').value=p.price??'';
  $('productCurrency').value=p.currency||'USD';
  $('productForm').querySelector('button[type="submit"]').textContent='Update product';
  const root=$('productResult'); root.replaceChildren();
  const h=document.createElement('h2');h.textContent=p.name;root.append(h);
  const intro=document.createElement('p');intro.textContent=p.description||'';root.append(intro);
  const list=document.createElement('div');list.className='output-list';
  const items=[['Audience',p.audience],['Problem',p.problem],['Outcome',p.outcome],['USP',p.usp],['Price',p.price!=null?`${p.price} ${p.currency||'USD'}`:'—'],['Offer',p.offer],['Bonus',p.bonus],['Delivery',p.delivery],['Refund policy',p.refundPolicy]];
  items.forEach(([k,v])=>{if(!v)return;const d=document.createElement('div');const strong=document.createElement('strong');strong.textContent=k;const span=document.createElement('span');span.textContent=v;d.append(strong,span);list.append(d);});
  root.append(list);
}
function renderBrand(brand) {
  const root=$('brandResult'); root.replaceChildren();
  if(!brand){root.innerHTML='<div class="placeholder"><strong>No brand profile yet.</strong><p>Generate one after creating a product.</p></div>';return;}
  const h=document.createElement('h2');h.textContent=brand.name;root.append(h);
  const p=document.createElement('p');p.textContent=brand.tagline||'';root.append(p);
  const colors=document.createElement('div');colors.className='color-row';(brand.colors||[]).forEach(c=>{const s=document.createElement('span');s.className='swatch';s.style.background=c;s.title=c;colors.append(s);});root.append(colors);
  const list=document.createElement('div');list.className='output-list';
  [['Voice',(brand.voice||[]).join(' · ')],['Tone',brand.tone],['Description',brand.description],['Buyer',brand.buyerPersona?.who],['Pain',brand.buyerPersona?.pain],['Desire',brand.buyerPersona?.desire]].forEach(([k,v])=>{if(!v)return;const d=document.createElement('div');d.innerHTML='<strong></strong><span></span>';d.querySelector('strong').textContent=k;d.querySelector('span').textContent=v;list.append(d);});
  root.append(list);
}

async function loadRecipes() {
  const data=await api(`/api/v2/recipes?language=${profileLanguage()}`);
  state.recipes=data.recipes||[];
  const root=$('recipeGrid'); root.replaceChildren();
  state.recipes.forEach(r=>{
    const card=document.createElement('div');card.className='recipe';
    const strong=document.createElement('strong');strong.textContent=r.name;
    const button=document.createElement('button');button.className='ghost';button.type='button';button.textContent='Start';button.addEventListener('click',()=>runRecipe(r));
    card.append(strong,button);root.append(card);
  });
}
async function runRecipe(recipe) {
  if(!state.activeProjectId){openProjectModal();return;}
  try{
    await api('/api/v2/tasks',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,recipe:recipe.id})});
    const routes={'find-product':'research','launch-product':'product','meta-campaign':'ads','viral-reel':'reels','improve-offer':'product','analyze-campaign':'partner','7-day-content':'partner','landing-page':'partner'};
    notice(`${recipe.name} added to Tasks.`,'success');
    await loadWorkspace(false); showView(routes[recipe.id]||'dashboard');
  }catch(e){notice(e.message,'error');}
}

async function loadWorkspace(showLoading=true) {
  const previousInkProject=state.dashboard?.activeProject?.id;
  if(showLoading) notice('Loading workspace…');
  await refreshProjects();
  restoreFactoryDraft();
  const query=state.activeProjectId?`?projectId=${encodeURIComponent(state.activeProjectId)}`:'';
  state.dashboard=await api('/api/v2/dashboard'+query);
  if(previousInkProject && previousInkProject!==state.activeProjectId)clearInk?.();
  state.factoryAssets=state.activeProjectId?(await api('/api/v2/factory/assets'+query)).assets||[]:[];
  const savedPlan=state.activeProjectId?await api('/api/v2/launch/plan'+query):{plan:null};
  state.launchPlan=savedPlan.plan||null;
  const savedMarket=state.activeProjectId?await api('/api/v2/research/market'+query):{search:null,available:false};
  state.marketSearch=savedMarket.search||null;
  renderMarketEvidence(state.marketSearch,savedMarket.available);
  fillLaunchForm(state.launchPlan,state.dashboard.activeProject);
  renderLaunchPlan(state.launchPlan);
  state.products=state.dashboard.products||[];
  state.analysis=state.dashboard.research?.payload||null;
  state.selectedIdea=state.analysis?.idea||null;
  state.ideas=[];
  if(state.dashboard.activeProject&&state.analysis){
    try{
      const data=await api('/api/v2/research/ideas',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,language:profileLanguage()})});
      state.ideas=data.ideas||[];
      if(!state.selectedIdea) state.selectedIdea=state.ideas.find(idea=>idea.name===state.analysis.ideaName)||null;
    }catch{}
  }
  profileChips(state.dashboard.activeProject);
  if(state.currentView==='leads') loadLeads();
  renderIdeas();
  if(state.analysis)renderAnalysis(state.analysis);else $('analysisPanel').classList.add('hidden');
  renderDashboard(); renderPartnerContext(); syncProductSelectors(); renderSaved(); renderSavedVideos(state.dashboard.outputs||[]); renderExistingProduct(); const savedListing=(state.dashboard.outputs||[]).find(item=>item.type==='sales-listing'); if(savedListing)renderSalesListing(savedListing.payload); renderBrand(state.dashboard.brand); renderFactoryAssets(); window.dispatchEvent(new CustomEvent('localgrowth:design-context',{detail:{project:state.dashboard.activeProject,dashboard:state.dashboard}}));
  if (state.dashboard.activeProject) notice(state.health.v2AiReady
    ? `Workspace ready. ${state.health.v2AiProvider} live AI is enabled for business strategy.`
    : `Workspace ready. Local templates are active; this is simulated output, not live AI. ${state.health.v2AiProvider} is not being called.`,'success');
  else notice('Create your first project to start from zero.');
}

$('projectForm').addEventListener('submit',async e=>{
  e.preventDefault(); $('projectFormError').textContent='';
  const body={
    name:$('newProjectName').value.trim()||'My online business project',
    country:$('newCountry').value.trim(),
    budget:$('newBudget').value.trim(),
    skills:$('newSkills').value.trim(),
    timeAvailable:$('newTime').value.trim(),
    businessType:$('newBusinessType').value,
    marketScope:$('newMarketScope').value,
    payoutMethods:$('newPayouts').value.trim()
  };
  try{
    const data=await api('/api/v2/projects',{method:'POST',body:JSON.stringify(body)});
    state.activeProjectId=data.project.id; closeProjectModal(); $('projectForm').reset();
    await loadWorkspace();
    if(state.pendingPartnerMessage){
      const message=state.pendingPartnerMessage;state.pendingPartnerMessage='';showView('partner');await sendPartnerMessage(message);
    }else{showView('research');await findIdeas();}
  }catch(err){$('projectFormError').textContent=err.message;}
});

async function findIdeas({skipConfirmation=false}={}) {
  if(!state.activeProjectId){openProjectModal();return}
  try{
    if(!skipConfirmation&&state.health?.marketSearchAvailable&&!window.confirm('This uses live OpenAI web search and AI to find product candidates. API usage may incur charges. Continue?'))return;
    notice('Searching current market signals and ranking product candidates…');
    const data=await api('/api/v2/research/ideas',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,language:profileLanguage(),includeMarketEvidence:true})});
    state.ideas=data.ideas||[]; state.selectedIdea=null; state.analysis=null; renderIdeas();renderIdeaEvidence(data.marketEvidence,data.dataStatus);
    notice(data.dataStatus||'Ideas ready.','success');
  }catch(e){notice(e.message,'error')}
}
$('findIdeasButton').addEventListener('click',findIdeas);

async function runLaunchAutopilot(){
  if(!state.activeProjectId){openProjectModal();return}
  const button=$('launchAutopilotButton'),status=$('launchAutopilotStatus');
  if(!state.health?.marketSearchAvailable){status.textContent='Live OpenAI web search is not configured, so the Studio cannot verify market demand or choose a market-backed candidate yet.';return}
  if(!window.confirm('The Studio will search current market signals, choose the highest execution-fit candidate, analyze competitors, and save a product and ad-copy draft. This makes several OpenAI requests that may incur API charges. It will not purchase or publish anything. Continue?'))return;
  button.disabled=true;
  try{
    status.textContent='Step 1 of 4: searching live market signals and ranking product candidates…';
    const ideasData=await api('/api/v2/research/ideas',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,language:profileLanguage(),includeMarketEvidence:true})});
    state.ideas=ideasData.ideas||[];state.selectedIdea=null;state.analysis=null;renderIdeas();renderIdeaEvidence(ideasData.marketEvidence,ideasData.dataStatus);
    if(!state.ideas.length)throw new Error('No product candidates were returned. Check the project profile and try again.');
    if(!ideasData.marketEvidence?.available)throw new Error(ideasData.marketEvidence?.message||'Live market search returned no cited sources. No product was auto-selected.');
    const chosen=[...state.ideas].sort((a,b)=>(Number(b.score)||0)-(Number(a.score)||0))[0];
    state.selectedIdea=chosen;renderIdeas();
    status.textContent='Step 2 of 4: checking competitors and validation signals for '+chosen.name+'…';
    const research=await analyzeIdeaNow(chosen,{skipConfirmation:true,includeMarketEvidence:true});
    if(!research)throw new Error('The candidate could not be analyzed.');
    if(!research.marketEvidence?.available)throw new Error(research.marketEvidence?.message||'Competitor search returned no cited sources. The candidate was not advanced to a product draft.');
    status.textContent='Step 3 of 4: building the smallest sellable product draft…';
    const built=await api('/api/v2/products/build',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,idea:chosen,language:profileLanguage()})});
    status.textContent='Step 4 of 4: preparing ad-copy angles…';
    await api('/api/v2/ads/generate',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId:built.product.id,language:profileLanguage()})});
    await loadWorkspace(false);showView('product');
    status.textContent='Done. Selected '+chosen.name+' by execution-fit score, saved its product and ad-copy drafts, and attached cited source leads. Review competitor evidence before investing; search signals are not proof of sales.';
    notice('Product candidate and launch drafts saved to this project.','success');
  }catch(e){status.textContent=e.message||'The launch draft could not be completed.';notice(status.textContent,'error')}
  finally{button.disabled=false}
}
$('launchAutopilotButton')?.addEventListener('click',runLaunchAutopilot);

function renderIdeaEvidence(evidence,dataStatus){
  const root=$('ideaEvidence');
  root.replaceChildren();
  root.classList.remove('hidden');
  const heading=document.createElement('h3');
  heading.textContent='Market research evidence';
  const status=document.createElement('p');
  status.textContent=dataStatus||'Market source status is unavailable.';
  root.append(heading,status);
  if(evidence?.summary){const summary=document.createElement('p');summary.className='market-summary';summary.textContent=evidence.summary;root.append(summary)}
  if(!evidence?.available){
    const message=document.createElement('p');message.className='notice';
    message.textContent=evidence?.message||'Live search is not configured. No web search was performed.';
    root.append(message);return;
  }
  const disclaimer=document.createElement('small');
  disclaimer.textContent='Search excerpts are source leads, not verified demand, prices or sales.';
  root.append(disclaimer);
  for(const item of evidence.sources||[]){
    const article=document.createElement('article');article.className='market-evidence-item';
    const link=document.createElement('a');link.textContent=item.title;link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
    const excerpt=document.createElement('p');excerpt.textContent=item.excerpt;
    const meta=document.createElement('small');meta.textContent=[item.publishedAt,item.score===null?'':`Search relevance ${Math.round(item.score*100)}%`].filter(Boolean).join(' · ');
    article.append(link,excerpt,meta);root.append(article);
  }
}
function renderIdeas() {
  const root=$('ideasGrid');root.replaceChildren();
  if(!state.ideas.length){const p=document.createElement('p');p.className='notice';p.textContent='Tap “Find ideas” to rank business ideas from your project profile.';root.append(p);return;}
  state.ideas.forEach(idea=>{
    const card=document.createElement('article');card.className='idea-card'+(state.selectedIdea?.id===idea.id?' selected':'');
    const score=document.createElement('div');score.className='idea-score';score.innerHTML='<span class="kicker">EXECUTION FIT</span><strong></strong>';score.querySelector('strong').textContent=String(idea.score);
    const h=document.createElement('h3');h.textContent=idea.name;
    const p=document.createElement('p');p.textContent=idea.promise;
    const meta=document.createElement('div');meta.className='idea-meta';[idea.type,idea.setupCost,`Competition: ${idea.competition}`].forEach(v=>{const s=document.createElement('span');s.textContent=v;meta.append(s);});
    const why=document.createElement('p');why.textContent=idea.differentiation;
    const actions=document.createElement('div');actions.className='idea-actions';
    const analyze=document.createElement('button');analyze.className='secondary';analyze.textContent='Analyze';analyze.onclick=()=>analyzeIdeaNow(idea);
    const build=document.createElement('button');build.className='ghost';build.textContent='Use this idea';build.onclick=async()=>{state.selectedIdea=idea;renderIdeas();const result=await analyzeIdeaNow(idea);if(result)showView('product');};
    const plan=document.createElement('button');plan.className='secondary';plan.textContent='Plan costs & launch';
    plan.onclick=()=>{
      fillLaunchForm(null,state.dashboard?.activeProject);
      const mapped=idea.type==='ecommerce'?'physical':idea.type;
      if(['digital','physical','service','dropshipping','print_on_demand'].includes(mapped))$('launchBusinessType').value=mapped;
      $('launchProductName').value=idea.name||'';
      $('launchAudience').value=idea.targetCustomer||'';
      $('launchOutcome').value=idea.promise||'';
      syncLaunchBusinessType();showView('business');
    };
    actions.append(analyze,build,plan);card.append(score,h,p,meta,why,actions);root.append(card);
  });
}
async function analyzeIdeaNow(idea,{skipConfirmation=false,includeMarketEvidence=true}={}) {
  try{
    if(!skipConfirmation&&includeMarketEvidence&&state.health?.marketSearchAvailable&&!window.confirm('This searches current competitors and offers for this idea. OpenAI web-search usage may incur charges. Continue?'))return null;
    state.selectedIdea=idea;renderIdeas();notice('Analyzing current competitors, offers and validation signals…');
    const data=await api('/api/v2/research/analyze',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,idea,language:profileLanguage(),includeMarketEvidence})});
    state.analysis=data.analysis;renderAnalysis(data.analysis);await loadWorkspace(false);notice(data.dataStatus||'Idea analysis saved to the project.','success');return data;
  }catch(e){notice(e.message,'error');return null}
}
function fillLaunchForm(plan=null,project=null) {
  const values=plan?.inputs||{};
  const defaults={businessType:project?.profile?.businessType, country:project?.profile?.country};
  const map={businessType:'launchBusinessType',productName:'launchProductName',audience:'launchAudience',country:'launchCountry',problem:'launchProblem',outcome:'launchOutcome',marketNotes:'launchMarketNotes',marketSource:'launchMarketSource',marketSourceUrl:'launchMarketSourceUrl',supplierName:'launchSupplierName',supplierSourceUrl:'launchSupplierUrl',currency:'launchCurrency',sellingPrice:'launchSellingPrice',unitCost:'launchUnitCost',shippingCost:'launchShippingCost',packagingCost:'launchPackagingCost',otherCost:'launchOtherCost',platformFeePercent:'launchPlatformFee',marketingCostPerSale:'launchMarketingCost'};
  for(const [key,id] of Object.entries(map)){
    const el=$(id),value=values[key]??defaults[key];
    if(value!==undefined&&value!==null&&value!=='')el.value=String(value);
    else if(key==='businessType')el.value='';
    else if(['productName','audience','problem','outcome','marketNotes','marketSource','marketSourceUrl','supplierName','supplierSourceUrl','sellingPrice'].includes(key))el.value='';
    else if(key==='unitCost')el.value='';
    else if(['shippingCost','packagingCost','otherCost','platformFeePercent','marketingCostPerSale'].includes(key))el.value='0';
  }
  if(!plan&&project?.profile?.businessType==='ecommerce')$('launchBusinessType').value='physical';
  else if(!plan&&!['digital','physical','service','dropshipping','print_on_demand'].includes(project?.profile?.businessType))$('launchBusinessType').value='';
  syncLaunchBusinessType();
}
function syncLaunchBusinessType() {
  const type=$('launchBusinessType').value;
  const supplierRequired=['physical','dropshipping','print_on_demand'].includes(type);
  $('launchSupplierNameWrap').classList.toggle('hidden',!supplierRequired);
  $('launchSupplierUrlWrap').classList.toggle('hidden',!supplierRequired);
  const label=$('launchUnitCostLabel');
  label.childNodes[0].nodeValue=type==='service'?'Delivery / labor cost':type==='digital'?'Production cost':'Supplier / unit cost';
}
function prepareMarketSourceLinks() {
  const root=$('marketSourceLinks');
  if(!root)return;
  root.replaceChildren();
  const links=createMarketResearchLinks({productName:$('launchProductName').value,audience:$('launchAudience').value,country:$('launchCountry').value,businessType:$('launchBusinessType').value});
  if(!links.length){root.textContent='Enter an offer name and target country first.';return;}
  for(const item of links){
    const link=document.createElement('a');link.className='secondary';link.textContent=item.label;link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';root.append(link);
  }
}
$('openMarketSources').addEventListener('click',prepareMarketSourceLinks);
function renderMarketEvidence(search, available=Boolean(state.health?.marketSearchAvailable)) {
  const status=$('marketSearchStatus'),root=$('marketEvidenceResults');
  if(!status||!root)return;
  root.replaceChildren();
  if(!available){
    status.textContent='Live search is unavailable in this preview. No web request was made; the Studio is using local templates. A server-side Tavily key and ENABLE_MARKET_SEARCH=1 are required.';
    return;
  }
  if(!search){status.textContent='Live search is ready. Search results will be retrieved from Tavily and saved to this project.';return;}
  if(search.status!=='live_search_results'){
    status.textContent=search.message||'Live search was not performed.';return;
  }
  status.textContent=`Live search results from ${search.provider} · ${new Date(search.retrievedAt).toLocaleString()} · ${search.sources.length} sources. Snippets and vendor claims are unverified; open source pages before relying on them.`;
  for(const item of search.sources){
    const article=document.createElement('article');article.className='market-evidence-item';
    const title=document.createElement('a');title.textContent=item.title;title.href=item.url;title.target='_blank';title.rel='noopener noreferrer';
    const excerpt=document.createElement('p');excerpt.textContent=item.excerpt;
    const meta=document.createElement('small');meta.textContent=[item.publishedAt,item.score===null?'':`Search relevance ${Math.round(item.score*100)}%`].filter(Boolean).join(' · ');
    article.append(title,excerpt,meta);root.append(article);
  }
  if(!search.sources.length)root.textContent='The provider returned no usable HTTPS sources for this query.';
}
$('searchMarketSources').addEventListener('click',async()=>{
  const button=$('searchMarketSources');
  if(!state.activeProjectId){notice('Create or select a project before searching.','error');return;}
  const productName=$('launchProductName').value.trim(),country=$('launchCountry').value.trim();
  const marketScope=state.dashboard?.activeProject?.profile?.marketScope||'unsure';
  if(productName.length<2||(!['global'].includes(marketScope)&&country.length<2)){notice('Enter an offer name'+(marketScope==='global'?'':' and target country')+' before searching.','error');return;}
  button.disabled=true;button.textContent='Searching…';
  try{
    const data=await api('/api/v2/research/market',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productName,country,marketScope,audience:$('launchAudience').value.trim(),businessType:$('launchBusinessType').value})});
    state.marketSearch=data.search;renderMarketEvidence(data.search,data.search.available);
    if(data.search.available)notice('Live source results saved to this project. Verify source pages and current offers.','success');
    else notice(data.search.message||'Live search is not configured; no web request was made.');
  }catch(error){notice(error.message,'error');}
  finally{button.disabled=false;button.textContent='Search live sources';}
});
function resultSection(root,title,body) {
  const section=document.createElement('section');section.className='plan-result-section';
  const h=document.createElement('h3');h.textContent=title;section.append(h);
  if(typeof body==='string'){const p=document.createElement('p');p.textContent=body;section.append(p);}
  else if(Array.isArray(body)){const ul=document.createElement('ul');body.forEach(item=>{const li=document.createElement('li');li.textContent=item;ul.append(li);});section.append(ul);}
  root.append(section);
}
function renderLaunchPlan(plan) {
  const root=$('businessPlanResult');root.replaceChildren();
  if(!plan){root.innerHTML='<div class="placeholder"><strong>No launch plan saved yet.</strong><p>Enter your own costs and evidence notes above.</p></div>';return;}
  const title=document.createElement('h2');title.textContent=plan.title;root.append(title);
  const badge=document.createElement('p');badge.className='planner-simulation';badge.textContent=plan.simulationLabel;root.append(badge);
  resultSection(root,plan.marketEvidence.label,plan.marketEvidence.note+(plan.marketEvidence.notes?' '+plan.marketEvidence.notes:''));
  if(plan.marketEvidence.source)resultSection(root,'User-entered market source',plan.marketEvidence.source+(plan.marketEvidence.sourceUrl?' · '+plan.marketEvidence.sourceUrl:''));
  resultSection(root,plan.supplier.status==='not_required'?'Supplier details':'Supplier evidence',plan.supplier.note+(plan.supplier.name?' '+plan.supplier.name:'')+(plan.supplier.quoteUrl?' · '+plan.supplier.quoteUrl:''));
  const e=plan.economics,table=document.createElement('div');table.className='plan-economics';
  const rows=[['Selling price',e.sellingPrice],['Unit / delivery cost',e.unitCost],['Shipping / fulfillment',e.shippingCost],['Packaging',e.packagingCost],['Other variable cost',e.otherCost],['Platform fee',e.platformFee],['Marketing cost per sale',e.marketingCostPerSale],['Total costs',e.totalCosts],['Estimated profit',e.estimatedProfit],['Estimated margin',e.marginPercent+'%'],['Break-even ad cost ceiling',e.breakEvenAdCost]];
  rows.forEach(([label,value])=>{const row=document.createElement('div');const a=document.createElement('span'),b=document.createElement('strong');a.textContent=label;b.textContent=label==='Estimated margin'?String(value)+'%':String(value)+' '+e.currency;row.append(a,b);table.append(row);});
  root.append(table);resultSection(root,'Calculation',e.formula);
  resultSection(root,'Customer validation checklist',plan.researchChecklist);
  if(plan.supplierChecklist?.length)resultSection(root,'Supplier checks',plan.supplierChecklist);
  const ad=document.createElement('section');ad.className='plan-result-section';const h=document.createElement('h3');h.textContent=plan.adDraft.status;const p=document.createElement('p');p.textContent=plan.adDraft.copy;ad.append(h,p);root.append(ad);
  resultSection(root,'Launch checklist',plan.launchChecklist);
  if(plan.digitalFactoryNextStep)resultSection(root,'Digital product file',plan.digitalFactoryNextStep);
}
$('launchBusinessType').addEventListener('change',syncLaunchBusinessType);
$('businessPlanForm').addEventListener('submit',async event=>{
  event.preventDefault();$('businessPlanError').textContent='';
  if(!state.activeProjectId){openProjectModal();return;}
  const payload={
    projectId:state.activeProjectId,businessType:$('launchBusinessType').value,
    productName:$('launchProductName').value.trim(),audience:$('launchAudience').value.trim(),
    country:$('launchCountry').value.trim(),problem:$('launchProblem').value.trim(),outcome:$('launchOutcome').value.trim(),
    marketNotes:$('launchMarketNotes').value.trim(),marketSource:$('launchMarketSource').value.trim(),marketSourceUrl:$('launchMarketSourceUrl').value.trim(),
    supplierName:$('launchSupplierName').value.trim(),supplierSourceUrl:$('launchSupplierUrl').value.trim(),
    currency:$('launchCurrency').value,sellingPrice:Number($('launchSellingPrice').value),unitCost:Number($('launchUnitCost').value),
    shippingCost:Number($('launchShippingCost').value||0),packagingCost:Number($('launchPackagingCost').value||0),
    otherCost:Number($('launchOtherCost').value||0),platformFeePercent:Number($('launchPlatformFee').value||0),
    marketingCostPerSale:Number($('launchMarketingCost').value||0),language:profileLanguage()
  };
  try{
    notice('Calculating from the costs you entered; no market or supplier lookup is running.');
    const data=await api('/api/v2/launch/plan',{method:'POST',body:JSON.stringify(payload)});
    state.launchPlan=data.plan;renderLaunchPlan(data.plan);
    notice('Launch plan saved to this project. Verify every quote before using the estimate.','success');
  }catch(error){$('businessPlanError').textContent=error.message;}
});

function renderAnalysis(a) {
  const root=$('analysisPanel');root.classList.remove('hidden');root.replaceChildren();
  const title=document.createElement('div');title.className='card-head';const h=document.createElement('h3');h.textContent=a.ideaName;const verdict=document.createElement('span');verdict.className='status-pill';verdict.textContent=a.verdict;title.append(h,verdict);root.append(title);
  const vt=document.createElement('p');vt.textContent=a.verdictText;root.append(vt);
  const scores=document.createElement('div');scores.className='score-row';Object.entries(a.scores||{}).forEach(([k,v])=>{const d=document.createElement('div');d.className='score-box';const s=document.createElement('strong');s.textContent=v;const l=document.createElement('span');l.textContent=k;scores.append(d);d.append(s,l);});root.append(scores);
  const cols=document.createElement('div');cols.className='analysis-columns';
  const mk=(title,arr)=>{const sec=document.createElement('section');const h4=document.createElement('h4');h4.textContent=title;const ul=document.createElement('ul');(arr||[]).forEach(v=>{const li=document.createElement('li');li.textContent=v;ul.append(li);});sec.append(h4,ul);return sec;};
  cols.append(mk('Customer problems',a.customerProblems),mk('Selling angles',a.sellingAngles),mk('Differentiation',a.differentiationOpportunities),mk('Validation plan',a.validationPlan));root.append(cols);
  const foot=document.createElement('small');foot.textContent=a.dataStatus||'';root.append(foot);
  if(a.marketEvidence){
    const evidence=document.createElement('section');evidence.className='plan-result-section';
    const heading=document.createElement('h4');heading.textContent=profileLanguage()==='ar'?'مصادر المنافسين والسوق عالميًا':'Global market and competitor sources';
    const status=document.createElement('p');status.textContent=a.dataStatus||a.marketEvidence.message||'';
    evidence.append(heading,status);
    if(a.marketEvidence.available){
      const disclaimer=document.createElement('small');disclaimer.textContent=profileLanguage()==='ar'?'هذه دلائل بحث أولية؛ تحقق من الطلب والسعر والصفحة الأصلية.':'Search leads only; verify demand, pricing and the original page.';
      evidence.append(disclaimer);
      for(const source of a.marketEvidence.sources||[]){
        const item=document.createElement('article');item.className='market-evidence-item';
        const link=document.createElement('a');link.textContent=source.title;link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
        const excerpt=document.createElement('p');excerpt.textContent=source.excerpt;
        item.append(link,excerpt);evidence.append(item);
      }
    }else{
      const message=document.createElement('p');message.textContent=a.marketEvidence.message||'Live research is not configured; no web request was made.';evidence.append(message);
    }
    root.append(evidence);
  }
  const next=document.createElement('button');next.className='secondary';next.type='button';next.textContent='Plan costs & launch';
  next.addEventListener('click',()=>{const idea=state.selectedIdea;if(idea){fillLaunchForm(null,state.dashboard?.activeProject);const mapped=idea.type==='ecommerce'?'physical':idea.type;if(['digital','physical','service','dropshipping','print_on_demand'].includes(mapped))$('launchBusinessType').value=mapped;$('launchProductName').value=idea.name||'';$('launchAudience').value=idea.targetCustomer||'';$('launchOutcome').value=idea.promise||'';syncLaunchBusinessType();}showView('business');});
  root.append(next);
}

const FACTORY_DRAFT_FIELDS=['factoryType','factoryLanguage','factoryTitle','factoryTopic','factoryAudience','factoryOutcome','factoryPages','factoryLevel','factoryQuestionCount','factoryQuestions'];
function factoryDraftKey(){
  return state.activeProjectId?'local-growth-v2:factory-draft:'+state.activeProjectId:'';
}
function saveFactoryDraft(){
  const key=factoryDraftKey();
  if(!key)return;
  try{
    const draft=Object.fromEntries(FACTORY_DRAFT_FIELDS.map(id=>[id,$(id)?.value??'']));
    localStorage.setItem(key,JSON.stringify(draft));
  }catch{}
}
function restoreFactoryDraft(){
  const key=factoryDraftKey();
  if(!key)return;
  try{
    const draft=JSON.parse(localStorage.getItem(key)||'null');
    if(!draft||typeof draft!=='object')return;
    for(const id of FACTORY_DRAFT_FIELDS){
      const field=$(id);
      if(field&&Object.hasOwn(draft,id))field.value=String(draft[id]);
    }
    syncFactoryControls();
  }catch{}
}
for(const id of FACTORY_DRAFT_FIELDS){
  $(id)?.addEventListener('input',saveFactoryDraft);
  $(id)?.addEventListener('change',saveFactoryDraft);
}

function syncFactoryLabels(){
  const arabic=$('factoryLanguage').value==='ar';
  const labels={
    factoryType:arabic?'صيغة المنتج':'Product format',
    factoryLanguage:arabic?'اللغة':'Language',
    factoryTitle:arabic?'عنوان الملف':'File title',
    factoryTopic:arabic?'الموضوع':'Topic',
    factoryAudience:arabic?'الجمهور المستهدف':'Age / audience',
    factoryOutcome:arabic?'النتيجة المطلوبة':'Desired outcome',
    factoryPagesWrap:arabic?'عدد الصفحات':'Pages',
    factoryLevelWrap:arabic?'مستوى أوراق العمل':'Worksheet level',
    factoryQuestionCountWrap:arabic?'عدد الأسئلة (حتى هذا العدد من الأسطر التي أدخلتها)':'Question count (up to this many supplied lines)',
    factoryQuestionsWrap:arabic?'أسئلة الاختبار، سؤال واحد في كل سطر':'Quiz questions, one per line'
  };
  for(const [id,value] of Object.entries(labels)){
    const control=$(id);
    const label=control?.tagName==='LABEL'?control:control?.closest('label');
    const node=label&&Array.from(label.childNodes).find(item=>item.nodeType===Node.TEXT_NODE&&item.textContent.trim());
    if(node)node.textContent=value;
  }
  const formats=arabic
    ? ['كتاب إلكتروني / دفتر عمل متعدد الصفحات','كتاب تلوين وأنشطة','أوراق تعليمية مع مفتاح الإجابات','مخطط ميزانية XLSX مع معاينة للهاتف','ميزانية ومنظّم لمدة 12 شهرًا XLSX','لعبة أسئلة دون اتصال (HTML)']
    : ['Multi-page ebook / workbook','Coloring and activity book','Educational worksheets + answer key','Budget planner XLSX + mobile preview','Budget and 12-month organizer XLSX','Offline questions game (HTML)'];
  Array.from($('factoryType').options).forEach((option,index)=>{if(formats[index])option.textContent=formats[index];});
  $('factoryTitle').placeholder=arabic?'مثال: دفتر عمل عملي للمبتدئين':'A practical starter workbook';
  $('factoryTopic').placeholder=arabic?'ما الذي يعلّمه المنتج أو ينظّمه؟':'What the product teaches or organizes';
  $('factoryAudience').placeholder=arabic?'أصحاب الصالونات المبتدئون، العائلات، أصحاب الأعمال…':'Ages 7–9, families, small businesses…';
  $('factoryOutcome').placeholder=arabic?'ماذا سيتمكن المشتري من إنجازه؟':'What should the buyer be able to do?';
  $('factoryQuestions').placeholder=arabic?'اكتب سؤالًا | الإجابة الصحيحة | إجابة خاطئة 1 | إجابة خاطئة 2':'Question | correct answer | wrong answer 1 | wrong answer 2';
}
function syncFactoryControls(){
  syncFactoryLabels();
  const quiz=$('factoryType').value==='quiz';
  $('factoryQuestionsWrap').classList.toggle('hidden',!quiz);
  $('factoryQuestionCountWrap').classList.toggle('hidden',!quiz);
  $('factoryLevelWrap').classList.toggle('hidden',!['worksheet'].includes($('factoryType').value));
  $('factoryPagesWrap').classList.toggle('hidden',quiz||['budget','organizer'].includes($('factoryType').value));
  if(quiz)$('factoryHint').textContent=$('factoryLanguage').value==='ar'
    ? 'تستخدم اللعبة أسطر الأسئلة المكتملة التي تدخلها فقط. لا تُنشأ أسئلة تلقائيًا ولا يُستدعى مزوّد ذكاء اصطناعي.'
    : 'The quiz uses only complete question rows you provide, up to the selected count. No questions are invented and no AI provider is called.';
  else $('factoryHint').textContent=$('factoryLanguage').value==='ar'
    ? 'ينشئ هذا القالب المحلي الملفات من المعلومات التي تدخلها؛ لا يستدعي خدمة ذكاء اصطناعي. تتضمن منتجات PDF دفتر HTML تفاعليًا للرسم وحفظ الإجابات والطباعة. ملفات XLSX تتضمن معاينة تفاعلية مناسبة للهاتف.'
    : 'This local template factory uses the fields you enter; it does not call an AI service. PDF products include a touch-friendly HTML workbook for drawing and saved answers. Arabic PDFs embed a Unicode font and shape RTL text; their interactive companion can also be printed. XLSX budgets include a phone-friendly interactive preview.';
}
$('factoryType').addEventListener('change',syncFactoryControls);
$('factoryLanguage').addEventListener('change',syncFactoryControls);
syncFactoryControls();
$('generateAiProductFile').addEventListener('click',async()=>{
  if(!state.activeProjectId){openProjectModal();return;}
  const button=$('generateAiProductFile'),status=$('aiProductStatus');button.disabled=true;
  if(status)status.textContent='Generating the manuscript and PDF. Please keep this page open; it may take up to 90 seconds.';
  try{
    notice('Writing a full product draft with live AI. This request may incur provider usage charges.');
    const data=await api('/api/v2/products/generate-file',{method:'POST',timeoutMs:105000,body:JSON.stringify({projectId:state.activeProjectId,language:'en'})});
    await loadWorkspace(false);
    showFactoryPreview(data.asset);
    const message='Saved product draft: '+data.asset.filename;
    if(status)status.textContent=message;
    notice(message,'success');
  }catch(error){
    const message=error.name==='TimeoutError'?'The request took too long. No saved result was confirmed; check Saved product files before trying again.':error.message;
    if(status)status.textContent='Product draft was not confirmed: '+message;
    notice(message,'error');
  }
  finally{button.disabled=false;}
});
$('factoryForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!state.activeProjectId){openProjectModal();return;}
  const type=$('factoryType').value;
  const questions=type==='quiz'?$('factoryQuestions').value.split(/\r?\n/).map(line=>{
    const [question,answer,...wrong]=line.split('|').map(part=>part.trim());
    return {question,answer,wrong};
  }).filter(item=>item.question):[];
  const body={projectId:state.activeProjectId,productId:state.currentProduct?.id,type,language:$('factoryLanguage').value,title:$('factoryTitle').value.trim(),topic:$('factoryTopic').value.trim(),audience:$('factoryAudience').value.trim(),outcome:$('factoryOutcome').value.trim(),pages:Number($('factoryPages').value),questionCount:Number($('factoryQuestionCount').value),questionsPerPage:10,level:Number($('factoryLevel').value),questions};
  try{
    notice('Creating a real file locally. No AI or paid API call is used.');
    const data=await api('/api/v2/factory/generate',{method:'POST',body:JSON.stringify(body)});
    await loadWorkspace(false);
    showFactoryPreview(data.asset);
    notice('File created and saved to this project: '+data.asset.filename,'success');
  }catch(err){notice(err.message,'error');}
});
function renderSalesListing(listing){
  const root=$('productListingResult');if(!root)return;
  root.replaceChildren();
  if(!listing)return;
  const ar=containsArabic([listing.title,listing.description].join(' '));
  const labels=ar
    ? {title:'العنوان',subtitle:'العنوان الفرعي',description:'الوصف',problem:'مشكلة العميل',outcome:'النتيجة',included:'ما يتضمنه العرض',benefits:'الفائدة',audience:'الجمهور',price:'السعر',cta:'دعوة الإجراء',keywords:'كلمات البحث',notes:'قبل النشر'}
    : {title:'Title',subtitle:'Subtitle',description:'Description',problem:'Customer problem',outcome:'Outcome',included:'Included',benefits:'Benefits',audience:'Audience',price:'Price',cta:'Call to action',keywords:'Search keywords',notes:'Review before publishing'};
  const h=document.createElement('h3');h.textContent=listing.title||labels.title;root.append(h);
  const entries=[
    [labels.subtitle,listing.subtitle],[labels.description,listing.description],[labels.problem,listing.customerProblem],
    [labels.outcome,listing.customerOutcome],[labels.included,listing.included],[labels.benefits,(listing.benefits||[]).join('\n')],
    [labels.audience,listing.audience],[labels.price,listing.price],[labels.cta,listing.callToAction],
    [labels.keywords,(listing.searchKeywords||[]).join(', ')],[labels.notes,(listing.reviewNotes||[]).join('\n')]
  ];
  const copyText=entries.filter(([,value])=>value).map(([label,value])=>label+': '+value).join('\n\n');
  const copy=document.createElement('button');copy.type='button';copy.className='secondary';copy.textContent=ar?'نسخ نص العرض':'Copy listing text';
  copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(copyText);notice(ar?'تم نسخ مسودة العرض.':'Listing draft copied.','success');}catch{notice(ar?'تعذر النسخ؛ حدّد النص وانسخه يدويًا.':'Copy unavailable; select and copy the text manually.','error');}});
  root.append(copy);
  for(const [label,value] of entries){if(!value)continue;const section=document.createElement('section');section.className='listing-field';const strong=document.createElement('strong');strong.textContent=label;const p=document.createElement('p');p.textContent=value;section.append(strong,p);root.append(section);}
}
$('generateListing').addEventListener('click',async()=>{
  if(!state.activeProjectId){notice('Create or select a project first.','error');return;}
  const productId=state.currentProduct?.id;
  if(!productId){notice('Build or select a product first.','error');return;}
  const button=$('generateListing');button.disabled=true;
  try{
    notice('Preparing a sales listing draft for review…');
    const language=containsArabic(state.currentProduct.name)?'ar':profileLanguage();
    const data=await api('/api/v2/listing/generate',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId,language})});
    renderSalesListing(data.listing);await loadWorkspace(false);
    notice('Sales listing draft saved. It has not been published.','success');
  }catch(error){notice(error.message,'error');}
  finally{button.disabled=false;}
});
$('productForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!state.activeProjectId){openProjectModal();return;}
  const answers={
    name:$('productNameV2').value.trim(),
    audience:$('productAudience').value.trim(),
    problem:$('productProblem').value.trim(),
    outcome:$('productOutcome').value.trim(),
    price:$('productPrice').value ? Number($('productPrice').value) : undefined,
    currency:$('productCurrency').value
  };
  try{
    notice('Building the smallest sellable version…');
    const data=await api('/api/v2/products/build',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId:state.currentProduct?.id,idea:state.selectedIdea||{},answers,language:profileLanguage()})});
    renderProduct(data.product);await loadWorkspace(false);notice('Product blueprint saved.','success');
  }catch(err){notice(err.message,'error');}
});

function readFileDataUrl(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result||''));
    reader.onerror=()=>reject(new Error('Could not read the selected product photo.'));
    reader.readAsDataURL(file);
  });
}
async function loadBannerbearStatus(){
  const note=$('bannerbearNotice');
  if(!note)return;
  try{
    const data=await api('/api/v2/designs/status');
    note.textContent=data.available
      ? 'Bannerbear is connected. Choose a product photo, then tap Create design on an ad to render and save its creative.'
      : 'Bannerbear is not configured yet. Add its API key and template UID on the server to create designs from this phone.';
  }catch(e){note.textContent='Bannerbear status is unavailable. Sign in again and reload this page.';}
}
function renderAdDesign(design){
  const root=$('adDesignResults');
  const card=document.createElement('article');card.className='card ad-design-card';
  const title=document.createElement('h3');title.textContent=design.headline||'Generated ad design';
  const img=document.createElement('img');img.src=design.imageUrl;img.alt=design.headline||'Generated marketing design';img.loading='lazy';
  const actions=document.createElement('div');actions.className='ad-design-actions';
  const download=document.createElement('a');download.href=design.imageUrl;download.target='_blank';download.rel='noopener';download.textContent='Open or download PNG';download.className='secondary';
  actions.append(download);card.append(title,img,actions);root.prepend(card);
}
$('generateAds').addEventListener('click',async()=>{
  const productId=$('adsProductSelect').value;if(!productId){notice('Create a product first.','error');return;}
  try{
    notice('Creating four ad angles…');
    const data=await api('/api/v2/ads/generate',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId,language:$('adsLanguage').value})});
    renderAds(data.pack);await loadWorkspace(false);notice('Four ad variants saved. Nothing was launched.','success');
  }catch(e){notice(e.message,'error');}
});
function renderAds(pack) {
  const root=$('adsGrid');root.replaceChildren();
  (pack?.variants||[]).forEach(v=>{
    const card=document.createElement('article');card.className='ad-card';
    const angle=document.createElement('span');angle.className='angle';angle.textContent=v.label;
    const h=document.createElement('h3');h.textContent=v.headline;
    const p=document.createElement('p');p.textContent=v.primaryText;
    const desc=document.createElement('small');desc.textContent=`${v.description} · CTA: ${v.cta}`;
    const why=document.createElement('small');why.textContent=`Why test it: ${v.why}`;
    const visual=document.createElement('small');visual.textContent=`Visual: ${v.visualConcept}`;
    const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Create design';
    button.addEventListener('click',async()=>{
      const productId=$('adsProductSelect').value;
      if(!state.activeProjectId||!productId){notice('Choose a project and product first.','error');return;}
      const photo=$('adDesignPhoto').files?.[0];
      if(!photo){notice('Choose a product photo first.','error');return;}
      if(photo.size>5*1024*1024){notice('Product photo must be 5 MB or smaller.','error');return;}
      button.disabled=true;button.textContent='Rendering…';
      try{
        notice('Uploading the product photo and rendering your design…');
        const imageDataUrl=await readFileDataUrl(photo);
        const data=await api('/api/v2/designs/generate',{method:'POST',body:JSON.stringify({
          projectId:state.activeProjectId,productId,language:$('adsLanguage').value,
          headline:v.headline,primaryText:v.primaryText,cta:v.cta,imageDataUrl
        })});
        renderAdDesign(data.design);notice('Design created and saved to this project.','success');
      }catch(error){notice(error.message,'error');}
      finally{button.disabled=false;button.textContent='Create design';}
    });
    card.append(angle,h,p,desc,why,visual,button);root.append(card);
  });
}

$('generateReel').addEventListener('click',async()=>{
  const productId=$('reelProductSelect').value;if(!productId){notice('Create a product first.','error');return;}
  try{
    notice('Building Reel pack…');
    const data=await api('/api/v2/reels/generate',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId,language:$('reelLanguage').value})});
    renderReel(data.pack);await loadWorkspace(false);notice('Reel saved. No video provider was called.','success');
  }catch(e){notice(e.message,'error');}
});
function renderReel(r) {
  const root=$('reelResult');root.replaceChildren();
  const h=document.createElement('h2');h.textContent=r.hook;root.append(h);
  const p=document.createElement('p');p.textContent=r.voiceover;root.append(p);
  const scenes=document.createElement('div');scenes.className='scene-list';(r.scenes||[]).forEach(s=>{const row=document.createElement('div');row.className='scene';const t=document.createElement('time');t.textContent=s.seconds;const div=document.createElement('div');const strong=document.createElement('strong');strong.textContent=s.shot;const small=document.createElement('small');small.textContent=s.text;div.append(strong,document.createElement('br'),small);row.append(t,div);scenes.append(row);});root.append(scenes);
  const list=document.createElement('div');list.className='output-list';[['Caption',r.caption],['CTA',r.cta],['On-screen text',(r.onScreenText||[]).join(' · ')]].forEach(([k,v])=>{const d=document.createElement('div');d.innerHTML='<strong></strong><span></span>';d.querySelector('strong').textContent=k;d.querySelector('span').textContent=v;list.append(d);});root.append(list);
}

function renderSavedVideos(outputs=[]){
  const root=$('reelVideoResult');if(!root)return;
  root.replaceChildren();
  const capability=state.health?.video;
  const button=$('generateReelVideo');
  const note=$('videoCapabilityNote');
  if(button)button.disabled=!capability?.providerConnected;
  if(note)note.textContent=capability?.providerConnected
    ? 'Creates one 10-second vertical clip through HeyGen. Each generation is a paid API request; estimated cost is about $0.10 at the current promotional 480p rate or about $0.20 at standard 480p pricing. The provider sets the final charge.'
    : 'Your Reel script is free. Creating the actual video needs a HeyGen API key and video spending enabled by the owner; video generation is not connected in this preview.';
  const jobs=outputs.filter(item=>item.type==='ai-video');
  if(!jobs.length){
    const p=document.createElement('p');p.className='factory-hint';p.textContent='No video clips have been generated for this project yet.';root.append(p);return;
  }
  for(const job of jobs){
    const card=document.createElement('article');card.className='market-evidence-item';
    const heading=document.createElement('h3');heading.textContent=job.title||'Video ad';
    const status=document.createElement('p');status.textContent='Status: '+(job.payload?.status||'pending');
    card.append(heading,status);
    if(job.payload?.videoUrl){
      const video=document.createElement('video');video.controls=true;video.playsInline=true;video.src=job.payload.videoUrl;video.setAttribute('aria-label',heading.textContent);
      const link=document.createElement('a');link.href=job.payload.videoUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open or download video';
      card.append(video,link);
    }else if(['failed','cancelled'].includes(job.payload?.status)){
      const error=document.createElement('p');error.textContent=job.payload?.failureMessage||job.payload?.failureCode||'Video generation did not complete.';card.append(error);
    }else if(capability?.providerConnected){
      const check=document.createElement('button');check.type='button';check.className='secondary';check.textContent='Check video status';
      check.addEventListener('click',async()=>{
        check.disabled=true;check.textContent='Checking…';
        try{await pollSavedVideo(job.payload.videoId);}catch(error){notice(error.message,'error');}
        finally{check.disabled=false;check.textContent='Check video status';}
      });card.append(check);
    }
    root.append(card);
  }
}
async function pollSavedVideo(videoId,waitForCompletion=false){
  const root=$('reelVideoResult');
  for(let attempt=0;attempt<(waitForCompletion?20:1);attempt++){
    if(waitForCompletion&&attempt>0)await new Promise(resolve=>setTimeout(resolve,6000));
    const query=new URLSearchParams({projectId:state.activeProjectId,videoId});
    const data=await api('/api/v2/reels/video?'+query.toString());
    await loadWorkspace(false);
    if(!waitForCompletion||['completed','failed','cancelled'].includes(data.status))return data;
    if(root)root.setAttribute('data-video-status',data.status);
  }
  notice('The video is still processing. Use “Check video status” later.','info');
  return null;
}
$('generateReelVideo').addEventListener('click',async()=>{
  if(!state.activeProjectId){notice('Create or select a project first.','error');return;}
  const productId=$('reelProductSelect').value;if(!productId){notice('Create a product first.','error');return;}
  const agreed=window.confirm('This will send a paid HeyGen request for one 10-second 480p video. Estimated cost is about $0.10 at the current promotional rate or about $0.20 at standard pricing. Continue?');
  if(!agreed)return;
  const button=$('generateReelVideo');button.disabled=true;
  try{
    notice('Submitting the paid video request…');
    const data=await api('/api/v2/reels/video',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId,language:$('reelLanguage').value})});
    await loadWorkspace(false);
    notice('Video request submitted. The project will save its status and video link.','success');
    await pollSavedVideo(data.videoId,true);
  }catch(error){notice(error.message,'error');}
  finally{button.disabled=!state.health?.video?.providerConnected;}
});
$('generateBrand').addEventListener('click',async()=>{
  const productId=$('brandProductSelect').value;if(!productId){notice('Create a product first.','error');return;}
  try{
    notice('Building brand profile…');
    const data=await api('/api/v2/brand/generate',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,productId,language:$('brandLanguage').value})});
    renderBrand(data.brand);await loadWorkspace(false);notice('Brand Profile saved.','success');
  }catch(e){notice(e.message,'error');}
});

async function loadPartner() {
  const root=$('chatMessages');root.replaceChildren();
  if(!state.activeProjectId){const div=document.createElement('div');div.className='message-row assistant';div.textContent='Create a project first so I can keep your business context.';root.append(div);return;}
  try{
    const data=await api(`/api/v2/partner/messages?projectId=${encodeURIComponent(state.activeProjectId)}`);
    const msgs=data.messages||[];
    if(!msgs.length){const div=document.createElement('div');div.className='message-row assistant';div.textContent='Tell me where you are stuck. If you are starting from zero, say: “I want to make money online and I do not know what to sell.”';root.append(div);}
    else msgs.forEach(m=>appendMessage(m.role,m.content));
  }catch(e){notice(e.message,'error');}
}
function appendMessage(role,content) {
  const root=$('chatMessages');const div=document.createElement('div');div.className=`message-row ${role==='user'?'user':'assistant'}`;div.textContent=content;root.append(div);root.scrollTop=root.scrollHeight;
}
async function sendPartnerMessage(message) {
  appendMessage('user',message);
  try{
    const data=await api('/api/v2/partner',{method:'POST',body:JSON.stringify({projectId:state.activeProjectId,message,language:containsArabic(message)?'ar':'en'})});
    appendMessage('assistant',data.reply);
    if(data.nextAction&&['research','product','ads','reels','brand','dashboard'].includes(data.nextAction)){
      const chip=document.createElement('button');chip.className='ghost';chip.textContent=`Open ${data.nextAction}`;chip.onclick=()=>showView(data.nextAction);$('chatMessages').append(chip);
    }
  }catch(err){appendMessage('assistant',`Error: ${err.message}`);}
}
$('partnerForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const input=$('partnerInput');const message=input.value.trim();if(!message)return;input.value='';
  if(!state.activeProjectId){state.pendingPartnerMessage=message;openProjectModal();return;}
  await sendPartnerMessage(message);
});
document.querySelectorAll('[data-prompt]').forEach(btn=>btn.addEventListener('click',()=>{ $('partnerInput').value=btn.dataset.prompt; $('partnerInput').focus(); }));

$('nextActionButton').addEventListener('click',()=>{});
async function boot() {
  try{
    const res=await fetch('/api/health',{signal:AbortSignal.timeout(10000)});if(!res.ok)throw new Error('Studio server unavailable');
    state.health=await res.json();
    $('v2Engine').textContent=state.health.v2AiReady
      ? `${state.health.v2AiProvider} · Live AI`
      : `Local simulation · Not AI (${state.health.v2AiProvider} off)`;
    if(state.health.requiresLogin){
      $('signOutButton').classList.add('hidden');
      $('loginPanel').classList.remove('hidden'); $('studioApp').classList.add('hidden'); return;
    }
    $('signOutButton').classList.remove('hidden');
    $('loginPanel').classList.add('hidden');$('studioApp').classList.remove('hidden');
    await loadRecipes();await loadWorkspace();await loadBannerbearStatus();
  }catch(e){
    $('loginPanel').classList.remove('hidden');$('loginPanel').querySelector('p').textContent='The Studio backend is unavailable. '+e.message;
  }
}
$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();$('loginError').textContent='';
  try{
    await api('/api/session',{method:'POST',body:JSON.stringify({accessCode:$('loginCode').value})});
    $('loginCode').value='';$('signOutButton').classList.remove('hidden');$('loginPanel').classList.add('hidden');$('studioApp').classList.remove('hidden');await loadRecipes();await loadWorkspace();await loadBannerbearStatus();
  }catch(err){$('loginError').textContent=err.message;}
});
$('signOutButton').addEventListener('click',async()=>{
  try{
    await api('/api/session',{method:'DELETE'});
    $('signOutButton').classList.add('hidden');
    $('studioApp').classList.add('hidden');
    $('loginPanel').classList.remove('hidden');
    state.activeProjectId=null;
    clearInk?.();
    clearLeads();
    notice('You are signed out.','success');
  }catch(err){notice(err.message,'error');}
});
boot();



let leadEnglish=false;
const leadMessages={
  discard: ['تجاهل التغييرات غير المحفوظة؟', 'Discard unsaved changes?'],
  replaceOffer: ['استبدال العرض الحالي؟', 'Replace current offer?'],
  regenerate: ['راجع العرض وأعد إعداد المسودة', 'Review offer and regenerate draft'],
  saved: ['تم الحفظ', 'Saved'],
  earlier: ['تم حفظ النسخة السابقة', 'Earlier version saved'],
  required: ['أدخل اسم الشركة والعرض.', 'Enter the company and offer.'],
  replaceDraft: ['استبدال مسودة اللغة المختارة؟', 'Replace the draft in the selected language?'],
  review: ['راجع المسودة ثم احفظها.', 'Review and save the draft.'],
  prepare: ['أعدّ المسودة أولاً.', 'Prepare a draft first.'],
  copy: ['هل راجعت المستلم والعرض وتريد نسخ النص الحالي؟', 'Copy this draft after checking recipient and offer?'],
  copied: ['تم نسخ المسودة.', 'Draft copied.'],
  selectText: ['اضغط على النص المحدد لنسخه.', 'Tap the selection to copy.'],
  changed: ['تعديل غير محفوظ', 'Unsaved change'],
  search: ['قد يستهلك البحث رصيد مزوّد الخدمة. هل تريد المتابعة؟', 'Search may use provider credits. Continue?'],
};
function leadText(ar,en){return leadEnglish?en:ar;}
function leadMessage(key){return leadText(...leadMessages[key]);}

const leadForm=$('leadForm'), leadFields=leadForm.elements;
let stageFilter='';
let leadRevision=0, leadProject=null;
let savedLeadSnapshot=null;
let draftLanguage='ar', otherDraft='';
function draftPair(){
  const current=leadFields.draft.value;
  return draftLanguage==='ar'?{draft:current,draftEn:otherDraft}:{draft:otherDraft,draftEn:current};
}
function switchDraft(language){
  if(language!==draftLanguage){
    const previous=leadFields.draft.value;
    leadFields.draft.value=otherDraft;
    otherDraft=previous;
    draftLanguage=language;
    draftBaseline=null;
    $('leadResult').textContent='';
  }
  $('activeDraft').value=language;
  checkDraft();
}
$('activeDraft').onchange=()=>switchDraft($('activeDraft').value);
$('draftPurpose').name='draftPurpose';
function leadSnapshot(){
  return JSON.stringify({...Object.fromEntries(new FormData(leadForm)),...draftPair()});
}
function leadChanged(){
  return savedLeadSnapshot!==null && savedLeadSnapshot!==leadSnapshot();
}
function allowLeadReset(){
  return !leadChanged() || confirm(leadMessage('discard'));
}
window.addEventListener('beforeunload',event=>{
  if(leadChanged()){event.preventDefault();event.returnValue=true;}
});
let historyVersion=0;
function resetHistory(email){
  historyVersion++;
  $('leadHistory').open=false;
  $('leadHistory').hidden=!email;
  $('historyItems').replaceChildren();
}
leadFields.email.addEventListener('input',()=>resetHistory());
$('leadHistory').ontoggle=async()=>{
  const version=++historyVersion;
  if(!$('leadHistory').open || !leadProject)return;
  const root=$('historyItems');
  root.textContent='تحميل · Loading…';
  try{
    const {events}=await api('/api/v2/leads/history?projectId='+encodeURIComponent(leadProject),
      {method:'POST',body:JSON.stringify({email:leadFields.email.value})});
    if(version!==historyVersion)return;
    root.textContent=events.length?'':'لا تغييرات مسجلة · No recorded changes';
    const labels={new:'New',contacted:'Contacted',interested:'Interested',meeting:'Meeting',won:'Won',closed:'Closed'};
    for(const event of events){
      const li=document.createElement('li');
      const stage=Array.from(leadFields.stage.options).find(o=>o.value===event.stage);
      const date=new Date(event.recorded).toLocaleString();
      const next=event.followUp?new Date(event.followUp).toLocaleString():'—';
      li.textContent=[stage?.textContent,labels[event.stage],date,event.campaign,'المتابعة / Follow-up '+next].filter(Boolean).join(' · ');
      root.append(li);
    }
  }catch{
    if(version===historyVersion)root.textContent='تعذر التحميل · Could not load history';
  }
};
function clearLeads(){
  otherDraft="";
  draftLanguage="ar";
  resetHistory();
  draftBaseline=null;
  savedLeadSnapshot=null;
  leadRevision++;
  leadProject=null;
  $('leadArea').hidden=true;
  $('leadList').replaceChildren();
  $('offerIdeas').replaceChildren();
  $('ideaPreview').textContent='';
  $('leadSearch').reset();
  stageFilter='';
  $('campaignFilter').replaceChildren(new Option(leadEnglish?'All campaigns':'كل الحملات',''));
  selectedOffer=null;
  $('originFilter').value='';
  $('offerRows').replaceChildren();
  $('offerReport').open=false;
  $('resetOffer').hidden=true;
  $('campaignStats').replaceChildren();
  $('campaignNames').replaceChildren();
  $('leadFilter').value='';
  $('followFilter').value='';
  $('companyMatches').replaceChildren();
  $('findCompanies').disabled=!state.health?.marketSearchAvailable;
  $('lookupMessage').textContent=state.health?.marketSearchAvailable?'راجع كل موقع قبل إضافته. / Review each site before adding it.':'البحث الآلي غير مفعّل. يمكنك استخدام بحث Google اليدوي. / Live search is off. Use Google search manually.';
  $('leadNote').textContent='';
  leadForm.reset();
  $('leadResult').textContent='';
}
const originLabels={
  difference:'فرص التميّز · Differentiation',angle:'زوايا البيع · Selling angles',
  ad:'الإعلانات · Ads',product:'المنتجات · Products',project:'اسم المشروع · Project name',
  manual:'نص يدوي · Manual',unknown:'غير محدد · Unknown'
};
$('originFilter').replaceChildren(new Option('كل المصادر · All sources',''),
  ...Object.entries(originLabels).map(([key,label])=>new Option(label,key)));
$('originFilter').onchange=()=>{selectedOffer=null;renderCampaign();};
function setOrigin(key){
  leadFields.offerOrigin.value=key;
  $('originInfo').textContent=leadText('مصدر العرض · ','Offer source · ')+originLabels[key||'unknown'].split(' · ')[Number(leadEnglish)];
}
leadFields.offer.oninput=()=>setOrigin('manual');
function refreshOfferIdeas(){
  const picker=$('offerIdeas');
  picker.replaceChildren(new Option('اختر اقتراحاً · Select an idea',''));
  let total=0;
  function group(key,values){
    const seen=new Set();
    const section=document.createElement('optgroup');
    section.label=originLabels[key];
    section.dataset.origin=key;
    for(const raw of Array.isArray(values)?values:[]){
      if(typeof raw!=='string')continue;
      const value=raw.trim();
      if(!value || seen.has(value))continue;
      seen.add(value);
      total++;
      section.append(new Option(value.length>55?value.slice(0,52)+'…':value,value));
    }
    if(section.children.length)picker.append(section);
  }
  const dashboard=state.dashboard;
  if(dashboard?.activeProject?.id===state.activeProjectId){
    const research=dashboard.research?.payload;
    group('difference',research?.differentiationOpportunities);
    group('angle',research?.sellingAngles);
    group('ad',(dashboard.outputs||[]).filter(o=>o.type==='ad-pack')
      .flatMap(o=>o.payload?.variants||[]).map(v=>v?.headline));
    group('product',(dashboard.products||[]).map(p=>p.name));
  }
  picker.disabled=!total;
  picker.onchange();
}
$('offerIdeas').onchange=()=>{
  const picker=$('offerIdeas');
  $('ideaPreview').textContent=picker.disabled?'لا اقتراحات محفوظة · No saved ideas':picker.value;
  $('applyIdea').disabled=!picker.value || picker.value.length>500;
  if(picker.value.length>500)$('ideaPreview').textContent+=' (أكثر من 500 حرف · Over 500 characters)';
};
$('applyIdea').onclick=()=>{
  const value=$('offerIdeas').value;
  if(!value || value.length>500 || leadProject!==state.activeProjectId)return;
  if(leadFields.offer.value && leadFields.offer.value!==value &&
     !confirm(leadMessage('replaceOffer')))return;
  invalidateAssessment();
  leadFields.offer.value=value;
  checkDraft();
  setOrigin($('offerIdeas').selectedOptions[0].parentElement.dataset.origin);
  $('leadResult').textContent=leadMessage('regenerate');
  leadFields.offer.focus();
};
function editLead(row){
  if(!allowLeadReset())return false;
  leadForm.reset();
  $('leadResult').textContent='';
  refreshOfferIdeas();
  const headline=state.dashboard?.outputs?.find(o=>o.type==='ad-pack')?.payload?.variants?.[0]?.headline;
  leadFields.offer.value=String(headline||state.products?.[0]?.name||activeProject()?.name||'').slice(0,500);
  if(row) for(const key of ['company','email','offer','stage','draft','notes','source','campaign','contactName','openingAr','openingEn']) leadFields[key].value=row[key];
  setOrigin(row?row.offerOrigin||'':headline?'ad':state.products?.[0]?.name?'product':'project');
  if(!row)leadFields.campaign.value=$('campaignFilter').value;
  $('draftPurpose').value=row?.draftPurpose||'intro';
  if(row?.followUp){
    const date=new Date(row.followUp);
    leadFields.followUp.value=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  draftBaseline=null;
  checkDraft();
  const legacyEnglish=!row?.draftLang && !row?.draftEn && /^[a-z]/i.test(row?.draft?.trim()||'');
  draftLanguage=legacyEnglish?'en':row?.draftLang||'ar';
  otherDraft=row?.draftEn||'';
  if(draftLanguage==='en' && !legacyEnglish){
    otherDraft=row.draft;
    leadFields.draft.value=row.draftEn;
  }
  $('activeDraft').value=draftLanguage;
  checkDraft();
  resetHistory(row?.email);
  savedLeadSnapshot=leadSnapshot();
  return true;
}
async function loadLeads(record){
  if(!record && leadProject && leadProject===state.activeProjectId && leadChanged()){
    refreshOfferIdeas();
    return;
  }
  const submitted=record?leadSnapshot():null;
  if(!record) clearLeads();
  const id=state.activeProjectId;
  if(!id || (record && leadProject!==id)){
    $('leadNote').textContent='اختر مشروعاً أولاً. / Choose a project first.';
    return;
  }
  const version=++leadRevision;
  $('leadNote').textContent='جارٍ تحميل السجل… / Loading leads…';
  try{
    const {leads}=await api('/api/v2/leads?projectId='+encodeURIComponent(id),
      record?{method:'POST',body:JSON.stringify(record)}:{});
    if(version!==leadRevision || id!==state.activeProjectId)return;
    leadProject=id;
    $('leadNote').textContent=activeProject().name+' · عدد العملاء / Leads '+leads.length;
    $('leadArea').hidden=false;
    const campaigns=[...new Set(leads.map(row=>row.campaign).filter(Boolean))].sort();
    const selector=$('campaignFilter'), previous=selector.value;
    $('campaignNames').replaceChildren(...campaigns.map(name=>new Option(name,name)));
    selector.replaceChildren(new Option(leadEnglish?'All campaigns':'كل الحملات',''),...campaigns.map(name=>new Option(name,name)));
    selector.value=previous && record ? record.campaign : '';
    if(!record) editLead();
    else if(leadSnapshot()===submitted){
      resetHistory(record.email);
      savedLeadSnapshot=submitted;
      $('leadResult').textContent=leadMessage('saved');
    }else{
      $('leadResult').textContent=leadMessage('earlier');
    }
    leads.sort((a,b)=>(a.followUp||'z').localeCompare(b.followUp||'z'));
    $('leadList').replaceChildren(...leads.map(row=>{
      const button=document.createElement('button');
      const stage=Array.from(leadFields.stage.options).find(o=>o.value===row.stage);
      button.updateLabel=()=>{
        button.textContent=row.company+' · '+stage.textContent+' · '+row.email;
        if(row.campaign)button.textContent+=' · '+row.campaign;
        if(button.dataset.follow)button.textContent+=' · '+new Date(row.followUp).toLocaleString(leadEnglish?'en-GB':'ar-LB');
      };
      button.dataset.stage=row.stage;
      button.dataset.campaign=row.campaign;
      button.dataset.offer=row.offer;
      button.dataset.origin=row.offerOrigin||'unknown';
      if(row.followUp && !['closed','won'].includes(row.stage)){
        button.dataset.follow=row.followUp;

      }
      button.updateLabel();
      button.onclick=()=>{if(editLead(row))leadForm.scrollIntoView({block:'start'});};
      return button;
    }));
    renderCampaign();
  }catch(error){
    if(version===leadRevision) $('leadNote').textContent=$('leadResult').textContent=error.message;
  }
}
$('newLead').onclick=()=>editLead();
let draftBaseline=null;
function draftContext(){
  return JSON.stringify(['company','email','contactName','offer','openingAr','openingEn','draft']
    .map(key=>leadFields[key].value).concat($('draftPurpose').value));
}
function checkDraft(){
  const exists=Boolean(leadFields.draft.value.trim());
  const needsReview=exists && draftContext()!==draftBaseline;
  $('reviewDraft').hidden=!needsReview;
  $('draftCheck').textContent=!exists?'':!needsReview?'':draftBaseline===null?
    leadText('راجع المستلم والعرض قبل النسخ','Check recipient and offer before copying'):
    leadText('تغيّر النص أو بيانات الرسالة. راجعها أو أعد إعدادها.','Draft or details changed. Review or regenerate.');
  return needsReview;
}
function markDraftReviewed(){
  draftBaseline=draftContext();
  checkDraft();
}
$('reviewDraft').onclick=markDraftReviewed;
leadForm.addEventListener('input',checkDraft);
leadForm.addEventListener('change',checkDraft);
function prepareLeadDraft(ar){
  const company=leadFields.company.value.trim(), offer=leadFields.offer.value.trim();
  if(!company || !offer){$('leadResult').textContent=leadMessage('required');return;}
  const target=ar?'ar':'en';
  const existing=target===draftLanguage?leadFields.draft.value:otherDraft;
  if(existing.trim() && !confirm(leadMessage('replaceDraft')))return;
  switchDraft(target);
  const name=leadFields.contactName.value.trim();
  const greeting=ar?'مرحباً '+(name||'فريق '+company)+'،':'Hello '+(name||company+' team')+',';
  const opening=(ar?leadFields.openingAr:leadFields.openingEn).value.trim();
  const purpose=$('draftPurpose').value;
  let body;
  if(purpose==='follow'){
    body=ar?'أتواصل معكم مجدداً بخصوص «'+offer+'». هل لديكم أسئلة عن التفاصيل أو التكلفة؟':
      'I’m following up on '+offer+'. Would details about pricing or next steps be helpful?';
  }else if(purpose==='meet'){
    body=ar?'هل يناسبكم لقاء قصير لمناقشة «'+offer+'»؟ ما الوقت الأنسب لكم هذا الأسبوع؟':
      'Could we discuss '+offer+' on a short call? What time works for you this week?';
  }else{
    body=ar?'أودّ أن أعرّفكم بعرضنا «'+offer+'». هل يناسبكم أن أرسل لكم مثالاً يناسب نشاطكم؟\n\nشكراً لوقتكم.':
      'I would like to introduce our offer: '+offer+'. Would you like to see an example tailored to your business?\n\nThank you for your time.';
  }
  leadFields.draft.value=[greeting,opening,body].filter(Boolean).join('\n\n');
  markDraftReviewed();
  $('leadResult').textContent=leadMessage('review');
}
$('draftAr').onclick=()=>prepareLeadDraft(true);
$('draftEn').onclick=()=>prepareLeadDraft(false);
leadForm.onsubmit=e=>{
  e.preventDefault();
  const record={...Object.fromEntries(new FormData(leadForm)),...draftPair(),draftLang:draftLanguage};
  if(record.followUp)record.followUp=new Date(record.followUp).toISOString();
  loadLeads(record);
};
$('leadSearch').onsubmit=e=>{
  e.preventDefault();
  const query=e.currentTarget.elements.q.value.trim();
  if(query) window.open('https://www.google.com/search?q='+encodeURIComponent(query),'_blank','noopener,noreferrer');
};
$('copyDraft').onclick=async()=>{
  const field=leadFields.draft;
  if(!field.value.trim()){ $('leadResult').textContent=leadMessage('prepare');return; }
  try{
    if(checkDraft() && !confirm(leadMessage('copy')))return;
    await navigator.clipboard.writeText(field.value);
    $('leadResult').textContent=leadMessage('copied');
  }catch{
    field.select();
    $('leadResult').textContent=leadMessage('selectText');
  }
};
let selectedOffer=null;
const reuseOffer=document.createElement('button');
reuseOffer.type='button';
reuseOffer.hidden=true;
$('resetOffer').after(reuseOffer);
reuseOffer.onclick=()=>{
  if(!selectedOffer || !leadProject || leadProject!==state.activeProjectId)return;
  const campaign=$('campaignFilter').value;
  const origin=$('originFilter').value;
  const origins=new Set(Array.from($('leadList').children)
    .map(button=>button.dataset)
    .filter(row=>row.offer===selectedOffer && (!campaign||row.campaign===campaign) &&
      (!origin||row.origin===origin))
    .map(row=>row.origin));
  if(!origins.size || !editLead())return;
  leadFields.offer.value=selectedOffer;
  const source=origins.size===1?[...origins][0]:'unknown';
  setOrigin(source==='unknown'?'':source);
  savedLeadSnapshot=leadSnapshot();
  leadFields.company.focus();
};
function compareOffers(rows){
  const groups=new Map();
  for(const {dataset:{offer,stage}} of rows){
    const stats=groups.get(offer)||{total:0,meetings:0,won:0};
    stats.total++;
    if(stage==='meeting')stats.meetings++;
    if(stage==='won')stats.won++;
    groups.set(offer,stats);
  }
  if(!groups.has(selectedOffer))selectedOffer=null;
  $('resetOffer').hidden=selectedOffer===null;
  reuseOffer.hidden=!selectedOffer;
  reuseOffer.textContent=leadText('عميل جديد بهذا العرض','New lead with this offer');
  $('offerReport').hidden=!groups.size;
  $('offerRows').replaceChildren(...Array.from(groups,([offer,stats])=>{
    const row=document.createElement('button');
    row.type='button';
    row.setAttribute('aria-pressed',String(offer===selectedOffer));
    const title=document.createElement('strong');
    title.dir='auto';
    title.textContent=offer;
    const counts=document.createElement('span');
    counts.textContent=leadText('عملاء ','Leads ')+stats.total+leadText(' | مواعيد ',' | Meetings ')+stats.meetings+leadText(' | تم البيع ',' | Won ')+stats.won;
    const rate=document.createElement('span');
    const percent=new Intl.NumberFormat(leadEnglish?'en':'ar-LB',{
      style:'percent',maximumFractionDigits:1
    }).format(stats.won/stats.total);
    rate.textContent=leadText('نسبة البيع من كل العملاء ','Won / all leads ')+percent;
    row.append(title,counts,rate);
    row.onclick=()=>{
      selectedOffer=offer===selectedOffer?null:offer;
      renderCampaign();
      const index=Array.from(groups.keys()).indexOf(offer);
      $('offerRows').children[index]?.focus({preventScroll:true});
    };
    return row;
  }));
}
$('resetOffer').onclick=()=>{selectedOffer=null;renderCampaign();};
function renderCampaign(){
  stageFilter='';
  const campaign=$('campaignFilter').value;
  const origin=$('originFilter').value;
  const all=Array.from($('leadList').children).filter(b=>
    (!campaign||b.dataset.campaign===campaign)&&(!origin||b.dataset.origin===origin));
  compareOffers(all);
  const rows=all.filter(b=>selectedOffer===null||b.dataset.offer===selectedOffer);
  const options=[new Option(leadEnglish?'All':'الكل',''),...leadFields.stage.options];
  $('campaignStats').replaceChildren(...options.map(option=>{
    const button=document.createElement('button');
    const count=rows.filter(b=>!option.value||b.dataset.stage===option.value).length;
    button.textContent=option.text+' · '+count;
    button.dataset.stage=option.value;
    button.onclick=()=>{stageFilter=option.value;filterLeads();};
    return button;
  }));
  filterLeads();
}
$('campaignFilter').onchange=()=>{selectedOffer=null;renderCampaign();};
const openDue=document.createElement('button');
openDue.type='button';
openDue.hidden=true;
const priorityLead=document.createElement('button');
priorityLead.type='button';
priorityLead.hidden=true;
$('matchCount').after(openDue,priorityLead);
priorityLead.onclick=()=>filterLeads()?.click();

// Saved follow-ups are sorted oldest first. Keep that order for equal stages.
const followPriority=new Map([['meeting',4],['interested',3],['contacted',2],['new',1]]);
openDue.onclick=()=>{
  filterLeads();
  $('leadList').querySelector('button.overdue:not([hidden])')?.click();
};
const followLabels=Array.from($('followFilter').options,option=>
  [option.textContent.split(' · ')[0],option.dataset.en]);
function filterLeads(){
  const campaign=$('campaignFilter').value;
  for(const b of $('campaignStats').children)b.setAttribute('aria-pressed',String(stageFilter===b.dataset.stage));
  const term=$('leadFilter').value.trim().toLowerCase();
  const filter=$('followFilter').value;
  const now=Date.now(), tomorrow=new Date(now).setHours(24,0,0,0);
  let count=0, priority=null, bestRank=0;
  const totals={'':0,due:0,today:0,future:0,none:0};
  for(const button of $('leadList').children){
    const time=Date.parse(button.dataset.follow);
    const bucket=['closed','won'].includes(button.dataset.stage)?'inactive':
      !Number.isFinite(time)?'none':time<=now?'due':time<tomorrow?'today':'future';
    const due=bucket==='due';
    button.classList.toggle('overdue',due);
    const excluded=($('originFilter').value && button.dataset.origin!==$('originFilter').value)||
      (selectedOffer!==null&&button.dataset.offer!==selectedOffer)||(campaign&&button.dataset.campaign!==campaign)||(stageFilter&&button.dataset.stage!==stageFilter)||
      !button.textContent.toLowerCase().includes(term);
    if(!excluded){
      totals['']++;
      if(bucket!=='inactive')totals[bucket]++;
    }
    button.hidden=excluded || Boolean(filter && filter!==bucket);
    if(!button.hidden){
      count++;
      const rank=followPriority.get(button.dataset.stage)||0;
      if(due && rank>bestRank){
        priority=button;
        bestRank=rank;
      }
    }
  }
  Array.from($('followFilter').options).forEach((option,i)=>{
    const label=leadText(...followLabels[i])+' ('+totals[option.value]+')';
    if(option.textContent!==label)option.textContent=label;
  });
  openDue.hidden=!totals.due || Boolean(filter && filter!=='due');
  openDue.textContent=leadText('فتح أقدم متابعة مستحقة','Open earliest due follow-up');
  priorityLead.hidden=!priority || totals.due<2;
  const stageName=Array.from(leadFields.stage.options).find(o=>o.value===priority?.dataset.stage);
  priorityLead.textContent=priority ? leadText('فتح أولوية اليوم · ','Open priority follow-up · ')+stageName.textContent : '';
  $('matchCount').textContent=count?leadText('النتائج ','Matches ')+count:leadText('لا نتائج','No matches');
  return priority;
}
$('leadFilter').oninput=filterLeads;
$('followFilter').onchange=filterLeads;
setInterval(()=>{
  if(state.currentView==='leads' && leadProject && !document.hidden)filterLeads();
},60000);
$('quickFollow').onclick=event=>{
  const button=event.target.closest('button[data-days]');
  if(!button)return;
  const days=Number(button.dataset.days);
  const date=new Date();
  date.setDate(date.getDate()+days);
  date.setHours(10,0,0,0);
  leadFields.followUp.value=days?new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
  $('leadResult').textContent=leadMessage('changed');
};
$('findCompanies').onclick=async()=>{
  const query=$('leadSearch').elements.q.value.trim(), id=leadProject;
  const message=$('lookupMessage'), matches=$('companyMatches');
  if(query.length<3){message.textContent='أدخل النشاط والمنطقة أولاً. / Enter an industry and area.';return;}
  if(!id || id!==state.activeProjectId || !confirm(leadMessage('search')))return;
  matches.replaceChildren();
  message.textContent='جارٍ البحث… / Searching…';
  $('findCompanies').disabled=true;
  try{
    const {search}=await api('/api/v2/leads/search',{method:'POST',body:JSON.stringify({projectId:id,query})});
    if(id!==leadProject || id!==state.activeProjectId)return;
    message.textContent=search.sources.length?'هذه نتائج غير مؤكدة. راجع الموقع وأدخل البريد المهني بنفسك. / Verify the site and enter the business email manually.':'لم نجد مصادر متاحة. / No sources found.';
    for(const item of search.sources){
      if(!URL.canParse(item.url)||new URL(item.url).protocol!=='https:')continue;
      const link=document.createElement('a'), add=document.createElement('button');
      link.href=item.url;link.rel='noopener noreferrer';link.target='_blank';link.textContent=item.title||item.url;
      add.textContent='استخدام الموقع في مسودة جديدة / Use site in new draft';
      add.onclick=()=>{
        if(id!==state.activeProjectId)return;
        if(!editLead())return;
        leadFields.company.value=link.textContent.slice(0,120);
        leadFields.source.value=item.url;
        leadFields.company.focus();
      };
      matches.append(link,add);
    }
  }catch(error){if(leadProject===id)message.textContent=error.message;}
  finally{if(leadProject===id)$('findCompanies').disabled=false;}
};

// Temporary assessment inputs are unnamed and excluded from saved leads.
const assessmentPanel=document.createElement('details');
function assessmentLabel(tag,ar,en){
  const el=document.createElement(tag);
  el.textContent=ar;
  el.dataset.en=en;
  assessmentPanel.append(el);
  return el;
}
assessmentLabel('summary','تحليل احتياج العميل ومقارنة العرض','Customer fit and offer comparison');
assessmentLabel('small','تحليل مؤقت يعتمد على ما تكتبه فقط. لا تدخل بيانات شخصية.','Temporary analysis of your inputs only. Omit personal information.');
function assessmentField(ar,en,maxLength){
  const field=document.createElement('textarea');
  field.dir='auto';
  field.maxLength=maxLength;
  assessmentLabel('label',ar,en).append(field);
  return field;
}
const needField=assessmentField('ماذا يحتاج العميل؟','What does the customer need?',350);
const rivalField=assessmentField('عرض المنافس وسعره إن توفّر','Competing offer and price, if known',500);
const assessButton=assessmentLabel('button','تحليل بالذكاء الاصطناعي','Analyze with AI');
assessButton.type='button';
const assessmentResult=document.createElement('div');
assessmentResult.setAttribute('role','status');
assessmentResult.style.whiteSpace='pre-wrap';
assessmentResult.style.overflowWrap='anywhere';
assessmentPanel.append(assessmentResult);
leadFields.stage.closest('label').after(assessmentPanel);
let assessmentRevision=0;
function invalidateAssessment(){
  assessmentRevision++;
  assessmentResult.textContent='';
}
leadForm.addEventListener('reset',()=>{
  invalidateAssessment();
  assessmentPanel.open=false;
});
for(const field of [needField,rivalField,leadFields.stage,leadFields.offer,leadFields.company]){
  field.addEventListener('input',invalidateAssessment);
}
assessButton.onclick=async()=>{
  const projectId=leadProject;
  if(!projectId || projectId!==state.activeProjectId || assessButton.disabled)return;
  const offer=leadFields.offer.value.trim(),need=needField.value.trim();
  const alternative=rivalField.value.trim(),stage=leadFields.stage.value;
  const show=value=>{assessmentResult.textContent=value;};
  if(!offer||!need)return show(leadText('أدخل عرضك واحتياج العميل.','Enter your offer and customer need.'));
  if(!state.health?.v2AiReady)return show(leadText('الذكاء الاصطناعي غير مفعّل. لم تُرسل البيانات.','AI is disabled. No data sent.'));
  if(!confirm(leadText('إرسال العرض والاحتياج وعرض المنافس والمرحلة لمزوّد الذكاء الاصطناعي؟ قد تُحتسب رسوم.','Send the offer, need, alternative and stage to the AI provider? Charges may apply.')))return;
  const revision=++assessmentRevision;
  const current=()=>revision===assessmentRevision && projectId===leadProject && projectId===state.activeProjectId;
  assessButton.disabled=true;
  show(leadText('جارٍ التحليل…','Analyzing…'));
  try{
    const {assessment:a}=await api('/api/v2/leads/assessment',{method:'POST',body:JSON.stringify({
      projectId,offer,need,alternative,stage,language:leadEnglish?'en':'ar',confirmLive:true
    })});
    if(!current())return;
    show([
      leadText('مدى ملاءمة العرض','Offer fit'),a.fit,'',
      leadText('مقارنة المنافس','Comparison'),alternative?a.comparison:leadText('لم تدخل عرضاً للمقارنة.','No alternative provided.'),'',
      leadText('سؤال للتحقق','Question to verify'),a.question,'',
      leadText('الخطوة المقترحة','Suggested next step'),a.nextStep
    ].join('\n'));
  }catch{
    if(current())show(leadText('تعذّر إكمال التحليل.','Analysis could not be completed.'));
  }finally{assessButton.disabled=false;}
};

const leadsPanel=document.querySelector('[data-view-panel="leads"]');
// Competitor research stays separate from saved lead records.
const topicField=assessmentField('المنتج أو الخدمة للبحث العام','Public product or service search',120);
const regionField=assessmentField('السوق المستهدف، مثلاً لبنان','Target market, e.g. Lebanon',80);
const findOffers=assessmentLabel('button','ابحث عن عروض المنافسين','Find competing offers');
findOffers.type='button';
const sourceList=document.createElement('div');
sourceList.setAttribute('role','status');
sourceList.style.overflowWrap='anywhere';
assessmentPanel.append(sourceList);
const difference=assessmentField('ميزة مؤكدة في عرضك بعد المقارنة','Verified advantage of your offer after comparison',220);
const draftAd=assessmentLabel('button','أنشئ مسودة إعلان محلياً','Prepare a local ad draft');
draftAd.type='button';
const adCopy=assessmentField('مسودة مؤقتة قابلة للتعديل والنسخ','Temporary draft to edit and copy',1600);
let searchVersion=0;
function clearResearch(){
  searchVersion++;
  sourceList.replaceChildren();
  sourceList.textContent='';
}
for(const input of [topicField,regionField,leadFields.company])input.addEventListener('input',clearResearch);
leadForm.addEventListener('reset',clearResearch);
findOffers.onclick=async()=>{
  const projectId=leadProject,productName=topicField.value.trim(),country=regionField.value.trim();
  if(!projectId||projectId!==state.activeProjectId||findOffers.disabled)return;
  clearResearch();
  const version=searchVersion;
  const current=()=>version===searchVersion&&projectId===leadProject&&projectId===state.activeProjectId;
  const status=(ar,en)=>{sourceList.textContent=leadText(ar,en);};
  if(productName.length<2||country.length<2)return status('حدّد المنتج والسوق.','Specify a product and market.');
  if(!state.health?.marketSearchAvailable)return status('البحث غير مفعّل. يمكنك إدخال العرض يدوياً.','Search disabled. Enter the competing offer manually.');
  if(!confirm(leadText('بحث خارجي قد يكلّف رسوماً. ستُحفظ النتائج في المشروع. متابعة؟','External search may cost money. Results will be saved in this project. Continue?')+'\n'+productName+' · '+country))return;
  findOffers.disabled=true;
  status('جارٍ البحث…','Searching…');
  try{
    const {search}=await api('/api/v2/research/market',{method:'POST',body:JSON.stringify({
      projectId,productName,country,marketScope:'local',businessType:'service'
    })});
    if(!current())return;
    const seen=new Set();
    status('راجع الأسعار والشروط في المصدر قبل استخدام المقتطف.','Verify prices and terms at the source before using a snippet.');
    for(const item of search?.sources||[]){
      if(!URL.canParse(item?.url))continue;
      const url=new URL(item.url);
      if(url.protocol!=='https:'||url.username||url.password||seen.has(url.href))continue;
      seen.add(url.href);
      const article=document.createElement('article'),link=document.createElement('a');
      link.href=url.href;link.rel='noopener noreferrer';link.target='_blank';
      link.textContent=url.hostname+' · '+(item.title||'');
      article.append(link);
      const excerpt=String(item.excerpt||'').trim();
      if(excerpt){
        const text=document.createElement('p'),use=document.createElement('button');
        text.textContent=excerpt;
        use.type='button';
        use.textContent=leadText('استخدم المقتطف للمقارنة','Use snippet for comparison');
        use.onclick=()=>{
          if(!current())return;
          if(rivalField.value.trim()&&!confirm(leadText('استبدال العرض السابق؟','Replace existing alternative?')))return;
          rivalField.value=(url.hostname+' — '+excerpt).slice(0,500);
          invalidateAssessment();
          rivalField.focus();
        };
        article.append(text,use);
      }
      sourceList.append(article);
    }
    if(!seen.size)status('لم نجد مصادر مناسبة.','No suitable sources found.');
  }catch{
    if(current())status('تعذّر البحث. أدخل عرض المنافس يدوياً.','Search failed. Enter the alternative manually.');
  }finally{findOffers.disabled=false;}
};
draftAd.onclick=()=>{
  const offer=leadFields.offer.value.trim(),benefit=difference.value.trim();
  if(!offer||!benefit){
    (offer?difference:leadFields.offer).focus();
    return;
  }
  if(adCopy.value.trim()&&!confirm(leadText('استبدال المسودة الحالية؟','Replace the current draft?')))return;
  adCopy.value=[offer,benefit,leadText('راسلنا لمعرفة التفاصيل.','Message us for details.')].join('\n\n');
  adCopy.focus();
  adCopy.select();
};
for(const node of [topicField.parentElement,regionField.parentElement,findOffers,sourceList])assessmentPanel.insertBefore(node,rivalField.parentElement);
const translatedLabels=Array.from(leadsPanel.querySelectorAll('[data-en]'),el=>({
  node:el.firstChild,original:el.firstChild.textContent,english:el.dataset.en
}));
function setLeadLanguage(english){
  const result=$('leadResult');
  const key=Object.keys(leadMessages).find(k=>leadMessage(k)===result.textContent);
  invalidateAssessment();
  clearResearch();
  leadEnglish=english;
  if(key)result.textContent=leadMessage(key);
  checkDraft();
  setOrigin(leadFields.offerOrigin.value);
  leadsPanel.lang=english?'en':'ar';
  leadsPanel.dir=english?'ltr':'rtl';
  $('leadLocale').textContent=english?'العربية':'English';
  $('leadLocale').lang=english?'ar':'en';
  for(const label of translatedLabels)label.node.textContent=english?label.english:label.original;
  $('leadFilter').placeholder=english?'Company or email':'اسم الشركة أو البريد';
  $('leadFilter').setAttribute('aria-label',english?'Search leads':'بحث في السجل');
  $('leadSearch').elements.q.placeholder=english?'Florists in Beirut':'مثلاً محلات الورد في بيروت';
  leadFields.campaign.placeholder=english?'Beirut stores':'مثلاً متاجر بيروت';
  $('campaignFilter').options[0].textContent=english?'All campaigns':'كل الحملات';
  for(const row of $('leadList').children)row.updateLabel();
  if(leadProject){
    const previousStage=stageFilter;
    renderCampaign();
    stageFilter=previousStage;
    filterLeads();
  }
}
$('leadLocale').onclick=()=>{
  setLeadLanguage(!leadEnglish);
  try{localStorage.setItem('studio.leads.language',leadsPanel.lang);}catch{}
};
let preferredLeadLanguage='ar';
try{preferredLeadLanguage=localStorage.getItem('studio.leads.language')||'ar';}catch{}
setLeadLanguage(preferredLeadLanguage==='en');

// Local whiteboard renderer. No remote resources or paid generation.
function mountInk(anchor) {
  if(!anchor?.after) return;
  const box=document.createElement('section');
  box.className='card ink'; box.dir='rtl';
  box.innerHTML=`<header><strong>شريكي العبقري · سبورة الريلز</strong><b>9:16</b></header>
  <div class="ink-grid"><canvas width="720" height="1280" aria-label="معاينة المشهد"></canvas>
  <div><p>كل سطر مشهد مستقل. عدّل النص ثم شغّل المعاينة أو أضف تعليقك الصوتي وصدّر الفيديو.</p>
  <button type="button" data-import>استيراد مشاهد الريل</button>
  <textarea dir="auto" aria-label="نصوص المشاهد" rows="5" placeholder="اكتب فكرتك هنا"></textarea>
  <div class="ink-actions"><button type="button" data-write>حفظ المشروع</button><button type="button" data-read>فتح مشروع</button></div>
  <label>المشهد<select data-index></select></label>
  <div class="ink-actions"><button type="button" data-up>↑ تقديم</button><button type="button" data-down>↓ تأخير</button></div>
  <label>الرسم<select><option>تلقائي</option><option>فكرة</option><option>منتج</option><option>نمو</option><option>إنجاز</option><option>تواصل</option><option>عرض</option><option>توصيل</option></select></label>
  <label>مدة المشهد بالثواني<select><option>3</option><option>4</option><option>5</option><option>2</option></select></label>
  <label>لون القلم<input type="color" value="#087c70"></label>
  <div class="ink-actions"><button type="button" data-voice>إضافة تسجيل صوتي</button><button type="button" data-remove hidden>حذف الصوت</button></div>
  <div data-note style="overflow-wrap:anywhere;font-size:14px;color:#94eed2"></div>
  <div hidden data-level><label>مستوى الصوت<input type="range" min="0" max="100" value="90"></label></div>
  <div class="ink-actions"><button type="button" data-play>تشغيل</button><button type="button" data-save>تصدير WebM</button></div>
  <output aria-live="polite"></output><a hidden download="studio-reel.webm">تنزيل الفيديو ↓</a></div></div>`;
  anchor.after(box);
  const q=s=>box.querySelector(s), canvas=q('canvas'), ctx=canvas.getContext('2d');
  const input=q('textarea'), [picker,art,duration]=box.querySelectorAll('select'), pen=q('input');
  const play=q('[data-play]'), save=q('[data-save]'), info=q('output'), link=q('a');
  const up=q('[data-up]'),down=q('[data-down]'),write=q('[data-write]');
  const fresh=()=>({kind:0,seconds:3,color:'#087c70'});
  let scenes=[],current=0;
  function sync(){
    const titles=input.value.split('\n').map(x=>x.trim()).filter(Boolean);
    let start=0,end=0;
    while(start<titles.length&&titles[start]===scenes[start]?.title)start++;
    const limit=Math.min(titles.length,scenes.length)-start;
    while(end<limit&&titles[titles.length-end-1]===scenes[scenes.length-end-1].title)end++;
    scenes=titles.map((title,i)=>{
      const idx=i>=titles.length-end?i+scenes.length-titles.length:i;
      return {...(i<start||i>=titles.length-end||i<scenes.length-end?scenes[idx]:fresh()),title};
    });
    current=Math.max(0,Math.min(current,scenes.length-1));
    picker.options.length=0;
    scenes.slice(0,12).forEach((x,i)=>picker.add(new Option((i+1)+' · '+x.title.slice(0,24),i)));
    picker.selectedIndex=current;
    const active=scenes[current]||fresh();
    art.selectedIndex=active.kind;duration.value=String(active.seconds);pen.value=active.color;
    up.disabled=!current;down.disabled=current>=scenes.length-1;
  }
  function illustration(x){
    if(x.kind)return x.kind-1;
    const patterns=[/فكر|حلول|idea/i,/منتج|علبة|product/i,/نمو|مبيع|ربح|growth/i,/نجاح|إنجاز|جاهز|done/i,/تواصل|اتصل|واتس|راسل|contact|call/i,/عرض|خصم|حسم|سعر|offer|sale|%/i,/توصيل|شحن|تسليم|deliver|shipping/i];
    const i=patterns.findIndex(re=>re.test(x.title));
    return i<0?0:i;
  }
  const drawings=[
    ['M300 482 C300 421 241 418 241 325 C241 167 479 167 479 325 C479 418 420 421 420 482 Z','M316 509 H404 M331 537 H389','M360 478 V361 L321 323 M360 361 L399 323','M360 154 V120 M193 204 L162 173 M527 204 L558 173 M191 335 H147 M529 335 H573'],
    ['M360 182 L540 267 V468 L360 555 L180 468 V267 Z','M180 267 L360 355 L540 267 M360 355 V555','M265 227 L448 312 V391 L484 374 V295 L300 210'],
    ['M170 190 V535 H562','M230 477 V416 H278 V477 Z M336 477 V353 H384 V477 Z M442 477 V292 H490 V477 Z','M211 354 L330 239 L391 275 L531 134 M460 134 H531 V205'],
    ['M535 353 A175 175 0 1 1 360 178 Q413 178 448 201','M267 342 L347 422 L543 201'],
    ['M180 186 H540 Q570 186 570 216 V430 Q570 460 540 460 H325 L218 540 V460 H180 Q150 460 150 430 V216 Q150 186 180 186Z','M233 292 H487 M233 360 H400'],
    ['M170 330 L350 150 H540 V340 L360 520 Z','M450 228 a24 24 0 1 0 48 0 a24 24 0 1 0 -48 0','M290 355 L367 432 M332 313 L409 390'],
    ['M182 469 H120 V211 H410 V469 H268 M410 287 H509 L600 390 V469 H556 M470 469 H410','M182 469 a43 43 0 1 0 86 0 a43 43 0 1 0 -86 0 M470 469 a43 43 0 1 0 86 0 a43 43 0 1 0 -86 0','M186 331 H340 M287 278 L340 331 L287 384']
  ];
  const shapes=drawings.map(group=>group.map(d=>{
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',d);return [new Path2D(d),path.getTotalLength()];
  }));
  let frame=0,record=null,url='',generation=0;
  function lines(s){
    ctx.font='bold 52px sans-serif';
    const result=[];let row='';
    for(const word of s.split(/\s+/)){
      if(row && ctx.measureText(row+' '+word).width>590){result.push(row);row='';}
      row+=(row?' ':'')+word;
    }
    return [...result,row];
  }
  function draw(items,index,t){
    const c=ctx,color=scenes[index]?.color||pen.value;
    c.fillStyle='#fffaf0';c.fillRect(0,0,720,1280);
    c.fillStyle='#ebe6db';
    for(let x=24;x<720;x+=32)for(let y=24;y<1280;y+=32)c.fillRect(x,y,3,3);
    c.fillStyle=color;c.font='bold 25px monospace';c.textAlign='left';c.direction='ltr';
    c.fillText(String(index+1).padStart(2,'0')+'   /   '+String(items.length).padStart(2,'0'),58,85);
    const group=shapes[illustration(scenes[index]||{title:""})];
    c.lineWidth=14;c.lineCap='round';c.lineJoin='round';
    group.forEach(([path,len],i)=>{
      const part=Math.min(1,Math.max(0,t*2*group.length-i));
      if(!part)return;
      c.strokeStyle=i===0?'#182f43':color;c.setLineDash([len*part,len+4]);c.stroke(path);
    });
    c.setLineDash([]);c.textAlign='center';c.fillStyle='#182f43';
    const rows=lines(items[index]||'شريكي العبقري');
    rows.forEach((row,j)=>{
      c.direction=/[ء-ي]/.test(row)?'rtl':'ltr';
      c.globalAlpha=Math.min(1,Math.max(0,(t-.15-j*.055)*6));
      c.fillText(row,360,842+(j-(rows.length-1)/2)*74+18*(1-c.globalAlpha),590);
    });
    c.globalAlpha=1;c.fillStyle=color;
    c.fillRect(60,1170,600*(index+t)/Math.max(1,items.length),10);
  }
  const choose=q('[data-voice]'),remove=q('[data-remove]'),note=q('[data-note]'),volume=q('[type=range]');
  const voiceFile=document.createElement('input');
  voiceFile.type='file';voiceFile.accept='audio/*';
  let audio,voice,source,loading=false,revision=0;
  function silence(){
    if(source){source.stop();source.disconnect();source=null;}
  }
  function detach(){
    revision++;voice=null;loading=false;voiceFile.value='';volume.value='90';
    note.textContent='الصوت اختياري. ملف المشروع يحفظ المشاهد فقط.';
    remove.hidden=q('[data-level]').hidden=true;
    choose.textContent='إضافة تسجيل صوتي';
    if(audio){audio.close().catch(()=>{});audio=null;}
  }
  choose.onclick=()=>{voiceFile.value='';voiceFile.click();};
  remove.onclick=()=>{silence();detach();reset();};
  volume.oninput=reset;
  voiceFile.onchange=async()=>{
    const f=voiceFile.files[0];
    if(!f)return;
    silence();detach();const op=revision;
    loading=true;reset();remove.hidden=false;note.textContent='جارٍ تجهيز الصوت…';
    try{
      if(f.size>12*1024*1024)throw Error();
      audio=new AudioContext();
      const decoded=await audio.decodeAudioData(await f.arrayBuffer());
      if(op!==revision)return;
      voice=decoded;loading=false;q('[data-level]').hidden=false;
      choose.textContent='تغيير التسجيل';
      note.textContent=f.name+' · '+voice.duration.toFixed(1)+' ث · أعد اختيار الصوت عند فتح المشروع.';
      reset();
    }catch{
      if(op!==revision)return;
      detach();reset();note.textContent='تعذّر قراءة الصوت. جرّب ملف WAV أو MP3 حتى 12 ميغابايت.';
    }
  };
  function reset(){
    silence();
    generation++;cancelAnimationFrame(frame);frame=0;
    if(record?.state==='recording')record.stop();
    record=null;
    if(url)URL.revokeObjectURL(url);
    url='';link.hidden=true;link.removeAttribute('href');play.textContent='تشغيل';
    sync();const items=scenes.map(x=>x.title);
    const invalid=!items.length||items.length>12||items.some(s=>Array.from(s).length>72);
    write.disabled=play.disabled=invalid;save.disabled=invalid||!window.MediaRecorder||!canvas.captureStream;
    info.textContent=invalid?'أدخل من ١ إلى ١٢ مشهداً، بحد أقصى ٧٢ حرفاً للسطر.':items.length+' مشاهد · '+scenes.reduce((sum,x)=>sum+x.seconds,0)+' ثوانٍ';
    if(!invalid&&save.disabled)info.textContent+=' · التصدير غير مدعوم هنا';
    if(loading)save.disabled=play.disabled=true;
    if(voice&&!invalid){
      const delta=voice.duration-scenes.reduce((n,x)=>n+x.seconds,0);
      if(Math.abs(delta)>.1)info.textContent+=(delta>0?' · سيُقصّ من نهاية الصوت ':' · صمت في النهاية ')+Math.abs(delta).toFixed(1)+' ث';
    }
    draw(items,current,1);return items;
  }
  async function run(exporting){
    const items=reset(),id=generation;
    if(play.disabled)return;
    let destination;
    if(voice){
      try{
        await audio.resume();
        if(id!==generation||document.hidden)return;
        source=audio.createBufferSource();source.buffer=voice;
        const gain=audio.createGain();gain.gain.value=Number(volume.value)/100;
        source.connect(gain);
        if(exporting){destination=audio.createMediaStreamDestination();gain.connect(destination);}
        else gain.connect(audio.destination);
      }catch{if(id===generation){reset();info.textContent='تعذّر تشغيل الصوت';}return;}
    }
    if(exporting){
      const chunks=[];let stream;
      try{
        stream=canvas.captureStream(30);
        if(destination)stream.addTrack(destination.stream.getAudioTracks()[0]);
        const rec=new MediaRecorder(stream,{mimeType:destination?'video/webm;codecs=vp8,opus':'video/webm'});record=rec;
        rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        rec.onstop=()=>{
          stream.getTracks().forEach(t=>t.stop());
          if(id!==generation)return;
          if(!chunks.length){info.textContent='تعذّر التسجيل';return;}
          url=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));
          link.href=url;link.hidden=false;info.textContent='الفيديو جاهز';
        };
        rec.onerror=()=>{if(id===generation){reset();info.textContent='تعذّر التسجيل';}};
        draw(items,0,0);rec.start();info.textContent='جارٍ التسجيل، أبقِ الصفحة مفتوحة';
      }catch{silence();stream?.getTracks().forEach(t=>t.stop());info.textContent='تعذّر التصدير في هذا المتصفح';return;}
    }
    const audioStart=source?audio.currentTime:0;
    if(source)source.start();
    play.textContent='إيقاف';save.disabled=true;
    const start=performance.now();
    function tick(now){
      let elapsed=source?audio.currentTime-audioStart:Math.max(0,now-start)/1000,i=0;
      while(i<scenes.length && elapsed>=scenes[i].seconds)elapsed-=scenes[i++].seconds;
      const pos=i===scenes.length?i:i+elapsed/scenes[i].seconds;
      if(pos>=items.length){
        draw(items,items.length-1,1);frame=0;play.textContent='تشغيل';
        save.disabled=!window.MediaRecorder||!canvas.captureStream;
        if(exporting)record.stop();silence();return;
      }
      draw(items,Math.floor(pos),pos%1);frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  input.oninput=reset;
  picker.onchange=()=>{current=picker.selectedIndex;reset();};
  for(const control of [art,duration,pen])control.oninput=()=>{
    if(scenes[current])Object.assign(scenes[current],{kind:art.selectedIndex,seconds:Number(duration.value),color:pen.value});
    reset();
  };
  function rebuild(){
    input.value=scenes.map(x=>x.title).join('\n');reset();
  }
  function move(delta){
    const j=current+delta;
    if(!scenes[j])return;
    [scenes[current],scenes[j]]=[scenes[j],scenes[current]];current=j;rebuild();
  }
  up.onclick=()=>move(-1);down.onclick=()=>move(1);
  write.onclick=()=>{
    const a=document.createElement('a');
    a.download='genius-scenes.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,scenes})],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  const file=document.createElement('input');file.type='file';file.accept='.json,application/json';
  q('[data-read]').onclick=()=>{file.value='';file.click();};
  file.onchange=async()=>{
    const f=file.files[0],id=generation;
    if(!f)return;
    try{
      if(f.size>32768)throw Error();
      const data=JSON.parse(await f.text());
      if(id!==generation)return;
      const list=data.scenes;
      if(data.version!==1||!Array.isArray(list)||!list.length||list.length>12||
        !list.every(x=>typeof x.title==='string'&&x.title.trim()&&!/[\r\n]/.test(x.title)&&Array.from(x.title).length<=72&&
          Number.isInteger(x.kind)&&x.kind>=0&&x.kind<=drawings.length&&[2,3,4,5].includes(x.seconds)&&typeof x.color==='string'&&/^#[a-f0-9]{6}$/i.test(x.color)))throw Error();
      if(input.value.trim()&&!confirm('استبدال المشاهد بالمشروع المحفوظ؟'))return;
      silence();detach();scenes=list.map(({title,kind,color,seconds})=>({title:title.trim(),kind,color,seconds}));current=0;rebuild();
    }catch{info.textContent='تعذّر فتح الملف. اختر ملف مشروع محفوظاً من السبورة.';}
  };
  play.onclick=()=>frame?reset():run(false);save.onclick=()=>run(true);
  const transfer=q('[data-import]');
  transfer.onclick=()=>{
    const captions=Array.from(anchor.querySelectorAll('.scene small'),el=>el.textContent.trim());
    if(!captions.some(Boolean)){info.textContent='افتح ريلاً محفوظاً أولاً';return;}
    if(input.value.trim()&&!confirm('استبدال النص الحالي بمشاهد الريل؟'))return;
    silence();detach();scenes=[];current=0;input.value=captions.join('\n');reset();
  };
  transfer.hidden=!anchor.id;
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame)reset();});
  detach();reset();
  return ()=>{silence();detach();input.value='';anchor.replaceChildren();reset();};
}
const clearInk=mountInk($('reelResult'));
