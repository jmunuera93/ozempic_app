const SINTOMAS = ['hinchazón','ardor','gases','dolor','cambios en el tránsito'];
const hoyF = () => iso(new Date());
const opc = (lista, v, vacio = '—') => `<option value="">${vacio}</option>` + lista.map(x => `<option value="${x}" ${String(v) === String(x) ? 'selected' : ''}>${String(x).replace('_',' ')}</option>`).join('');
const diasEntre = (a, b) => Math.round((new Date(b+'T12:00') - new Date(a+'T12:00')) / 864e5);

// Lo escrito y aún no guardado queda en el móvil (borrador) hasta pulsar «Guardar el día»
const claveB = f => `borrador:${yo()}:${f}`;
const diario = (f = hoyF(), op) => ver('diario:' + f, async () => {
  const id = yo(), mio = t => db.from(t).select('*').eq('user_id', id).eq('fecha', f).then(ok);
  const [m, notas, fb, log, p, c] = await Promise.all([menu(f), db.from('menu_notas').select('*').eq('user_id', id).eq('fecha', f).order('tipo').then(opcional), mio('meal_feedback'), mio('daily_logs'), db.from('profiles').select('*').eq('id', id).single().then(ok),
    db.from('cycle_log').select('*').eq('user_id', id).lte('inicio', f).order('inicio', {ascending: false}).limit(1).then(ok), cargarRecetas()]);
  return {items: (m?.menu_items || []).filter(i => i.fecha === f), notas, fb, log: log[0] || null, registra: p.registra_ciclo, ciclo: p.registra_ciclo ? c[0] || null : null};
}, d => pintarDiario(d, f), {...op, borrador: true});
function pintarDiario(d, f) {
  const id = yo(), log = d.log || {}, ciclo = d.ciclo;
  let b = leer(claveB(f)) || {};
  const val = (k, guardado) => k in b ? b[k] : guardado ?? '';
  const planned = TIPOS.map(tipo => {
    const it = d.items.find(i => i.tipo === tipo), o = it?.menu_overrides.find(x => x.user_id === id);
    return {tipo, fuera: !!it && platoDe(it, o) === 'fuera', nota: it ? notaDe(d.notas, id, it, o) : '', meal: receta(o ? o.meal_id : it?.meal_id), old: d.fb.find(x => x.tipo === tipo)};
  });
  const sint = val('sintomas', log.sintomas) || [];
  const otros = Object.keys(localStorage).filter(k => k.startsWith(`borrador:${id}:`) && k !== claveB(f)).map(k => k.split(':')[2]).sort();
  main(`<h1>Diario</h1>${otros.map(x => `<button class="sec" data-b="${x}">Sin guardar: ${bonita(x)}</button>`).join('')}<input id="f" type="date" value="${f}" max="${hoyF()}">${planned.map(x => `<div class="card t-${x.tipo}"><small>${ICONOS[x.tipo]} ${label(x.tipo)}</small><br><b>${esc(x.fuera ? 'Fuera de casa' : x.meal?.nombre || 'Sin menú')}</b>${x.nota ? `<p class="nota" style="margin:0">${esc(x.nota)}</p>` : ''}<select data-k="v:${x.tipo}">${opc(['bien','regular','mal','otra_cosa'], val('v:' + x.tipo, x.old?.valoracion), '¿Cómo ha sentado?')}</select><input data-k="n:${x.tipo}" placeholder="Nota o qué comiste" value="${esc(val('n:' + x.tipo, x.old?.nota))}" style="margin-top:8px"></div>`).join('')}
  <div class="card"><b>El día</b><select data-k="dia">${opc(['bien','regular','mal'], val('dia', log.dia), '¿Cómo ha ido?')}</select><div class="chips" style="margin-top:10px">${SINTOMAS.map(s => `<label class="chip"><input type="checkbox" value="${s}" ${sint.includes(s) ? 'checked' : ''}>${s}</label>`).join('')}</div>
  <label>Cansancio (1 a 5)<select data-k="cansancio">${opc([1,2,3,4,5], val('cansancio', log.cansancio))}</select></label><label>Estrés (1 a 5)<select data-k="estres">${opc([1,2,3,4,5], val('estres', log.estres))}</select></label><input data-k="texto" placeholder="Algo más sobre el día" value="${esc(val('texto', log.texto))}" style="margin-top:8px"></div>
  ${d.registra ? `<div class="card"><b>Ciclo</b><br><small>${ciclo ? `Día ${diasEntre(ciclo.inicio, f) + 1} del ciclo` : 'Sin registros'}</small><div class="row"><button class="sec" id="ini">Empieza la regla</button><button class="sec" id="fin">Termina</button></div><a class="btn sec" href="#ciclo">Corregir registros</a></div>` : ''}<small id="pend" ${Object.keys(b).length ? '' : 'hidden'}>Tienes cambios sin guardar.</small><button id="g">Guardar el día</button>`);
  const apuntar = (k, v) => { b[k] = v; guardarLocal(claveB(f), b); $('#pend').hidden = false; };
  todos('[data-k]').forEach(x => x.oninput = x.onchange = () => apuntar(x.dataset.k, x.value));
  todos('.chip input').forEach(x => x.onchange = () => apuntar('sintomas', todos('.chip input:checked').map(c => c.value)));
  todos('[data-b]').forEach(x => x.onclick = () => diario(x.dataset.b));
  $('#f').onchange = e => e.target.value && diario(e.target.value);
  if (d.registra) {
    $('#ini').onclick = e => ocupado(e.target, async () => { await escribir(async () => ok(await db.from('cycle_log').upsert({user_id: id, inicio: f}))); aviso('Inicio apuntado'); diario(f, {fresco: true}); });
    $('#fin').onclick = e => { if (!ciclo) return aviso('Marca primero el inicio.', true); ocupado(e.target, async () => { await escribir(async () => ok(await db.from('cycle_log').update({fin: f}).eq('user_id', id).eq('inicio', ciclo.inicio))); aviso('Fin apuntado'); diario(f, {fresco: true}); }); };
  }
  $('#g').onclick = e => ocupado(e.target, async () => {
    b = leer(claveB(f)) || {};
    const enviado = JSON.stringify(b), poner = [], quitar = [];
    await escribir(async () => {
      // Se parte de lo que hay ahora en el servidor y encima se aplica lo escrito
      const mio = t => db.from(t).select('*').eq('user_id', id).eq('fecha', f).then(ok);
      const [fb, l] = await Promise.all([mio('meal_feedback'), mio('daily_logs')]), g = l[0] || {};
      for (const x of planned) {
        const old = fb.find(y => y.tipo === x.tipo), valoracion = val('v:' + x.tipo, old?.valoracion) || null, nota = String(val('n:' + x.tipo, old?.nota)).trim() || null;
        if (valoracion || nota) poner.push({user_id: id, fecha: f, tipo: x.tipo, meal_id: old ? old.meal_id : x.meal?.id ?? null, valoracion, nota});
        else if (old) quitar.push(x.tipo);
      }
      await Promise.all([
        poner.length && db.from('meal_feedback').upsert(poner).then(ok),
        quitar.length && db.from('meal_feedback').delete().eq('user_id', id).eq('fecha', f).in('tipo', quitar).then(ok),
        db.from('daily_logs').upsert({user_id: id, fecha: f, dia: val('dia', g.dia) || null, sintomas: val('sintomas', g.sintomas) || [], cansancio: +val('cansancio', g.cansancio) || null, estres: +val('estres', g.estres) || null, texto: String(val('texto', g.texto)).trim() || null}).then(ok)]);
    });
    // Si se ha seguido escribiendo mientras guardaba, eso queda como borrador
    if (JSON.stringify(leer(claveB(f)) || {}) === enviado) localStorage.removeItem(claveB(f));
    aviso('Día guardado');
    if (vista === 'diario:' + f) diario(f, {fresco: true});
  });
}

// ---------- Corregir registros del ciclo ----------
const ciclo = op => ver('ciclo', async () => ok(await db.from('cycle_log').select('*').eq('user_id', yo()).order('inicio', {ascending: false}).limit(24)), pintarCiclo, op);
function pintarCiclo(rows) {
  main(`<a class="btn sec" href="#diario">‹ Volver al diario</a><h1>Ciclo</h1>${rows.map((r, n) => `<div class="card"><b>${bonita(r.inicio)}</b><div class="row"><label>Inicio<input id="i${n}" type="date" value="${r.inicio}" max="${hoyF()}"></label><label>Fin<input id="f${n}" type="date" value="${r.fin || ''}" max="${hoyF()}"></label></div><div class="row"><button data-g="${n}">Guardar</button><button class="mal" data-x="${n}">Borrar</button></div></div>`).join('') || '<p class="muted">Sin registros.</p>'}`);
  const mio = r => q => q.eq('user_id', yo()).eq('inicio', r.inicio).select('inicio');
  const hacer = (boton, q, texto) => ocupado(boton, async () => {
    if (!(await escribir(async () => ok(await q()))).length) throw Error('no se ha encontrado ese registro.');
    aviso(texto); ciclo({fresco: true});
  });
  todos('[data-g]').forEach(x => x.onclick = () => {
    const r = rows[x.dataset.g], inicio = $('#i' + x.dataset.g).value, fin = $('#f' + x.dataset.g).value || null;
    if (!inicio || inicio > hoyF() || (fin && (fin < inicio || fin > hoyF()))) return aviso('Revisa las fechas: el fin no puede ser anterior al inicio ni futuro.', true);
    if (rows.some(y => y !== r && y.inicio === inicio)) return aviso('Ya hay un registro que empieza ese día.', true);
    hacer(x, () => mio(r)(db.from('cycle_log').update({inicio, fin})), 'Registro corregido');
  });
  todos('[data-x]').forEach(x => x.onclick = () => {
    const r = rows[x.dataset.x];
    if (confirm(`¿Borrar el registro del ${bonita(r.inicio)}? No se puede deshacer.`)) hacer(x, () => mio(r)(db.from('cycle_log').delete()), 'Registro borrado');
  });
}

// Coincidencias: proporción de días malos con cada factor, comparada con la media
function pistas(logs, fb, cycles, list) {
  const dias = [...new Set([...logs, ...fb].map(x => x.fecha))].map(f => {
    const l = logs.find(x => x.fecha === f), c = fb.filter(x => x.fecha === f), factores = new Set();
    if (l?.estres >= 4) factores.add('estrés alto');
    if (l?.cansancio >= 4) factores.add('cansancio alto');
    if (cycles.some(r => f >= r.inicio && f <= (r.fin || r.inicio))) factores.add('regla');
    c.filter(x => x.valoracion !== 'otra_cosa').forEach(x => list.find(m => m.id === x.meal_id)?.meal_ingredients.forEach(i => factores.add(i.nombre)));
    return {mal: l?.dia === 'mal' || !!l?.sintomas.length || c.some(x => x.valoracion === 'mal'), factores};
  });
  const media = dias.filter(d => d.mal).length / dias.length;
  return [...new Set(dias.flatMap(d => [...d.factores]))].map(k => { const con = dias.filter(d => d.factores.has(k)); return {k, n: con.length, mal: con.filter(d => d.mal).length}; })
    .filter(x => x.n >= 3 && x.mal >= 2 && x.mal / x.n > media).sort((a, b) => b.mal / b.n - a.mal / a.n).slice(0, 8);
}

// series: [{color, puntos:[[fecha, valor]]}]
function grafica(series, desde, hasta, min, max) {
  const X = f => 34 + diasEntre(desde, f) / (diasEntre(desde, hasta) || 1) * 270, Y = v => 100 - (v - min) / ((max - min) || 1) * 88;
  const corta = f => f.slice(8) + '/' + f.slice(5, 7);
  return `<svg class="chart" viewBox="0 0 312 124">${[min, max].map(v => `<line x1="34" x2="304" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--muted)" opacity=".25"/><text x="0" y="${Y(v) + 4}">${+v.toFixed(1)}</text>`).join('')}${series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" points="${s.puntos.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>${s.puntos.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" fill="${s.color}"/>`).join('')}`).join('')}<text x="34" y="120">${corta(desde)}</text><text x="304" y="120" text-anchor="end">${corta(hasta)}</text></svg>`;
}

// Medidas corporales en cm: [campo, nombre, mínimo y máximo que se aceptan]
const MEDIDAS = [['cintura', 'Cintura', 30, 250], ['cadera', 'Cadera', 30, 250], ['brazo', 'Brazo', 10, 90]];
const conComa = n => n.toLocaleString('es-ES', {maximumFractionDigits: 1});
let medidaVista = 'cintura';
// medidas: null si aún no se ha ejecutado el SQL de la versión 14
function tarjetaMedidas(medidas) {
  if (medidas === null) return '<div class="card"><b>Medidas</b><small>Falta un paso para poder guardarlas: ejecutar base-de-datos-v14.sql en Supabase.</small></div>';
  const de = k => (medidas || []).filter(x => x[k] != null).map(x => [x.fecha, +x[k]]);
  return `<div class="card"><b>Medidas</b><div class="medidas">${MEDIDAS.map(([k, n]) => { const p = de(k), dif = p.length > 1 ? p.at(-1)[1] - p[0][1] : null;
    return `<button class="tog" data-m="${k}" aria-pressed="${k === medidaVista}"><small>${n}</small><b>${p.length ? conComa(p.at(-1)[1]) : '—'}${p.length ? ' <i>cm</i>' : ''}</b><small>${dif == null ? (p.length ? 'primera medida' : 'sin medidas') : Math.abs(dif) < .05 ? 'sin cambios' : `${dif > 0 ? '+' : '−'}${conComa(Math.abs(dif))} cm`}</small></button>`; }).join('')}</div><div id="mg"></div>
  <label>Fecha<input id="mf" type="date" value="${hoyF()}" max="${hoyF()}"></label><div class="row">${MEDIDAS.map(([k, n]) => `<label>${n}<input id="m-${k}" inputmode="decimal" autocomplete="off" placeholder="cm"></label>`).join('')}</div><button id="mw">Apuntar medidas</button><small>Rellena solo las que te hayas medido. Mídete siempre en el mismo punto y el mismo brazo. Para corregir una, apúntala otra vez con la misma fecha.</small></div>`;
}
function activarMedidas(medidas) {
  if (!$('#mw')) return;
  const ver = () => {
    const [k, n] = MEDIDAS.find(m => m[0] === medidaVista), p = (medidas || []).filter(x => x[k] != null).map(x => [x.fecha, +x[k]]), v = p.map(x => x[1]);
    todos('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === k));
    $('#mg').innerHTML = p.length > 1 ? `<small>${n}, desde la primera medida</small>` + grafica([{color: 'var(--green)', puntos: p}], p[0][0], p.at(-1)[0], Math.min(...v) - 1, Math.max(...v) + 1) : `<small>${p.length ? 'Con una medida más verás aquí la evolución.' : `Apunta tu primera medida de ${n.toLowerCase()}.`}</small>`;
  };
  ver();
  todos('[data-m]').forEach(b => b.onclick = () => { medidaVista = b.dataset.m; ver(); });
  $('#mw').onclick = e => {
    const fecha = $('#mf').value, fila = {};
    for (const [k, n, min, max] of MEDIDAS) {
      const s = $('#m-' + k).value.trim(); if (!s) continue;
      const v = Number(s.replace(',', '.'));
      if (!(v >= min && v <= max)) return aviso(`Revisa la medida de ${n.toLowerCase()}: tiene que ir en centímetros.`, true);
      fila[k] = Math.round(v * 10) / 10;
    }
    if (!fecha || fecha > hoyF()) return aviso('Revisa la fecha.', true);
    if (!Object.keys(fila).length) return aviso('Escribe al menos una medida.', true);
    // Solo se envían las rellenadas: las demás de ese día se conservan
    ocupado(e.target, async () => { await escribir(async () => ok(await db.from('medidas').upsert({user_id: yo(), fecha, ...fila}))); aviso('Medidas apuntadas'); progreso({fresco: true}); });
  };
}

const progreso = op => ver('progreso', async () => {
  const q = (t, col) => db.from(t).select('*').eq('user_id', yo()).order(col, {ascending: false}).limit(1000).then(ok);
  const [w, medidas, logs, fb, cy] = await Promise.all([q('weight_log', 'fecha'), db.from('medidas').select('*').eq('user_id', yo()).order('fecha', {ascending: false}).limit(1000).then(opcional), q('daily_logs', 'fecha'), q('meal_feedback', 'fecha'), q('cycle_log', 'inicio'), cargarRecetas()]);
  return {w: w.reverse(), medidas: medidas && medidas.reverse(), logs, fb, cy};
}, pintarProgreso, op);
function pintarProgreso({w, medidas, logs, fb, cy}) {
  const id = yo(), ps = pistas(logs, fb, cy, recetas);
  const d = new Date(); d.setHours(12); d.setDate(d.getDate() - 29);
  const desde = iso(d), ult = [...Array(30)].map((_, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); });
  const kg = w.map(x => +x.kg);
  const peso = w.length ? `<b style="font-size:28px">${kg.at(-1)} kg</b>${w.length > 1 ? `<small>${+(kg.at(-1) - kg[0]).toFixed(1)} kg desde el primer registro</small>` : ''}${grafica([{color: 'var(--green)', puntos: w.map(x => [x.fecha, +x.kg])}], w[0].fecha, w.at(-1).fecha, Math.min(...kg) - 1, Math.max(...kg) + 1)}` : '<small>Apunta tu primer peso.</small>';
  const rec = fb.filter(x => x.fecha >= desde && x.valoracion);
  const barras = [['bien', '#2f9e6e'], ['regular', '#e9a23b'], ['mal', '#d9534f'], ['otra_cosa', '#8b6fd6']].map(([v, c]) => { const n = rec.filter(x => x.valoracion === v).length;
    return `<div class="bar" style="--c:${c}"><span>${v.replace('_', ' ')}</span><div><i style="display:block;width:${rec.length ? n / rec.length * 100 : 0}%"></i></div><b>${n}</b></div>`; }).join('');
  const serie = (k, color) => ({color, puntos: logs.filter(l => l.fecha >= desde && l[k]).map(l => [l.fecha, l[k]]).reverse()});
  main(`<h1>Progreso</h1><div class="card"><b>Peso</b>${peso}<div class="row"><label>Fecha<input id="pf" type="date" value="${hoyF()}" max="${hoyF()}"></label><label>Kilos<input id="kg" inputmode="decimal"></label></div><button id="pw">Apuntar peso</button></div>
  ${tarjetaMedidas(medidas)}
  <div class="card"><b>Comidas, últimos 30 días</b>${barras}</div>
  <div class="card"><b>Cómo han ido los días</b><div class="dias">${ult.map(f => `<i class="${logs.find(l => l.fecha === f)?.dia || ''}">${+f.slice(8)}</i>`).join('')}</div><small>Verde bien, naranja regular, rojo mal.</small></div>
  <div class="card"><b>Estrés y cansancio</b>${grafica([serie('estres', '#d9534f'), serie('cansancio', '#3d7fc4')], desde, hoyF(), 1, 5)}<small>Rojo: estrés. Azul: cansancio.</small></div>
  <div class="card"><b>Pistas</b>${ps.map(x => `<div class="ing">${esc(x.k)} <small>mal en ${x.mal} de ${x.n} días</small></div>`).join('') || '<small>Aún no hay datos suficientes.</small>'}<small>Son coincidencias, no un diagnóstico. La app no sustituye a un profesional de la salud.</small></div>
  <div class="card"><b>Informe para una IA</b><label>Desde<input id="de" type="date" value="${desde}"></label><label>Hasta<input id="ha" type="date" value="${hoyF()}"></label><select id="qn"><option value="yo">Solo yo</option><option value="otro">La otra persona</option><option value="dos">Los dos</option></select><button id="inf">Descargar informe</button><small>La app no envía nada. Revisa el texto libre antes de compartirlo.</small></div>
  <a class="btn sec" href="#catalogo">Catálogo</a><a class="btn sec" href="#perfil">Perfil</a>`);
  $('#pw').onclick = e => {
    const v = Number($('#kg').value.replace(',', '.')), fecha = $('#pf').value;
    if (!fecha || !(v > 20 && v < 300)) return aviso('Revisa la fecha y el peso.', true);
    ocupado(e.target, async () => { await escribir(async () => ok(await db.from('weight_log').upsert({user_id: id, fecha, kg: v}))); aviso('Peso apuntado'); progreso({fresco: true}); });
  };
  activarMedidas(medidas);
  $('#inf').onclick = e => ocupado(e.target, () => informe(id, $('#de').value, $('#ha').value, $('#qn').value, recetas), 'Preparando…');
}

async function informe(id, de, ha, quien, list) {
  const people = ok(await db.from('profiles').select('*').order('persona')).filter(p => quien === 'dos' || (p.id === id) === (quien === 'yo'));
  const rango = async (t, p) => ok(await db.from(t).select('*').eq('user_id', p).gte('fecha', de).lte('fecha', ha).order('fecha'));
  const items = ok(await db.from('menu_items').select('*, menu_overrides(*)').gte('fecha', de).lte('fecha', ha).order('fecha'));
  const notas = opcional(await db.from('menu_notas').select('*').gte('fecha', de).lte('fecha', ha).order('fecha'));
  const receta = x => list.find(m => m.id === x);
  const out = {explicacion: {menu: 'Comida prevista por día; cambiado indica una sustitución individual; nota explica lo que esa persona comió en realidad o cambió respecto a la receta', feedback: 'Valoración de cada comida (bien, regular, mal, otra_cosa) y nota', diario: 'Valoración del día, síntomas, cansancio y estrés de 1 a 5, texto libre', deporte: 'Días con deporte', peso: 'kg', medidas: 'Cintura, cadera y brazo en cm', ciclo: 'Inicio y fin de la regla', recetas: 'Ingredientes por persona; en días de deporte sin dato se sumó un 20 % estimado de hidratos'}, desde: de, hasta: ha, personas: [], recetas: {}};
  for (const p of people) {
    const sin = rows => rows.map(({user_id, meal_id, ...r}) => ({...r, ...(meal_id && {comida: receta(meal_id)?.nombre})}));
    out.personas.push({persona: p.persona, objetivo: p.objetivo,
      menu: items.map(it => { const o = it.menu_overrides.find(x => x.user_id === p.id), r = receta(o ? o.meal_id : it.meal_id);
        if (r) out.recetas[r.nombre] = r.meal_ingredients.map(i => `${i.nombre}: ${i[`p1_normal`] ?? '?'} / ${i.p2_normal ?? '?'} ${i.unidad ?? ''}`);
        return {fecha: it.fecha, tipo: it.tipo, comida: (o ? o.fuera_de_casa : it.fuera_de_casa) ? 'libre o fuera de casa' : r?.nombre, cambiado: !!o, nota: notaDe(notas, p.id, it, o) || undefined}; }),
      feedback: sin(await rango('meal_feedback', p.id)), diario: sin(await rango('daily_logs', p.id)), peso: sin(await rango('weight_log', p.id)),
      medidas: sin(opcional(await db.from('medidas').select('*').eq('user_id', p.id).gte('fecha', de).lte('fecha', ha).order('fecha')) || []),
      deporte: (await rango('sport_days', p.id)).map(x => x.fecha),
      ciclo: ok(await db.from('cycle_log').select('inicio, fin').eq('user_id', p.id).gte('inicio', de).lte('inicio', ha))});
  }
  descargar(JSON.stringify(out, null, 1), `informe-${de}-${ha}.txt`, 'text/plain');
}
if (typeof module !== 'undefined') module.exports = {pistas};
