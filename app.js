const VERSION = 16;
const db = supabase.createClient('https://abtwcbyxcvspzwavkrfx.supabase.co','sb_publishable_V7l4UthBhWabwHA6o1JjLA_XL4hjIkH');
const TOKEN = 'sb-abtwcbyxcvspzwavkrfx-auth-token';

const $ = s => document.querySelector(s);
const todos = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const main = h => $('#m').innerHTML = h;
const ok = ({data, error}) => { if (error) throw error; return data; };
// Tablas de la versión 10: si aún no se ha ejecutado su SQL, devuelve null y el resto de la app sigue funcionando
const sinTabla = e => ['42P01','PGRST205'].includes(e?.code);
const opcional = r => sinTabla(r.error) ? null : ok(r);
// Enlace a la elaboración (versión 12): si aún no se ha ejecutado su SQL, la receta se guarda sin él
const sinColumna = e => ['PGRST204','42703'].includes(e?.code);
const FALTA_ENLACE = 'falta ejecutar base-de-datos-v14.sql en Supabase para guardar los enlaces.';
const enlaceValido = s => typeof s === 'string' && /^https?:\/\/[^\s]+$/i.test(s.trim()) ? s.trim() : null;
const elaboracion = r => enlaceValido(r?.enlace) ? `<a class="btn sec" style="margin-top:10px" href="${esc(enlaceValido(r.enlace))}" target="_blank" rel="noopener noreferrer">Ver elaboración</a>` : '';
let faltaEnlace = false;
async function conEnlace(datos, enviar) {
  faltaEnlace = false;
  const r = await enviar(datos);
  if (!('enlace' in datos) || !sinColumna(r.error)) return r;
  const {enlace, ...resto} = datos;
  faltaEnlace = !!enlace;
  return enviar(resto);
}
const NAV = {hoy:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.500 19 5"/>',
  semana:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  diario:'<path d="M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2zM9 7h6M9 11h6"/>',
  compra:'<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  progreso:'<path d="M4 20h16M6 16l4-5 4 3 5-8"/>'};
const TIPOS = ['desayuno','media_manana','comida','merienda','cena'];
const label = t => t === 'media_manana' ? 'media mañana' : t;
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const norm = s => s.trim().toLowerCase();

// ---------- Avisos ----------
let relojAviso;
function aviso(texto, error) {
  const t = $('#t');
  t.textContent = texto; t.className = error ? 'error' : ''; t.hidden = false;
  clearTimeout(relojAviso); relojAviso = setTimeout(() => t.hidden = true, error ? 6000 : 2200);
}
const sinRed = e => !navigator.onLine || /failed to fetch|load failed|networkerror|network request/i.test(e?.message);
const motivo = e => sinTabla(e) ? 'falta actualizar la base de datos (archivo base-de-datos-v14.sql).' : sinRed(e) ? 'no hay conexión.' : e?.code === '42501' || e?.code === 'PGRST301' ? 'la sesión aún no se ha renovado. Prueba otra vez en unos segundos.' : (e?.message || 'error desconocido');
const fail = e => { console.error(e); aviso('No se ha podido completar: ' + motivo(e), true); };
$('#t').onclick = () => $('#t').hidden = true;
const banda = h => { $('#a').innerHTML = h || ''; $('#a').hidden = !h; };
const sinConexion = () => banda('Sin conexión: ves los últimos datos guardados');

// ---------- Datos guardados en el móvil ----------
const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const vistas = () => Object.keys(localStorage).filter(k => k.startsWith('v:'));
function guardarLocal(k, d) {
  const texto = JSON.stringify(d);
  try { localStorage.setItem(k, texto); }
  catch { vistas().forEach(x => localStorage.removeItem(x)); try { localStorage.setItem(k, texto); } catch {} }
}
const guardarVista = (clave, d) => guardarLocal('v:' + clave, {t: Date.now(), d});
// Limpieza: copias de versiones anteriores y pantallas de hace más de 14 días
for (const k of Object.keys(localStorage)) if (k.startsWith('datos:') || (k.startsWith('v:') && !(leer(k)?.t > Date.now() - 12096e5))) localStorage.removeItem(k);

// ---------- Sesión ----------
const yo = () => localStorage.getItem('uid');
const haySesion = () => {
  const s = leer(TOKEN);
  if (s?.user?.id) localStorage.setItem('uid', s.user.id);
  return !!(s && yo());
};
db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && yo()) setTimeout(login); });

// ---------- Catálogo: guardado en el móvil y refrescado por detrás ----------
let recetas = leer('v:recetas')?.d || [], recetasV = 0, recetasT = 0, recetasP = null;
function cargarRecetas(forzar) {
  const pedir = () => recetasP ||= (async () => {
    try {
      const d = ok(await db.from('meals').select('*, meal_ingredients(*)').order('nombre'));
      if (JSON.stringify(d) !== JSON.stringify(recetas)) { recetas = d; recetasV++; }
      recetasT = Date.now(); guardarVista('recetas', d);
    } finally { recetasP = null; }
  })();
  if (forzar || !recetas.length) return forzar && recetasP ? recetasP.catch(() => {}).then(pedir) : pedir();
  if (Date.now() - recetasT > 3e5) { const v = recetasV; pedir().then(() => { if (v !== recetasV) refrescar(); }, () => {}); }
}
const receta = id => recetas.find(r => r.id === id);
const activas = () => recetas.filter(r => r.tipos_comida.length);
const vale = (r, t) => r.tipos_comida.includes(t) || (t === 'media_manana' && r.tipos_comida.includes('merienda'));

// ---------- Pantallas ----------
// Muestra al momento lo guardado, pide lo nuevo por detrás y solo repinta si algo ha cambiado.
// «turno» descarta las respuestas que llegan cuando ya se ha cambiado de pantalla.
let turno = 0, vista = '', pintado = '', actual = null, ultimaCarga = 0, diaAbierto = iso(new Date());
const escribiendo = () => { const a = document.activeElement; return a?.closest?.('#m') && a.matches('select,textarea,input:not([type=checkbox]):not([type=file])'); };
const sinGuardar = () => todos('#m input:not([type=checkbox]):not([type=file]),#m textarea').some(x => x.value !== x.defaultValue)
  || todos('#m select').some(s => { const d = [...s.options].findIndex(o => o.defaultSelected); return s.selectedIndex !== Math.max(d, 0); });

async function ver(clave, cargar, pintar, {fresco, borrador} = {}) {
  const n = ++turno, repite = vista === clave, op = {borrador};
  actual = () => ver(clave, cargar, pintar, op);
  const dibujar = d => {
    const y = vista === clave ? scrollY : 0;
    vista = clave; pintado = JSON.stringify(d) + recetasV; pintar(d); scrollTo(0, y);
  };
  const previo = leer('v:' + clave)?.d;
  if (!repite) {
    banda('');
    if (previo) dibujar(previo);
    else { vista = clave; scrollTo(0, 0); main(navigator.onLine ? '<div class="carga"><i></i>Cargando…</div>' : '<p class="muted">Sin conexión. Esta pantalla aún no está guardada en el móvil; se cargará sola al recuperar la conexión.</p>'); }
  }
  if (!navigator.onLine && previo) sinConexion();
  const lento = setTimeout(() => { if (n === turno && navigator.onLine) banda(previo ? 'Conexión lenta: ves los últimos datos guardados' : 'La conexión va lenta…'); }, 6000);
  try {
    const d = await cargar();
    if (n !== turno) return;
    banda(''); ultimaCarga = Date.now(); guardarVista(clave, d);
    if (!fresco && previo && pintado === JSON.stringify(d) + recetasV) return;
    const aplicar = () => {
      if (n !== turno) return;
      if (!fresco && escribiendo()) return void document.activeElement.addEventListener('focusout', () => setTimeout(aplicar, 400), {once: true});
      if (fresco || borrador || !previo || !sinGuardar()) dibujar(d);
    };
    aplicar();
  } catch (e) {
    if (n !== turno) return;
    console.error(e);
    if (previo) return sinRed(e) ? sinConexion() : banda('No se han podido actualizar los datos: ' + esc(motivo(e)));
    banda('');
    main(`<h1>Sin datos</h1><p class="muted">No se ha podido cargar: ${esc(motivo(e))}</p><button id="re">Reintentar</button>`);
    vista = ''; $('#re').onclick = () => route();
  } finally { clearTimeout(lento); }
}
let escrituras = 0;
const refrescar = () => { if (actual && !escrituras) actual(); };
// Toda escritura descarta las lecturas en curso, para que un dato antiguo no tape el cambio
async function escribir(fn) {
  turno++; escrituras++;
  try {
    if (!navigator.onLine) throw Error('Failed to fetch');
    return await fn();
  } finally { escrituras--; }
}
// Botón ocupado mientras trabaja: evita pulsaciones dobles
async function ocupado(b, fn, texto = 'Guardando…') {
  const antes = b.textContent;
  b.disabled = true; b.textContent = texto;
  try { return await fn(); } catch (e) { fail(e); }
  finally { b.disabled = false; b.textContent = antes; }
}
// Pantallas que no se refrescan solas (editor, propuesta…)
function fija(nombre, h) { turno++; actual = null; vista = nombre; banda(''); main(h); scrollTo(0, 0); }

function login() {
  localStorage.removeItem('uid');
  $('#n').hidden = true;
  fija('login', '<h1>Menús</h1><input id="e" type="email" placeholder="Email" autocomplete="username"><input id="p" type="password" placeholder="Contraseña" autocomplete="current-password"><button id="b">Entrar</button>');
  $('#p').onkeydown = e => { if (e.key === 'Enter') $('#b').click(); };
  $('#b').onclick = e => ocupado(e.target, async () => {
    const {data, error} = await db.auth.signInWithPassword({email: $('#e').value.trim(), password: $('#p').value});
    if (error) return aviso(sinRed(error) ? 'No hay conexión.' : 'Email o contraseña incorrectos.', true);
    const id = data.user.id;
    if (localStorage.getItem('ultimo') !== id) { vistas().forEach(k => localStorage.removeItem(k)); recetas = []; }
    localStorage.setItem('ultimo', id); localStorage.setItem('uid', id);
    route();
  }, 'Entrando…');
}

// ---------- Catálogo ----------
let elegidas = null; // recetas marcadas para borrar; null = no se está eligiendo
const catalogo = op => { elegidas = null; return ver('catalogo', async () => { await cargarRecetas(true); return recetas.length; }, pintarCatalogo, op); };
function pintarCatalogo() {
  const retiradas = recetas.filter(r => !r.tipos_comida.length);
  const porConcretar = recetas.map(r => ({r, c: concretar(r)})).filter(x => x.c);
  main(`<h1>Catálogo</h1><small>${activas().length} recetas</small>${porConcretar.length ? `<div class="card"><b>Quitar repetidos de la compra</b><small>${cuantos(porConcretar.length, 'receta lleva', 'recetas llevan')} ingredientes como «fruta», «verduras» o «claras», que salen en la compra junto a otros casi iguales. Se cambian por productos concretos; el plato sigue siendo el mismo.</small><details><summary>Ver los cambios</summary>${porConcretar.map(({r, c}) => `<p style="margin:10px 0 0">${esc(r.nombre)}${c.cambios.map(([de, a]) => `<br><small>${esc(de)} → ${esc(a)}</small>`).join('')}</p>`).join('')}</details><button id="co">Cambiar ${cuantos(porConcretar.length, 'receta', 'recetas')}</button></div>` : ''}<label class="btn">Importar JSON<input id="f" type="file" accept=".json,application/json" hidden></label><button id="x">Exportar recetas</button><button id="nr">Nueva receta</button><button class="sec" id="eb">Elegir recetas para borrar</button><div id="prev"></div><div class="row" id="bb" style="position:sticky;top:calc(8px + env(safe-area-inset-top));z-index:2" hidden><button class="sec" id="ca">Cancelar</button><button class="mal" id="bv"></button></div><input id="q" placeholder="Buscar receta"><div id="l" style="display:grid;gap:8px"></div>`);
  const ficha = m => elegidas ? `<label class="card" style="display:flex;flex-direction:row;align-items:center;gap:12px;margin:0"><input type="checkbox" style="flex:none" data-b="${m.id}" ${elegidas.has(String(m.id)) ? 'checked' : ''}><span>${esc(m.nombre)}<br><small>${m.tipos_comida.map(label).join(', ') || 'retirada'}</small></span></label>` : `<details class="card"><summary>${esc(m.nombre)}</summary><small>${m.tipos_comida.map(label).join(', ')}</small>${m.meal_ingredients.map(i =>
    `<div>${esc(i.nombre)} <small>${[i.p1_normal, i.p2_normal].map(v => v ?? '—').join(' / ')} ${esc(i.unidad)} ${esc(i.nota)}${i.p2_estimada ? ' (2.ª estimada)' : ''}</small></div>`).join('')}${elaboracion(m)}<div class="row" style="margin-top:10px"><button data-e="${m.id}">Editar</button><button class="mal" data-d="${m.id}">Borrar</button></div></details>`;
  const paint = () => { const q = norm($('#q').value), sel = l => l.filter(m => norm(m.nombre).includes(q)).map(ficha).join(''), r = sel(retiradas);
    $('#l').innerHTML = sel(activas()) + (r ? `<small>Retiradas: no salen en los menús. Para recuperar una, edítala y marca un tipo de comida.</small>${r}` : ''); };
  const barra = () => { $('#bb').hidden = !elegidas; $('#eb').hidden = !!elegidas; $('#bv').disabled = !elegidas?.size; $('#bv').textContent = elegidas?.size ? `Borrar ${elegidas.size}` : 'Marca alguna'; };
  $('#q').oninput = paint; paint(); barra();
  $('#eb').onclick = () => { elegidas = new Set(); paint(); barra(); };
  $('#ca').onclick = () => { elegidas = null; paint(); barra(); };
  $('#bv').onclick = async e => { await quitarRecetas([...elegidas].map(id => recetas.find(r => String(r.id) === id)).filter(Boolean), e.target); if ($('#bb')) barra(); };
  $('#l').onchange = e => { const id = e.target.dataset.b; if (!id || !elegidas) return; e.target.checked ? elegidas.add(id) : elegidas.delete(id); barra(); };
  if ($('#co')) $('#co').onclick = async e => {
    await ocupado(e.target, async () => { await escribir(() => guardarConcretadas(porConcretar)); aviso('Recetas cambiadas'); });
    catalogo({fresco: true});
  };
  $('#nr').onclick = () => editar();
  $('#l').onclick = e => {
    const {e: ed, d} = e.target.dataset, r = id => recetas.find(r => String(r.id) === id);
    if (ed) editar(r(ed)); else if (d) quitarRecetas([r(d)], e.target);
  };
  $('#x').onclick = () => exportar(activas());
  $('#f').onchange = e => e.target.files[0] && preview(e.target.files[0], recetas).catch(fail);
}

async function preview(file, list) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw Error('el archivo no es un JSON válido.'); }
  if (Array.isArray(data?.meals)) throw Error('esto es una copia completa. Se restaura desde Perfil.');
  if (!Array.isArray(data?.recetas)) throw Error('el archivo no tiene una lista de recetas.');
  turno++; actual = null;
  const seen = new Set(list.map(m => norm(m.nombre))), nuevas = [], enlazar = [];
  let dup = 0, bad = 0;
  for (const r of data.recetas) {
    if (!r.nombre?.trim() || !r.tipos_comida?.length || !r.tipos_comida.every(t => TIPOS.includes(t)) || !Array.isArray(r.ingredientes) || !r.ingredientes.every(i => i.nombre)) bad++;
    else if (seen.has(norm(r.nombre))) {
      dup++;
      const ya = list.find(m => norm(m.nombre) === norm(r.nombre));
      if (ya && !ya.enlace && enlaceValido(r.enlace)) enlazar.push({id: ya.id, enlace: enlaceValido(r.enlace)});
    }
    else { seen.add(norm(r.nombre)); nuevas.push(r); }
  }
  $('#prev').innerHTML = `<div class="card">Nuevas: ${nuevas.length}. Duplicadas: ${dup}. Con errores: ${bad}.${enlazar.length ? ` Repetidas a las que se añade el enlace: ${enlazar.length}.` : ''}<br><small>${nuevas.map(r => esc(r.nombre)).join('<br>')}</small>${nuevas.length || enlazar.length ? `<button id="ok">${nuevas.length ? 'Guardar las nuevas' : 'Añadir los enlaces'}</button>` : ''}</div>`;
  if (nuevas.length || enlazar.length) $('#ok').onclick = async e => {
    await ocupado(e.target, () => escribir(async () => { let falta = false;
      for (const r of nuevas) { await guardar(r); falta ||= faltaEnlace; }
      for (const x of enlazar) {
        const {error} = await db.from('meals').update({enlace: x.enlace}).eq('id', x.id);
        if (sinColumna(error)) { falta = true; break; }
        if (error) throw error;
      }
      falta ? aviso(`${nuevas.length ? 'Recetas guardadas sin enlace' : 'Enlaces sin guardar'}: ${FALTA_ENLACE}`, true) : aviso(nuevas.length ? 'Recetas guardadas' : 'Enlaces añadidos'); }));
    catalogo({fresco: true});
  };
}

async function guardar(r) {
  const {id} = ok(await conEnlace({nombre: r.nombre.trim(), tipos_comida: r.tipos_comida, origen: r.origen,
    calorias: r.calorias, proteinas_g: r.macros?.proteinas_g, hidratos_g: r.macros?.hidratos_g, grasas_g: r.macros?.grasas_g, enlace: enlaceValido(r.enlace)},
    x => db.from('meals').insert(x).select().single()));
  const rows = r.ingredientes.map(i => {
    const row = {meal_id: id, nombre: i.nombre, unidad: i.unidad, categoria: i.categoria_compra ?? null, p2_estimada: !!i.persona_2_estimada};
    const notas = i.nota ? [i.nota] : [];
    for (const [p, k] of [[1,'persona_1'], [2,'persona_2']]) for (const d of ['normal','deporte']) {
      const v = i.cantidades?.[k]?.[d] ?? null;
      row[`p${p}_${d}`] = typeof v === 'number' ? v : null;
      if (typeof v === 'string') notas.push(`P${p}: ${v}`);
    }
    row.nota = notas.join('; ') || null;
    return row;
  });
  const {error} = await db.from('meal_ingredients').insert(rows);
  if (error) { await db.from('meals').delete().eq('id', id); throw error; }
}

function descargar(texto, nombre, type = 'application/json') {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([texto], {type}));
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function exportar(list) {
  const out = list.map(m => ({nombre: m.nombre, tipos_comida: m.tipos_comida, origen: m.origen, enlace: m.enlace ?? null, calorias: m.calorias,
    macros: {proteinas_g: m.proteinas_g, hidratos_g: m.hidratos_g, grasas_g: m.grasas_g},
    ingredientes: m.meal_ingredients.map(i => ({nombre: i.nombre, unidad: i.unidad, categoria_compra: i.categoria, nota: i.nota, persona_2_estimada: i.p2_estimada,
      cantidades: {persona_1: {normal: i.p1_normal, deporte: i.p1_deporte}, persona_2: {normal: i.p2_normal, deporte: i.p2_deporte}}}))}));
  descargar(JSON.stringify({version: 1, recetas: out}, null, 1), 'copia-catalogo.json');
}

// ---------- Perfil ----------
const perfil = op => ver('perfil', async () => ok(await db.from('profiles').select('*').eq('id', yo()).single()), pintarPerfil, op);
function pintarPerfil(p) {
  main(`<h1>Perfil</h1><label>Nombre<input id="no" value="${esc(p.nombre)}"></label><label>Objetivo<input id="ob" value="${esc(p.objetivo)}"></label><label><input id="ci" type="checkbox" ${p.registra_ciclo ? 'checked' : ''}> Registrar el ciclo menstrual</label><button id="g">Guardar</button>
  <div class="card"><b>Copia de seguridad</b><small>Descarga todos los datos de los dos. Guárdala de vez en cuando.</small><button class="sec" id="cc">Descargar copia completa</button><label class="btn sec">Restaurar una copia<input id="rc" type="file" accept=".json,application/json" hidden></label><div id="prev"></div></div>
  <button class="sec" id="s">Cerrar sesión</button>`);
  $('#g').onclick = e => ocupado(e.target, async () => {
    const datos = {nombre: $('#no').value, objetivo: $('#ob').value, registra_ciclo: $('#ci').checked};
    await escribir(async () => ok(await db.from('profiles').update(datos).eq('id', p.id)));
    aviso('Guardado'); perfil({fresco: true});
  });
  $('#cc').onclick = e => ocupado(e.target, copiaCompleta, 'Preparando…');
  $('#rc').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) previaRestaurar(f).catch(fail); };
  $('#s').onclick = async e => {
    if (Object.keys(localStorage).some(k => k.startsWith('borrador:')) && !confirm('Hay cambios del diario sin guardar y se perderán. ¿Cerrar sesión?')) return;
    e.target.disabled = true;
    await Promise.race([db.auth.signOut().catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
    localStorage.clear(); location.replace(location.pathname);
  };
}

// ---------- Navegación ----------
function route() {
  if (!haySesion()) return login();
  diaAbierto = iso(new Date()); viendo = null;
  const v = location.hash.slice(1) || 'hoy';
  const tabs = ['hoy','semana','diario','compra','progreso'];
  const on = tabs.includes(v) ? v : /^(dia|semana)=/.test(v) ? 'semana' : v === 'compra=1' || v === 'habituales' ? 'compra' : v === 'ciclo' ? 'diario' : 'progreso';
  $('#n').hidden = false;
  $('#n').innerHTML = tabs.map(t => `<a href="#${t}" class="${t === on ? 'on' : ''}"><svg viewBox="0 0 24 24">${NAV[t]}</svg>${t[0].toUpperCase() + t.slice(1)}</a>`).join('');
  if (v === 'catalogo') return catalogo();
  if (v === 'perfil') return perfil();
  if (v === 'ciclo') return ciclo();
  if (v === 'habituales') return habituales();
  if (v.startsWith('semana')) return semana(v === 'semana=1' ? 1 : 0);
  if (v.startsWith('dia=')) return dia(v.slice(4));
  if (v === 'diario') return diario();
  if (v.startsWith('compra')) return compra(v === 'compra=1' ? 1 : 0);
  if (on === 'progreso') return progreso();
  return dia(iso(new Date()));
}
addEventListener('hashchange', route);
// Pulsar un enlace a la pantalla en la que ya se está también la abre (p. ej. salir del editor)
addEventListener('click', e => { const a = e.target.closest?.('a[href^="#"]'); if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); } });
addEventListener('online', () => { banda(''); refrescar(); });
addEventListener('offline', () => { if (actual) sinConexion(); });
// Al volver a la app: si ha cambiado el día, se abre el de hoy; si no, se piden los datos nuevos
function volver() {
  if (document.visibilityState !== 'visible' || !actual) return;
  if (diaAbierto !== iso(new Date())) {
    const otroDia = vista.startsWith('diario:') && vista !== 'diario:' + diaAbierto;
    diaAbierto = iso(new Date());
    return otroDia ? refrescar() : route();
  }
  if (Date.now() - ultimaCarga > 15000) refrescar();
}
document.addEventListener('visibilitychange', () => { volver(); if (document.visibilityState === 'visible') registro?.update().catch(() => {}); });
addEventListener('pageshow', e => { if (e.persisted) volver(); });

let registro;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(r => registro = r).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    const c = (await caches.keys()).filter(k => k.startsWith('menus-v')).map(k => +k.slice(7));
    if (Math.max(...c) > VERSION) { $('#u').hidden = false; $('#u').onclick = () => location.reload(); }
  });
}
route();
