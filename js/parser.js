export class Parser {
 parse(text,category='Uncategorised'){
  const sms=String(text).trim().replace(/\s+/g,' ');if(!sms)throw new Error('Paste an M-PESA SMS first.');
  const amountMatch=sms.match(/(?:Ksh(?:s)?(?:\.\s*)?|KES(?:\s*)|K(?:\.\s*)?)([\d,]+(?:\.\d{1,2})?)/i);if(!amountMatch)throw new Error('No valid M-PESA amount found. Use manual entry.');
  const amount=Number(amountMatch[1].replace(/,/g,''));if(!Number.isFinite(amount)||amount<=0)throw new Error('The amount is invalid.');
  const codeMatch=sms.match(/(?:Confirmed\.\s*)([A-Z0-9]{8,12})\b/i)||sms.match(/transaction\s*(?:code|id)[^A-Z0-9]*([A-Z0-9]{8,12})\b/i);
  let type='other',party='';
  if(/you have received|have received/i.test(sms)){type='received';party=this.party(sms,/from\s+(.+?)\s+(?:on|at|\.\s*(?:New|Transaction))/i)}
  else if(/sent to|sent from/i.test(sms)){type='sent';party=this.party(sms,/sent to\s+(.+?)\s+(?:on|for|\.\s*New)/i)}
  else if(/paid to|payment to/i.test(sms)){type='purchase';party=this.party(sms,/(?:paid|payment) to\s+(.+?)\s+(?:on|for|\.\s*New)/i)}
  else if(/pay bill|business number/i.test(sms)){type='bill payment'}else if(/bought airtime|airtime/i.test(sms)){type='airtime'}else if(/withdrawn|cash withdrawal/i.test(sms)){type='withdrawal'}else if(/deposit/i.test(sms)){type='deposit'}
  const dateMatch=sms.match(/(?:on|dated)\s+(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})(?:\b|\s)/i);
  const balanceMatch=sms.match(/(?:new\s*)?(?:M-PESA\s*)?balance[^\d]*([\d,]+(?:\.\d{1,2})?)/i);
  return this.entry({code:codeMatch?.[1]?.toUpperCase()||'—',amount,type,party,category,date:dateMatch?.[1]||new Date().toISOString().slice(0,10),balance:balanceMatch?Number(balanceMatch[1].replace(/,/g,'')):null,raw:sms});
 }
 party(sms,regex){return sms.match(regex)?.[1]?.trim()||''}
 manual({amount,date,type,party='',category='Uncategorised',balance=null}){return this.entry({code:'—',amount,type,party,category,date,balance,raw:'Manual entry'})}
 entry(data){return{id:`${Date.now()}-${Math.random().toString(16).slice(2)}`,...data,createdAt:new Date().toISOString()}}
}
