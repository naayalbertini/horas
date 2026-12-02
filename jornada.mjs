export const DATA_JORNADA = '2026-12-01';
export function hojeSP(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(agora);
  const valor = tipo => partes.find(p=>p.type===tipo).value;
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}
export function cargaNaData(carga, referencia = hojeSP()) {
  const texto = String(referencia || '');
  const br = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : texto;
  const data = new Date(`${iso}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(data.getTime()) || data.toISOString().slice(0,10)!==iso || iso < DATA_JORNADA) return Number(carga);
  return Number(carga) === 44 ? 42 : Number(carga) === 22 ? 21 : Number(carga);
}
