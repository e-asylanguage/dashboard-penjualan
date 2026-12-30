/**
 * Laporan › Nilai Persediaan: stok gudang sendiri × HPP terkini (dihitung sama dengan menu Stok) + sisa Inbound REQ di jalan + utang supplier, ekspor CSV. Data: /api/report/stok, /api/settings/req.
 * Script biasa (bukan module), dimuat SETELAH script utama (js/main.js): memakai utils.js & api.js, rqLanded() dari inventory-req.js, serta stHitung(), stTanpaAwal(), stBelum(), belumPesan() dari script utama (window.*).
 * Dipanggil dari script utama: loadPersediaan().
 */
let npData=null,npBusy=false;
async function loadPersediaan(){
  if(npBusy)return;npBusy=true;
  try{
    const [st,rq]=await Promise.all([api('/api/report/stok'),api('/api/settings/req')]);
    stHitung(st);npData=npSiapkan(st,rq);npIsiPilihan();renderPersediaan();
  }catch(e){$('npStok').innerHTML='<p style="color:var(--loss)">Gagal memuat data ('+esc(e.message)+').</p>'}
  finally{npBusy=false}
}
function npSiapkan(st,rq){
  const prd=new Map(rq.produk.map(p=>[p.id,p])),gd=new Map(rq.gudang.map(g=>[g.id,g])),jalan=[],utang=new Map();
  for(const r of rq.rows){
    if(r.status==='batal')continue;
    const diterima=i=>r.terima.filter(x=>x.item_id===i.id).reduce((a,x)=>a+x.qty_baik+x.qty_rusak,0);
    if(r.status==='dikirim'||r.status==='sebagian'){
      let pcs=0,nilai=0;
      for(const i of r.items){const sisa=Math.max(0,i.qty-diterima(i));pcs+=sisa;nilai+=sisa*rqLanded(r,i)}
      const sisaIds=r.items.filter(i=>i.qty-diterima(i)>0).map(i=>i.produk_id);
      if(pcs)jalan.push({nomor:r.nomor,supplier:r.supplier,eta:r.eta,gudang:(gd.get(r.gudang_id)||{}).nama||'?',isi:r.items.map(i=>(prd.get(i.produk_id)||{}).nama||'?').join(', '),produk:sisaIds,pcs,nilai});
    }
    const tagihan=r.tagihan!=null?r.tagihan:r.items.reduce((a,i)=>a+i.harga*diterima(i),0),bayar=r.bayar.reduce((a,b)=>a+b.jumlah,0),sisa=Math.max(0,tagihan-bayar);
    if(sisa>0){const u=utang.get(r.supplier)||{supplier:r.supplier,req:[],tagihan:0,bayar:0,sisa:0};u.req.push(r.nomor);u.tagihan+=tagihan;u.bayar+=bayar;u.sisa+=sisa;utang.set(r.supplier,u)}
  }
  return {st,stok:st.stok.filter(s=>s.stok>0).sort((a,b)=>b.nilai-a.nilai),minus:st.stok.filter(s=>s.stok<0),
    jalan:jalan.sort((a,b)=>b.nilai-a.nilai),utang:[...utang.values()].sort((a,b)=>b.sisa-a.sisa),
    gab:new Map((st.gabungan||[]).map(g=>[g.nama,new Set(g.produk)]))};
}
/** Gabungan produk yang dipilih di filter (kosong = semua) */
const npPilih=()=>$('npProduk').value;
/** Isi pilihan filter produk dari pemetaan gabungan → List Produk (pilihan aktif dipertahankan) */
function npIsiPilihan(){
  const sel=$('npProduk'),pilih=sel.value,nama=[...npData.gab.keys()];
  if(pilih&&!nama.includes(pilih))nama.push(pilih);
  sel.innerHTML='<option value="">Semua produk</option>'+nama.map(n=>'<option'+(n===pilih?' selected':'')+'>'+esc(n)+'</option>').join('');
}
/** Stok & barang di jalan setelah filter produk; utang supplier tidak punya dimensi produk → selalu utuh */
function npSaring(){
  const d=npData,p=npPilih(),set=p?d.gab.get(p):null;
  if(!set)return {stok:d.stok,jalan:d.jalan,pilih:''};
  return {stok:d.stok.filter(s=>set.has(s.produk.id)),jalan:d.jalan.filter(j=>(j.produk||[]).some(x=>set.has(x))),pilih:p};
}
function renderPersediaan(){
  const d=npData,f=npSaring(),jml=(a,k)=>a.reduce((s,x)=>s+x[k],0),nStok=jml(f.stok,'nilai'),nJalan=jml(f.jalan,'nilai'),nUtang=jml(d.utang,'sisa');
  put('npPeriod',(f.pilih?'Produk '+f.pilih+' · ':'')+'Nilai barang per '+tglWib(new Date())+' · stok × HPP List Produk terkini');
  put('npK1',rpFull(nStok));put('npK1D',int(jml(f.stok,'stok'))+' pcs · '+int(f.stok.length)+' produk × gudang');
  put('npK2',rpFull(nJalan));put('npK2D',int(jml(f.jalan,'pcs'))+' pcs · '+int(f.jalan.length)+' REQ belum diterima penuh');
  put('npK3',rpFull(nStok+nJalan));put('npK3D','stok di gudang + barang dalam perjalanan');
  // Utang supplier per REQ / supplier — tidak bisa dibagi per produk, jadi tidak ikut disaring
  put('npK4',f.pilih?'—':rpFull(nUtang));put('npK4D',f.pilih?'tidak dibagi per produk':d.utang.length?int(d.utang.length)+' supplier belum lunas':'semua tagihan lunas');
  const w=[],st=d.st,tanpaAwal=stTanpaAwal(st).map(g=>g.nama);
  if(f.pilih){
    const set=d.gab.get(f.pilih)||new Set(),lepas=d.stok.filter(s=>![...d.gab.values()].some(v=>v.has(s.produk.id)));
    w.push('Hanya produk <b>'+esc(f.pilih)+'</b> ('+int(set.size)+' produk List Produk). Filter memakai rantai item katalog → SKU → List Produk di <b>Manajemen SKU</b>; <b>utang supplier tidak dibagi per produk</b> dan ditampilkan utuh di bawah.');
    if(lepas.length)w.push(int(lepas.length)+' produk × gudang ('+rpFull(jml(lepas,'nilai'))+') tidak terhubung ke gabungan produk mana pun — tidak pernah ikut saat filter produk aktif. Pasangkan SKU-nya di <b>Manajemen SKU</b> dan kelompokkan itemnya di <b>Data Produk</b>.');
  }
  if(tanpaAwal.length)w.push('Stok awal belum diisi untuk <b>'+tanpaAwal.map(esc).join(', ')+'</b> — nilai stok belum benar. Isi di <b>Inventory › Stok</b>.');
  if(d.minus.length)w.push(int(d.minus.length)+' produk × gudang stoknya minus ('+d.minus.map(s=>esc(s.produk.nama)+' '+int(s.stok)).join(', ')+') — dihitung 0; cek stok awal / opname.');
  if(st.warn.belum)w.push(...belumPesan(stBelum(st.warn),'jadi belum mengurangi stok'));
  if(d.stok.some(s=>!s.produk.hpp))w.push('Ada produk tanpa HPP di List Produk — nilainya dihitung 0.');
  $('npWarn').hidden=!w.length;$('npWarn').innerHTML=w.map(x=>'<p>'+x+'</p>').join('');
  const kosong=(n,t)=>'<tr><td colspan="'+n+'" style="color:var(--muted)">'+t+'</td></tr>';
  $('npStok').innerHTML='<table class="sku-tbl gd-tbl lr-tbl"><thead><tr><th>Produk</th><th>Gudang</th><th class="n">Stok</th><th class="n">HPP terkini</th><th class="n">Nilai</th><th class="n">Porsi</th></tr></thead><tbody>'+
    (f.stok.map(s=>'<tr><td class="nm">'+esc(s.produk.nama)+'</td><td>'+esc(s.gudang.nama)+'</td><td class="n">'+int(s.stok)+' pcs</td><td class="n">'+rpFull(s.produk.hpp||0)+'</td><td class="n">'+rpFull(s.nilai)+'</td><td class="n">'+lpPct(s.nilai,nStok)+'</td></tr>').join('')||kosong(6,'Belum ada stok tercatat.'))+'</tbody>'+
    (f.stok.length?'<tfoot><tr class="lr-akhir"><td colspan="2">Total</td><td class="n">'+int(jml(f.stok,'stok'))+' pcs</td><td></td><td class="n">'+rpFull(nStok)+'</td><td></td></tr></tfoot>':'')+'</table>';
  $('npJalan').innerHTML='<table class="sku-tbl gd-tbl lr-tbl"><thead><tr><th>REQ</th><th>Gudang</th><th class="n">Sisa</th><th class="n">Nilai</th></tr></thead><tbody>'+
    (f.jalan.map(j=>'<tr><td class="lr-nm"><b>'+esc(j.nomor)+'</b><small>'+esc(j.supplier)+' · '+esc(j.isi)+(j.eta?' · ETA '+esc(tglWib(j.eta+'T12:00:00Z')):'')+'</small></td><td>'+esc(j.gudang)+'</td><td class="n">'+int(j.pcs)+' pcs</td><td class="n">'+rpFull(j.nilai)+'</td></tr>').join('')||kosong(4,'Tidak ada barang dalam perjalanan.'))+'</tbody></table>';
  $('npUtang').innerHTML='<table class="sku-tbl gd-tbl lr-tbl"><thead><tr><th>Supplier</th><th class="n">Tagihan</th><th class="n">Dibayar</th><th class="n">Sisa</th></tr></thead><tbody>'+
    (d.utang.map(u=>'<tr><td class="lr-nm"><b>'+esc(u.supplier)+'</b><small>'+u.req.map(esc).join(', ')+'</small></td><td class="n">'+rpFull(u.tagihan)+'</td><td class="n">'+rpFull(u.bayar)+'</td><td class="n"><span class="lr-neg">'+rpFull(u.sisa)+'</span></td></tr>').join('')||kosong(4,'Tidak ada utang supplier.'))+'</tbody></table>';
}
$('npProduk').addEventListener('change',()=>{if(npData)renderPersediaan()});   // filter produk cukup disaring di browser
$('npExport').addEventListener('click',()=>{
  if(!npData)return;
  const f=npSaring();
  unduhCsv('nilai-persediaan-'+(f.pilih?f.pilih.replace(/[^\w-]+/g,'-').toLowerCase()+'-':'')+ymd(new Date())+'.csv',['Jenis','Nama','Gudang / supplier','Pcs','HPP / harga','Nilai'],
    [...f.stok.map(s=>['Stok gudang',s.produk.nama,s.gudang.nama,s.stok,s.produk.hpp||0,Math.round(s.nilai)]),
     ...f.jalan.map(j=>['Dalam perjalanan',j.nomor+' · '+j.isi,j.supplier,j.pcs,'',Math.round(j.nilai)]),
     ...npData.utang.map(u=>['Utang supplier'+(f.pilih?' (tidak dibagi per produk)':''),u.req.join(' '),u.supplier,'','',-Math.round(u.sisa)])]);
});
