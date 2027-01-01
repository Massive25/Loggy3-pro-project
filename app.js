import { Store } from './js/store.js';
import { Parser } from './js/parser.js';
import { formatCurrency, normalizeNumber, localDate } from './js/format.js';
import { renderDashboard, renderTransactions, renderReports, renderCategoryBreakdown, renderMonthlyChart } from './js/views.js';
import { exportTransactions } from './js/export.js';

const store = new Store('loggy3-mpesa-v4',['loggy3-mpesa-v3','loggy3-mpesa-transactions-v3']);
const parser = new Parser();
let state = { entries: store.load(), search: '', type: 'all', entryMode: 'sms' };
let darajaToken = '';
let darajaHealth = null;

const el = id => document.getElementById(id);
const setMessage = (text, error=false) => { const m=el('message'); m.textContent=text; m.className=`message ${error?'error':'success'}`; };

function render(){
 const view=renderTransactions(state.entries,state.search,state.type);
 renderDashboard(state.entries,el,formatCurrency); renderCategoryBreakdown(state.entries,el,formatCurrency); renderReports(state.entries,el,formatCurrency); renderMonthlyChart(state.entries,el);
 el('transactionsBody').innerHTML=view;
}

function switchPage(page){
 document.querySelectorAll('.page').forEach(p=>p.classList.remove('active')); el(`${page}Page`).classList.add('active');
 document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 const names={dashboard:['OVERVIEW','Dashboard'],transactions:['RECORDS','Transactions'],reports:['ANALYSIS','Reports'],settings:['PREFERENCES','Settings'],daraja:['SANDBOX API','Daraja Sandbox']};
 el('pageEyebrow').textContent=names[page][0]; el('pageTitle').textContent=names[page][1];
}

function setDarajaMessage(text,error=false){
 const message=el('darajaMessage');message.textContent=text;message.className=`message ${error?'error':'success'}`;
}

async function darajaRequest(url,{method='GET',body,token=darajaToken}={}){
 const headers={};
 if(token)headers.authorization=`Bearer ${token}`;
 if(body!==undefined)headers['content-type']='application/json';
 const response=await fetch(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||'The backend request failed.');
 return result;
}

function updateDarajaControls(){
 const connected=Boolean(darajaToken),configured=Boolean(darajaHealth?.darajaConfigured);
 el('disconnectDaraja').disabled=!connected;
 el('sendStkPush').disabled=!connected||!configured||!darajaHealth.stkCallbackConfigured;
 el('registerC2b').disabled=!connected||!configured||!darajaHealth.c2bCallbacksConfigured;
 el('simulateC2b').disabled=!connected||!configured;
 el('syncDaraja').disabled=!connected;
 if(!darajaHealth)el('darajaServerStatus').textContent='Backend unavailable';
 else if(!configured)el('darajaServerStatus').textContent='Backend running; credentials missing';
 else el('darajaServerStatus').textContent='Sandbox credentials configured';
}

async function checkDarajaHealth(){
 try{
  darajaHealth=await darajaRequest('/api/health',{token:''});
  updateDarajaControls();
 }catch{
  darajaHealth=null;updateDarajaControls();
 }
}

async function syncDarajaTransactions(){
 const result=await darajaRequest('/api/mpesa/transactions');
 const knownCodes=new Set(state.entries.map(entry=>entry.code));
 const imported=[];
 for(const transaction of result.transactions||[]){
  if(!transaction.code||knownCodes.has(transaction.code))continue;
  knownCodes.add(transaction.code);
  imported.push({...transaction,id:transaction.id||transaction.code,balance:null,raw:`Daraja ${transaction.source||'sandbox'} callback`});
 }
 if(imported.length){
  state.entries.push(...imported);store.save(state.entries);render();
 }
 return imported.length;
}

document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>switchPage(b.dataset.page)));
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{state.entryMode=t.dataset.tab;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===t));el('smsTab').hidden=state.entryMode!== 'sms';el('manualTab').hidden=state.entryMode!== 'manual';if(state.entryMode==='manual'&&!el('manualDate').value)el('manualDate').value=localDate()}));

el('addTransaction').addEventListener('click',()=>{
 try{
  let entry;
  if(state.entryMode==='sms') entry=parser.parse(el('smsInput').value,el('categoryInput').value);
  else{const amount=normalizeNumber(el('manualAmount').value),date=el('manualDate').value,type=el('manualType').value,party=el('manualParty').value.trim();if(!date||!Number.isFinite(amount)||amount<=0)throw new Error('Enter a valid date and amount.');entry=parser.manual({amount,date,type,party,category:el('categoryInput').value})}
  if(entry.code!=='—'&&state.entries.some(x=>x.code===entry.code))throw new Error('This transaction has already been added.');
  state.entries.push(entry);store.save(state.entries);el('smsInput').value='';el('manualAmount').value='';el('manualParty').value='';setMessage('Transaction added successfully.');render();
 }catch(error){setMessage(error.message,true)}
});

el('searchInput').addEventListener('input',e=>{state.search=e.target.value;render()});el('typeFilter').addEventListener('change',e=>{state.type=e.target.value;render()});
el('transactionsBody').addEventListener('click',e=>{const b=e.target.closest('.delete-row');if(!b)return;state.entries=state.entries.filter(x=>x.id!==b.dataset.id);try{store.save(state.entries);setMessage('Transaction deleted.');render()}catch(error){setMessage(error.message,true)}});

const exportData=()=>{if(!exportTransactions(state.entries))setMessage('Nothing to export yet.',true);else setMessage('CSV export downloaded.')};el('exportCsv').addEventListener('click',exportData);el('settingsExport').addEventListener('click',exportData);
el('clearAll').addEventListener('click',()=>{if(!state.entries.length){setMessage('All transactions are already cleared.',true);return}if(confirm('Delete every saved transaction?')){state.entries=[];try{store.save(state.entries);render();setMessage('All transactions cleared.')}catch(error){setMessage(error.message,true)}}});

el('connectDaraja').addEventListener('click',async()=>{
 const token=el('darajaToken').value.trim();
 if(!token){setDarajaMessage('Enter the MPESA_API_TOKEN configured on the backend.',true);return}
 try{
  await darajaRequest('/api/mpesa/transactions',{token});
  darajaToken=token;el('darajaToken').value='';updateDarajaControls();
  setDarajaMessage('Connected to the backend for this page session.');
 }catch(error){darajaToken='';updateDarajaControls();setDarajaMessage(error.message,true)}
});
el('disconnectDaraja').addEventListener('click',()=>{darajaToken='';el('darajaToken').value='';updateDarajaControls();setDarajaMessage('Disconnected. The token was cleared from page memory.')});
el('sendStkPush').addEventListener('click',async()=>{
 if(!confirm('Send a sandbox STK prompt to this test phone number?'))return;
 try{
  const result=await darajaRequest('/api/mpesa/stkpush',{method:'POST',body:{
   phone:el('stkPhone').value,
   amount:el('stkAmount').value,
   accountReference:el('stkReference').value,
   description:el('stkDescription').value
  }});
  setDarajaMessage(`${result.ResponseDescription||'STK prompt requested.'}${result.CheckoutRequestID?` Request ID: ${result.CheckoutRequestID}`:''}`);
 }catch(error){setDarajaMessage(error.message,true)}
});
el('registerC2b').addEventListener('click',async()=>{
 try{
  const result=await darajaRequest('/api/mpesa/c2b/register',{method:'POST',body:{}});
  setDarajaMessage(result.ResponseDescription||'C2B callback URLs registered.');
 }catch(error){setDarajaMessage(error.message,true)}
});
el('simulateC2b').addEventListener('click',async()=>{
 try{
  const result=await darajaRequest('/api/mpesa/c2b/simulate',{method:'POST',body:{
   phone:el('c2bPhone').value,
   amount:el('c2bAmount').value,
   accountReference:el('c2bReference').value
  }});
  setDarajaMessage(result.ResponseDescription||'C2B sandbox payment simulation requested.');
 }catch(error){setDarajaMessage(error.message,true)}
});
el('syncDaraja').addEventListener('click',async()=>{
 try{
  const count=await syncDarajaTransactions();
  setDarajaMessage(count?`${count} callback transaction${count===1?'':'s'} added to this browser.`:'No new callback transactions to sync.');
 }catch(error){setDarajaMessage(error.message,true)}
});

render();
const requestedPage=new URLSearchParams(window.location.search).get('page')||(window.location.pathname==='/daraja'?'daraja':null);
if(['dashboard','transactions','reports','settings','daraja'].includes(requestedPage))switchPage(requestedPage);
checkDarajaHealth();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
