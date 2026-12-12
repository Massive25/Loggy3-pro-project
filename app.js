import { Store } from './js/store.js';
import { Parser } from './js/parser.js';
import { formatCurrency, normalizeNumber, localDate } from './js/format.js';
import { renderDashboard, renderTransactions, renderReports, renderCategoryBreakdown, renderMonthlyChart } from './js/views.js';
import { exportTransactions } from './js/export.js';

const store = new Store('loggy3-mpesa-v4',['loggy3-mpesa-v3','loggy3-mpesa-transactions-v3']);
const parser = new Parser();
let state = { entries: store.load(), search: '', type: 'all', entryMode: 'sms' };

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
 const names={dashboard:['OVERVIEW','Dashboard'],transactions:['RECORDS','Transactions'],reports:['ANALYSIS','Reports'],settings:['PREFERENCES','Settings']};
 el('pageEyebrow').textContent=names[page][0]; el('pageTitle').textContent=names[page][1];
}

document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>switchPage(b.dataset.page)));
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{state.entryMode=t.dataset.tab;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===t));el('smsTab').hidden=state.entryMode!== 'sms';el('manualTab').hidden=state.entryMode!== 'manual';if(state.entryMode==='manual'&&!el('manualDate').value)el('manualDate').value=localDate()}));

el('addTransaction').addEventListener('click',()=>{
 try{
  let entry;
  if(state.entryMode==='sms') entry=parser.parse(el('smsInput').value,el('categoryInput').value);
  else{const amount=normalizeNumber(el('manualAmount').value),date=el('manualDate').value,type=el('manualType').value,party=el('manualParty').value.trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(new Date(`${date}T12:00:00`).getTime())||!Number.isFinite(amount)||amount<=0)throw new Error('Enter a valid date and amount.');entry=parser.manual({amount,date,type,party,category:el('categoryInput').value})}
  if(entry.code!=='—'&&state.entries.some(x=>x.code===entry.code))throw new Error('This transaction has already been added.');
  const entries=[...state.entries,entry];store.save(entries);state.entries=entries;el('smsInput').value='';el('manualAmount').value='';el('manualParty').value='';setMessage('Transaction added successfully.');render();
 }catch(error){setMessage(error.message,true)}
});

el('searchInput').addEventListener('input',e=>{state.search=e.target.value;render()});el('typeFilter').addEventListener('change',e=>{state.type=e.target.value;render()});
el('transactionsBody').addEventListener('click',e=>{const b=e.target.closest('.delete-row');if(!b)return;const entries=state.entries.filter(x=>x.id!==b.dataset.id);try{store.save(entries);state.entries=entries;setMessage('Transaction deleted.');render()}catch(error){setMessage(error.message,true)}});

const exportData=()=>{if(!exportTransactions(state.entries))setMessage('Nothing to export yet.',true);else setMessage('CSV export downloaded.')};el('exportCsv').addEventListener('click',exportData);el('settingsExport').addEventListener('click',exportData);
el('clearAll').addEventListener('click',()=>{if(!state.entries.length){setMessage('All transactions are already cleared.',true);return}if(confirm('Delete every saved transaction?')){try{store.clear();state.entries=[];render();setMessage('All transactions cleared.')}catch(error){setMessage(error.message,true)}}});

render();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
