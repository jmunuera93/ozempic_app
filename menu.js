const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const lunes = f => { const d = new Date(f+'T12:00'); d.setDate(d.getDate() - (d.getDay()+6)%7); return iso(d); };
const fechas = (sem = 0) => [...Array(7)].map((_, n) => { const d = new Date(lunes(iso(new Date()))+'T12:00'); d.setDate(d.getDate() + 7*sem + n); return iso(d); });
const bonita = f => new Date(f+'T12:00').toLocaleDateString('es-ES', {weekday:'long', day:'numeric', month:'long'});
const menu = async f => ok(await db.from('weekly_menus').select('*, menu_items(*, menu_overrides(*))').eq('semana', lunes(f)).maybeSingle());
// Avisos de cocinado de una comida: qué hacer de más y qué está ya hecho
const cuando = x => `la ${x.tipo} del ${new Date(x.fecha + 'T12:00').toLocaleDateString('es-ES', {weekday: 'long'})}`;
function avisosCocina(enlaces, fecha, tipo) {
  const es = x => x.fecha === fecha && x.tipo === tipo;
  return enlaces.flatMap(e => es(e.de) ? [`Haz de más: ${e.texto}, para ${cuando(e.a)}`] : es(e.a) ? [`Aprovecha: ${e.texto} de ${cuando(e.de)}`] : []).map(t => `<p class="cocina">${esc(t)}</p>`).join('');
}
const ICONOS = {desayuno:'🥣', media_manana:'🍎', comida:'🍲', merienda:'🥜', cena:'🌙'};

const semana = (sem = 0, op) => { const F = fechas(sem); return ver('semana:' + F[0], async () => {
  const [m, sport] = await Promise.all([menu(F[0]), db.from('sport_days').select('fecha').eq('user_id', yo()).in('fecha', F).then(ok), cargarRecetas()]);
  return {menu: m, sport: sport.map(s => s.fecha).sort()};
}, d => pintarSemana(d, sem, F), op); };
const dosSemanas = () => [...fechas(0), ...fechas(1)];
const generable = f => f >= iso(new Date()) && dosSemanas().includes(f);
const lista = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l.at(-1);
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
// Siete botones, de lunes a domingo. El punto indica que ese día ya tiene menú
const rejilla = (F, on, hay, no) => `<div class="siete">${F.map(f => { const d = new Date(f + 'T12:00');
  return `<button class="tog ${hay(f) ? 'hay' : ''}" data-f="${f}" aria-pressed="${on(f)}" aria-label="${bonita(f)}${hay(f) ? ', ya tiene menú' : ''}" ${no(f) ? 'disabled' : ''}><small>${d.toLocaleDateString('es-ES', {weekday: 'short'}).slice(0, 3)}</small>${d.getDate()}</button>`; }).join('')}</div>`;
let pendiente = null; // propuesta sin guardar: se conserva al cambiar de pestaña, hasta cerrar la app

function pintarSemana(d, sem, F) {
  const items = d.menu?.menu_items || [];
  const libre = (f, t) => items.some(i => i.fecha === f && i.tipo === t && i.fuera_de_casa);
  const chip = (attr, on, txt) => `<label class="chip"><input type="checkbox" ${attr} ${on ? 'checked' : ''}>${txt}</label>`;
  const semanaId = async () => d.menu?.id || idSemana(F[0]);
  const estado = f => { const t = TIPOS.filter(t => items.some(i => i.fecha === f && i.tipo === t && i.meal_id)), faltan = TIPOS.filter(x => !t.includes(x) && !libre(f, x));
    return !t.length ? 'Sin menú' : !faltan.length ? '' : t.length <= 2 ? `Solo ${lista(t.map(label))}` : `Falta ${lista(faltan.map(label))}`; };
  main(`<h1>Semana</h1><div class="row"><a class="btn ${sem ? 'sec' : ''}" href="#semana">Esta semana</a><a class="btn ${sem ? '' : 'sec'}" href="#semana=1">La siguiente</a></div>${pendiente ? '<button class="sec" id="se">Seguir con la propuesta sin guardar</button>' : ''}<button id="g">Generar menú</button><small>Marca deporte y comidas libres. Toca un día para ver su menú.</small>${F.map(f =>
    `<div class="card day"><a href="#dia=${f}">${bonita(f)} › ${estado(f) ? `<span class="estado">${estado(f)}</span>` : ''}</a><div class="chips">${chip(`data-s="${f}"`, d.sport.includes(f), '🏃 Deporte')}${['comida','cena'].map(t => chip(`data-l="${f}|${t}"`, libre(f, t), t === 'comida' ? 'Comida libre' : 'Cena libre')).join('')}</div></div>`).join('')}${items.length ? '<div id="bz"><button class="txt peligro" id="bs">Borrar la semana</button></div>' : ''}`);
  if ($('#bs')) $('#bs').onclick = () => {
    const hoy = iso(new Date()), quedan = items.some(i => i.fecha >= hoy), pasados = items.some(i => i.fecha < hoy);
    $('#bz').innerHTML = `<div class="card"><b>¿Borrar ${sem ? 'la semana siguiente' : 'esta semana'}?</b><small>Se quitan los platos, las comidas libres y los cambios individuales de los dos. Las recetas, el diario y los días de deporte se conservan. No se puede deshacer.</small>${quedan && pasados ? '<button class="mal" data-bs="hoy">Borrar desde hoy</button>' : ''}<button class="mal" data-bs="todo">Borrar toda la semana</button><button class="sec" id="bn">Cancelar</button></div>`;
    $('#bz').scrollIntoView({block: 'center'});
    $('#bn').onclick = () => pintarSemana(d, sem, F);
    todos('[data-bs]').forEach(b => b.onclick = () => ocupado(b, async () => {
      const desde = b.dataset.bs === 'hoy' ? hoy : F[0];
      const n = (await escribir(async () => ok(await db.from('menu_items').delete().eq('menu_id', d.menu.id).gte('fecha', desde).select('id')))).length;
      if (!n) throw Error('no se ha borrado nada. Puede que ya estuviera borrada.');
      aviso('Semana borrada'); semana(sem, {fresco: true});
    }, 'Borrando…'));
  };
  todos('[data-s]').forEach(c => c.onchange = async () => {
    const on = c.checked, q = db.from('sport_days');
    c.disabled = true;
    try { await escribir(async () => ok(on ? await q.insert({fecha: c.dataset.s}) : await q.delete().eq('user_id', yo()).eq('fecha', c.dataset.s))); }
    catch (e) { c.checked = !on; fail(e); }
    c.disabled = false;
    refrescar();
  });
  todos('[data-l]').forEach(c => c.onchange = async () => {
    const on = c.checked, [fecha, tipo] = c.dataset.l.split('|');
    c.disabled = true;
    try {
      // Al quitar «libre» se pone un plato si ese día ya tiene menú; si no lo tiene, la comida queda sin generar
      const hayDia = items.some(i => i.fecha === fecha && i.meal_id), q = db.from('menu_items');
      const nuevo = !on && hayDia ? generar(activas(), [fecha], {tipos: [tipo], puestos: items.filter(i => i.meal_id && !(i.fecha === fecha && i.tipo === tipo))})[0].meal_id : null;
      await escribir(async () => { const w = await semanaId();
        ok(on || hayDia ? await q.upsert({menu_id: w, fecha, tipo, meal_id: nuevo, fuera_de_casa: on}, {onConflict: 'menu_id,fecha,tipo'}) : await q.delete().eq('menu_id', w).eq('fecha', fecha).eq('tipo', tipo)); });
      const h = pendiente?.huecos.find(i => i.fecha === fecha && i.tipo === tipo);
      if (h) Object.assign(h, {libre: on, meal_id: on ? null : nuevo, fijado: false});
    } catch (e) { c.checked = !on; fail(e); }
    c.disabled = false;
    refrescar();
  });
  if (pendiente) $('#se').onclick = () => propuesta(pendiente);
  $('#g').onclick = e => elegirDias({sem}, e.target);
}
const traerMenus = async () => ok(await db.from('weekly_menus').select('id, semana, menu_items(fecha, tipo, meal_id, fuera_de_casa)').in('semana', [-1, 0, 1].map(n => fechas(n)[0])));
const idSemana = async l => ok(await db.from('weekly_menus').upsert({semana: l}, {onConflict: 'semana'}).select().single()).id;

// ---------- Generar: primero qué días y qué comidas ----------
// Carga también la semana anterior, para no repetir sus platos
async function elegirDias({sem = 0, dias}, boton) {
  if (!activas().length) return aviso('El catálogo está vacío.', true);
  const antes = location.hash, v = vista;
  let guardado;
  await ocupado(boton, async () => {
    guardado = await traerMenus();
  }, 'Un momento…');
  if (guardado && location.hash === antes && vista === v) pintarElegir(guardado, sem, dias);
}
function pintarElegir(guardado, sem, dias) {
  const ya = guardado.flatMap(w => w.menu_items), hoy = iso(new Date()), [A, B] = [fechas(0), fechas(1)], posibles = [...A, ...B].filter(f => f >= hoy);
  const hay = f => ya.some(i => i.fecha === f && i.meal_id), sin = posibles.filter(f => !hay(f)), estaSemana = A.filter(f => f >= hoy);
  const proximos = n => sin.length >= n ? sin.slice(0, n) : posibles.slice(0, n);
  const deInicio = sem ? B : estaSemana.filter(f => !hay(f));
  const elegidos = new Set(dias || (deInicio.length ? deInicio : estaSemana)), tipos = new Set(TIPOS);
  let mantener = false;
  const atajos = [['2 días', proximos(2)], ['3 días', proximos(3)], ['Esta semana', estaSemana], ['La siguiente', B]];
  const pintar = () => {
    const y = scrollY, D = posibles.filter(f => elegidos.has(f)), T = TIPOS.filter(t => tipos.has(t)), puestos = ya.filter(i => i.meal_id && elegidos.has(i.fecha) && tipos.has(i.tipo));
    main(`<h1>Generar menú</h1><div class="card"><b>¿Qué días?</b><div class="chips">${atajos.map(([t, l], n) => `<button class="tog" data-k="${n}" aria-pressed="${l.join() === D.join()}">${t}</button>`).join('')}</div><small>Esta semana</small>${rejilla(A, f => elegidos.has(f), hay, f => f < hoy)}<small>La siguiente</small>${rejilla(B, f => elegidos.has(f), hay, () => false)}${posibles.some(hay) ? '<small>El punto indica que ese día ya tiene menú.</small>' : ''}</div>
    <div class="card"><b>¿Qué comidas?</b><div class="chips">${TIPOS.map(t => `<button class="tog" data-c="${t}" aria-pressed="${tipos.has(t)}">${ICONOS[t]} ${cap(label(t))}</button>`).join('')}</div></div>
    ${puestos.length ? `<div class="card"><label class="chip"><input type="checkbox" id="ma" ${mantener ? 'checked' : ''}> Mantener los platos que ya hay</label><small>${mantener ? 'Solo se rellenan los huecos.' : `En lo que has elegido ya hay ${cuantos(puestos.length, 'plato', 'platos')}. Se cambiarán cuando aceptes la propuesta.`}</small></div>` : ''}
    <button id="ge" ${D.length && T.length ? '' : 'disabled'}>${!D.length ? 'Elige algún día' : !T.length ? 'Elige alguna comida' : `Generar ${cuantos(D.length, 'día', 'días')}`}</button><button class="sec" id="no">Cancelar</button>`);
    scrollTo(0, y);
    const cambia = (s, x) => { s.has(x) ? s.delete(x) : s.add(x); pintar(); };
    todos('[data-k]').forEach(b => b.onclick = () => { elegidos.clear(); atajos[b.dataset.k][1].forEach(f => elegidos.add(f)); pintar(); });
    todos('[data-f]').forEach(b => b.onclick = () => cambia(elegidos, b.dataset.f));
    todos('[data-c]').forEach(b => b.onclick = () => cambia(tipos, b.dataset.c));
    if ($('#ma')) $('#ma').onchange = e => { mantener = e.target.checked; pintar(); };
    $('#no').onclick = () => route();
    $('#ge').onclick = () => {
      const huecos = D.flatMap(fecha => T.map(tipo => { const i = ya.find(i => i.fecha === fecha && i.tipo === tipo);
        return {fecha, tipo, meal_id: mantener && i?.meal_id || null, antes: i?.meal_id, libre: !!i?.fuera_de_casa, fijado: !!(mantener && i?.meal_id)}; }));
      if (huecos.every(i => i.libre || i.fijado)) return aviso('No queda ningún hueco: esas comidas ya tienen plato o son libres.', true);
      const p = {D, T, huecos, resto: ya.filter(i => i.meal_id && !huecos.some(h => h.fecha === i.fecha && h.tipo === i.tipo))};
      rellenar(p); propuesta(p);
    };
  };
  fija('elegir', ''); pintar();
}

// ---------- Generar: después, la propuesta, que se va afinando ----------
// Sortea todo lo que no esté fijado ni libre
function rellenar(p) {
  const puestos = [...p.resto, ...p.huecos.filter(i => i.fijado || i.libre)], de = (f, t) => p.huecos.find(i => i.fecha === f && i.tipo === t);
  for (const n of generar(activas(), p.D, {tipos: p.T, puestos, evitar: (f, t) => de(f, t).meal_id || de(f, t).antes})) de(n.fecha, n.tipo).meal_id = n.meal_id;
}
const SVG = {candado: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  abierto: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.700-1.500"/></svg>',
  otro: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.500-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 4L20 15M20 20v-5h-5"/></svg>'};
const llana = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function propuesta(p) {
  pendiente = p;
  const H = p.huecos, list = activas(), nombre = i => i.libre ? 'Libre' : receta(i.meal_id)?.nombre || 'Sin receta';
  const corto = f => new Date(f + 'T12:00').toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric'});
  let abierto = null, ops = [], pag = 0; // comida que se está cambiando y sus alternativas
  // Con quién se puede intercambiar: los dos platos tienen que valer en el otro sitio
  const canjes = i => i.libre || !receta(i.meal_id) ? [] : H.filter(j => j !== i && !j.libre && j.meal_id !== i.meal_id && receta(j.meal_id) && vale(receta(i.meal_id), j.tipo) && vale(receta(j.meal_id), i.tipo));
  const boton = m => `<button class="op" data-r="${m.id}">${esc(m.nombre)}</button>`;
  const panel = i => { const c = canjes(i);
    return `<div class="cambiar"><small>Cámbialo por:</small>${ops.slice(pag, pag + 3).map(boton).join('') || '<small>No hay más recetas para esta comida.</small>'}${ops.length > 3 ? '<button class="txt" data-mas>Ver otras 3</button>' : ''}<input id="bu" placeholder="Buscar por plato o ingrediente" autocomplete="off"><div class="resultados"></div>${c.length ? `<select id="cj"><option value="">Intercambiar con otro día…</option>${c.map(j => `<option value="${H.indexOf(j)}">${corto(j.fecha)}, ${label(j.tipo)}: ${esc(nombre(j))}</option>`).join('')}</select>` : ''}${i.libre ? '' : '<button class="txt" data-libre>Dejar libre</button>'}</div>`; };
  const pintar = () => {
    const e = aprovechar([...p.resto, ...H], i => i.libre ? null : receta(i.meal_id));
    $('#pl').innerHTML = p.D.map(f => `<div class="card"><b>${bonita(f)}</b>${H.map((i, n) => i.fecha !== f ? '' : `<div class="plato"><div class="fila"><div><small>${ICONOS[i.tipo]} ${label(i.tipo)}</small><b>${esc(nombre(i))}</b></div>${i.libre ? '<span></span>' : `<button class="redondo" data-fi="${n}" aria-pressed="${i.fijado}" aria-label="${i.fijado ? 'Soltar' : 'Me lo quedo'}">${i.fijado ? SVG.candado : SVG.abierto}</button>`}<button class="redondo" data-ot="${n}" aria-expanded="${abierto === n}" aria-label="Cambiar este plato">${SVG.otro}</button></div>${avisosCocina(e, i.fecha, i.tipo)}${abierto === n ? panel(i) : ''}</div>`).join('')}</div>`).join('');
    const quedan = H.filter(i => !i.fijado && !i.libre).length;
    $('#otra').disabled = !quedan; $('#otra').textContent = quedan && quedan < H.length ? 'Cambiar el resto' : 'Otra propuesta';
  };
  const poner = (i, id) => { Object.assign(i, {meal_id: id, libre: !id, fijado: !!id}); abierto = null; pintar(); };
  fija('propuesta', `<h1>Propuesta</h1><small>Fija con el candado lo que te guste y cambia lo demás. No se guarda hasta que aceptes.</small><div id="pl" style="display:grid;gap:10px"></div><div class="row fijo"><button class="sec" id="otra"></button><button id="ac">Aceptar menú</button></div><button class="txt" id="no" style="justify-content:center">Descartar la propuesta</button>`);
  pintar();
  $('#pl').onclick = e => {
    const b = e.target.closest('button'), d = b?.dataset, i = H[abierto];
    if (!b) return;
    if (d.fi) { H[d.fi].fijado = !H[d.fi].fijado; pintar(); }
    else if (d.ot) {
      const n = +d.ot;
      if (abierto === n) abierto = null; else { abierto = n; pag = 0; ops = alternativas(list, H[n], [...p.resto, ...H.filter(x => x !== H[n] && !x.libre)]); }
      pintar();
    }
    else if (d.r) poner(i, list.find(m => String(m.id) === d.r).id);
    else if ('mas' in d) { pag = pag + 3 < ops.length ? pag + 3 : 0; pintar(); }
    else if ('libre' in d) poner(i, null);
  };
  $('#pl').oninput = e => {
    if (e.target.id !== 'bu') return;
    const q = llana(e.target.value), i = H[abierto];
    $('.resultados').innerHTML = q.length < 2 ? '' : list.filter(m => vale(m, i.tipo) && m.id !== i.meal_id && llana([m.nombre, ...m.meal_ingredients.map(x => x.nombre)].join(' ')).includes(q)).slice(0, 8).map(boton).join('') || '<small>Ninguna receta coincide.</small>';
  };
  $('#pl').onchange = e => {
    if (e.target.id !== 'cj' || !e.target.value) return;
    const i = H[abierto], j = H[e.target.value];
    [i.meal_id, j.meal_id] = [j.meal_id, i.meal_id]; i.fijado = j.fijado = true; abierto = null;
    pintar(); aviso('Platos intercambiados');
  };
  $('#no').onclick = () => { if (confirm('¿Descartar esta propuesta? El menú guardado no cambia.')) { pendiente = null; route(); } };
  $('#otra').onclick = () => { abierto = null; rellenar(p); pintar(); aviso('Nueva propuesta'); };
  // Solo se escribe lo que cambia respecto a lo guardado ahora mismo: así se conservan los cambios individuales de los platos que se mantienen
  $('#ac').onclick = e => ocupado(e.target, async () => {
    const guardado = await traerMenus(), ya = guardado.flatMap(w => w.menu_items), antes = i => ya.find(x => x.fecha === i.fecha && x.tipo === i.tipo);
    if (pendiente !== p || vista !== 'propuesta') return;
    const cambian = H.filter(i => { const a = antes(i); return !a || a.meal_id !== i.meal_id || !!a.fuera_de_casa !== !!i.libre; });
    const pisados = cambian.filter(i => antes(i)?.meal_id).length;
    if (pisados && !confirm(`Se ${pisados === 1 ? 'cambiará 1 plato ya guardado' : `cambiarán ${pisados} platos ya guardados`}, junto con los cambios individuales de esas comidas. El resto del menú no se toca. ¿Seguir?`)) return;
    await escribir(async () => {
      for (const l of new Set(cambian.map(i => lunes(i.fecha)))) await guardarMenu(guardado.find(w => w.semana === l)?.id || await idSemana(l), cambian.filter(i => lunes(i.fecha) === l));
    });
    pendiente = null; aviso('Menú guardado');
    const destino = lunes(p.D[0]) === fechas(1)[0] ? '#semana=1' : '#semana';
    location.hash === destino ? route() : location.hash = destino;
  });
}
// Primero se guarda el menú nuevo encima del antiguo, en una sola operación: si falla, el antiguo sigue intacto.
// Después se quitan los cambios individuales. Si eso falla, basta con volver a aceptar.
async function guardarMenu(w, prop) {
  if (!prop.length) return;
  const filas = prop.map(({fecha, tipo, meal_id, libre}) => ({menu_id: w, fecha, tipo, meal_id, fuera_de_casa: !!libre}));
  const g = ok(await db.from('menu_items').upsert(filas, {onConflict: 'menu_id,fecha,tipo'}).select('id, fecha, tipo'));
  // Con un menú nuevo, la lista de la compra que se hubiera vaciado vuelve a llenarse
  ok(await db.from('shopping_checks').delete().eq('semana', lunes(prop[0].fecha)).eq('unidad', VACIA));
  const cambios = async () => ok(await db.from('menu_overrides').select('menu_item_id').in('menu_item_id', g.map(x => x.id)));
  let quedan = await cambios();
  if (!quedan.length) return;
  ok(await db.from('menu_overrides').delete().eq('user_id', yo()).in('menu_item_id', quedan.map(x => x.menu_item_id)));
  quedan = new Set((await cambios()).map(x => x.menu_item_id));
  if (!quedan.size) return;
  // Los de la otra persona solo desaparecen al recrear esa comida
  const suyas = g.filter(x => quedan.has(x.id));
  ok(await db.from('menu_items').delete().in('id', suyas.map(x => x.id)));
  ok(await db.from('menu_items').insert(filas.filter(x => suyas.some(y => y.fecha === x.fecha && y.tipo === x.tipo))));
}

// Nota de una persona para una comida. Solo vale para el plato con el que se escribió: si el plato cambia, deja de mostrarse
const platoDe = (it, o) => (o ? o.fuera_de_casa : it.fuera_de_casa) ? 'fuera' : String((o ? o.meal_id : it.meal_id) ?? '');
const notaDe = (notas, uid, it, o) => (notas || []).find(n => n.user_id === uid && n.fecha === it.fecha && n.tipo === it.tipo && n.plato === platoDe(it, o))?.texto || '';
let abrirNota = null; // comida cuya nota se abre al pintar
let viendo = null; // persona elegida en «Hoy»; null = yo
const dia = (f, op) => ver('dia:' + f, async () => {
  const [m, notas, people, sport] = await Promise.all([menu(f), db.from('menu_notas').select('*').eq('fecha', f).order('user_id').order('tipo').then(opcional), db.from('profiles').select('*').order('persona').then(ok), db.from('sport_days').select('user_id').eq('fecha', f).then(ok), cargarRecetas()]);
  return {semana: m?.menu_items || [], items: (m?.menu_items || []).filter(i => i.fecha === f).sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo)), notas, people, sport: sport.map(s => s.user_id).sort()};
}, d => pintarDia(d, f), op);
function pintarDia(d, f) {
  const {items, people, sport: deporte} = d;
  const id = yo(), list = activas();
  const p = people.find(x => x.id === (viendo || id)) || people[0], sport = deporte.includes(p.id);
  const enlaces = aprovechar(d.semana || items, it => { const o = it.menu_overrides.find(x => x.user_id === p.id);
    return (o ? o.fuera_de_casa : it.fuera_de_casa) ? null : receta(o ? o.meal_id : it.meal_id); });
  main(`<a class="btn sec" href="#${lunes(f) === fechas(1)[0] ? 'semana=1' : 'semana'}">‹ Ver la semana</a><h1>${bonita(f)}</h1><div class="row">${people.map(x => `<button data-p="${x.id}" class="${x.id === p.id ? '' : 'sec'}">${esc(x.nombre)}</button>`).join('')}</div>${sport ? '<small>🏃 Día de deporte</small>' : ''}` +
    (items.length ? items.map(it => {
      const o = it.menu_overrides.find(x => x.user_id === p.id);
      const fuera = o ? o.fuera_de_casa : it.fuera_de_casa;
      const r = receta(o ? o.meal_id : it.meal_id);
      const ings = fuera || !r ? '' : r.meal_ingredients.map(i => { const c = cantidad(i, p.persona, sport);
        return `<div class="ing">${esc(i.nombre)} <small>${c.v ?? ''} ${c.v == null ? '' : esc(i.unidad)}${c.est ? ' (estimado)' : ''} ${c.v == null ? esc(i.nota) : ''}</small></div>`; }).join('');
      const nota = notaDe(d.notas, p.id, it, o);
      const sel = p.id !== id ? '' : `<select data-i="${it.id}"><option value="">Cambiar solo para mí…</option><option value="menu">Volver al menú común</option><option value="fuera">Fuera de casa…</option>${list.filter(x => vale(x, it.tipo)).map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('')}</select>`;
      return `<div class="card meal t-${it.tipo}"><div class="ico">${ICONOS[it.tipo]}</div><div><small>${label(it.tipo)}${o ? ' · cambiado' : ''}</small><b>${fuera ? (o ? 'Fuera de casa' : 'Libre') : esc(r?.nombre || 'Sin receta')}</b>${avisosCocina(enlaces, f, it.tipo)}${ings ? `<details><summary>Ingredientes</summary>${ings}</details>` : ''}${fuera ? '' : elaboracion(r)}${nota ? `<p class="nota">${esc(nota)}</p>` : ''}${sel}${p.id !== id ? '' : `<div data-n="${it.tipo}"><button class="txt">${nota ? 'Editar la nota' : fuera ? 'Escribir qué he comido' : 'Anotar un cambio'}</button></div>`}</div></div>`;
    }).join('') : '<p class="muted">No hay menú para este día.</p>' + (generable(f) ? '<button id="ge">Generar este día</button>' : '') + '<a class="btn sec" href="#semana">Ir a Semana</a>'));
  if ($('#ge')) $('#ge').onclick = e => elegirDias({dias: [f]}, e.target);
  todos('[data-p]').forEach(b => b.onclick = () => { viendo = b.dataset.p; pintarDia(d, f); });
  todos('[data-n]').forEach(c => {
    const it = items.find(i => i.tipo === c.dataset.n), o = it.menu_overrides.find(x => x.user_id === id), fuera = platoDe(it, o) === 'fuera', nota = notaDe(d.notas, id, it, o);
    const abrir = () => {
      c.innerHTML = `<textarea rows="2" maxlength="300" style="margin-top:10px" placeholder="${fuera ? '¿Qué has comido?' : 'Ej.: con plátano en lugar de arándanos'}">${esc(nota)}</textarea><div class="row" style="margin-top:8px"><button>Guardar</button><button class="sec">Cancelar</button></div>`;
      const [g, x] = c.querySelectorAll('button'), t = c.querySelector('textarea');
      t.focus();
      x.onclick = () => pintarDia(d, f);
      g.onclick = () => ocupado(g, async () => {
        const texto = t.value.trim(), q = db.from('menu_notas');
        await escribir(async () => ok(texto ? await q.upsert({user_id: id, fecha: f, tipo: it.tipo, plato: platoDe(it, o), texto}) : await q.delete().eq('user_id', id).eq('fecha', f).eq('tipo', it.tipo)));
        aviso(texto ? 'Nota guardada' : 'Nota borrada'); dia(f, {fresco: true});
      });
    };
    c.firstElementChild.onclick = abrir;
    if (abrirNota === it.tipo) { abrirNota = null; abrir(); }
  });
  todos('[data-i]').forEach(s => s.onchange = async () => {
    const v = s.value, q = db.from('menu_overrides');
    if (!v) return;
    s.disabled = true;
    try {
      await escribir(async () => ok(v === 'menu' ? await q.delete().eq('user_id', id).eq('menu_item_id', s.dataset.i)
        : await q.upsert({user_id: id, menu_item_id: s.dataset.i, meal_id: v === 'fuera' ? null : v, fuera_de_casa: v === 'fuera'})));
      if (v === 'fuera') abrirNota = items.find(i => String(i.id) === s.dataset.i).tipo;
      dia(f, {fresco: true});
    } catch (e) { fail(e); s.value = ''; s.disabled = false; refrescar(); }
  });
}

function editar(r) {
  const old = r?.meal_ingredients || [];
  fija('editar', `<h1>${r ? 'Editar' : 'Nueva'} receta</h1><input id="no" placeholder="Nombre" value="${esc(r?.nombre)}">${TIPOS.map(t => `<label><input type="checkbox" value="${t}" ${r?.tipos_comida.includes(t) ? 'checked' : ''}> ${label(t)}</label>`).join('')}<input id="en" type="url" inputmode="url" placeholder="Enlace a la elaboración (opcional)" value="${esc(r?.enlace)}"><small>Un ingrediente por línea: nombre; unidad; cantidad persona 1; cantidad persona 2</small><textarea id="in" rows="8" style="font:inherit">${esc(old.map(i => [i.nombre, i.unidad, i.p1_normal, i.p2_normal].map(v => v ?? '').join('; ')).join('\n'))}</textarea><button id="g">Guardar receta</button><a class="btn sec" href="#catalogo">Cancelar</a>${r ? '<button class="mal" id="bo">Borrar receta</button>' : ''}`);
  if (r) $('#bo').onclick = e => quitarRecetas([r], e.target);
  $('#g').onclick = e => {
    const nombre = $('#no').value.trim(), tipos = [...document.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
    const enlace = $('#en').value.trim();
    if (enlace && !enlaceValido(enlace)) return aviso('El enlace debe empezar por https://', true);
    const num = s => s ? Number(s.replace(',', '.')) : null;
    const rows = $('#in').value.split('\n').filter(l => l.trim()).map(l => {
      const [n, u, a, b] = l.split(';').map(s => s.trim());
      const prev = old.find(i => i.nombre === n);
      const {id: _, meal_id, ...keep} = prev || {};
      return {...keep, nombre: n, unidad: u || null, p1_normal: num(a), p2_normal: num(b), p2_estimada: !!prev?.p2_estimada && prev.p2_normal === num(b)};
    });
    if (!nombre || !tipos.length || rows.some(x => !x.nombre || Number.isNaN(x.p1_normal) || Number.isNaN(x.p2_normal))) return aviso('Revisa el nombre, el tipo de comida y las cantidades (solo números).', true);
    ocupado(e.target, async () => { await escribir(async () => {
      const meal = ok(await conEnlace({...(r && {id: r.id}), nombre, tipos_comida: tipos, origen: r?.origen || 'propia', enlace: enlace || null}, x => db.from('meals').upsert(x).select().single()));
      if (rows.length) ok(await db.from('meal_ingredients').insert(rows.map(x => ({...x, meal_id: meal.id}))));
      if (old.length) ok(await db.from('meal_ingredients').delete().in('id', old.map(i => i.id)));
    }); faltaEnlace ? aviso('Receta guardada sin el enlace: ' + FALTA_ENLACE, true) : aviso('Receta guardada'); catalogo({fresco: true}); });
  };
}
// Una receta ya usada en menús o valoraciones se retira en vez de borrarse, para no perder el historial
async function quitarRecetas(lista, boton) {
  await ocupado(boton, async () => {
    const usada = new Set();
    for (const grupo of trozos(lista, 10)) await Promise.all(grupo.flatMap(r => ['menu_items','menu_overrides','meal_feedback'].map(async t => {
      if (ok(await db.from(t).select('meal_id').eq('meal_id', r.id).limit(1)).length) usada.add(r.id);
    })));
    const borrar = lista.filter(r => !usada.has(r.id)), retirar = lista.filter(r => usada.has(r.id) && r.tipos_comida.length);
    if (!borrar.length && !retirar.length) return aviso(lista.length > 1 ? 'Ya están retiradas. No se borran porque aparecen en tu historial.' : 'Ya está retirada. No se borra porque aparece en tu historial.', true);
    const nombres = l => l.slice(0, 12).map(r => '• ' + r.nombre).join('\n') + (l.length > 12 ? `\n… y ${l.length - 12} más` : '');
    if (!confirm([borrar.length && `Se borrarán para siempre (${borrar.length}):\n${nombres(borrar)}`,
      retirar.length && `Se retirarán (${retirar.length}), porque aparecen en menús o valoraciones: no saldrán en menús nuevos y tu historial se conserva.\n${nombres(retirar)}`, '¿Seguir?'].filter(Boolean).join('\n\n'))) return;
    let hechas = 0, retiradas = 0;
    const retira = async r => {
      if (!ok(await db.from('meals').update({tipos_comida: []}).eq('id', r.id).select('id')).length) throw Error(`no se ha podido retirar «${r.nombre}».`);
      retiradas++;
    };
    try {
      await escribir(async () => {
        for (const r of retirar) await retira(r);
        for (const r of borrar) {
          const ings = ok(await db.from('meal_ingredients').delete().eq('meal_id', r.id).select());
          const {data, error} = await db.from('meals').delete().eq('id', r.id).select('id');
          if (!error && data.length) { hechas++; continue; }
          // No se ha borrado: se devuelven sus ingredientes. Si la usa algo que esta cuenta no ve (23503), se retira
          if (ings.length) ok(await db.from('meal_ingredients').insert(ings));
          if (error?.code !== '23503') throw error || Error(`no se ha podido borrar «${r.nombre}».`);
          await retira(r);
        }
      });
      aviso([hechas && `${hechas} ${hechas === 1 ? 'receta borrada' : 'recetas borradas'}`, retiradas && `${retiradas} ${retiradas === 1 ? 'retirada' : 'retiradas'}`].filter(Boolean).join(' y '));
    } finally { catalogo({fresco: true}); }
  }, 'Un momento…');
}
