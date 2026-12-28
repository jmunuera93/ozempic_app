const CATEGORIAS = [['Proteínas', /pollo|pavo|ternera|salm|dorada|bacalao|merluza|at[uú]n|ventresca|hamburguesa|huevo|jam[oó]n/i], ['Lácteos', /yogur|queso|mozzarella|leche/i],
  ['Cereales y despensa', /avena|arroz|quinoa|pasta|pan|tortita|fajita|aove|almendra|prote[ií]na|oliva/i], ['Fruta y verdura', /./]];
const categoria = n => CATEGORIAS.find(c => c[1].test(n))[0];
// Suma las raciones de las dos personas; cambios individuales y días de deporte incluidos
function sumar(items, meals, people, sport) {
  const t = {};
  for (const it of items) for (const p of people) {
    const o = it.menu_overrides.find(x => x.user_id === p.id);
    if (o ? o.fuera_de_casa : it.fuera_de_casa) continue;
    const m = meals.find(x => x.id === (o ? o.meal_id : it.meal_id));
    for (const i of m?.meal_ingredients || []) {
      const unidad = i.unidad || '', k = i.nombre.toLowerCase() + '|' + unidad;
      const x = t[k] ||= {nombre: i.nombre.toLowerCase(), unidad, total: 0, sin: 0};
      const c = cantidad(i, p.persona, sport.some(s => s.user_id === p.id && s.fecha === it.fecha)).v;
      c == null ? x.sin++ : x.total += +c;
    }
  }
  return Object.values(t).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

async function compra(sem = 0) {
  const F = fechas(sem), m = await menu(F[0]), list = await meals();
  const people = ok(await db.from('profiles').select('*'));
  const sport = ok(await db.from('sport_days').select('*').in('fecha', F));
  const checks = ok(await db.from('shopping_checks').select('*').eq('semana', F[0]));
  const rows = sumar(m?.menu_items || [], list, people, sport).map(x => ({...x, ...(checks.find(c => c.ingrediente === x.nombre && c.unidad === x.unidad) || {comprado: false, en_casa: false})}));
  const linea = x => { const n = rows.indexOf(x);
    return `<div class="ing" style="align-items:center;opacity:${x.comprado || x.en_casa ? .45 : 1}"><label style="display:flex;gap:10px;align-items:center;flex:1"><input type="checkbox" data-c="${n}" ${x.comprado ? 'checked' : ''}><span>${esc(x.nombre)}<br><small>${x.total ? `${Math.round(x.total * 100) / 100} ${esc(x.unidad)}` : ''}${x.sin ? `${x.total ? ' + ' : ''}${x.sin} ${x.sin === 1 ? 'ración' : 'raciones'} sin cantidad` : ''}</small></span></label><button class="${x.en_casa ? '' : 'sec'}" data-e="${n}" style="min-height:36px;font-size:13px">En casa</button></div>`; };
  main(`<h1>Compra</h1><div class="row"><button class="${sem ? 'sec' : ''}" id="s0">Esta semana</button><button class="${sem ? '' : 'sec'}" id="s1">La siguiente</button></div>${CATEGORIAS.map(([c]) => { const r = rows.filter(x => categoria(x.nombre) === c);
    return r.length ? `<div class="card"><b>${c}</b>${r.map(linea).join('')}</div>` : ''; }).join('') || '<p class="muted">Genera y acepta el menú de esta semana para ver la lista.</p>'}`);
  $('#s0').onclick = () => compra(0).catch(fail); $('#s1').onclick = () => compra(1).catch(fail);
  const marcar = async (n, campo) => {
    const x = rows[n];
    const {error} = await db.from('shopping_checks').upsert({semana: F[0], ingrediente: x.nombre, unidad: x.unidad, comprado: x.comprado, en_casa: x.en_casa, [campo]: !x[campo]});
    if (error) fail(error);
    compra(sem).catch(fail);
  };
  document.querySelectorAll('[data-c]').forEach(c => c.onchange = () => marcar(c.dataset.c, 'comprado'));
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => marcar(b.dataset.e, 'en_casa'));
}

async function copiaCompleta() {
  const out = {fecha: new Date().toISOString()};
  for (const t of ['profiles','meals','meal_ingredients','weekly_menus','menu_items','menu_overrides','sport_days','meal_feedback','daily_logs','cycle_log','weight_log','shopping_checks']) {
    out[t] = [];
    for (let n = 0; ; n += 1000) { const r = ok(await db.from(t).select('*').range(n, n + 999)); out[t].push(...r); if (r.length < 1000) break; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], {type: 'application/json'}));
  a.download = `copia-completa-${iso(new Date())}.json`; a.click();
}
if (typeof module !== 'undefined') module.exports = {sumar, categoria};
