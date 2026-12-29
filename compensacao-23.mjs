// Regra pontual: o sábado de 26/09/2026 compensou o dia 23/12/2026.
// Aplicada somente a quem tem trabalho efetivo registrado nas DUAS datas.
// Não grava pontos, ajustes ou pagamentos. Não interfere nas demais datas.
const ORIGEM='2026-09-26';
const DESTINO='2026-12-23';
const normalizar=nome=>String(nome||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

export function minutosEfetivos(horarios=[]){
  const minuto=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
  const faixas=horarios.map(h=>[minuto(h?.entrada),minuto(h?.saida)])
    .filter(([a,b])=>a!==null&&b!==null&&b>a).sort((a,b)=>a[0]-b[0]);
  const unidos=[];
  for(const [a,b]of faixas){const ultimo=unidos.at(-1);if(ultimo&&a<=ultimo[1])ultimo[1]=Math.max(ultimo[1],b);else unidos.push([a,b]);}
  return unidos.reduce((s,[a,b])=>s+b-a,0);
}

export function criarRegraCompensacao23(){
  let referencia=null,referenciaNome=null,indice=new Map();
  return function aplicar(registro,{registros=[],datasEspeciais=[],nomeExibido=null,dadosConfirmadosNoServidor=false}={}){
    // Sem confirmação do servidor, não reclassifica horas com base em cache.
    if(dadosConfirmadosNoServidor!==true)return null;
    if(!registro?.funcionario||![ORIGEM,DESTINO].includes(registro.data))return null;
    const regra=datasEspeciais.find(d=>d.data===ORIGEM&&d.dataCompensada===DESTINO&&d.tipo==='compensacao'&&['trabalhado_vira_extra','nao_gera_debito'].includes(d.regra));
    if(!regra)return null;
    const chave=nome=>normalizar(nomeExibido?nomeExibido(nome):nome);
    if(referencia!==registros||referenciaNome!==nomeExibido){
      referencia=registros;referenciaNome=nomeExibido;indice=new Map();
      for(const ponto of registros){
        if(ponto.ajusteManual===true||![ORIGEM,DESTINO].includes(ponto.data))continue;
        const id=chave(ponto.funcionario)+'|'+ponto.data;
        if(!indice.has(id))indice.set(id,[]);
        indice.get(id).push(...(Array.isArray(ponto.horarios)?ponto.horarios:[]));
      }
    }
    const nome=chave(registro.funcionario);
    const origem=minutosEfetivos(indice.get(nome+'|'+ORIGEM)||[]);
    const destino=minutosEfetivos(indice.get(nome+'|'+DESTINO)||[]);
    if(origem<=0||destino<=0)return null;
    const ehOrigem=registro.data===ORIGEM;
    return {
      previstoDia:0,
      saldoDia:ehOrigem?0:destino,
      extrasDia:ehOrigem?0:destino,
      negativasDia:0,
      sabado:ehOrigem,
      dataEspecial:ehOrigem?{...regra,regra:'nao_gera_debito'}:{
        data:DESTINO,tipo:'compensacao',regra:'trabalhado_vira_extra',cargaPrevista:0,
        descricao:'Jornada já compensada no sábado de 26/09/2026'
      },
      observacao:ehOrigem
        ?'Sábado utilizado para compensar 23/12/2026. O crédito do trabalho em 23/12 é apurado em dezembro, sem contagem duplicada.'
        :'Jornada de 23/12/2026 já compensada em 26/09/2026. Somente as horas efetivamente trabalhadas nesta data geram crédito.'
    };
  };
}
