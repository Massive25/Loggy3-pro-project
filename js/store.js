export class Store {
 constructor(key){this.key=key}
 load(){try{const value=JSON.parse(localStorage.getItem(this.key));return Array.isArray(value)?value:[]}catch{return[]}}
 save(entries){try{localStorage.setItem(this.key,JSON.stringify(entries));return true}catch(error){throw new Error('Browser storage is unavailable or full.')}}
 clear(){localStorage.removeItem(this.key)}
}
