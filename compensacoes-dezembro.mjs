// Compensação por HORAS EFETIVAMENTE TRABALHADAS, conforme acordo informado.
// Sem gravações no banco. Exige vínculo cadastrado, trabalho nas duas datas
// e confirmação do servidor. Não presume liberação integral de um dia.
const PARES=[{origem:'2026-04-25',destino:'2026-12-22'},{origem:'2026-09-26',destino:'2026-12-23'}];
const DATAS=new Set(PARES.flatMap(p=>[p.origem,p.destino]));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const dataBR=s=>s.split('-').reverse().join('/');
const hora=n=>`${String(Math.floor(n/60)).padStart(2,'0')}h${String(n%60).padStart(2,'0')}`;

export function minutosEfetivos(horarios=[]){
 const minuto=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
 const faixas=horarios.map(h=>[minuto(h?.entrada),minuto(h?.saida)]).filter(([a,b])=>a!==null&&b!==null&&b>a).sort((a,b)=>a[0]-b[0]);
 const unidos=[];for(const[a,b]of faixas){const u=unidos.at(-1);if(u&&a<=u[1])u[1]=Math.max(u[1],b);else unidos.push([a,b]);}
 return unidos.reduce((s,[a,b])=>s+b-a,0);
}

export function apurarCompensacaoPorHoras(origem,destino,jornada){
 for(const n of [origem,destino,jornada])if(!Number.isInteger(n)||n<0)throw new Error('Minutos inválidos.');
 if(jornada<=0)throw new Error('Jornada de referência inválida.');
 const compensado=Math.min(origem,jornada),previstoDestino=jornada-compensado;
 return {compensado,previstoDestino,saldoOrigem:origem-compensado,saldoDestino:destino-previstoDestino};
}

export function criarRegraCompensacoesDezembro(){
 let referencia=null,referenciaNome=null,indice=new Map();
 return function aplicar(registro,{registros=[],datasEspeciais=[],nomeExibido=null,obterJornada=null,dadosConfirmadosNoServidor=false}={}){
  if(dadosConfirmadosNoServidor!==true||!registro?.funcionario||!DATAS.has(registro.data)||typeof obterJornada!=='function')return null;
  const par=PARES.find(p=>p.origem===registro.data||p.destino===registro.data);
  const especial=datasEspeciais.find(d=>d.data===par.origem&&d.dataCompensada===par.destino&&d.tipo==='compensacao'&&['trabalhado_vira_extra','nao_gera_debito'].includes(d.regra));
  if(!especial)return null;
  const chave=n=>norm(nomeExibido?nomeExibido(n):n);
  if(referencia!==registros||referenciaNome!==nomeExibido){
   referencia=registros;referenciaNome=nomeExibido;indice=new Map();
   for(const p of registros){if(p.ajusteManual===true||!DATAS.has(p.data))continue;const id=chave(p.funcionario)+'|'+p.data;if(!indice.has(id))indice.set(id,[]);indice.get(id).push(...(Array.isArray(p.horarios)?p.horarios:[]));}
  }
  const nome=chave(registro.funcionario),origem=minutosEfetivos(indice.get(nome+'|'+par.origem)||[]),destino=minutosEfetivos(indice.get(nome+'|'+par.destino)||[]);
  if(origem<=0||destino<=0)return null;
  // A carga é a vigente no DIA COMPENSADO, não a carga antiga do sábado.
  const jornada=obterJornada(registro.funcionario,par.destino);
  if(!Number.isInteger(jornada)||jornada<=0)return null;
  const a=apurarCompensacaoPorHoras(origem,destino,jornada),ehOrigem=registro.data===par.origem;
  const previstoDia=ehOrigem?a.compensado:a.previstoDestino,saldoDia=ehOrigem?a.saldoOrigem:a.saldoDestino;
  return {
   previstoDia,saldoDia,extrasDia:Math.max(saldoDia,0),negativasDia:Math.max(-saldoDia,0),sabado:ehOrigem,
   dataEspecial:{...(ehOrigem?especial:{data:par.destino,tipo:'compensacao',descricao:`Compensação por horas reais de ${dataBR(par.origem)}`}),regra:'carga_personalizada',cargaPrevista:previstoDia/60},
   observacao:ehOrigem
    ?`${hora(a.compensado)} trabalhadas no sábado destinadas à compensação de ${dataBR(par.destino)}. Somente eventual excedente permanece como extra nesta origem.`
    :`Jornada de ${hora(jornada)}: ${hora(a.compensado)} compensadas em ${dataBR(par.origem)}; restam ${hora(a.previstoDestino)} de referência. Trabalho efetivo neste dia: ${hora(destino)}. Sem dupla contagem do sábado.`
  };
 };
}
