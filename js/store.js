export class Store {
 constructor(key,legacyKeys=[]){this.key=key;this.legacyKeys=legacyKeys}
 load(){try{const raw=localStorage.getItem(this.key);if(raw){const current=JSON.parse(raw);if(Array.isArray(current))return current}}catch{}for(const key of this.legacyKeys){try{const raw=localStorage.getItem(key);if(!raw)continue;const legacy=JSON.parse(raw);if(Array.isArray(legacy)){localStorage.setItem(this.key,JSON.stringify(legacy));return legacy}}catch{continue}}return []}
 save(entries){try{localStorage.setItem(this.key,JSON.stringify(entries));return true}catch(error){throw new Error('Browser storage is unavailable or full.')}}
 clear(){for(const key of [this.key,...this.legacyKeys])localStorage.removeItem(key)}
}
