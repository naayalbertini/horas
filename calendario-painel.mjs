import { iniciarCalendario } from './calendario.mjs';
import { criarAcessoCalendario } from './calendario-acesso.mjs';

export function instalarCalendarioPainel({db,collection,getDocs,doc,estado,carga,nomesIguais,hoje,host,somenteConsulta}) {
  if(!host) throw new Error('A aba Calendários não foi encontrada.');
  host.textContent='';
  const acesso=criarAcessoCalendario({app:db.app,host});
  const repositorio={
    autorizado:acesso.autorizado,
    async carregar(){
      if(!acesso.autorizado())return {};
      const resultado=await getDocs(collection(db,'calendarioContextoDias'));
      return Object.fromEntries(resultado.docs.map(d=>{const item=d.data();try{item.historico=JSON.parse(item.historicoJson||'[]');if(!Array.isArray(item.historico))item.historico=[];}catch{item.historico=[];}delete item.historicoJson;return [d.id,item];}));
    },
    async salvar(id,item){
      if(somenteConsulta||!acesso.autorizado())throw new Error('Entre com a conta de TI verificada para editar.');
      const {runTransaction,serverTimestamp}=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
      await runTransaction(db,async transacao=>{
        const referencia=doc(db,'calendarioContextoDias',id),atual=await transacao.get(referencia);
        const anterior=item.historico?.at(-1)?.atualizadoEm||null;
        if((atual.exists()?atual.data().atualizadoEm||null:null)!==anterior)throw new Error('Este dia foi atualizado em outra sessão. Recarregue o painel antes de editar.');
        const dados=Object.fromEntries(['escopo','data','funcionario','motivo','nome','observacao','ambito','origem'].filter(k=>typeof item[k]==='string').map(k=>[k,item[k]]));
        const camposHistorico=['escopo','data','funcionario','motivo','nome','observacao','ambito','atualizadoEm'];
        dados.historicoJson=JSON.stringify((item.historico||[]).slice(-20).map(h=>Object.fromEntries(camposHistorico.filter(k=>typeof h[k]==='string').map(k=>[k,h[k]]))));
        dados.atualizadoEm='r:'+new Date().toISOString();dados.alteradoPor=acesso.auth.currentUser.uid;dados.alteradoEm=serverTimestamp();
        transacao.set(referencia,dados);
        item.atualizadoEm=dados.atualizadoEm;
      });
    }
  };
  const calendario=iniciarCalendario({estado,carga,nomesIguais,hoje,host,somenteConsulta,repositorio});
  acesso.observar(()=>calendario.atualizarSessao());
  return calendario;
}
