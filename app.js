import { Store } from './js/store.js';
import { Parser } from './js/parser.js';
import { formatCurrency, normalizeNumber, localDate } from './js/format.js';
import { renderDashboard, renderTransactions, renderReports, renderCategoryBreakdown, renderMonthlyChart } from './js/views.js';
import { exportTransactions } from './js/export.js';
import { createSandboxPayment, getSandboxPayment } from './js/payment-client.js';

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
const paymentMessage=(text,error=false)=>{const message=el('paymentMessage');message.textContent=text;message.className=`message ${error?'error':'success'}`};
let activePaymentId=sessionStorage.getItem('loggy3-pending-payment-id')||'';
const checkPaymentButton=el('checkPaymentStatus');
const stkPushButton=el('stkPushButton');
checkPaymentButton.disabled=!activePaymentId;
stkPushButton.disabled=Boolean(activePaymentId);
if(activePaymentId)paymentMessage('A sandbox payment is still being checked. Do not submit it again.');
function recordSandboxPayment(payment){
 const receipt=payment.receipt_number||`sandbox-${payment.id}`;
 if(state.entries.some(entry=>entry.code===receipt))return;
 const entry={id:`${Date.now()}-${Math.random().toString(16).slice(2)}`,code:receipt,amount:payment.amount,type:'received',party:`Sandbox STK payment ••••${payment.phone_last4}`,category:'Business',date:localDate(),balance:null,raw:'Daraja sandbox test payment',createdAt:new Date().toISOString()};
 const entries=[...state.entries,entry];
 store.save(entries);
 state.entries=entries;
 render();
}
async function updateSandboxPayment(paymentId){
 const {payment}=await getSandboxPayment(paymentId);
 if(payment.status==='paid'){
  try{recordSandboxPayment(payment)}
  catch{paymentMessage('Sandbox payment succeeded, but this browser could not save its record. Export or record it manually.',true);return true}
  sessionStorage.removeItem('loggy3-pending-payment-id');activePaymentId='';checkPaymentButton.disabled=true;stkPushButton.disabled=false;
  paymentMessage(`Sandbox payment succeeded${payment.receipt_number?` (receipt ${payment.receipt_number})`:''}.`);
  return true;
 }
 if(payment.status==='failed'){
  sessionStorage.removeItem('loggy3-pending-payment-id');activePaymentId='';checkPaymentButton.disabled=true;
  stkPushButton.disabled=false;
  paymentMessage(payment.result_description||'Sandbox payment failed.',true);
  return true;
 }
 paymentMessage('Payment is still pending. Complete the test prompt, then check status. Do not submit it again.');
 return false;
}
el('stkPushForm').addEventListener('submit',async event=>{
 event.preventDefault();
 stkPushButton.disabled=true;
 let initiated=false;
 try{
  const result=await createSandboxPayment({phone:el('stkPhone').value,amount:el('stkAmount').value,reference:el('stkReference').value,description:el('stkDescription').value});
  initiated=true;activePaymentId=result.payment.id;sessionStorage.setItem('loggy3-pending-payment-id',activePaymentId);checkPaymentButton.disabled=false;
  paymentMessage(result.customer_message||'Sandbox prompt sent. Check the test phone.');
  for(let attempt=0;attempt<20;attempt++){
   await new Promise(resolve=>setTimeout(resolve,3000));
   if(await updateSandboxPayment(activePaymentId))return;
  }
 }catch(error){paymentMessage(initiated?`Prompt was sent, but status could not be confirmed: ${error.message}`:error.message,true)}
 finally{stkPushButton.disabled=Boolean(activePaymentId)}
});
checkPaymentButton.addEventListener('click',async()=>{
 if(!activePaymentId)return;
 checkPaymentButton.disabled=true;
 try{await updateSandboxPayment(activePaymentId)}
 catch(error){paymentMessage(`Could not check payment status: ${error.message}`,true)}
 finally{checkPaymentButton.disabled=!activePaymentId}
});
el('clearAll').addEventListener('click',()=>{if(!state.entries.length){setMessage('All transactions are already cleared.',true);return}if(confirm('Delete every saved transaction?')){try{store.clear();state.entries=[];render();setMessage('All transactions cleared.')}catch(error){setMessage(error.message,true)}}});

render();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
