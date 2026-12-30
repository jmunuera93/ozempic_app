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
function pintarSemana(d, sem, F) {
  const items = d.menu?.menu_items || [], hay = items.some(i => i.meal_id);
  const libre = (f, t) => items.some(i => i.fecha === f && i.tipo === t && i.fuera_de_casa);
  const chip = (attr, on, txt) => `<label class="chip"><input type="checkbox" ${attr} ${on ? 'checked' : ''}>${txt}</label>`;
  const semanaId = async () => d.menu?.id || ok(await db.from('weekly_menus').upsert({semana: F[0]}, {onConflict: 'semana'}).select().single()).id;
  main(`<h1>Semana</h1><div class="row"><a class="btn ${sem ? 'sec' : ''}" href="#semana">Esta semana</a><a class="btn ${sem ? '' : 'sec'}" href="#semana=1">La siguiente</a></div><small>Marca deporte y comidas libres. Toca un día para ver su menú.</small>${F.map(f =>
    `<div class="card day"><a href="#dia=${f}">${bonita(f)} ›</a><div class="chips">${chip(`data-s="${f}"`, d.sport.includes(f), '🏃 Deporte')}${['comida','cena'].map(t => chip(`data-l="${f}|${t}"`, libre(f, t), t === 'comida' ? 'Comida libre' : 'Cena libre')).join('')}</div></div>`).join('')}<button id="g">${hay ? 'Regenerar' : 'Generar'} la semana</button>`);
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
      const nuevo = !on && hay ? generar(activas(), [fecha]).find(i => i.tipo === tipo).meal_id : null;
      await escribir(async () => ok(await db.from('menu_items').upsert({menu_id: await semanaId(), fecha, tipo, meal_id: nuevo, fuera_de_casa: on}, {onConflict: 'menu_id,fecha,tipo'})));
    } catch (e) { c.checked = !on; fail(e); }
    c.disabled = false;
    refrescar();
  });
  $('#g').onclick = () => {
    if (!activas().length) return aviso('El catálogo está vacío.', true);
    const prop = generar(activas(), F, Math.random, libre).map(i => libre(i.fecha, i.tipo) ? {...i, meal_id: null, libre: true} : i);
    propuesta(sem, F, activas(), prop, hay, semanaId);
  };
}

function propuesta(sem, F, list, prop, hay, semanaId) {
  fija('propuesta', `<h1>Propuesta</h1><small>Cambia lo que quieras. No se guarda hasta que aceptes.</small>${F.map(f => `<div class="card"><b style="text-transform:capitalize">${bonita(f)}</b>${prop.map((i, n) => i.fecha !== f ? '' :
    `<label style="display:block;margin-top:10px"><small>${ICONOS[i.tipo]} ${label(i.tipo)}</small><select data-n="${n}" style="margin-top:2px"><option value="">Libre</option>${list.filter(m => vale(m, i.tipo)).map(m => `<option value="${m.id}" ${m.id === i.meal_id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></label><div data-h="${n}"></div>`).join('')}</div>`).join('')}<button id="ac">Aceptar menú</button><button class="sec" id="otra">Otra propuesta</button><button class="sec" id="no">Cancelar</button>`);
  const cocina = () => { const e = aprovechar(prop, i => receta(i.meal_id)); todos('[data-h]').forEach(h => { const i = prop[h.dataset.h]; h.innerHTML = avisosCocina(e, i.fecha, i.tipo); }); };
  cocina();
  todos('[data-n]').forEach(s => s.onchange = () => { const i = prop[s.dataset.n]; i.meal_id = s.value || null; i.libre = !s.value; cocina(); });
  $('#no').onclick = () => semana(sem);
  $('#otra').onclick = () => {
    const nueva = generar(list, F, Math.random, (f, t) => prop.some(i => i.libre && i.fecha === f && i.tipo === t)).map((x, n) => prop[n].libre ? prop[n] : x);
    propuesta(sem, F, list, nueva, hay, semanaId);
  };
  $('#ac').onclick = e => {
    if (hay && !confirm('Se sustituirá el menú guardado y se borrarán los cambios individuales de esa semana. ¿Seguir?')) return;
    ocupado(e.target, async () => { await escribir(async () => guardarMenu(await semanaId(), prop)); aviso('Menú guardado'); semana(sem, {fresco: true}); });
  };
}
// Primero se guarda el menú nuevo encima del antiguo, en una sola operación: si falla, el antiguo sigue intacto.
// Después se quitan los cambios individuales. Si eso falla, basta con volver a aceptar.
async function guardarMenu(w, prop) {
  const filas = prop.map(({fecha, tipo, meal_id, libre}) => ({menu_id: w, fecha, tipo, meal_id, fuera_de_casa: !!libre}));
  const g = ok(await db.from('menu_items').upsert(filas, {onConflict: 'menu_id,fecha,tipo'}).select('id, fecha, tipo'));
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
    }).join('') : '<p class="muted">No hay menú para este día.</p><a class="btn" href="#semana">Ir a Semana</a>'));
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
