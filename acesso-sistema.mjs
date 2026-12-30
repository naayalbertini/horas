import {criarAcessoCalendario} from './calendario-acesso.mjs';

// A Chefia continua pública. Gravações são autorizadas no servidor pelas regras.
export function instalarAcessoSistema({app,host,protegerTI=false}){
 if(!host)throw new Error('Área de acesso não encontrada. Atualize a página.');
 host.textContent='';
 const acesso=criarAcessoCalendario({app,host,administrativo:true});
 let liberar;
 const pronto=new Promise(resolve=>{liberar=resolve;});
 acesso.observar(()=>{
  const autorizado=acesso.autorizado();
  if(protegerTI)document.documentElement.classList.toggle('ti-auth-pendente',!autorizado);
  if(autorizado)liberar();
 });
 return {...acesso,aguardarAutorizacao:()=>pronto};
}
