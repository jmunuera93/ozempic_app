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
// Los habituales pueden no ser comida
const HOGAR = [['Higiene', /champ[uú]|\bgel\b|jab[oó]n de manos|dient|dental|desodorante|compresa|tamp[oó]n|cuchilla|crema (de )?(manos|corporal|facial|solar)|algod[oó]n|toallita|pañal/i],
  ['Limpieza y hogar', /detergente|suavizante|lej[ií]a|limpia|friegasuelo|fregasuelo|lavavajilla|estropajo|bayeta|amoniaco|ambientador|papel|servilleta|bolsas?\b|pilas?\b|bombilla|quitagrasa|desengrasante/i]];
const GRUPOS = ['Fruta y verdura', 'Proteínas', 'Lácteos', 'Cereales y despensa', 'Limpieza y hogar', 'Higiene', 'Otros'];
const grupoFijo = p => p.categoria || HOGAR.find(c => c[1].test(p.nombre))?.[0] || categoria(p.nombre);
// Añade los habituales; si una receta ya pide ese producto, se juntan en la misma línea
function conFijos(rows, fijos) {
  const out = rows.map(x => ({...x}));
  for (const p of (fijos || []).filter(p => p.activo)) {
    const nombre = p.nombre.trim().toLowerCase(), x = out.find(x => x.nombre === nombre);
    if (x) x.fijo = p.cantidad || 'habitual';
    else out.push({nombre, mostrar: p.nombre.trim(), unidad: '', total: 0, sin: 0, fijo: p.cantidad || '', grupo: grupoFijo(p)});
  }
  return out.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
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
      const x = t[k] ||= {nombre: i.nombre.toLowerCase(), mostrar: i.nombre.trim(), unidad, total: 0, sin: 0, cat: null};
      x.cat ||= i.categoria || null;
      const c = cantidad(i, p.persona, sport.some(s => s.user_id === p.id && s.fecha === it.fecha)).v;
      c == null ? x.sin++ : x.total += +c;
    }
  }
  return Object.values(t).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

const compra = (sem = 0, op) => { const F = fechas(sem); return ver('compra:' + F[0], async () => {
  const [m, fijos, people, sport, checks] = await Promise.all([menu(F[0]), db.from('productos_fijos').select('*').order('nombre').order('id').then(opcional), db.from('profiles').select('*').order('persona').then(ok), db.from('sport_days').select('user_id, fecha').in('fecha', F).then(ok),
    db.from('shopping_checks').select('*').eq('semana', F[0]).order('ingrediente').then(ok), cargarRecetas()]);
  return {items: m?.menu_items || [], fijos, people, sport, checks};
}, d => pintarCompra(d, sem, F), op); };
// Días para los que se compra; null = toda la semana. Al cambiar de semana se vuelve a toda
let paraDias = null;
// Lo que falta de un producto ya comprado: «cantidad» es lo que cubría la compra desde el lunes hasta el último día elegido
const falta = (x, c) => !c?.comprado || c.cantidad == null ? 0 : Math.max(0, Math.round(Math.min(x.total, x.hasta - c.cantidad) * 100) / 100);
function filasCompra(d, dias) {
  const clave = x => x.nombre + '|' + x.unidad, suma = items => sumar(items, recetas, d.people, d.sport), ultimo = dias.at(-1);
  const hasta = new Map(suma(d.items.filter(i => i.fecha <= ultimo)).map(x => [clave(x), x.total]));
  return conFijos(suma(d.items.filter(i => dias.includes(i.fecha))), d.fijos).map(x => ({...x, hasta: hasta.get(clave(x)) || 0, grupo: x.grupo || categoria(x.nombre, x.cat)}));
}
function pintarCompra(d, sem, F) {
  if (paraDias?.sem !== F[0]) paraDias = null;
  const dias = paraDias ? F.filter(f => paraDias.dias.has(f)) : F, hoy = iso(new Date()), resto = F.filter(f => f >= hoy);
  const marca = x => d.checks.find(c => c.ingrediente === x.nombre && c.unidad === x.unidad);
  const rows = filasCompra(d, dias).map(x => { const c = marca(x), f = falta(x, c); return {...x, falta: f, comprado: !!c?.comprado && !f, en_casa: !!c?.en_casa}; });
  const pendientes = rows.filter(x => x.falta && !x.en_casa).length;
  const cantidadDe = x => [x.total && `${Math.round(x.total * 100) / 100} ${x.unidad}`, x.sin && `${x.sin} ${x.sin === 1 ? 'ración' : 'raciones'} sin cantidad`, x.fijo].filter(Boolean).join(' + ');
  const linea = x => { const n = rows.indexOf(x);
    return `<div class="ing" data-r="${n}" style="align-items:center"><label style="display:flex;gap:10px;align-items:center;flex:1"><input type="checkbox" data-c="${n}"><span>${esc(cap(x.mostrar))}<br><small>${x.falta ? `<span class="falta">Faltan ${x.falta} ${esc(x.unidad)}</span> · el resto ya está comprado` : esc(cantidadDe(x))}</small></span></label><button data-e="${n}" style="min-height:36px;font-size:13px">En casa</button></div>`; };
  const grupos = [...GRUPOS, ...new Set(rows.map(x => x.grupo).filter(g => !GRUPOS.includes(g)))];
  main(`<h1>Compra</h1><div class="row"><a class="btn ${sem ? 'sec' : ''}" href="#compra">Esta semana</a><a class="btn ${sem ? '' : 'sec'}" href="#compra=1">La siguiente</a></div><a class="btn sec" href="#habituales">Productos habituales</a>${d.items.length ? `<div class="card"><b>Comprar para</b><div class="chips"><button class="tog" data-t="todo" aria-pressed="${!paraDias}">Toda la semana</button>${resto.length && resto.length < 7 ? `<button class="tog" data-t="resto" aria-pressed="${!!paraDias && dias.join() === resto.join()}">Desde hoy</button>` : ''}</div>${rejilla(F, f => !!paraDias && dias.includes(f), f => d.items.some(i => i.fecha === f && i.meal_id), () => false)}</div>` : ''}${pendientes ? `<p class="cambio">El menú ha cambiado o has elegido más días: ${pendientes === 1 ? 'falta cantidad de 1 producto ya comprado' : `falta cantidad de ${pendientes} productos ya comprados`}.</p>` : ''}${d.items.length ? '' : '<p class="muted">Genera y acepta el menú de esta semana para ver sus ingredientes.</p>'}${grupos.map(g => { const r = rows.filter(x => x.grupo === g);
    return r.length ? `<div class="card"><b>${esc(g)}</b>${r.map(linea).join('')}</div>` : ''; }).join('')}`);
  const elegir = dias => { paraDias = dias.length && dias.length < 7 ? {sem: F[0], dias: new Set(dias)} : null; pintarCompra(d, sem, F); };
  todos('[data-t]').forEach(b => b.onclick = () => elegir(b.dataset.t === 'todo' ? [] : resto));
  todos('[data-f]').forEach(b => b.onclick = () => { const f = b.dataset.f; elegir(!paraDias ? [f] : dias.includes(f) ? dias.filter(x => x !== f) : [...dias, f]); });
  const estado = n => { const x = rows[n];
    $(`[data-r="${n}"]`).style.opacity = x.comprado || x.en_casa ? .45 : 1;
    $(`[data-c="${n}"]`).checked = x.comprado; $(`[data-e="${n}"]`).className = x.en_casa ? '' : 'sec'; };
  rows.forEach((_, n) => estado(n));
  // Se marca al momento y se guarda por detrás, solo la casilla tocada para no pisar lo que marque la otra persona
  const marcar = async (n, campo) => {
    const x = rows[n], v = x[campo] = !x[campo], c = marca(x), antes = {...c};
    const cambio = campo === 'comprado' ? {comprado: v, cantidad: v && x.total ? x.hasta : null} : {[campo]: v};
    estado(n);
    c ? Object.assign(c, cambio) : d.checks.push({semana: F[0], ingrediente: x.nombre, unidad: x.unidad, comprado: false, en_casa: false, ...cambio});
    guardarVista('compra:' + F[0], d);
    const espera = x.cola || Promise.resolve();
    const mia = x.cola = escribir(async () => { await espera.catch(() => {}); await guardarMarca(F[0], x, cambio); });
    try { await mia; } catch (e) {
      x[campo] = !v; Object.assign(marca(x), {[campo]: false, ...(campo === 'comprado' && {cantidad: null})}, antes); guardarVista('compra:' + F[0], d);
      if ($(`[data-r="${n}"]`) && vista === 'compra:' + F[0]) estado(n);
      fail(e);
    }
    refrescar();
  };
  todos('[data-c]').forEach(c => c.onchange = () => marcar(c.dataset.c, 'comprado'));
  todos('[data-e]').forEach(b => b.onclick = () => marcar(b.dataset.e, 'en_casa'));
}
// La cantidad comprada es de la versión 13: si aún no se ha ejecutado su SQL, se guarda la marca sin ella
async function guardarMarca(semana, x, cambio) {
  const {cantidad, ...basico} = cambio;
  const probar = async enviar => { const r = await enviar(cambio); return sinColumna(r.error) ? enviar(basico) : r; };
  const cambiar = async () => ok(await probar(c => db.from('shopping_checks').update(c).eq('semana', semana).eq('ingrediente', x.nombre).eq('unidad', x.unidad).select('semana'))).length;
  if (await cambiar()) return;
  const {error} = await probar(c => db.from('shopping_checks').insert({semana, ingrediente: x.nombre, unidad: x.unidad, comprado: false, en_casa: false, ...c}));
  if (error?.code === '23505') return cambiar(); // la otra persona la acaba de crear
  if (error) throw error;
}

// ---------- Productos habituales: salen cada semana aunque no estén en ninguna receta ----------
const habituales = op => ver('habituales', async () => ok(await db.from('productos_fijos').select('*').order('nombre').order('id')), pintarHabituales, op);
function pintarHabituales(rows) {
  const campos = (p, n) => `<input id="hn${n}" placeholder="Producto (p. ej. kéfir)" maxlength="80" value="${esc(p.nombre)}"><div class="row"><label>Cantidad<input id="hc${n}" placeholder="Opcional" maxlength="40" value="${esc(p.cantidad)}"></label><label>Sección<select id="hs${n}"><option value="">Automática</option>${GRUPOS.map(g => `<option ${g === p.categoria ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>`;
  main(`<a class="btn sec" href="#compra">‹ Volver a la compra</a><h1>Habituales</h1><small>Aparecen en la lista de la compra todas las semanas, para los dos.</small><div class="card"><b>Añadir producto</b>${campos({}, 'x')}<button id="ha">Añadir</button></div>
  ${rows.map((p, n) => `<details class="card"><summary>${esc(cap(p.nombre))} <small>${[p.cantidad && esc(p.cantidad), esc(grupoFijo(p)), !p.activo && 'en pausa'].filter(Boolean).join(' · ')}</small></summary><div style="display:grid;gap:10px;margin-top:10px">${campos(p, n)}<button data-g="${n}">Guardar</button><div class="row"><button class="sec" data-p="${n}">${p.activo ? 'Pausar' : 'Reactivar'}</button><button class="mal" data-x="${n}">Borrar</button></div></div></details>`).join('')}`);
  const datos = n => ({nombre: $('#hn' + n).value.trim(), cantidad: $('#hc' + n).value.trim() || null, categoria: $('#hs' + n).value || null});
  const hacer = (b, q, texto) => ocupado(b, async () => {
    if (!(await escribir(async () => ok(await q()))).length) throw Error('el producto ya no existe.');
    aviso(texto); habituales({fresco: true});
  });
  const valido = (x, yo) => !x.nombre ? aviso('Escribe el nombre del producto.', true) : rows.some(p => p !== yo && norm(p.nombre) === norm(x.nombre)) ? aviso('Ese producto ya está en la lista.', true) : true;
  const tabla = () => db.from('productos_fijos');
  $('#ha').onclick = e => { const x = datos('x'); if (valido(x)) hacer(e.target, () => tabla().insert(x).select('id'), 'Producto añadido'); };
  todos('[data-g]').forEach(b => b.onclick = () => { const p = rows[b.dataset.g], x = datos(b.dataset.g); if (valido(x, p)) hacer(b, () => tabla().update(x).eq('id', p.id).select('id'), 'Guardado'); });
  todos('[data-p]').forEach(b => b.onclick = () => { const p = rows[b.dataset.p]; hacer(b, () => tabla().update({activo: !p.activo}).eq('id', p.id).select('id'), p.activo ? 'En pausa: no saldrá en la lista' : 'Vuelve a salir en la lista'); });
  todos('[data-x]').forEach(b => b.onclick = () => { const p = rows[b.dataset.x]; if (confirm(`¿Borrar «${p.nombre}» de los habituales?`)) hacer(b, () => tabla().delete().eq('id', p.id).select('id'), 'Producto borrado'); });
}
if (typeof module !== 'undefined') module.exports = {sumar, categoria, conFijos, grupoFijo};
