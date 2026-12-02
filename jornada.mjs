export function hojeSP(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(agora);
  const valor = tipo => partes.find(p=>p.type===tipo).value;
  return valor('year')+'-'+valor('month')+'-'+valor('day');
}
// A carga é definida pelo histórico individual, sem conversão global de jornadas.
export function cargaNaData(carga) { return Number(carga); }
export function cargaDoHistorico(cargas, referencia = hojeSP(), padrao = 40) {
  const br = String(referencia).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const data = br ? br[3]+'-'+br[2]+'-'+br[1] : String(referencia || hojeSP());
  const vigentes = cargas.filter(item => !item.dataInicio || item.dataInicio <= data)
    .slice().sort((a,b) => (a.dataInicio || '').localeCompare(b.dataInicio || ''));
  return Number(vigentes.at(-1)?.cargaSemanal || padrao);
}
