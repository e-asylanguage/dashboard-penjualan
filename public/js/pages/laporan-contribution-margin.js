/**
 * Laporan › Contribution Margin (lampiran): Shopee & TikTok Shop per bulan menurut tanggal dana dilepas, mengikuti template
 * Omzet Dikirim → Omzet Cair → Gross Profit → Marketing / Fee Marketplace / Ongkos Kirim → Contribution Margin. Data: /api/laporan/contribution-margin.
 * Script biasa (bukan module), dimuat SETELAH script utama (js/main.js): memakai utils.js & api.js, laporan-bersama.js, serta spMuatXlsx() dari script utama (window.*).
 * Dipanggil dari script utama: loadCmargin().
 */
let cmData=null,cmBusy=false;
const cmOmzet=m=>m.dikirim+m.kembali;                       // kembali bertanda negatif (refund)
const cmGross=m=>cmOmzet(m)-m.cogs;
const cmBiaya=m=>m.iklan+m.tetap+m.kampanye+m.ongkir_kirim+m.ongkir_rts;
const cmCm=m=>cmGross(m)-cmBiaya(m);
async function loadCmargin(){
  if(cmBusy)return;cmBusy=true;
  try{
    const p=$('cmPlat').value;
    cmData=await api('/api/laporan/contribution-margin?'+lpQuery('cmPer','cmSampai')+(p?'&platform='+p:''));
    renderCmargin();
  }catch(e){$('cmIsi').innerHTML='<p style="color:var(--loss)">Gagal memuat data ('+esc(e.message)+').</p>'}
  finally{cmBusy=false}
}
/** Baris lampiran, urut persis seperti template */
function cmBaris(){
  const pct=f=>m=>cmOmzet(m)?lpPct(f(m),cmOmzet(m))+' dari Omzet Cair':'';
  return [
    ['pos','Omzet Dikirim',m=>m.dikirim,1,m=>int(m.n)+' pesanan dana dilepas'],
    ['pos','Omzet Paket Kembali',m=>m.kembali,1,()=>'','pengembalian dana ke pembeli atas paket yang kembali'],
    ['sub','Omzet Cair',cmOmzet,0,()=>''],
    ['pos','COGS',m=>m.cogs,-1,pct(m=>m.cogs)],
    ['sub','Gross Profit',cmGross,0,()=>''],
    ['judul','Marketing'],
    ['pos','Biaya Iklan',m=>m.iklan,-1,pct(m=>m.iklan),'iklan Shopee (termasuk bonus proteksi ROAS & CPAS) dan iklan TikTok'],
    ['judul','Fee Marketplace'],
    ['pos','Biaya Layanan Tetap',m=>m.tetap,-1,pct(m=>m.tetap),'administrasi, pembayaran, proses pesanan, Gratis Ongkir XTRA, layanan, Premi, pajak'],
    ['pos','Biaya Kampanye Marketplace',m=>m.kampanye,-1,pct(m=>m.kampanye),'Pre-Order, komisi AMS / afiliasi, potongan voucher penjual'],
    ['judul','Ongkos Kirim'],
    ['pos','Ongkir Pengiriman',m=>m.ongkir_kirim,-1,pct(m=>m.ongkir_kirim),'ongkir bersih yang ditanggung penjual setelah subsidi'],
    ['pos','Ongkir RTS',m=>m.ongkir_rts,-1,pct(m=>m.ongkir_rts),'ongkos kirim pengembalian barang'],
    ['akhir','Contribution Margin',cmCm,0,()=>''],
  ];
}
function renderCmargin(){
  const d=cmData,t=lpTotal(d.rows),kol=[...d.rows,t],mp=d.marketplace||{};
  const nmPlat=$('cmPlat').value?$('cmPlat').selectedOptions[0].textContent:'Shopee & TikTok Shop';
  const omzet=cmOmzet(t);
  put('cmPeriod',nmPlat+' · per bulan · '+lpBulanPanjang(d.bulan[0])+(d.bulan.length>1?' – '+lpBulanPanjang(d.bulan[d.bulan.length-1]):''));
  put('cmK1',rpFull(omzet));put('cmK1D',int(t.n)+' pesanan · omzet dikirim '+rpFull(t.dikirim));
  $('cmK2').innerHTML=lpRp(cmGross(t),0);put('cmK2D','margin kotor '+lpPct(cmGross(t),omzet)+' · setelah COGS');
  put('cmK3',rpFull(cmBiaya(t)));put('cmK3D','iklan '+lpPct(t.iklan,omzet)+' · fee '+lpPct(t.tetap+t.kampanye,omzet)+' · ongkir '+lpPct(t.ongkir_kirim+t.ongkir_rts,omzet));
  $('cmK4').innerHTML=lpRp(cmCm(t),0);put('cmK4D',lpPct(cmCm(t),omzet)+' dari Omzet Cair');
  const w=[],akhir=d.bulan[d.bulan.length-1],plat=$('cmPlat').value;
  w.push('Potongan <b>voucher penjual</b> dihitung sebagai Biaya Kampanye di bawah Omzet Cair (mengikuti template). Laba Rugi &amp; Summary menguranginya dari omzet, jadi angka Omzet Cair dan %Revenue di sini sengaja berbeda dari halaman itu — Contribution Margin-nya sama.');
  if(t.selisih_biaya)w.push('<b>'+rpFull(Math.abs(t.selisih_biaya))+'</b> biaya marketplace belum masuk kelompok mana pun — kemungkinan ada komponen biaya baru dari Shopee / TikTok. Angka Contribution Margin di bawah belum memperhitungkannya.');
  if(Math.abs(t.selisih_omzet)>1)w.push('Omzet TikTok tidak cocok dengan pendapatan yang tercatat — selisih <b>'+rpFull(Math.abs(t.selisih_omzet))+'</b>. Omzet Dikirim TikTok diturunkan dari <code>gross_sales_amount</code> dikurangi diskon penjual; kalau selisihnya besar, penurunan itu tidak pas untuk data ini dan Omzet Cair TikTok perlu dicek.');
  if(t.cogs_kurang)w.push(int(t.cogs_kurang)+' pesanan belum punya HPP (file Pesanan belum di-upload atau SKU-nya belum ada di Manajemen SKU) — COGS-nya dihitung 0, jadi margin terlihat lebih besar.');
  if(d.bulan.includes(lpKini()))w.push('Bulan '+esc(lpBulanLbl(lpKini()))+' masih berjalan: dana yang belum dilepas belum masuk omzet, sementara iklannya sudah terhitung.');
  [['shopee','Shopee',mp.shp_mulai,mp.shp_sampai],['tiktok','TikTok',mp.tt_mulai,mp.tt_sampai]].forEach(([k,l,a,b])=>{
    if(plat&&plat!==k)return;
    if(!a){w.push('Belum ada data Penghasilan '+l+' — upload / sinkron di menu '+l+' › Penghasilan supaya omzetnya masuk.');return}
    if(d.bulan[0]<a.slice(0,7))w.push('Data Penghasilan '+l+' baru tersedia sejak '+esc(tglWib(a+'T12:00:00Z'))+' — bulan sebelumnya belum lengkap.');
    if(b<ymd(new Date())&&b.slice(0,7)<=akhir)w.push('Data Penghasilan '+l+' baru sampai '+esc(tglWib(b+'T12:00:00Z'))+' — dana yang dilepas sesudahnya belum masuk.');
  });
  $('cmWarn').hidden=!w.length;$('cmWarn').innerHTML=w.map(x=>'<p>'+x+'</p>').join('');
  $('cmIsi').innerHTML=lpTabel(cmBaris(),kol,cmOmzet);
}
['cmPer','cmSampai','cmPlat'].forEach(id=>$(id).addEventListener('change',loadCmargin));
const cmNama=()=>'contribution-margin-'+($('cmPlat').value||'shopee-tiktok')+'-'+cmData.bulan[0]+'_'+cmData.bulan[cmData.bulan.length-1];
$('cmExport').addEventListener('click',()=>{if(cmData)lpCsv(cmNama()+'.csv',cmBaris(),[...cmData.rows,lpTotal(cmData.rows)])});

/** Ekspor Excel: satu sheet "Contribution Margin" (per bulan + total + %Revenue), siap dilampirkan ke laporan bulanan */
$('cmXlsx').addEventListener('click',async()=>{
  if(!cmData)return;const btn=$('cmXlsx');btn.disabled=true;
  try{
    const X=await spMuatXlsx(),d=cmData,t=lpTotal(d.rows),kol=[...d.rows,t];
    const nmPlat=$('cmPlat').value?$('cmPlat').selectedOptions[0].textContent:'Shopee & TikTok Shop';
    const periode=lpBulanPanjang(d.bulan[0])+(d.bulan.length>1?' – '+lpBulanPanjang(d.bulan[d.bulan.length-1]):'');
    const rp=v=>Math.round(v||0),omzetT=cmOmzet(t);
    const a=[['Lampiran Contribution Margin'],[nmPlat+' · '+periode],[],
      ['Komponen',...d.rows.map(m=>lpBulanLbl(m.bulan)),'Total','%Revenue']];
    cmBaris().forEach(([jenis,nama,f,tanda])=>{
      if(jenis==='judul'){a.push([nama]);return}
      const v=kol.map(m=>rp(f(m))*(tanda<0?-1:1));
      a.push([jenis==='pos'?'   '+nama:nama,...v,omzetT?v[v.length-1]/omzetT:null]);
    });
    const s=X.utils.aoa_to_sheet(a),nk=kol.length;
    const fmt=(ws,dari,kolom,z)=>{const r=X.utils.decode_range(ws['!ref']);
      for(let R=dari;R<=r.e.r;R++)kolom.forEach(C=>{const c=ws[X.utils.encode_cell({r:R,c:C})];if(c&&c.t==='n')c.z=z})};
    fmt(s,4,Array.from({length:nk},(_,i)=>i+1),'#,##0;(#,##0);-');fmt(s,4,[nk+1],'0.00%');
    s['!cols']=[{wch:34},...kol.map(()=>({wch:18})),{wch:12}];
    const wb=X.utils.book_new();X.utils.book_append_sheet(wb,s,'Contribution Margin');
    X.writeFile(wb,cmNama()+'.xlsx');
  }catch(e){alert('Gagal membuat file Excel: '+e.message)}
  finally{btn.disabled=false}
});
