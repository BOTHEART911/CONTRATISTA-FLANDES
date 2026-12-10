/* ============================================================
   CONTRATISTA-FLANDES · CIERRE DE DICIEMBRE (10/12/2026)

   Qué hace (dictado por Oss, Diciembre1210.gs del CORE):
     · El aviso pedagógico de diciembre por grupo (penúltima, última,
       atrasado) en el inicio, en ESTADO DE CUENTA y en INGRESAR CUENTA,
       con VOZ: la misma de Inworld de siempre (kit/insights.js) y, si no
       responde, la del teléfono, sin avisar.
     · La voz habla sola UNA vez por aviso y por día, y solo si la persona
       ya tocó la app (los navegadores no dejan sonar sin un toque). Nunca
       un audio corta a otro. Se puede escuchar de nuevo, detener o apagar
       la voz automática; el apagado se recuerda en el teléfono.
     · La fecha de radicación AUTOMÁTICA de la penúltima y la última cuenta,
       con la misma regla del CORE (el CORE la vuelve a poner al guardar).
   Sin viajes nuevos: el aviso llega en el inicio, en seguimiento y en
   cuentaEstado.

   Uso:
     DICIEMBRE.tarjeta(aviso)          -> nodo (o null) con el aviso y su voz
     DICIEMBRE.fechaAuto(ra, fin)      -> 'dd/mm/aaaa' o ''
     DICIEMBRE.decir(clave, texto)     -> habla una vez al día por clave
     DICIEMBRE.hablar(texto) / parar()
   ============================================================ */
(function () {
  'use strict';
  var K = window.KIT;
  if (!K) return;

  var LLAVE = 'contratista.diciembre.voz';

  function prefs() { try { return K.guardar.leer(LLAVE, null) || {}; } catch (e) { return {}; } }
  function guardarPrefs(o) { try { K.guardar.escribir(LLAVE, o); } catch (e) {} }
  function hoyClave() { var d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }

  /* ══════════════ la voz ══════════════ */
  var oyentes = [], local = false;
  function avisar() { var s = suena(); oyentes.forEach(function (f) { try { f(s); } catch (e) {} }); }
  function R() { return K.piezas.insights && K.piezas.insights.voz; }
  function suena() { var r = R(); return local || !!(r && r.suena && r.suena()); }

  function vozTelefono(t) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(t);
      var vs = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < vs.length; i++) if (/^es/i.test(vs[i].lang)) { u.voice = vs[i]; if (/CO|419|US|MX/.test(vs[i].lang)) break; }
      u.lang = (u.voice && u.voice.lang) || 'es-CO';
      u.onend = u.onerror = function () { local = false; avisar(); };
      local = true; avisar();
      window.speechSynthesis.speak(u);
    } catch (e) { local = false; avisar(); }
  }

  function parar() {
    try { var r = R(); if (r) r.parar(); } catch (e) {}
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
    local = false; avisar();
  }

  /** Lee el texto: Inworld si está configurada y responde a tiempo; si no, la voz del teléfono. */
  function hablar(t) {
    t = String(t || '').trim();
    if (!t) return;
    parar();
    var r = R(), ins = K.piezas.insights;
    if (!r || !ins || !ins.vozDisponible) { vozTelefono(t); return; }
    var listo = false;
    var reloj = setTimeout(function () { if (!listo) { listo = true; vozTelefono(t); } }, 1500);
    ins.vozDisponible().then(function (vc) {
      if (listo) return;
      listo = true; clearTimeout(reloj);
      if (!vc || !vc.configurada) { vozTelefono(t); return; }
      r.hablar(t, function () { avisar(); }, { respaldo: vozTelefono, espera: 4000 });
      avisar();
    }, function () { if (!listo) { listo = true; clearTimeout(reloj); vozTelefono(t); } });
  }

  /** Habla sola UNA vez al día por clave, si la persona ya tocó la app y no apagó la voz. */
  function decir(clave, t) {
    var p = prefs();
    if (p.apagada) return false;
    var ua = navigator.userActivation;
    if (ua && !ua.hasBeenActive) return false;
    p.dichas = p.dichas || {};
    if (p.dichas[clave] === hoyClave()) return false;
    if (suena()) return false;   /* un audio nunca corta a otro */
    p.dichas[clave] = hoyClave();
    /* lo viejo se olvida: solo se guardan las claves de hoy */
    for (var k in p.dichas) if (p.dichas[k] !== hoyClave()) delete p.dichas[k];
    guardarPrefs(p);
    hablar(t);
    return true;
  }

  /**
   * 10/12 · Habla sola UNA vez por clave para siempre (la cuenta anticipada: una vez por
   * cuenta, no en cada obligación ni cada día). Mismas reglas: tras el primer toque, sin
   * cortar otro audio y respetando el apagado. Se recuerdan las últimas 40 claves.
   */
  function decirUnaVez(clave, t) {
    var p = prefs();
    if (p.apagada) return false;
    var ua = navigator.userActivation;
    if (ua && !ua.hasBeenActive) return false;
    p.unaVez = p.unaVez || [];
    if (p.unaVez.indexOf(clave) >= 0) return false;
    if (suena()) return false;
    p.unaVez.push(clave);
    if (p.unaVez.length > 40) p.unaVez = p.unaVez.slice(-40);
    guardarPrefs(p);
    hablar(t);
    return true;
  }
  function oir(fn) { if (typeof fn === 'function') oyentes.push(fn); }

  /* ══════════════ la tarjeta del aviso ══════════════ */
  var ICONO = { ultima: 'calendario', penultima: 'calendario', atrasado: 'vencido' };

  function tarjeta(a, opc) {
    if (!a || !a.titulo) return null;
    opc = opc || {};
    var cerrado = a.fase === 'cerrado';
    var c = K.nodo(
      '<section class="dic' + (a.grupo === 'atrasado' || cerrado ? ' dic--urge' : '') + '" aria-label="Cierre de diciembre">' +
      '  <p class="dic__eti">' + K.icono(cerrado ? 'candado' : (ICONO[a.grupo] || 'calendario'), 14) + ' Cierre de diciembre</p>' +
      '  <h3 class="dic__t"></h3>' +
      '  <p class="dic__p"></p>' +
      '  <div class="dic__acc"></div>' +
      '</section>');
    c.querySelector('.dic__t').textContent = a.titulo;
    c.querySelector('.dic__p').textContent = a.texto;
    var acc = c.querySelector('.dic__acc');
    var bV = K.nodo('<button type="button" class="kit-btn kit-btn--plano dic__voz"></button>');
    function pintar(s) {
      bV.innerHTML = K.icono(s ? 'parar' : 'altavoz', 16) + '<span>' + (s ? 'Detener' : 'Escuchar') + '</span>';
      bV.setAttribute('aria-label', s ? 'Detener la voz' : 'Escuchar el aviso');
    }
    pintar(suena());
    oyentes.push(function (s) { if (document.body.contains(bV)) pintar(s); });
    bV.addEventListener('click', function () { K.vibrar && K.vibrar(8); if (suena()) parar(); else hablar(a.titulo + '. ' + a.texto); });
    acc.appendChild(bV);
    if (opc.ir) {
      var bI = K.nodo('<button type="button" class="kit-btn kit-btn--marca"></button>');
      bI.innerHTML = K.icono(opc.ir.icono || 'adelante', 16) + '<span></span>';
      bI.querySelector('span').textContent = opc.ir.texto;
      bI.addEventListener('click', function () { parar(); opc.ir.accion(); });
      acc.appendChild(bI);
    }
    var p = prefs();
    var bA = K.nodo('<button type="button" class="dic__apagar"></button>');
    function pintarA() { bA.textContent = prefs().apagada ? 'Leer los avisos en voz alta' : 'No leer en voz alta'; }
    bA.addEventListener('click', function () { var q = prefs(); q.apagada = !q.apagada; guardarPrefs(q); if (q.apagada) parar(); pintarA(); });
    pintarA();
    c.appendChild(bA);
    /* la voz habla sola una vez al día por aviso (después del primer toque) */
    if (!p.apagada && opc.hablar !== false) setTimeout(function () { if (document.body.contains(c)) decir(a.clave || a.titulo, a.titulo + '. ' + a.texto); }, 600);
    return c;
  }

  /* ══════════════ la fecha automática (la misma regla del CORE) ══════════════ */
  function aFecha(t) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(t || '').trim());
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }
  function dmy(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function mas(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }

  function fechaAuto(ra, finTxt) {
    if (!ra || !ra.tipo) return '';
    var fin = aFecha(finTxt), hoy = aFecha(ra.hoy);
    if (!fin || !hoy) return '';
    var saltar = ra.saltar || [];
    var habil = function (d) { var w = d.getDay(); return w !== 0 && w !== 6 && saltar.indexOf(dmy(d)) < 0; };
    var sig = function (d) { var x = mas(d, 1); for (var i = 0; i < 40 && !habil(x); i++) x = mas(x, 1); return x; };
    var hoyH = habil(hoy) ? hoy : sig(hoy);
    var desde = aFecha(ra.finDesde), el = aFecha(ra.radicarEl), tope = aFecha(ra.tope);
    var r;
    if (desde && el && fin >= desde) r = el;
    else if (ra.tipo === 'ultima' && fin < hoy) r = hoyH;
    else r = sig(fin);
    if (r < hoyH) r = hoyH;
    if (tope && r > tope) r = (el && el >= hoyH && el <= tope) ? el : hoyH;
    return dmy(r);
  }

  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function largo(t) { var d = aFecha(t); return d ? DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()] : t; }

  window.DICIEMBRE = { tarjeta: tarjeta, fechaAuto: fechaAuto, decir: decir, decirUnaVez: decirUnaVez, hablar: hablar, parar: parar, suena: suena, oir: oir, largo: largo };
}());
