// Leitura administrativa: preserva batidas incompletas e não altera o banco.
export const normalizarNomeCalendario = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export function variantesDataCalendario(data) {
 if(normalizarDataCalendario(data)!==data)throw new Error('Data inválida para conferir os pontos.');
 const [a,m,d]=data.split('-'),variantes=new Set();
 for(const mm of [m,String(Number(m))])for(const dd of [d,String(Number(d))]){
  variantes.add(`${a}-${mm}-${dd}`);variantes.add(`${dd}-${mm}-${a}`);variantes.add(`${dd}/${mm}/${a}`);
 }
 return [...variantes];
}
export function normalizarDataCalendario(valor) {
 const s=String(valor||'').trim(), p=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), b=s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
 if(!p&&!b)return '';
 const [a,m,d]=p?[p[1],p[2],p[3]]:[b[3],b[2],b[1]],iso=`${a}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
 const dt=new Date(Number(a),Number(m)-1,Number(d),12);
 return dt.getFullYear()===Number(a)&&dt.getMonth()===Number(m)-1&&dt.getDate()===Number(d)?iso:'';
}
export function prepararRegistrosCalendario(registros,nomeExibido=n=>n) {
 const agrupados=new Map();
 // Mesma convenção de Registros: primeiro nome isolado só é alias
 // quando existe exatamente um nome completo correspondente na consulta.
 const completos=new Map();
 for(const r of registros){const n=String(nomeExibido(r.funcionario)||r.funcionario||'').trim().replace(/\s+/g,' '),k=normalizarNomeCalendario(n);if(!k.includes(' '))continue;const primeiro=k.split(' ')[0];if(!completos.has(primeiro))completos.set(primeiro,new Map());completos.get(primeiro).set(k,n);}
 for(const r of registros){
  let funcionario=String(nomeExibido(r.funcionario)||r.funcionario||'').trim().replace(/\s+/g,' ');
  const normalizado=normalizarNomeCalendario(funcionario),aliases=completos.get(normalizado);
  if(!normalizado.includes(' ')&&aliases?.size===1)funcionario=[...aliases.values()][0];
  const data=normalizarDataCalendario(r.data);
  if(!funcionario||!data)continue;
  const k=normalizarNomeCalendario(funcionario)+'|'+data;
  if(!agrupados.has(k))agrupados.set(k,{...r,funcionario,data,horarios:[]});
  const item=agrupados.get(k),vistos=new Set(item.horarios.map(h=>JSON.stringify([h.entrada,h.saida])));
  for(const h of Array.isArray(r.horarios)?r.horarios:[]){const id=JSON.stringify([h.entrada,h.saida]);if(!vistos.has(id)){item.horarios.push({...h});vistos.add(id);}}
 }
 return [...agrupados.values()];
}
