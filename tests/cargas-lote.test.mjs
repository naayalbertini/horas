import assert from 'node:assert/strict';
import { dadosCarga, mesmaCarga, cargaAntes, sincronizarCarga, gravarMudanca } from '../cargas-lote.mjs';

function banco(iniciais = {}, falhar = false) {
  const registros = new Map(Object.entries(iniciais));
  return {
    registros, db: {}, doc: (_, colecao, id) => id,
    idPara: (nome, data) => `${nome}__${data || 'inicio'}`,
    runTransaction: async (_, funcao) => {
      const gravacoes = [];
      await funcao({
        get: async id => ({exists: () => registros.has(id), data: () => registros.get(id)}),
        set: (id, dados) => gravacoes.push([id, dados])
      });
      if (falhar) throw new Error('permission-denied');
      for (const [id, dados] of gravacoes) registros.set(id, dados);
    }
  };
}

const antiga = {funcionario:'Ana', cargaSemanal:22};
const nova = {funcionario:'Ana', cargaSemanal:21, dataInicio:'2026-12-01'};
assert.equal(dadosCarga({...nova, dataInicio:undefined, id:'ana__2026-12-01'}).dataInicio,'2026-12-01');
assert.throws(() => dadosCarga({...nova, dataInicio:'2026-02-30'}));
assert.throws(() => dadosCarga({...nova, cargaSemanal:0}));
assert.equal(cargaAntes([{...antiga,dataInicio:''},nova], '2026-12-01',40),22);
assert.equal(cargaAntes([{...antiga,dataInicio:''},nova], '2026-12-02',40),21);

const sync = banco();
await sincronizarCarga({...sync,id:'Ana__2026-12-01',dados:nova});
await sincronizarCarga({...sync,id:'Ana__2026-12-01',dados:nova});
assert.equal(sync.registros.size,1);
await assert.rejects(sincronizarCarga({...sync,id:'Ana__2026-12-01',dados:{...nova,cargaSemanal:20}}));
assert.equal(sync.registros.get('Ana__2026-12-01').cargaSemanal,21);
await sincronizarCarga({...sync,id:'Ana__2026-12-01',dados:{...nova,cargaSemanal:20},substituir:true});
assert.equal(sync.registros.get('Ana__2026-12-01').cargaSemanal,20);

const historico = banco({'Ana__inicio':antiga});
await gravarMudanca({...historico,...nova,padrao:40});
assert.deepEqual(historico.registros.get('Ana__inicio'),antiga);
assert(mesmaCarga(historico.registros.get('Ana__2026-12-01'),nova));
await gravarMudanca({...historico,...nova,padrao:40});
assert.equal(historico.registros.size,2);
await assert.rejects(gravarMudanca({...historico,...nova,cargaSemanal:42,padrao:40}));
assert.equal(historico.registros.size,2);

const semBase = banco();
await gravarMudanca({...semBase,...nova,padrao:44});
assert.equal(semBase.registros.get('Ana__inicio').cargaSemanal,44);
const negado = banco({},true);
await assert.rejects(gravarMudanca({...negado,...nova,padrao:44}));
assert.equal(negado.registros.size,0);
await assert.rejects(sincronizarCarga({...negado,id:'Ana__2026-12-01',dados:nova}));
assert.equal(negado.registros.size,0);
export const resultado = 'Aprovados: recuperação de data, validação local, filtro por carga anterior, sincronização idempotente, conflito, preservação do histórico e falha atômica de permissão.';
