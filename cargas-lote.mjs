import { hojeSP, cargaNaData } from './jornada.mjs';

export function dadosCarga(item) {
  const dataInicio = item.dataInicio || (String(item.id || '').match(/__(\d{4}-\d{2}-\d{2})$/)?.[1] || '');
  const funcionario = String(item.funcionario || '').trim();
  const cargaSemanal = Number(item.cargaSemanal);
  if (!funcionario || !Number.isFinite(cargaSemanal) || cargaSemanal <= 0 ||
      (dataInicio && (!/^\d{4}-\d{2}-\d{2}$/.test(dataInicio) || new Date(dataInicio + 'T12:00:00Z').toISOString().slice(0,10) !== dataInicio))) {
    throw new Error('Carga local inválida. Confira o funcionário, a carga e a data.');
  }
  return { funcionario, cargaSemanal, dataInicio };
}

export function mesmaCarga(a, b) {
  return a && b && a.funcionario === b.funcionario && Number(a.cargaSemanal) === Number(b.cargaSemanal) && (a.dataInicio || '') === (b.dataInicio || '');
}

export function cargaAntes(cargas, data, padrao) {
  return [...cargas].filter(c => !c.dataInicio || c.dataInicio < data)
    .sort((a,b) => (a.dataInicio || '').localeCompare(b.dataInicio || '')).at(-1)?.cargaSemanal ?? Number(padrao);
}

export async function sincronizarCarga({ db, runTransaction, doc, id, dados, substituir = false }) {
  return runTransaction(db, async t => {
    const ref = doc(db, 'cargasFuncionarios', id);
    const remoto = await t.get(ref);
    if (remoto.exists() && !mesmaCarga(dados, { ...remoto.data(), dataInicio: remoto.data().dataInicio || dados.dataInicio })) {
      if (!substituir) throw new Error('Já existe uma carga diferente no Firebase para esta data. Nada foi substituído.');
    }
    t.set(ref, dados);
  });
}

export async function gravarMudanca({ db, runTransaction, doc, idPara, funcionario, cargaSemanal, dataInicio, padrao }) {
  return runTransaction(db, async t => {
    const baseRef = doc(db, 'cargasFuncionarios', idPara(funcionario, ''));
    const novaRef = doc(db, 'cargasFuncionarios', idPara(funcionario, dataInicio));
    const base = await t.get(baseRef);
    const nova = await t.get(novaRef);
    const dados = { funcionario, cargaSemanal, dataInicio };
    if (nova.exists() && !mesmaCarga(dados, { ...nova.data(), dataInicio: nova.data().dataInicio || dataInicio })) {
      throw new Error('Já existe outra carga nesta data. Use a alteração individual para conferi-la.');
    }
    if (!base.exists()) t.set(baseRef, { funcionario, cargaSemanal: Number(padrao) });
    t.set(novaRef, dados);
  });
}

export function iniciarCargasEmLote(api) {
  const { db, collection, getDocs, doc, runTransaction, idPara, lerLocais, salvarLocais, nomes, cargas, nomeExibido, padrao, atualizar } = api;
  const host = document.getElementById('tiPageCargas');
  if (!host) return;
  const box = document.createElement('section');
  box.style.cssText = 'padding:18px;background:white;border:1px solid #dbe2ea;border-radius:12px;margin:16px 0';
  box.innerHTML = `<h2>Recuperar cargas salvas neste navegador</h2>
    <p>Envie as cargas locais ao Firebase para que apareçam na chefia. Abra no mesmo navegador e endereço em que elas foram salvas.</p>
    <button type="button" data-acao="locais">Conferir cargas do navegador</button>
    <button type="button" data-acao="backup">Baixar cópia das cargas locais</button>
    <div data-lista-local style="overflow:auto;margin:12px 0"></div>
    <button type="button" data-acao="sincronizar" hidden>Enviar cargas selecionadas ao Firebase</button>
    <hr><h2>Alterar jornada de vários funcionários</h2>
    <p>Escolha a carga cadastrada, marque os funcionários e informe a nova carga e a data. O histórico anterior será mantido.</p>
    <div style="display:flex;flex-wrap:wrap;gap:12px">
      <label>Carga cadastrada antes da mudança<select data-origem><option value="">Todas</option></select></label>
      <label>Nova carga semanal<select data-nova>${[20,21,22,30,36,40,42,44].map(h => `<option value="${h}" ${h === 21 ? 'selected' : ''}>${h}h semanais</option>`).join('')}</select></label>
      <label>Data da mudança<input type="date" data-data required></label>
      <label>Buscar funcionário<input data-busca placeholder="Nome do funcionário"></label>
    </div>
    <p><button type="button" data-acao="todos">Selecionar todos exibidos</button> <button type="button" data-acao="nenhum">Desmarcar todos</button> <span data-contagem></span></p>
    <div data-lista-lote style="max-height:380px;overflow:auto"></div>
    <button type="button" data-acao="lote">Salvar mudança dos selecionados</button>
    <p role="status" data-status style="white-space:pre-wrap"></p>`;
  host.prepend(box);
  const q = s => box.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const status = texto => { q('[data-status]').textContent = texto; };
  const selecionar = new Set();
  let exibidos = [], locaisConferidos = [], ocupado = false;
  q('[data-data]').value = hojeSP();
  const contagem = () => { q('[data-contagem]').textContent = selecionar.size + ' funcionário(s) selecionado(s)'; };
  function renderLote() {
    const data = q('[data-data]').value;
    const nomesUnicos = [...new Map(nomes().map(n => [idPara(n,''), n])).values()];
    const registros = nomesUnicos.map(funcionario => ({ funcionario, carga: Number(cargaAntes(cargas(funcionario), data, padrao())) }));
    const valor = q('[data-origem]').value;
    const opcoes = [...new Set([20,21,22,30,36,40,42,44,...registros.map(r => r.carga)])].sort((a,b) => a-b);
    q('[data-origem]').innerHTML = '<option value="">Todas</option>' + opcoes.map(h => `<option value="${h}">${h}h cadastradas</option>`).join('');
    q('[data-origem]').value = valor;
    const busca = q('[data-busca]').value.toLocaleLowerCase('pt-BR');
    exibidos = registros.filter(r => (!valor || r.carga === Number(valor)) && nomeExibido(r.funcionario).toLocaleLowerCase('pt-BR').includes(busca));
    q('[data-lista-lote]').innerHTML = exibidos.map((r,i) => `<label style="display:block;padding:10px;border-bottom:1px solid #eee"><input type="checkbox" data-func="${i}" ${selecionar.has(r.funcionario) ? 'checked' : ''}> ${esc(nomeExibido(r.funcionario))} · ${r.carga}h cadastradas · ${cargaNaData(r.carga)}h atuais</label>`).join('') || '<p>Nenhum funcionário encontrado.</p>';
    contagem();
  }
  async function conferirLocais() {
    const locais = lerLocais();
    const snapshot = await getDocs(collection(db, 'cargasFuncionarios'));
    const remotos = new Map(snapshot.docs.map(d => [d.id, d.data()]));
    locaisConferidos = locais.map(item => {
      const dados = dadosCarga(item), id = idPara(dados.funcionario, dados.dataInicio), remoto = remotos.get(id);
      const conflito = !!remoto && !mesmaCarga(dados, { ...remoto, dataInicio: remoto.dataInicio || dados.dataInicio });
      return { item, dados, id, conflito };
    });
    q('[data-lista-local]').innerHTML = locaisConferidos.map((r,i) => `<label style="display:block;padding:10px;border-bottom:1px solid #eee"><input type="checkbox" data-local="${i}" ${r.conflito ? '' : 'checked'}> ${esc(nomeExibido(r.dados.funcionario))} · ${r.dados.cargaSemanal}h · ${r.dados.dataInicio || 'desde o início'} ${r.conflito ? '<strong>— diferente do Firebase: marque somente se quiser substituir</strong>' : ''}</label>`).join('') || '<p>Não há cargas pendentes neste navegador.</p>';
    q('[data-acao="sincronizar"]').hidden = !locaisConferidos.length;
    status(locaisConferidos.length + ' carga(s) local(is) encontrada(s).');
  }
  function guardarBackup() {
    const conteudo = JSON.stringify(lerLocais());
    localStorage.setItem('backupCargasFuncionariosAntesSincronizacao_' + Date.now(), conteudo);
    return conteudo;
  }
  box.addEventListener('change', e => {
    if (e.target.matches('[data-func]')) { const n = exibidos[Number(e.target.dataset.func)].funcionario; e.target.checked ? selecionar.add(n) : selecionar.delete(n); contagem(); }
    if (e.target.matches('[data-origem],[data-data]')) { selecionar.clear(); renderLote(); }
  });
  q('[data-busca]').addEventListener('input', () => { selecionar.clear(); renderLote(); });
  box.addEventListener('click', async e => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (!acao || ocupado) return;
    if (acao === 'todos') { exibidos.forEach(r => selecionar.add(r.funcionario)); renderLote(); return; }
    if (acao === 'nenhum') { selecionar.clear(); renderLote(); return; }
    if (acao === 'backup') {
      const url = URL.createObjectURL(new Blob([JSON.stringify(lerLocais(),null,2)],{type:'application/json'}));
      const a = document.createElement('a'); a.href = url; a.download = 'backup-cargas-navegador-' + hojeSP() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000); return;
    }
    ocupado = true;
    const controles = [...box.querySelectorAll('button,input,select')]; controles.forEach(c => { c.disabled = true; });
    try {
      if (acao === 'locais') { await conferirLocais(); return; }
      if (acao === 'sincronizar') {
        const selecionadas = [...box.querySelectorAll('[data-local]:checked')].map(el => locaisConferidos[Number(el.dataset.local)]);
        if (!selecionadas.length) throw new Error('Selecione pelo menos uma carga local.');
        if (selecionadas.some(r => r.conflito) && !confirm('Algumas cargas selecionadas são diferentes das salvas no Firebase. Substituir essas cargas pelas do navegador? Uma cópia local será mantida.')) return;
        guardarBackup();
        let sucesso = 0; const erros = [];
        for (const r of selecionadas) {
          try {
            await sincronizarCarga({db, runTransaction, doc, id:r.id, dados:r.dados, substituir:r.conflito});
            salvarLocais(lerLocais().filter(item => JSON.stringify(item) !== JSON.stringify(r.item)));
            sucesso++;
          } catch (err) { erros.push(nomeExibido(r.dados.funcionario) + ': ' + err.message); }
        }
        await atualizar(); await conferirLocais(); renderLote();
        status(sucesso + ' carga(s) confirmada(s) no Firebase. ' + erros.length + ' pendente(s).\n' + erros.join('\n'));
      }
      if (acao === 'lote') {
        const dataInicio = q('[data-data]').value, cargaSemanal = Number(q('[data-nova]').value);
        if (!dataInicio || !selecionar.size) throw new Error('Informe a data e selecione os funcionários.');
        if (lerLocais().length) throw new Error('Primeiro confira e envie as cargas salvas no navegador para preservar o histórico no Firebase.');
        if (!confirm('Alterar ' + selecionar.size + ' funcionário(s) para ' + cargaSemanal + 'h a partir de ' + dataInicio + '? O histórico anterior será mantido.')) return;
        const resumo = [];
        for (const funcionario of [...selecionar]) {
          try { await gravarMudanca({db,runTransaction,doc,idPara,funcionario,cargaSemanal,dataInicio,padrao:padrao()}); selecionar.delete(funcionario); }
          catch (err) { resumo.push(nomeExibido(funcionario) + ': ' + err.message); }
        }
        await atualizar(); renderLote();
        status(resumo.length ? 'Algumas alterações não foram salvas. Os funcionários pendentes continuam selecionados.\n' + resumo.join('\n') : 'Mudanças salvas no Firebase. A chefia usará a nova carga a partir da data informada. Atualize a tela da chefia para consultar.');
      }
    } catch (err) { status('Não foi possível concluir: ' + err.message + '\nAs cargas locais pendentes foram preservadas.'); }
    finally { ocupado = false; controles.forEach(c => { c.disabled = false; }); }
  });
  renderLote();
  const quantidade = lerLocais().length;
  if (quantidade) status('Há ' + quantidade + ' carga(s) salva(s) somente neste navegador. Clique em Conferir cargas do navegador.');
}
