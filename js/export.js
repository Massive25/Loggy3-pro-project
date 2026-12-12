export function exportTransactions(entries){
 if(!entries.length)return false;
 const headers=['Date','Code','Type','Party','Category','Amount','Balance','Raw SMS','Created At'];
 const rows=entries.map(x=>[x.date,x.code,x.type,x.party,x.category,x.amount,x.balance??'',x.raw,x.createdAt]);
 const csv=[headers,...rows].map(row=>row.map(value=>`"${String(value).replaceAll('"','""')}"`).join(',')).join('\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='loggy3-mpesa-transactions.csv';link.style.display='none';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
