import { iniciarCalendario } from './calendario.mjs';
import { criarAcessoCalendario } from './calendario-acesso.mjs';
import { prepararRegistrosCalendario, normalizarNomeCalendario, variantesDataCalendario } from './calendario-registros.mjs';

export function instalarCalendarioPainel({db,collection,getDocs,doc,estado,carga,nomesIguais,hoje,host,somenteConsulta,nomeExibido=n=>n,departamento=()=> 'Sem departamento',resumoMensal=null,recarregarDados=null,acessoExistente=null,funcionarioAtivo=null,prepararFolgas=null}) {
  if(!host) throw new Error('A aba Calendários não foi encontrada.');
  host.textContent='';
  const acesso=acessoExistente||criarAcessoCalendario({app:db.app,host});
  const repositorio={
    autorizado:acesso.autorizado,
    entrar:()=>acesso.abrir?.(),
    async carregar(){
      if(!acesso.autorizado())return {};
      const resultado=await getDocs(collection(db,'calendarioContextoDias'));
      return Object.fromEntries(resultado.docs.map(d=>{const item=d.data();try{item.historico=JSON.parse(item.historicoJson||'[]');if(!Array.isArray(item.historico))item.historico=[];}catch{item.historico=[];}delete item.historicoJson;return [d.id,item];}));
    },
    async salvar(id,item){
      return repositorio.salvarLote([{id,item}]);
    },
    async salvarLote(itens){
      if(somenteConsulta||!acesso.autorizado())throw new Error('Entre com a conta de TI verificada para editar.');
      if(!Array.isArray(itens)||!itens.length||itens.length>250||new Set(itens.map(i=>i.id)).size!==itens.length)throw new Error('Período inválido. Informe até 250 dias por cadastro.');
      const {runTransaction,serverTimestamp}=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
      const revisoes=await runTransaction(db,async transacao=>{
        // Todas as leituras vêm antes das escritas: o período inteiro é atômico.
        const lidos=[];
        for(const {id,item} of itens){const referencia=doc(db,'calendarioContextoDias',id);lidos.push({id,referencia,item,atual:await transacao.get(referencia)});}
        const novas=[];
        for(const {id,referencia,item,atual} of lidos){
        const anterior=item.historico?.at(-1)?.atualizadoEm||null;
        if((atual.exists()?atual.data().atualizadoEm||null:null)!==anterior)throw new Error('Este dia foi atualizado em outra sessão. Recarregue o painel antes de editar.');
        const dados=Object.fromEntries(['escopo','data','funcionario','motivo','nome','observacao','ambito','origem'].filter(k=>typeof item[k]==='string').map(k=>[k,item[k]]));
        const camposHistorico=['escopo','data','funcionario','motivo','nome','observacao','ambito','origem','atualizadoEm'];
        dados.historicoJson=JSON.stringify((item.historico||[]).slice(-20).map(h=>Object.fromEntries(camposHistorico.filter(k=>typeof h[k]==='string').map(k=>[k,h[k]]))));
        dados.atualizadoEm='r:'+new Date().toISOString();dados.alteradoPor=acesso.auth.currentUser.uid;dados.alteradoEm=serverTimestamp();
        transacao.set(referencia,dados);
        const antigo=atual.exists()?atual.data():null;
        if(item.motivo==='ferias'||antigo?.motivo==='ferias'){
          // Projeção pública mínima para a Chefia: nunca inclui justificativa,
          // observação ou histórico administrativo.
          const origem=item.origem?.startsWith('ferias:')?item.origem:antigo?.origem?.startsWith('ferias:')?antigo.origem:'ferias:dia:'+item.data;
          transacao.set(doc(db,'feriasCalendarioPublico',id),{funcionario:item.funcionario,data:item.data,ativo:item.motivo==='ferias',origem,alteradoPor:acesso.auth.currentUser.uid,alteradoEm:serverTimestamp()});
        }
        novas.push(dados.atualizadoEm);
        }
        return novas;
      });
      itens.forEach(({item},i)=>{item.atualizadoEm=revisoes[i];});
    }
  };
  let registrosAtualizados=null;
  const estadoCalendario=()=>{const s=estado();return {...s,registros:registrosAtualizados||prepararRegistrosCalendario(s.registros,nomeExibido),cargas:s.cargas.map(c=>({...c,funcionario:nomeExibido(c.funcionario)}))};};
  const recarregarRegistros=async()=>{
    if(recarregarDados){await recarregarDados();registrosAtualizados=null;return;}
    const {getDocsFromServer}=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
    const snapshot=await getDocsFromServer(collection(db,'horas'));
    if(snapshot.metadata.fromCache)throw new Error('Os pontos ainda não foram confirmados no servidor.');
    registrosAtualizados=prepararRegistrosCalendario(snapshot.docs.map(d=>({...d.data(),id:d.id})),nomeExibido);
  };
  const conferirDia=async data=>{
    const {getDocsFromServer,query,where}=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
    // A validação de uma folga não precisa reler os anos de pontos da equipe.
    // Inclui as grafias legadas aceitas pela tela Registros.
    const snapshot=await getDocsFromServer(query(collection(db,'horas'),where('data','in',variantesDataCalendario(data))));
    if(snapshot.metadata.fromCache)throw new Error('Os pontos deste dia ainda não foram confirmados no servidor.');
    const base=estadoCalendario().registros.filter(r=>r.data!==data);
    return prepararRegistrosCalendario([...base,...snapshot.docs.map(d=>({...d.data(),id:d.id}))],nomeExibido).filter(r=>r.data===data);
  };
  const calendario=iniciarCalendario({estado:estadoCalendario,carga,nomesIguais:(a,b)=>normalizarNomeCalendario(a)===normalizarNomeCalendario(b),hoje,host,somenteConsulta,repositorio,recarregarRegistros,conferirDia,departamento,resumoMensal,funcionarioAtivo,prepararFolgas});
  acesso.observar(()=>calendario.atualizarSessao());
  return calendario;
}
