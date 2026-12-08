// Serialized saves and optimistic concurrency; polling never discards a local draft.
class TanurDatabaseSync {
  constructor({endpoint,getState,applyState,status,storage=globalThis.localStorage,fetcher=(...args)=>globalThis.fetch(...args)}) {
    Object.assign(this,{endpoint,getState,applyState,status,storage,fetcher});
    this.revision=null;this.dirty=false;this.generation=0;this.blocked=false;this.busy=false;
    this.key='tanur-d1-draft:'+this.endpoint();
    try {const saved=JSON.parse(storage?.getItem(this.key)||'null');if(saved){this.revision=saved.revision;this.dirty=!!saved.dirty;}}catch{}
  }
  remember(){this.storage?.setItem(this.key,JSON.stringify({revision:this.revision,dirty:this.dirty}));}
  markDirty(){this.dirty=true;this.generation++;this.remember();}
  async request(options={}) {
    const response=await this.fetcher(this.endpoint(),{cache:'no-store',...options});
    const type=response.headers.get('content-type')||'';
    if(!type.includes('application/json')) throw new Error('API database belum aktif.');
    const body=await response.json();
    if(!response.ok){const e=new Error(body.error||`HTTP ${response.status}`);e.status=response.status;throw e;}
    return body;
  }
  async pull({discard=false}={}) {
    if(this.busy || (this.dirty&&!discard) || (this.blocked&&!discard)) return false;
    this.busy=true;const generation=this.generation;
    try {
      const data=await this.request();
      if(this.generation!==generation) return false;
      this.revision=data.revision;this.dirty=false;this.blocked=false;this.remember();
      if(data.state) this.applyState(data.state);
      this.status('online',data.state?'':'Database kosong. Klik Push untuk menyimpan data lokal yang sudah diverifikasi.');
      return true;
    }catch(e){this.status('offline',e.message);throw e;}finally{this.busy=false;}
  }
  async push() {
    if(this.busy||this.blocked)return false;
    if(this.revision===null) {
      // Learn only the revision, without overwriting a draft or silently merging stale data.
      const current=await this.request();
      if(current.state){this.blocked=true;this.status('conflict','Data server sudah ada. Unduh draf lokal lalu muat data terbaru sebelum menyimpan.');return false;}
      this.revision=current.revision;
    }
    if(this.busy||this.blocked)return false;
    this.busy=true;const generation=this.generation, snapshot=JSON.parse(JSON.stringify(this.getState()));
    try {
      const data=await this.request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:snapshot,baseRevision:this.revision})});
      this.revision=data.revision;this.dirty=this.generation!==generation;this.remember();this.status('online','');return true;
    }catch(e){if(e.status===409||e.status===428)this.blocked=true;this.dirty=true;this.remember();this.status(this.blocked?'conflict':'offline',e.message);throw e;}
    finally{this.busy=false;}
  }
}
globalThis.TanurDatabaseSync=TanurDatabaseSync;
