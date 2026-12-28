const CATEGORIAS = [
  ['Lácteos', /l[aá]cteo|yogur|queso|mozzarella|leche|k[eé]fir|skyr|mantequilla|cuajada|reques[oó]n|\bnata\b/i],
  ['Proteínas', /carne|pescad|marisc|pollo|pavo|ternera|cerdo|conejo|cordero|lomo|pechuga|solomillo|salm[oó]n|dorada|lubina|bacalao|merluza|at[uú]n|ventresca|sardina|caballa|boquer|anchoa|trucha|lenguado|gamba|langostino|calamar|sepia|pulpo|mejill|almeja|hamburguesa|salchicha|chorizo|panceta|huevo|jam[oó]n|tofu|tempeh|seit[aá]n/i],
  ['Cereales y despensa', /cereal|despensa|legumbre|frutos? secos?|avena|arroz|quinoa|pasta|macarron|espagueti|fideo|cusc[uú]s|harina|\bpan\b|panecillo|empanada|tortita|fajita|garbanzo|lenteja|alubia|jud[ií]as? (blanca|pinta)|soja|aove|aceite|oliva|vinagre|\bsal\b|especia|pimienta|or[eé]gano|almendra|nuez|nueces|avellana|anacardo|pistacho|cacahuete|semilla|ch[ií]a|miel\b|caf[eé]|cacao|chocolate|infusi[oó]n|caldo|prote[ií]na/i],
  ['Fruta y verdura', /./]];
// Manda la categoría guardada en la receta; si no la tiene, se deduce por el nombre
function categoria(nombre, guardada) {
  const g = (guardada || '').replace(/_/g, ' ').trim();
  if (g) {
    if (/fruta|verdura|hortaliza/i.test(g)) return 'Fruta y verdura';
    if (/^prote/i.test(g)) return 'Proteínas';
    const c = CATEGORIAS.slice(0, 3).find(c => c[1].test(g));
    return c ? c[0] : g[0].toUpperCase() + g.slice(1).toLowerCase();
  }
  return CATEGORIAS.find(c => c[1].test(nombre))[0];
}
// Suma las raciones de las dos personas; cambios individuales y días de deporte incluidos
function sumar(items, meals, people, sport) {
  const t = {};
  for (const it of items) for (const p of people) {
    const o = it.menu_overrides.find(x => x.user_id === p.id);
    if (o ? o.fuera_de_casa : it.fuera_de_casa) continue;
    const m = meals.find(x => x.id === (o ? o.meal_id : it.meal_id));
    for (const i of m?.meal_ingredients || []) {
      const unidad = i.unidad || '', k = i.nombre.toLowerCase() + '|' + unidad;
      const x = t[k] ||= {nombre: i.nombre.toLowerCase(), unidad, total: 0, sin: 0, cat: null};
      x.cat ||= i.categoria || null;
      const c = cantidad(i, p.persona, sport.some(s => s.user_id === p.id && s.fecha === it.fecha)).v;
      c == null ? x.sin++ : x.total += +c;
    }
  }
  return Object.values(t).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

const compra = (sem = 0, op) => { const F = fechas(sem); return ver('compra:' + F[0], async () => {
  const [m, people, sport, checks] = await Promise.all([menu(F[0]), db.from('profiles').select('*').order('persona').then(ok), db.from('sport_days').select('user_id, fecha').in('fecha', F).then(ok),
    db.from('shopping_checks').select('*').eq('semana', F[0]).order('ingrediente').then(ok), cargarRecetas()]);
  return {items: m?.menu_items || [], people, sport, checks};
}, d => pintarCompra(d, sem, F), op); };
function pintarCompra(d, sem, F) {
  const marca = x => d.checks.find(c => c.ingrediente === x.nombre && c.unidad === x.unidad);
  const rows = sumar(d.items, recetas, d.people, d.sport).map(x => ({...x, comprado: !!marca(x)?.comprado, en_casa: !!marca(x)?.en_casa, grupo: categoria(x.nombre, x.cat)}));
  const linea = x => { const n = rows.indexOf(x);
    return `<div class="ing" data-r="${n}" style="align-items:center"><label style="display:flex;gap:10px;align-items:center;flex:1"><input type="checkbox" data-c="${n}"><span>${esc(x.nombre)}<br><small>${x.total ? `${Math.round(x.total * 100) / 100} ${esc(x.unidad)}` : ''}${x.sin ? `${x.total ? ' + ' : ''}${x.sin} ${x.sin === 1 ? 'ración' : 'raciones'} sin cantidad` : ''}</small></span></label><button data-e="${n}" style="min-height:36px;font-size:13px">En casa</button></div>`; };
  const base = ['Fruta y verdura', 'Proteínas', 'Lácteos', 'Cereales y despensa'];
  const grupos = [...base, ...new Set(rows.map(x => x.grupo).filter(g => !base.includes(g)))];
  main(`<h1>Compra</h1><div class="row"><a class="btn ${sem ? 'sec' : ''}" href="#compra">Esta semana</a><a class="btn ${sem ? '' : 'sec'}" href="#compra=1">La siguiente</a></div>${grupos.map(g => { const r = rows.filter(x => x.grupo === g);
    return r.length ? `<div class="card"><b>${esc(g)}</b>${r.map(linea).join('')}</div>` : ''; }).join('') || '<p class="muted">Genera y acepta el menú de esta semana para ver la lista.</p>'}`);
  const estado = n => { const x = rows[n];
    $(`[data-r="${n}"]`).style.opacity = x.comprado || x.en_casa ? .45 : 1;
    $(`[data-c="${n}"]`).checked = x.comprado; $(`[data-e="${n}"]`).className = x.en_casa ? '' : 'sec'; };
  rows.forEach((_, n) => estado(n));
  // Se marca al momento y se guarda por detrás, solo la casilla tocada para no pisar lo que marque la otra persona
  const marcar = async (n, campo) => {
    const x = rows[n], v = x[campo] = !x[campo];
    estado(n);
    const c = marca(x);
    c ? c[campo] = v : d.checks.push({semana: F[0], ingrediente: x.nombre, unidad: x.unidad, comprado: false, en_casa: false, [campo]: v});
    guardarVista('compra:' + F[0], d);
    const espera = x.cola || Promise.resolve();
    const mia = x.cola = escribir(async () => { await espera.catch(() => {}); await guardarMarca(F[0], x, campo, v); });
    try { await mia; } catch (e) {
      x[campo] = marca(x)[campo] = !v; guardarVista('compra:' + F[0], d);
      if ($(`[data-r="${n}"]`) && vista === 'compra:' + F[0]) estado(n);
      fail(e);
    }
    refrescar();
  };
  todos('[data-c]').forEach(c => c.onchange = () => marcar(c.dataset.c, 'comprado'));
  todos('[data-e]').forEach(b => b.onclick = () => marcar(b.dataset.e, 'en_casa'));
}
async function guardarMarca(semana, x, campo, v) {
  const cambiar = async () => ok(await db.from('shopping_checks').update({[campo]: v}).eq('semana', semana).eq('ingrediente', x.nombre).eq('unidad', x.unidad).select('semana')).length;
  if (await cambiar()) return;
  const {error} = await db.from('shopping_checks').insert({semana, ingrediente: x.nombre, unidad: x.unidad, comprado: false, en_casa: false, [campo]: v});
  if (error?.code === '23505') return cambiar(); // la otra persona la acaba de crear
  if (error) throw error;
}
if (typeof module !== 'undefined') module.exports = {sumar, categoria};
