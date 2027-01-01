// Copia completa: descargar y restaurar
const TABLAS = {profiles: 'id', meals: 'id', meal_ingredients: 'id', weekly_menus: 'id', menu_items: 'id', menu_overrides: 'user_id,menu_item_id', sport_days: 'user_id,fecha',
  meal_feedback: 'user_id,fecha,tipo', daily_logs: 'user_id,fecha', cycle_log: 'user_id,inicio', weight_log: 'user_id,fecha', medidas: 'user_id,fecha', shopping_checks: 'semana,ingrediente,unidad', menu_notas: 'user_id,fecha,tipo', productos_fijos: 'id'};
async function leerTabla(t) {
  const out = [];
  for (let n = 0; ; n += 1000) {
    let q = db.from(t).select('*');
    for (const c of TABLAS[t].split(',')) q = q.order(c);
    const r = opcional(await q.range(n, n + 999)) || []; out.push(...r);
    if (r.length < 1000) return out;
  }
}
async function copiaCompleta() {
  const out = {fecha: new Date().toISOString()};
  await Promise.all(Object.keys(TABLAS).map(async t => out[t] = await leerTabla(t)));
  descargar(JSON.stringify(out), `copia-completa-${iso(new Date())}.json`);
}

// Restaurar no borra nada posterior a la copia: recupera lo que falte y devuelve lo que coincida a su valor de entonces.
// Lo personal (diario, peso, medidas, ciclo, deporte y cambios de menú) solo se restaura para quien ha iniciado sesión.
const PERSONALES = ['sport_days','meal_feedback','daily_logs','cycle_log','weight_log','medidas','menu_overrides','menu_notas'];
async function previaRestaurar(file) {
  let c;
  try { c = JSON.parse(await file.text()); } catch { throw Error('el archivo no es un JSON válido.'); }
  if (Array.isArray(c?.recetas)) throw Error('esto es una exportación de recetas. Se importa desde Catálogo.');
  for (const t of ['menu_notas','productos_fijos','medidas']) c[t] ??= []; // copias anteriores a las versiones 10 y 14
  if (!Object.keys(TABLAS).every(t => Array.isArray(c?.[t]))) throw Error('el archivo no es una copia completa de esta app.');
  if (!c.profiles.some(p => p.id === yo())) throw Error('la copia no contiene tu cuenta.');
  const mias = t => c[t].filter(x => x.user_id === yo()).length;
  $('#prev').innerHTML = `<b>Copia del ${esc(new Date(c.fecha).toLocaleString('es-ES', {dateStyle: 'long', timeStyle: 'short'}))}</b><small>De los dos: ${c.meals.length} recetas y ${c.weekly_menus.length} semanas de menú, con su compra.<br>Solo tuyo: ${mias('daily_logs')} días de diario, ${mias('meal_feedback')} valoraciones, ${mias('weight_log')} pesos, ${mias('medidas')} días de medidas y ${mias('cycle_log')} registros de ciclo.<br>Lo que hayas añadido después de la copia se conserva. Lo que ya existía entonces vuelve a como estaba. La otra persona debe restaurar sus datos personales desde su cuenta.</small><button id="rr">Restaurar</button>`;
  $('#rr').onclick = e => {
    if (!confirm('Se sustituirán los datos actuales por los de la copia donde coincidan. ¿Seguir?')) return;
    ocupado(e.target, async () => {
      await escribir(() => restaurar(c));
      vistas().forEach(k => localStorage.removeItem(k));
      await cargarRecetas(true);
      aviso('Copia restaurada'); perfil({fresco: true});
    }, 'Restaurando…');
  };
}
const trozos = (l, n = 200) => Array.from({length: Math.ceil(l.length / n)}, (_, i) => l.slice(i * n, i * n + n));
const sinId = ({id, ...r}) => r;
async function restaurar(c) {
  const id = yo(), subir = async (t, filas, op) => { const out = []; for (const x of trozos(filas)) out.push(...ok(await db.from(t).upsert(x, op).select())); return out; };
  // Recetas: se reconocen por su id o, si se volvieron a importar, por el nombre
  const ahora = ok(await db.from('meals').select('id, nombre, meal_ingredients(*)')), rec = {}, usadas = new Set();
  for (const m of c.meals) if (ahora.some(x => x.id === m.id)) { rec[m.id] = m.id; usadas.add(m.id); }
  for (const m of c.meals) if (!rec[m.id]) { const x = ahora.find(x => norm(x.nombre) === norm(m.nombre) && !usadas.has(x.id)); rec[m.id] = x?.id || m.id; usadas.add(rec[m.id]); }
  await subir('meals', c.meals.map(m => ({...m, id: rec[m.id]})));
  const clave = l => JSON.stringify(l.map(({id, meal_id, created_at, ...r}) => JSON.stringify(Object.entries(r).sort())).sort());
  for (const m of c.meals) {
    const antes = ahora.find(x => x.id === rec[m.id])?.meal_ingredients || [], copia = c.meal_ingredients.filter(i => i.meal_id === m.id);
    if (clave(antes) === clave(copia)) continue;
    if (copia.length) ok(await db.from('meal_ingredients').insert(copia.map(i => ({...sinId(i), meal_id: rec[m.id]}))));
    if (antes.length) ok(await db.from('meal_ingredients').delete().in('id', antes.map(i => i.id)));
  }
  const existe = new Set([...ahora.map(m => m.id), ...Object.values(rec)]);
  const plato = x => x == null ? null : rec[x] || (existe.has(x) ? x : null);
  // Menús: se reconocen por semana, día y comida
  const sem = {}, item = {};
  for (const w of await subir('weekly_menus', c.weekly_menus.map(sinId), {onConflict: 'semana'})) sem[c.weekly_menus.find(x => x.semana === w.semana).id] = w.id;
  const filas = c.menu_items.filter(i => sem[i.menu_id]);
  const puestas = new Map((await subir('menu_items', filas.map(i => ({...sinId(i), menu_id: sem[i.menu_id], meal_id: plato(i.meal_id)})), {onConflict: 'menu_id,fecha,tipo'})).map(i => [`${i.menu_id}|${i.fecha}|${i.tipo}`, i.id]));
  for (const i of filas) item[i.id] = puestas.get(`${sem[i.menu_id]}|${i.fecha}|${i.tipo}`);
  await subir('shopping_checks', c.shopping_checks);
  if (c.productos_fijos.length) {
    const hay = await leerTabla('productos_fijos');
    await subir('productos_fijos', c.productos_fijos.map(p => ({...p, id: (hay.find(x => x.id === p.id) || hay.find(x => norm(x.nombre) === norm(p.nombre)) || p).id})));
  }
  // Datos personales de quien restaura
  for (const t of PERSONALES) {
    let l = c[t].filter(x => x.user_id === id);
    if (t === 'menu_overrides') l = l.filter(x => item[x.menu_item_id]).map(x => ({...x, menu_item_id: item[x.menu_item_id]}));
    if ('meal_id' in (l[0] || {})) l = l.map(x => ({...x, meal_id: plato(x.meal_id)}));
    if (t === 'menu_notas') l = l.map(x => ({...x, plato: rec[x.plato] || x.plato}));
    if (t === 'sport_days') { const ya = new Set((await leerTabla(t)).filter(x => x.user_id === id).map(x => x.fecha)); l = l.filter(x => !ya.has(x.fecha)); for (const x of trozos(l)) ok(await db.from(t).insert(x)); }
    else await subir(t, l);
  }
  const p = c.profiles.find(x => x.id === id);
  ok(await db.from('profiles').update({nombre: p.nombre, objetivo: p.objetivo, registra_ciclo: p.registra_ciclo}).eq('id', id));
}
