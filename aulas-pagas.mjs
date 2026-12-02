
export function iniciarAulasPagas({db,collection,getDocs,setDoc,doc,somenteConsulta=false}) {
 const sec=document.createElement('section');
 sec.className='filtros'; sec.style.marginTop='24px';
 sec.innerHTML='<div style="grid-column:1/-1"><h2>Aulas pagas · Professores</h2><p>Registre a quantidade de aulas cujo pagamento foi realizado. Este registro não altera o saldo de horas.</p><form id="formAulasPagas" style="display:flex;flex-wrap:wrap;gap:12px;align-items:end"><label>Professor<input name="professor" required list="listaFuncionariosAtestado" maxlength="150"></label><label>Quantidade de aulas<input name="quantidade" type="number" min="1" step="1" required></label><label>Mês das aulas<input name="competencia" type="month" required></label><label>Data do pagamento<input name="dataPagamento" type="date" required></label><label>Valor pago (R$, opcional)<input name="valor" type="number" min="0" step="0.01"></label><label>Observação<input name="observacao" maxlength="300"></label><button type="submit">Registrar aulas pagas</button></form><div style="margin-top:16px"><label>Consultar professor<input id="filtroAulasProfessor" placeholder="Nome do professor"></label><button type="button" id="atualizarAulas">Atualizar pagamentos</button></div><p id="statusAulas" role="status"></p><div id="listaAulasPagas" style="overflow:auto"></div></div>';
 const host=document.querySelector('.container')||document.querySelector('main')||document.body;
 host.appendChild(sec);
 const form=sec.querySelector('form'),status=sec.querySelector('#statusAulas'),lista=sec.querySelector('#listaAulasPagas');
 if(somenteConsulta) {
  form.remove();
  sec.querySelector('p').textContent='Consulte as aulas pagas registradas pela TI. Use o nome do professor para filtrar os pagamentos.';
}
 let registros=[];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const render=()=>{
  const filtro=sec.querySelector('#filtroAulasProfessor').value.toLocaleLowerCase('pt-BR');
  const itens=registros.filter(r=>r.professor.toLocaleLowerCase('pt-BR').includes(filtro)).sort((a,b)=>b.dataPagamento.localeCompare(a.dataPagamento));
  lista.innerHTML='<p><strong>'+itens.reduce((n,r)=>n+Number(r.quantidade),0)+' aulas pagas</strong> nos registros exibidos</p><table><thead><tr><th>Professor</th><th>Aulas</th><th>Mês das aulas</th><th>Pagamento</th><th>Valor</th><th>Observação</th></tr></thead><tbody>'+itens.map(r=>'<tr><td>'+esc(r.professor)+'</td><td>'+esc(r.quantidade)+'</td><td>'+esc(r.competencia)+'</td><td>'+esc(r.dataPagamento.split('-').reverse().join('/'))+'</td><td>'+(r.valor==null?'—':Number(r.valor).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}))+'</td><td>'+esc(r.observacao)+'</td></tr>').join('')+'</tbody></table>';
 };
 const carregar=async()=>{
  status.textContent='Carregando pagamentos…';
  try {const snap=await getDocs(collection(db,'aulasPagasProfessores'));registros=snap.docs.map(d=>({id:d.id,...d.data()}));render();status.textContent=registros.length?'Pagamentos atualizados.':'Nenhum pagamento de aulas registrado.';}
  catch(e){status.textContent=e.code==='permission-denied' ? 'A consulta de aulas pagas foi bloqueada pelas regras do Firebase. A TI precisa liberar esta coleção para que os pagamentos apareçam aqui.' : 'Não foi possível consultar as aulas pagas. Verifique a conexão e clique em Atualizar pagamentos.';console.error(e);}
 };
 sec.querySelector('#atualizarAulas').onclick=carregar;
 sec.querySelector('#filtroAulasProfessor').oninput=render;
 let pendente=null;
 form.onsubmit=async e=>{
  e.preventDefault(); if(somenteConsulta||!form.reportValidity())return;
  const campos=new FormData(form), quantidade=Number(campos.get('quantidade')),professor=campos.get('professor').trim();
  if(!professor||!Number.isInteger(quantidade)||quantidade<1)return;
  const dados={professor,quantidade,competencia:campos.get('competencia'),dataPagamento:campos.get('dataPagamento'),valor:campos.get('valor')===''?null:Number(campos.get('valor')),observacao:campos.get('observacao').trim()};
  const assinatura=JSON.stringify(dados);
  if(!pendente||pendente.assinatura!==assinatura)pendente={assinatura,id:crypto.randomUUID()};
  const btn=form.querySelector('button');btn.disabled=true;
  try {await setDoc(doc(db,'aulasPagasProfessores',pendente.id),dados);pendente=null;form.reset();await carregar();status.textContent='Pagamento de aulas registrado.';}
  catch(e){status.textContent='Pagamento não confirmado. Verifique o acesso ao banco e tente novamente. A chefia só verá pagamentos salvos no banco.';console.error(e);}
  finally{btn.disabled=false;}
 };
 carregar();
}
