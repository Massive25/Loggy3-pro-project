export class Store {
 constructor(key,legacyKeys=[]){this.key=key;this.legacyKeys=legacyKeys}
 load(){try{const current=JSON.parse(localStorage.getItem(this.key));if(Array.isArray(current))return current;for(const key of this.legacyKeys){const legacy=JSON.parse(localStorage.getItem(key));if(Array.isArray(legacy)){localStorage.setItem(this.key,JSON.stringify(legacy));return legacy}}return []}catch{return[]}}
 save(entries){try{localStorage.setItem(this.key,JSON.stringify(entries));return true}catch(error){throw new Error('Browser storage is unavailable or full.')}}
 clear(){localStorage.removeItem(this.key)}
}
