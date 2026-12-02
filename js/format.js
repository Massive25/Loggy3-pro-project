export function formatCurrency(value){return `KES ${Number(value||0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2})}`}
export function normalizeNumber(value){return Number(String(value).replace(/,/g,''))}
export function escapeHtml(value){return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;')}
export function monthKey(date){const value=String(date||'');const d=/^\d{4}-/.test(value)?new Date(`${value}T12:00:00`):parseKenyanDate(value);return isNaN(d)?'Unknown':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
export function parseKenyanDate(value){const parts=String(value).split(/[/-]/);if(parts.length!==3)return new Date(value);const a=Number(parts[0]),b=Number(parts[1]),c=Number(parts[2]);return new Date(c<100?2000+c:c,b-1,a)}
