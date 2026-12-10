/* ============================================================
   CONTRATISTA-FLANDES · ESTADO DE CUENTA (seguimiento)
   Ecosistema Flandes · Fase 4, entrega 4.7

   Lo que en la app vieja eran SEIS botones sueltos del menú y
   ninguno era una vista:

     ESTADO DE CUENTA ........ un cuadro de texto que se cerraba solo
     PLAN DE PAGOS ........... mandaba un WhatsApp; no enseñaba nada
     REPORTAR CUENTA ......... mandaba un WhatsApp; no enseñaba nada
     MI CUENTA DRIVE ......... abría Drive en otra pestaña, y solo si el
                               teléfono tenía la cuenta de Google con el
                               correo exacto
     RECIBIR EGRESOS ......... te los mandaba al teléfono por WhatsApp
     CERTIFICACIÓN CONTRATO .. bajaba un PDF a ciegas

   Aquí es UNA vista, de arriba abajo:
     1. el contrato: cuánto vale, cuánto te han pagado y cuánto falta;
     2. tu cuenta: la línea de tiempo INGRESADA → APROBADA → ORDEN DE PAGO →
        EGRESO → PAGADA con la fecha de cada paso, lo que te toca hacer
        (reportar la cuenta, reportar el plan de pagos, corregir) y los
        documentos de su carpeta, vistos y descargados DENTRO de la app;
     3. el plan de pagos del contrato como tabla;
     4. los egresos registrados (8.1: sin descarga aparte; el comprobante
        de cada egreso ya queda en MI CUENTA DRIVE de su cuenta);
     5. la certificación del contrato, que se abre en el visor.

   Por qué dos llamadas y no una (medido el 22/09, no supuesto)
     Todo junto eran 4 a 5 s de servidor más 2 a 3 de viaje. Se piden
     A LA VEZ: 'seguimiento' (lo de CUENTAS, pinta la vista entera) y
     'seguimientoHistoria' (lo de las bitácoras: quién aprobó, las
     devoluciones con su motivo, el neto pagado), que llega después y
     completa. Y además se piden por detrás en cuanto se pinta el
     inicio: al tocar la tarjeta, normalmente ya están.

   Pareja de estilos: la sección "seguimiento" de styles.css
   ============================================================ */
(function () {
  'use strict';

  /* 19/11 (Oss) · CERRADA en la hoja = plan de pagos aceptado: esa palabra no se le muestra al contratista */
  function estadoVer(e) { return String(e || '').trim().toUpperCase() === 'CERRADA' ? 'PLAN ACEPTADO' : e; }


  var K = window.KIT;
  var app = K.id('app');

  var S = null;            /* lo que respondió 'seguimiento', ya mezclado */
  var GUIA = null;         /* 28/09 · {informe, corregida, errores} tras guardar la cuenta */
  var SEL = 0;             /* el informe que se está mirando */
  var CAJA = null;         /* la vista pintada */
  var CACHE = null;        /* {en, seg, hist} las dos promesas en vuelo */
  var FRESCO_MS = 60000;   /* lo precargado vale un minuto */
  var DOCS = {};           /* informe -> lista de documentos de su carpeta */
  var CERT = null;         /* la última certificación generada */
  var ULTIMO = null;       /* 4.9: lo último que llegó, aunque la vista no se haya abierto */

  /* ══════════════ las dos llamadas ══════════════ */

  /* 29/09 · La precarga del inicio va de FONDO (kit.js): espera a que el
     inicio termine lo suyo y, si la persona toca otra tarjeta antes de que
     salga, se descarta sin llegar al servidor. Medido: eran las dos lecturas
     más pesadas del ecosistema (2,5 y 3,1 s de servidor) y salían en CADA
     apertura, compitiendo con la vista a la que la persona iba de verdad.
     Si va al ESTADO DE CUENTA, la vista ADOPTA lo que ya estaba en camino. */
  function pedirTodo(forzar, fondo) {
    var ahora = Date.now();
    if (!forzar && CACHE && (ahora - CACHE.en) < FRESCO_MS) {
      if (!fondo && K.vista) { K.vista.adoptar(CACHE.segP); K.vista.adoptar(CACHE.histP); }
      return CACHE;
    }
    var c = { en: ahora };
    var op = { ms: 90000, fondo: !!fondo };
    c.seg = c.segP = K.pedir('seguimiento', { historia: false }, op);
    /* 30/09 · la historia es lo secundario de la vista: va DETRÁS de la
       principal (cola de fondo del kit) en vez de competir con ella en la
       fila de Apps Script. */
    c.histP = K.pedir('seguimientoHistoria', {}, { ms: 90000, fondo: true });
    c.hist = c.histP['catch'](function (e) {
      /* si se cortó al salir de la vista, la próxima entrada la vuelve a pedir */
      if (e && e.codigo === 'CANCELADA' && CACHE === c) CACHE = null;
      return null;
    });
    /* 4.9 · lo precargado también le sirve a la ayuda del inicio (quién
       aprobó, qué toca ahora) sin haber entrado a esta vista */
    c.seg.then(function (d) {
      ULTIMO = d;
      guardarVisto(d);   /* 18/11 */
      /* 19/11 · el inicio se entera de lo fresco sin otro viaje (app.js, inicio en vivo) */
      if (d && d.cuentas && d.cuentas.length) K.disparar('kit:cuentasResumen', d.cuentas.map(function (x) { return { informe: x.informe, estado: x.estado }; }));
      c.hist.then(function (h) { if (ULTIMO === d) { mezclar(h, d); guardarVisto(d); } });
    }, function () {});
    /* si la principal falla, no se guarda: la próxima vez se vuelve a pedir */
    c.seg['catch'](function () { if (CACHE === c) CACHE = null; });
    CACHE = c;
    return c;
  }

  function precargar() {
    try { pedirTodo(false, true); } catch (e) {}
  }

  /* ══════════════ textos (con sus tildes: los del CORE van sin ellas) ══════════════ */

  /* 4.9.2: el estado PRE-ORDEN no existe (se suprimió hace tiempo). El paso
     3 es la ORDEN DE PAGO. Va aquí de nuevo porque la 4.9.2 no llegó a
     subirse al repo: esta entrega la reemplaza. */
  var HITOS = ['Ingresada', 'Aprobada', 'Orden de pago', 'Egreso', 'Pagada'];

  function pesos(v) { return '$ ' + K.pesos(v || 0).replace(/^\$\s*/, ''); }

  function detalle(c) {
    var n = c.informe;
    var cta = 'Tu cuenta ' + n + (c.valor ? ' por ' + pesos(c.valor) : '');
    switch (c.estado) {
      /* 28/09 · con una cuenta por corregir, el borrador espera: una sola cosa que hacer */
      case 'BORRADOR':
      case 'EN PROCESO':
        if (S && S.porCorregir && S.porCorregir !== n) {
          return [c.estado === 'BORRADOR' ? 'Borrador' : 'A medio ingresar', 'Tu cuenta ' + S.porCorregir + ' fue devuelta: corrígela en CORREGIR CUENTA. Esta cuenta ' + n + ' queda guardada como está.'];
        }
        if (!c.accion) {
          return [c.estado === 'BORRADOR' ? 'Borrador' : 'A medio ingresar', 'Tu borrador de la cuenta ' + n + ' queda guardado. La ingresas cuando tu cuenta anterior termine su trámite.'];
        }
        return c.estado === 'BORRADOR'
          ? ['Borrador', 'Tu cuenta ' + n + ' está en borrador. Termínala en INGRESAR CUENTA y después repórtala a tu supervisor(a).']
          : ['A medio ingresar', 'Tu cuenta ' + n + ' quedó a medias. Vuelve a INGRESAR CUENTA para terminarla.'];
      case 'INGRESADA': return ['Ingresada', c.correccion
        ? cta + ' tiene la corrección guardada. Te falta reportarla: toca CORRECCIÓN para que tu supervisor(a) la vuelva a revisar.'
        : cta + ' está ingresada. Revisa tus documentos y repórtala para que la vea tu supervisor(a).'];
      case 'INCOMPLETA': return ['Incompleta', cta + ' quedó incompleta. Complétala en CORREGIR CUENTA y vuelve a reportarla.'];
      case 'REPORTADA': return ['Reportada', 'Ya reportaste la cuenta ' + n + '. Ahora la revisa tu supervisor(a).'];
      case 'REVISADA POR SUPERVISOR': return ['Revisada por tu supervisor(a)', 'Tu supervisor(a) ya revisó la cuenta ' + n + '. Está a la espera de la aprobación de la oficina de Contratación.'];
      case 'DEVUELTA': return ['Devuelta', cta + ' fue devuelta. Corrígela en CORREGIR CUENTA y vuelve a reportarla.'];
      case 'APROBADA': return ['Aprobada', cta + ' fue aprobada por la oficina de Contratación. Descarga tus documentos, unifícalos, súbelos al Plan de pagos del SECOP II y después reporta el plan de pagos.'];
      case 'PLAN DE PAGOS': return ['Plan de pagos reportado', 'Reportaste el plan de pagos de la cuenta ' + n + '. Falta que tu supervisor(a) lo acepte en el SECOP II.'];
      case 'CERRADA': return ['Plan de pagos aceptado', 'Tu supervisor(a) aceptó el plan de pagos de la cuenta ' + n + '. Falta la orden de pago de la oficina de Contabilidad.'];
      case 'ORDEN DE PAGO': return ['Orden de pago emitida', 'La orden de pago' + (c.orden ? ' N° ' + c.orden : '') + ' está emitida. Falta el egreso de la oficina de Tesorería.'];
      case 'EGRESO': return ['Egreso registrado', 'Tesorería registró el egreso' + (c.egreso ? ' N° ' + c.egreso : '') + '. Tu pago está en proceso.'];
      case 'PAGADA': return ['Pagada', cta + ' fue pagada' + (c.fechaPago ? ' el ' + c.fechaPago : '') + '.'];
      default: return [c.estado || 'Sin estado', 'Tu cuenta ' + n + ' está en estado ' + (c.estado || 'sin estado') + '.'];
    }
  }

  /* Lo que le toca hacer. El CORE decide QUÉ (tipo y botones); aquí solo
     se le pone la voz. */
  function textoAccion(a) {
    var n = a.informe;
    switch (a.tipo) {
      case 'ingresar': return ['Termina de ingresar tu cuenta ' + n, 'Todavía no la has radicado. Cuando la ingreses, vuelve aquí para reportarla.'];
      /* 28/09 · viene de una devolución: el CORE deja solo CORRECCIÓN y trae su texto */
      case 'reportarCuenta': if (a.botones && a.botones.length === 1 && a.botones[0].tipo === 'correccion') return [a.titulo || '', a.texto || ''];
        return ['Reporta tu cuenta ' + n, 'Antes de reportar, revisa que tus documentos estén completos (planilla, baucher de pago y los anexos que te pidieron) y revísalos uno a uno. Si tu cuenta ya había sido devuelta, con honestidad elige CORRECCIÓN: así la revisión va más rápido.'];
      case 'corregirCuenta': return [a.titulo && /Completa/.test(a.titulo) ? 'Completa tu cuenta ' + n : 'Corrige tu cuenta ' + n, a.texto || ''];
      case 'reportarPlan': return ['Reporta el plan de pagos de la cuenta ' + n, 'Antes de reportar, confirma en el SECOP II: 1) subiste la cuenta unificada al Plan de pagos, 2) la planilla quedó validada y 3) el estado dice «Enviado a la entidad». Al reportar pierdes el acceso a la carpeta de Drive; aquí en la app vas a seguir viendo y descargando tus documentos.'];
      case 'corregirPlan': return ['Tu supervisor(a) debe aceptar el plan de pagos de la cuenta ' + n, 'Si te pidieron corregir el plan de pagos y ya lo corregiste en el SECOP II siguiendo las indicaciones, avísale.'];
      /* 28/09 · ya avisó la corrección: una por cada pedido del supervisor */
      case 'esperarPlan': return ['Tu supervisor(a) está revisando el plan de pagos de la cuenta ' + n, 'Ya le avisaste. Si te pide otra corrección, aquí aparecerá de nuevo el botón REPORTAR CORRECCIÓN DEL PLAN.'];
      default: return [a.titulo || '', a.texto || ''];
    }
  }

  var BOTON = {
    'REPORTE INICIAL': 'REPORTE INICIAL', 'CORRECCION': 'CORRECCIÓN', 'REPORTAR CUENTA': 'REPORTAR CUENTA',
    'INGRESAR CUENTA': 'INGRESAR CUENTA', 'CORREGIR CUENTA': 'CORREGIR CUENTA',
    'REPORTAR PLAN DE PAGOS': 'REPORTAR PLAN DE PAGOS', 'REPORTAR CORRECCION DEL PLAN': 'REPORTAR CORRECCIÓN DEL PLAN'
  };

  /* ══════════════ mezcla de la historia (bitácoras) ══════════════ */

  function mezclar(h, X) {
    /* 4.9: mezcla sobre lo que se le pase (la precarga) o sobre la vista */
    var T = X || S;
    if (!h || !h.porInforme || !T) return;
    T.cuentas.forEach(function (c) {
      var x = h.porInforme[c.informe];
      if (!x) return;
      ['aprobada', 'aprobo', 'orden', 'fechaOrden', 'ordenQuien', 'egreso', 'egreso2', 'fechaEgreso', 'egresoQuien', 'fechaPago', 'pagoQuien', 'fuente', 'banco']
        .forEach(function (k) { if (!c[k] && x[k]) c[k] = x[k]; });
      if (!c.neto && x.neto) c.neto = x.neto;
      if ((x.devoluciones || []).length > (c.devoluciones || []).length) c.devoluciones = x.devoluciones;
      var fechas = [c.radicada, c.aprobada, c.fechaOrden, c.fechaEgreso, c.fechaPago];
      (c.hitos || []).forEach(function (p) { if (!p.fecha && c.hito >= p.n) p.fecha = fechas[p.n - 1] || ''; });
    });
    T.netoPagado = h.netoPagado || T.netoPagado;
    T.egresos = egresosDe(T.cuentas);
    T._historia = true;
  }

  function egresosDe(cuentas) {
    return cuentas.filter(function (c) { return !!c.egreso; }).map(function (c) {
      return { informe: c.informe, egreso: c.egreso, egreso2: c.egreso2, fecha: c.fechaEgreso, valor: c.valor, neto: c.neto, estado: c.estado, orden: c.orden, fechaPago: c.fechaPago };
    });
  }

  function cuentaSel() {
    if (!S) return null;
    for (var i = 0; i < S.cuentas.length; i++) if (S.cuentas[i].informe === SEL) return S.cuentas[i];
    return S.cuentas[S.cuentas.length - 1] || null;
  }

  /* ══════════════ la vista ══════════════ */

  function abrir(sub) {
    CAJA = K.nodo('<div class="kit-ancho vista seg"></div>');
    app.appendChild(CAJA);
    var c = pedirTodo(false);
    /* 29/09 · PRIMERO LO QUE SE VINO A HACER. Desde la tarjeta CERTIFICACIÓN
       CONTRATO (y en el contrato NOTIFICADO, que solo tiene eso) la persona
       esperaba ~4,5 s el estado de cuenta entero para ver un botón que no
       depende de él. Ahora la certificación sale YA y el resto llega detrás;
       al llegar, la vista se pinta completa y vuelve a llevarla a esa sección. */
    var zona = CAJA;
    if (sub === 'certificacion') {
      CAJA.appendChild(K.nodo('<section class="kit-tarjeta seg-cert" id="seg-certificacion"></section>'));
      pintarCert();
      zona = K.nodo('<div class="seg-espera"></div>');
      CAJA.appendChild(zona);
    }
    /* 18/11 · CABECERA ANTES QUE DATOS (regla 12). El viaje a Apps Script
       cuesta ~3 s aunque el CORE responda en 0,6 s: lo último que se vio en
       ESTE equipo se pinta al instante, solo para mirar (inerte, con
       "Actualizando…"), y al llegar lo fresco se repinta. Los botones
       (reportar, documentos) solo se pueden tocar con lo fresco. */
    var visto = sub === 'certificacion' ? null : leerVisto();
    if (visto) {
      S = visto; S._viejo = true;
      S.egresos = egresosDe(S.cuentas);
      SEL = S.actual;
      pintar();
      marcarViejo(true);
    }
    (visto ? c.seg : K.piezas.esqueletos.mientras(zona, c.seg, { forma: 'ficha', cuantos: 3, espera: 'Trayendo tu estado de cuenta' }))
      .then(function (d) {
        if (visto) { marcarViejo(false); if (!document.body.contains(CAJA)) { S = d; return; } }
        S = d;
        S.egresos = egresosDe(S.cuentas);
        SEL = S.actual;
        /* 28/09 · recién guardada: se abre esa cuenta y se lleva a la guía */
        var g = GUIA; GUIA = null;
        if (g) { S._guia = g; SEL = g.informe; }
        pintar();
        if (g) irAGuia(); else irA(sub);
        /* la historia llega cuando llegue: completa sin repintar lo que no cambió */
        c.hist.then(function (h) {
          if (!h || S !== d || !document.body.contains(CAJA)) return;
          mezclar(h);
          repintarCuenta();
          pintarPlan();
          pintarEgresos();
        });
      })
      ['catch'](function (e) {
        if (visto) { marcarViejo(false); S = null; CAJA.innerHTML = ''; zona = CAJA; }
        zona.appendChild(errorCaja(e));
        K.piezas.creditos.montar(CAJA);
      });
  }

  /* ── 18/11 · lo último que se vio (K.recordado: atado al token, 12 h) ── */
  var LLAVE_VISTO = 'seguimiento';
  function leerVisto() {
    try { var v = K.recordado ? K.recordado.leer(LLAVE_VISTO) : null; return (v && v.cuentas && v.cuentas.length) ? v : null; }
    catch (e) { return null; }
  }
  function guardarVisto(d) {
    try { if (K.recordado && d && !d._viejo) { var x = {}; for (var k in d) if (k.charAt(0) !== '_') x[k] = d[k]; K.recordado.guardar(LLAVE_VISTO, x); } } catch (e) {}
  }
  function olvidarVisto() { try { K.guardar.borrar('recordado.' + LLAVE_VISTO); } catch (e) {} }
  function marcarViejo(si) {
    if (!CAJA) return;
    var era = CAJA.classList.contains('vista--vieja');
    CAJA.inert = !!si;
    CAJA.classList.toggle('vista--vieja', !!si);
    if (!si && era) CAJA.classList.add('vista--repinta');
    var n = CAJA.parentNode && CAJA.parentNode.querySelector('.vista-actualiza');
    if (si && !n && CAJA.parentNode) CAJA.parentNode.insertBefore(K.nodo('<p class="vista-actualiza" role="status">Actualizando…</p>'), CAJA);
    if (!si && n) n.parentNode.removeChild(n);
  }

  function horaCorta(d) {
    var h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2);
    return (h % 12 || 12) + ':' + m + (h < 12 ? ' a. m.' : ' p. m.');
  }

  function recargar() {
    CACHE = null;
    DOCS = {};
    if (location.hash.indexOf('#/seguimiento') === 0) {
      app.innerHTML = '';
      abrir();
    }
  }

  function pintar() {
    CAJA.innerHTML = '';
    /* 5.2 · REFRESCAR en toda vista que liste cuentas: si Contratación o
       el supervisor movieron la cuenta hace un minuto, se ve sin salir. */
    var barra = K.nodo('<div class="seg-aldia"><span class="seg-aldia__t">Al día a las ' + K.esc(horaCorta(new Date())) + '</span></div>');
    var ref = K.nodo('<button type="button" class="kit-btn kit-btn--plano seg-refrescar" aria-label="Refrescar el estado de cuenta">' +
      K.icono('recargar', 16) + ' <span>Refrescar</span></button>');
    ref.addEventListener('click', function () { K.vibrar(8); recargar(); });
    barra.appendChild(ref);
    CAJA.appendChild(barra);
    /* 10/12 · CIERRE DE DICIEMBRE: el aviso por grupo, con voz (js/diciembre.js) */
    if (S.diciembre && window.DICIEMBRE) { var dic = window.DICIEMBRE.tarjeta(S.diciembre); if (dic) CAJA.appendChild(dic); }
    CAJA.appendChild(K.nodo('<section class="kit-tarjeta seg-contrato" id="seg-contrato"></section>'));
    CAJA.appendChild(K.nodo('<div class="seg-cuenta" id="seg-cuenta"></div>'));
    CAJA.appendChild(K.nodo('<section class="kit-tarjeta seg-plan" id="seg-plan"></section>'));
    CAJA.appendChild(K.nodo('<section class="kit-tarjeta seg-egresos" id="seg-egresos"></section>'));
    CAJA.appendChild(K.nodo('<section class="kit-tarjeta seg-cert" id="seg-certificacion"></section>'));
    pintarContrato();
    repintarCuenta();
    pintarPlan();
    pintarEgresos();
    pintarCert();
    K.piezas.creditos.montar(CAJA);
  }

  /** #/seguimiento/certificacion y compañía llevan a su sección. */
  function irA(sub) {
    var id = { certificacion: 'seg-certificacion', egresos: 'seg-egresos', plan: 'seg-plan', documentos: 'seg-docs' }[sub];
    if (!id) return;
    setTimeout(function () {
      var el = K.id(id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('seg-resalta');
      setTimeout(function () { el.classList.remove('seg-resalta'); }, 1800);
    }, 120);
  }

  /* ---------- 1. el contrato ---------- */

  function pintarContrato() {
    var el = K.id('seg-contrato');
    var valor = S.valorFinal || 0, pagado = S.pagado || 0;
    var pct = valor ? Math.min(100, Math.round(pagado * 100 / valor)) : 0;
    var pagadas = S.cuentas.filter(function (c) { return c.estado === 'PAGADA'; }).length;
    el.innerHTML =
      '<header class="seg-contrato__cab">' +
      '  <span class="seg-contrato__n">Contrato ' + K.esc(S.contrato || '') + '</span>' +
      '  <span class="seg-contrato__v">' + K.esc(pesos(valor)) + '</span>' +
      '</header>' +
      '<div class="seg-barra" role="img" aria-label="Pagado el ' + pct + ' por ciento del contrato">' +
      '  <span class="seg-barra__lleno" style="width:' + pct + '%"></span>' +
      '</div>' +
      '<div class="seg-cifras">' +
      cifra('Pagado', pesos(pagado), 'ok') +
      cifra('En trámite', pesos(S.enTramite || 0), 'aviso') +
      cifra('Por pagar', pesos(S.porPagar || 0), '') +
      '</div>' +
      '<p class="seg-contrato__pie">' + pagadas + ' de ' + (S.totalInformes || S.cuentas.length || 0) +
      ' cuentas pagadas · ' + pct + '% del contrato</p>';
  }

  function cifra(t, v, tono) {
    return '<div class="seg-cifra' + (tono ? ' seg-cifra--' + tono : '') + '"><span>' + K.esc(t) + '</span><b>' + K.esc(v) + '</b></div>';
  }

  /* ---------- 2. la cuenta ---------- */

  function repintarCuenta() {
    var zona = K.id('seg-cuenta');
    if (!zona) return;
    zona.innerHTML = '';
    if (!S.cuentas.length) {
      zona.appendChild(K.nodo(
        '<section class="kit-tarjeta seg-vacio"><h3>Todavía no tienes cuentas</h3>' +
        '<p>Empieza por el borrador de actividades. Cuando radiques tu primera cuenta, aquí verás en qué va.</p>' +
        '<button type="button" class="kit-btn kit-btn--marca">BORRADOR ACTIVIDADES</button></section>'));
      zona.querySelector('button').addEventListener('click', function () { location.hash = '#/borrador'; });
      return;
    }
    zona.appendChild(selector());
    var c = cuentaSel();
    zona.appendChild(tarjetaEstado(c));
    zona.appendChild(tarjetaDocs(c));
  }

  function selector() {
    var fila = K.nodo('<div class="kit-pastillas seg-sel" role="tablist" aria-label="Tus cuentas"></div>');
    S.cuentas.forEach(function (c) {
      var pend = (c.accion && c.accion.botones && c.accion.botones.length) ? ' seg-sel__b--pend' : '';   /* 28/09: esperar no es pendiente */
      var b = K.nodo('<button type="button" role="tab" class="kit-pastilla seg-sel__b' + pend + '" aria-pressed="' + (c.informe === SEL) +
        '"><i class="seg-punto seg-punto--' + tono(c) + '"></i>Cuenta ' + c.informe + '</button>');
      b.addEventListener('click', function () {
        if (SEL === c.informe) return;
        SEL = c.informe; K.vibrar(6);
        repintarCuenta();
      });
      fila.appendChild(b);
    });
    /* que la seleccionada se vea aunque haya muchas */
    setTimeout(function () {
      var s = fila.querySelector('[aria-pressed="true"]');
      if (s && fila.scrollWidth > fila.clientWidth) fila.scrollLeft = s.offsetLeft - 16;
    }, 0);
    return fila;
  }

  function tono(c) {
    if (c.estado === 'DEVUELTA' || c.estado === 'INCOMPLETA') return 'malo';
    if (c.estado === 'PAGADA') return 'ok';
    if (c.hito === 0) return 'nada';
    return 'aviso';
  }

  function tarjetaEstado(c) {
    var d = detalle(c);
    var t = K.nodo(
      '<section class="kit-tarjeta seg-estado seg-estado--' + tono(c) + '">' +
      '  <header class="seg-estado__cab">' +
      '    <span class="seg-estado__n">Cuenta ' + c.informe + (c.total ? ' de ' + c.total : '') + '</span>' +
      '    <span class="seg-estado__pastilla">' + K.esc(estadoVer(c.estado) || 'SIN ESTADO') + '</span>' +
      '  </header>' +
      '  <h2 class="seg-estado__t">' + K.esc(d[0]) + '</h2>' +
      '  <p class="seg-estado__p">' + K.esc(d[1]) + '</p>' +
      '</section>'
    );
    t.appendChild(linea(c));
    var guia = S._guia && S._guia.informe === c.informe && c.accion && c.accion.tipo === 'reportarCuenta';
    if (guia) t.appendChild(cajaGuia(S._guia, c.accion));
    if (c.accion) {
      var ca = cajaAccion(c.accion);
      if (guia) ca.classList.add('seg-accion--guia');
      t.appendChild(ca);
    }
    if (c.observaciones && !c.accion) {
      t.appendChild(K.nodo('<div class="seg-obs"><b>Lo que te indicaron</b><p>' + K.esc(c.observaciones).replace(/\*([^*\n]{1,200})\*/g, '<b>$1</b>') + '</p></div>'));
    }
    var otras = (S.acciones || []).filter(function (a) { return a.informe !== c.informe && a.botones && a.botones.length; });
    otras.forEach(function (a) {
      var b = K.nodo('<button type="button" class="seg-otra">' + K.icono('aviso', 16) +
        '<span>Tu cuenta ' + a.informe + ' también tiene algo pendiente</span></button>');
      b.addEventListener('click', function () { SEL = a.informe; repintarCuenta(); });
      t.appendChild(b);
    });
    if ((c.devoluciones || []).length) t.appendChild(devoluciones(c.devoluciones));
    t.appendChild(datosCuenta(c));
    return t;
  }

  /** La línea de tiempo de cinco pasos. */
  function linea(c) {
    var ol = K.nodo('<ol class="seg-linea" aria-label="En qué va tu cuenta"></ol>');
    var devuelta = c.estado === 'DEVUELTA' || c.estado === 'INCOMPLETA';
    (c.hitos || HITOS.map(function (h, k) { return { n: k + 1, titulo: h, fecha: '', hecho: false, actual: false }; }))
      .forEach(function (h) {
        var clase = h.hecho ? ' seg-paso--hecho' : (h.actual ? ' seg-paso--actual' : '');
        if (h.actual && devuelta) clase += ' seg-paso--malo';
        var punto = h.hecho ? K.icono('check', 14) : (h.actual && devuelta ? '!' : String(h.n));
        ol.appendChild(K.nodo(
          '<li class="seg-paso' + clase + '"' + (h.actual ? ' aria-current="step"' : '') + '>' +
          '  <span class="seg-paso__punto">' + punto + '</span>' +
          '  <span class="seg-paso__t">' + K.esc(HITOS[h.n - 1]) + '</span>' +
          '  <span class="seg-paso__f">' + K.esc(h.fecha || (h.hecho || h.actual ? '' : '—')) + '</span>' +
          '</li>'
        ));
      });
    return ol;
  }

  /* 28/09 · LA GUÍA DESPUÉS DE GUARDAR (Oss): no se reporta desde la misma
     pantalla donde se suben archivos. Se trae a la persona aquí, se le dice
     que revise sus documentos y que, al final, toque el botón. */
  function cajaGuia(g, a) {
    var boton = (a.botones[0] && (BOTON[a.botones[0].texto] || a.botones[0].texto)) || 'REPORTAR';
    var caja = K.nodo(
      '<div class="seg-guia" role="status">' +
      '  <p class="seg-guia__t">' + K.icono('check', 18) + ' ' +
           (g.corregida ? 'Guardaste la corrección de tu cuenta ' : 'Guardaste tu cuenta ') + K.esc(g.informe) + '</p>' +
      '  <ol class="seg-guia__pasos">' +
      '    <li><b>Revisa</b> que tus documentos hayan quedado bien en <button type="button" class="seg-guia__ir">MI CUENTA DRIVE</button>.</li>' +
      '    <li><b>Finalmente</b> toca <b>' + K.esc(boton) + '</b> aquí abajo para que tu supervisor(a) ' +
           (g.corregida ? 'la vuelva a revisar.' : 'la revise.') + '</li>' +
      '  </ol>' +
      ((g.errores && g.errores.length) ? '<p class="seg-guia__aviso">Ojo: ' + K.esc(g.errores.join(' · ')) + '. Avisa a Contratación antes de reportar.</p>' : '') +
      '</div>'
    );
    caja.querySelector('.seg-guia__ir').addEventListener('click', function () {
      var d = K.id('seg-docs'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return caja;
  }

  function irAGuia() {
    setTimeout(function () {
      var g = CAJA && CAJA.querySelector('.seg-guia');
      if (g) g.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 350);
  }

  function cajaAccion(a) {
    var tx = textoAccion(a);
    var caja = K.nodo(
      '<div class="seg-accion">' +
      '  <p class="seg-accion__eti">' + K.icono('cohete', 15) + ' Lo que te toca</p>' +
      '  <h3 class="seg-accion__t">' + K.esc(tx[0]) + '</h3>' +
      '  <p class="seg-accion__p">' + K.esc(tx[1]) + '</p>' +
      '  <div class="seg-accion__botones"></div>' +
      '</div>'
    );
    var zona = caja.querySelector('.seg-accion__botones');
    var reporta = a.botones.some(function (b) { return b.accion === 'reportarCuenta' || b.accion === 'reportarPlan'; });
    var habil = S.habil && S.habil.ok !== false;
    /* 10/12 · diciembre: las correcciones tienen su propio horario (fines de semana hasta el 31 y después del límite) */
    var habilC = S.habilCorreccion ? S.habilCorreccion.ok !== false : habil;
    var hDe = function (b) { return (b.tipo === 'correccion' && S.habilCorreccion) ? habilC : habil; };
    /* 30/10 · CANDADO DE DATOS: sin datos personales y del contrato completos no
       se reporta la cuenta (el CORE también lo frena). Sale del arranque: sin viaje. */
    var cand = null;
    try { cand = window.CONTRATISTA_CANDADO && window.CONTRATISTA_CANDADO.estado && window.CONTRATISTA_CANDADO.estado(); } catch (x) {}
    var frenaCuenta = !!cand && a.botones.some(function (b) { return b.accion === 'reportarCuenta'; });
    a.botones.forEach(function (b, k) {
      var esReporte = b.accion === 'reportarCuenta' || b.accion === 'reportarPlan';
      var boton = K.nodo('<button type="button" class="kit-btn ' + (k === 0 ? 'kit-btn--marca' : '') + '">' +
        K.esc(BOTON[b.texto] || b.texto) + '</button>');
      if (esReporte && !hDe(b)) boton.disabled = true;
      if (b.accion === 'reportarCuenta' && cand) boton.disabled = true;
      boton.addEventListener('click', function () {
        if (b.accion === 'ir') { location.hash = '#/' + b.destino; return; }
        reportar(b.accion, b.tipo, a.informe);
      });
      zona.appendChild(boton);
    });
    var bloqueados = a.botones.filter(function (b) { return (b.accion === 'reportarCuenta' || b.accion === 'reportarPlan') && !hDe(b); });
    if (reporta && bloqueados.length) {
      var mot = (bloqueados[0].tipo === 'correccion' && S.habilCorreccion) ? S.habilCorreccion.motivo : S.habil.motivo;
      caja.appendChild(K.nodo('<p class="seg-accion__horario">' + K.icono('reloj', 15) + ' ' + K.esc(mot || '') + '</p>'));
    }
    if (frenaCuenta) {
      var p = [];
      if ((cand.personales || []).length) p.push('de tus datos personales: <b>' + cand.personales.map(K.esc).join(', ') + '</b>');
      if ((cand.faltan || []).length) p.push('del contrato: <b>' + cand.faltan.map(K.esc).join(', ') + '</b>');
      var aviso = K.nodo('<div class="seg-accion__candado">' + K.icono('candado', 16) +
        '<div><span>Para reportar tu cuenta completa primero lo que falta ' + p.join('; y ') + '.</span><br></div></div>');
      var ir = (cand.personales || []).length ? '#/personales/completar' : (cand.deContratacion ? '#/contratacion' : '#/proceso/completar');
      var bi = K.nodo('<button type="button" class="kit-btn kit-btn--marca">' + K.icono('lapiz', 16) + ' ' +
        ((cand.personales || []).length ? 'Completar DATOS PERSONALES' : (cand.deContratacion ? 'Ir a SOLICITUD CONTRATACIÓN' : 'Completar DATOS DEL CONTRATO')) + '</button>');
      bi.addEventListener('click', function () { K.vibrar(8); location.hash = ir; });
      aviso.querySelector('div').appendChild(bi);
      caja.appendChild(aviso);
    }
    return caja;
  }

  function devoluciones(lista) {
    var d = K.nodo('<details class="seg-dev"><summary>' + lista.length + (lista.length === 1 ? ' devolución' : ' devoluciones') +
      ' en esta cuenta</summary><ul></ul></details>');
    var ul = d.querySelector('ul');
    lista.forEach(function (x) {
      var li = K.nodo('<li><span class="seg-dev__f">' + K.esc(x.fecha || '') + (x.quien && !K.piezas.personas ? ' · ' + K.esc(x.quien) : '') +
        '</span><span class="seg-dev__m">' + K.esc(x.motivo || 'Sin motivo escrito') + '</span></li>');
      /* 4.9 · quien la devolvió, con su cara (o sus iniciales) */
      if (x.quien && K.piezas.personas) {
        var q = K.nodo('<span class="seg-dev__quien"></span>');
        q.appendChild(K.piezas.personas.chip(x.quien, 'La devolvió', { tam: 26 }));
        li.insertBefore(q, li.firstChild.nextSibling);
      }
      ul.appendChild(li);
    });
    return d;
  }

  /* 4.9 · cada paso lleva la cara de quien lo hizo: el supervisor que
     revisó, quien aprobó en Contratación, quien hizo la orden en
     Contabilidad y el egreso en Tesorería. Sin foto, sus iniciales. */
  function datosCuenta(c) {
    var P = K.piezas.personas;
    var revisada = c.hito >= 1 && c.estado !== 'INGRESADA' && c.estado !== 'REPORTADA' ? c.revisada : '';
    var filas = [
      ['Valor de la cuenta', c.valor ? pesos(c.valor) : ''],
      ['Radicada', c.radicada],
      ['Revisada por tu supervisor(a)', revisada, revisada && S ? S.supervisor : '', 'Tu supervisor(a)'],
      ['Aprobada por Contratación', c.aprobada ? c.aprobada + (c.aprobo && !P ? ' · ' + c.aprobo : '') : '', c.aprobada ? c.aprobo : '', 'Oficina de Contratación'],
      ['Orden de pago', c.orden ? 'N° ' + c.orden + (c.fechaOrden ? ' · ' + c.fechaOrden : '') : '', c.orden ? c.ordenQuien : ''],
      /* 27/10 · la(s) fuente(s) de financiación de la orden (Contabilidad), una por línea */
      [(c.fuentesFin || []).length > 1 ? 'Fuentes de financiación' : 'Fuente de financiación', (c.fuentesFin || []).join('\n'), '', '', 'seg-dato--fuentes'],
      /* 02/10 · EGRESO lleva al usuario EGRESO y PAGADA al usuario PAGO de Tesorería, cada uno con su fecha */
      ['Egreso', c.egreso ? 'N° ' + c.egreso + (c.egreso2 ? ' y ' + c.egreso2 : '') + (c.fechaEgreso ? ' · ' + c.fechaEgreso : '') : '', c.egreso ? c.egresoQuien : '', 'Tesorería · Egreso'],
      ['Pagada', c.fechaPago, c.fechaPago ? c.pagoQuien : '', 'Tesorería · Pago'],
      ['Neto girado', c.neto ? pesos(c.neto) : ''],
      /* 27/10 · la que escoge Tesorería al pagar (destinación y banco): antes decía "Fuente" */
      ['Pagado desde', c.fuente ? c.fuente + (c.banco ? ' · Banco ' + c.banco : '') : '']
    ].filter(function (f) { return String(f[1] || '').trim(); });
    var dl = K.nodo('<dl class="seg-datos"></dl>');
    filas.forEach(function (f) {
      var fila = K.nodo('<div class="seg-dato' + (f[4] ? ' ' + f[4] : '') + '"><dt>' + K.esc(f[0]) + '</dt><dd>' + K.esc(f[1]).replace(/\n/g, '<br>') + '</dd></div>');
      if (f[2] && P) {
        /* el dato queda en su sitio y la persona va debajo, a lo ancho:
           así ni el nombre ni el N° de orden se cortan en un teléfono */
        fila.classList.add('seg-dato--quien');
        var q = K.nodo('<div class="seg-quien"></div>');
        q.appendChild(P.chip(f[2], f[3] || '', { tam: 26 }));
        fila.appendChild(q);
      }
      dl.appendChild(fila);
    });
    return dl;
  }

  /* ---------- MI CUENTA DRIVE ---------- */

  function tarjetaDocs(c) {
    var t = K.nodo(
      '<section class="kit-tarjeta seg-docs" id="seg-docs">' +
      '  <h3 class="seg-sec__t">MI CUENTA DRIVE</h3>' +
      '  <p class="seg-sec__p">Los documentos de tu cuenta ' + c.informe + ', para verlos y descargarlos aquí mismo.</p>' +
      '  <div class="seg-docs__zona"></div>' +
      '</section>'
    );
    var zona = t.querySelector('.seg-docs__zona');
    if (!c.tieneCarpeta) {
      zona.innerHTML = '<p class="seg-nada">Esta cuenta todavía no tiene carpeta de documentos.</p>';
      return t;
    }
    if (c.estado === 'APROBADA') {
      t.insertBefore(K.nodo('<p class="seg-pista">' + K.icono('descargar', 15) +
        ' Toca UNIFICAR Y DESCARGAR: te entrega un solo PDF en el orden de la guía, listo para el Plan de pagos del SECOP II.</p>'), zona);
    }
    /* 26/10 · UNIFICAR Y DESCARGAR (planpagos.js): desde que la cuenta está aprobada */
    if (window.PLANPAGOS && window.PLANPAGOS.aplica(c.estado)) {
      var u = K.nodo('<button type="button" class="kit-btn kit-btn--marca seg-docs__unir">' + K.icono('pdf', 17) + ' UNIFICAR Y DESCARGAR</button>');
      u.addEventListener('click', function () { K.vibrar && K.vibrar(8); location.hash = '#/unificar/' + c.informe; });
      t.insertBefore(u, zona);
    }
    if (DOCS[c.informe]) { listaDocs(zona, c, DOCS[c.informe]); return t; }
    var b = K.nodo('<button type="button" class="kit-btn kit-btn--marca seg-docs__ver">' + K.icono('documento', 17) + ' Ver mis documentos</button>');
    b.addEventListener('click', function () {
      b.remove();
      var p = docsDe(c.informe);
      K.piezas.esqueletos.mientras(zona, p, { forma: 'filas', cuantos: 4, espera: 'Abriendo tu carpeta' })
        .then(function (r) { DOCS[c.informe] = r; if (c.informe === SEL) listaDocs(zona, c, r); })
        ['catch'](function (e) {
          zona.appendChild(K.nodo('<p class="seg-nada seg-nada--malo">' + K.esc(e.message || 'No se pudo abrir la carpeta.') + '</p>'));
          zona.appendChild(b);
        });
    });
    zona.appendChild(b);
    return t;
  }

  function listaDocs(zona, c, r) {
    zona.innerHTML = '';
    var todos = [];
    (r.grupos || []).forEach(function (g) { g.archivos.forEach(function (a) { todos.push(a); }); });
    if (!todos.length) { zona.innerHTML = '<p class="seg-nada">La carpeta de esta cuenta está vacía.</p>'; return; }

    /* Los del visor: todos los de la cuenta, en el mismo orden de la lista,
       para pasar de uno a otro con las flechas. Cada uno se pide SOLO
       cuando se ve, y una sola vez. */
    var paraVisor = todos.map(function (a) {
      /* 30/09 · directo de Drive en el visor; si Drive no lo entrega, el CORE */
      return { titulo: a.nombre, tipo: a.tipo === 'imagen' ? 'imagen' : (a.tipo === 'pdf' ? 'pdf' : 'otro'), cargar: bytesDe(c.informe, a.id),
               drive: { id: a.id, google: a.mime === 'application/vnd.google-apps.document', mime: a.mime || '', nombre: a.nombre },
               enlace: 'https://drive.google.com/file/d/' + a.id + '/view' };
    });

    (r.grupos || []).forEach(function (g) {
      var sec = K.nodo('<div class="seg-grupo"><p class="seg-grupo__t">' + K.esc(g.nombre) + '</p><ul class="seg-archivos"></ul></div>');
      var ul = sec.querySelector('ul');
      g.archivos.forEach(function (a) {
        var k = todos.indexOf(a);
        var li = K.nodo(
          '<li class="seg-archivo">' +
          '  <button type="button" class="seg-archivo__ver">' +
          '    <span class="seg-archivo__ico">' + K.icono(a.tipo === 'imagen' ? 'imagen' : (a.tipo === 'pdf' ? 'pdf' : (/sheet|excel/.test(a.mime || '') ? 'hoja' : (/word/.test(a.mime || '') ? 'documento' : 'archivo'))), 20) + '</span>' +
          '    <span class="seg-archivo__txt"><b>' + K.esc(a.nombre) + '</b><small>' + K.esc([a.fecha, tamano(a.bytes)].filter(Boolean).join(' · ')) + '</small></span>' +
          '  </button>' +
          '  <button type="button" class="seg-archivo__bajar" aria-label="Descargar ' + K.esc(a.nombre) + '" title="Descargar">' + K.icono('descargar', 18) + '</button>' +
          '</li>'
        );
        li.querySelector('.seg-archivo__ver').addEventListener('click', function () {
          K.piezas.visor.abrir(paraVisor, { indice: k });
        });
        li.querySelector('.seg-archivo__bajar').addEventListener('click', function () { descargar(paraVisor[k], this); });
        ul.appendChild(li);
      });
      zona.appendChild(sec);
    });
  }

  /* 26/10 · la carpeta de una cuenta, con la lista del plan de pagos (plan:1):
     la misma respuesta le sirve a MI CUENTA DRIVE y a UNIFICAR Y DESCARGAR */
  function docsDe(informe) {
    if (DOCS[informe] && DOCS[informe]._pp) return Promise.resolve(DOCS[informe]);
    return K.pedir('seguimientoDocs', { informe: informe, plan: 1 }, { ms: 60000 }).then(function (r) {
      r = r || {}; r._pp = true; DOCS[informe] = r; return r;
    });
  }

  var PEDIDOS = {};
  function bytesDe(informe, id) {
    return function () {
      var k = informe + ':' + id;
      if (!PEDIDOS[k]) {
        PEDIDOS[k] = K.pedir('seguimientoDocumento', { informe: informe, id: id }, { ms: 120000 });
        PEDIDOS[k]['catch'](function () { delete PEDIDOS[k]; });
      }
      return PEDIDOS[k];
    };
  }

  function descargar(doc, boton) {
    if (boton) boton.classList.add('seg-girando');
    Promise.resolve(doc.cargar()).then(function (r) {
      /* 30/09 · si el documento ya se vio, llega en bytes (directo de Drive) */
      var bytes = r.bytes;
      if (!bytes) {
        var bin = atob(String(r.base64 || ''));
        bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      }
      var url = URL.createObjectURL(new Blob([bytes], { type: r.mime || 'application/octet-stream' }));
      var a = document.createElement('a');
      a.href = url; a.download = r.nombre || doc.titulo || 'documento';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      K.aviso('Descargando ' + (r.nombre || 'el documento'), 'ok', 2600);
    })['catch'](function (e) { K.aviso(e.message || 'No se pudo descargar.', 'malo'); })
      .then(function () { if (boton) boton.classList.remove('seg-girando'); });
  }

  function tamano(b) {
    b = Number(b) || 0;
    if (!b) return '';
    if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB';
    return (b / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
  }

  /* ---------- 3. el plan de pagos ---------- */

  function pintarPlan() {
    var el = K.id('seg-plan');
    if (!el) return;
    var total = Math.max(S.totalInformes || 0, S.cuentas.length);
    var porN = {};
    S.cuentas.forEach(function (c) { porN[c.informe] = c; });
    var filas = '';
    for (var n = 1; n <= total; n++) {
      var c = porN[n];
      if (!c) {
        filas += '<tr class="seg-plan__pend"><th scope="row">' + n + '</th><td>—</td><td><span class="seg-est seg-est--nada">PENDIENTE</span></td>' +
          '<td>—</td><td>—</td><td>—</td><td>—</td></tr>';
        continue;
      }
      filas += '<tr data-n="' + n + '"' + (n === SEL ? ' class="seg-plan__sel"' : '') + '>' +
        '<th scope="row">' + n + '</th>' +
        '<td class="seg-num">' + K.esc(c.valor ? pesos(c.valor) : '—') + '</td>' +
        '<td><span class="seg-est seg-est--' + tono(c) + '">' + K.esc(estadoVer(c.estado) || '—') + '</span></td>' +
        '<td>' + K.esc(c.radicada || '—') + '</td>' +
        '<td>' + K.esc(c.orden || '—') + '</td>' +
        '<td>' + K.esc(c.egreso || '—') + '</td>' +
        '<td>' + K.esc(c.fechaPago || (c.estado === 'PAGADA' ? 'Sí' : '—')) + '</td>' +
        '</tr>';
    }
    el.innerHTML =
      '<h3 class="seg-sec__t">PLAN DE PAGOS</h3>' +
      '<p class="seg-sec__p">Todas las cuentas de tu contrato. Toca una para ver en qué va.</p>' +
      '<div class="seg-tabla" tabindex="0" role="region" aria-label="Plan de pagos">' +
      '<table><thead><tr><th scope="col">Cuenta</th><th scope="col">Valor</th><th scope="col">Estado</th>' +
      '<th scope="col">Radicada</th><th scope="col">Orden de pago</th><th scope="col">Egreso</th><th scope="col">Pagada</th></tr></thead>' +
      '<tbody>' + filas + '</tbody>' +
      '<tfoot><tr><th scope="row">Total</th><td class="seg-num">' + K.esc(pesos(S.pagado)) + '</td><td colspan="5">pagado de ' +
      K.esc(pesos(S.valorFinal)) + '</td></tr></tfoot></table></div>';
    [].forEach.call(el.querySelectorAll('tr[data-n]'), function (tr) {
      tr.addEventListener('click', function () {
        SEL = +tr.getAttribute('data-n');
        repintarCuenta(); pintarPlan();
        var z = K.id('seg-cuenta');
        if (z) z.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  /* ---------- 4. egresos registrados ---------- */

  function pintarEgresos() {
    var el = K.id('seg-egresos');
    if (!el) return;
    var lista = S.egresos || [];
    var html = '<h3 class="seg-sec__t">EGRESOS REGISTRADOS</h3>';
    if (!lista.length) {
      el.innerHTML = html + '<p class="seg-nada">Todavía no tienes egresos registrados. Aparecen cuando Tesorería registra el pago de una cuenta.</p>';
      return;
    }
    /* 8.1 · Tesorería guarda el PDF del egreso en la carpeta de la cuenta,
       así que ya sale en MI CUENTA DRIVE. Se quitó "Descargar PDF / Excel". */
    html += '<p class="seg-sec__p">Los egresos de tus pagos. El comprobante de cada uno está en <b>MI CUENTA DRIVE</b> de esa cuenta.</p><ul class="seg-eg">';
    lista.forEach(function (e) {
      html += '<li class="seg-eg__i"><span class="seg-eg__n">' + K.icono('documento', 18) + '</span>' +
        '<span class="seg-eg__txt"><b>Egreso N° ' + K.esc(e.egreso) + (e.egreso2 ? ' y ' + K.esc(e.egreso2) : '') + '</b>' +
        '<small>Cuenta ' + e.informe + (e.fecha ? ' · ' + K.esc(e.fecha) : '') + (e.valor ? ' · ' + K.esc(pesos(e.valor)) : '') + '</small></span>' +
        '<button type="button" class="seg-copiar" data-v="' + K.esc(e.egreso) + '" title="Copiar el número">' + K.icono('copiar', 16) + '</button></li>';
    });
    html += '</ul>';
    el.innerHTML = html;
    [].forEach.call(el.querySelectorAll('.seg-copiar'), function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-v');
        (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject())
          .then(function () { K.aviso('Egreso ' + v + ' copiado', 'ok', 2000); }, function () { K.aviso(v, 'info', 4000); });
      });
    });
  }

  /* ---------- 5. certificación del contrato ---------- */

  /* 15/10 · la certificación de CUALQUIERA de sus contratos (Oss): el actual
     y los anteriores, también los ya terminados. La lista viaja con el inicio. */
  var CERT_ID = '';
  function misContratos() {
    var l = (window.CONTRATISTA_CANDADO && window.CONTRATISTA_CANDADO.contratos()) || [];
    return l.slice().sort(function (a, b) { return (b.actual ? 1 : 0) - (a.actual ? 1 : 0); });
  }

  function pintarCert() {
    var el = K.id('seg-certificacion');
    var lista = misContratos();
    var elegir = '';
    if (lista.length > 1) {
      if (!CERT_ID) CERT_ID = (lista.filter(function (c) { return c.actual; })[0] || lista[0]).idContrato;
      elegir = '<div class="seg-cert__lista" role="radiogroup" aria-label="Contrato">' + lista.map(function (c) {
        var est = String(c.estado || '').toUpperCase();
        return '<label class="seg-cert__op"><input type="radio" name="segCert" value="' + K.esc(c.idContrato) + '"' + (c.idContrato === CERT_ID ? ' checked' : '') + '>' +
          '<span><b>Contrato ' + K.esc(c.contrato || c.idContrato) + (c.actual ? ' · actual' : '') + '</b>' +
          '<small>' + K.esc([c.secretaria, est === 'ACTIVO' ? 'En ejecución' : (est === 'NOTIFICADO' || est === 'INACTIVO' ? 'Terminado' : est)].filter(Boolean).join(' · ')) + '</small></span></label>';
      }).join('') + '</div>';
    }
    el.innerHTML =
      '<h3 class="seg-sec__t">CERTIFICACIÓN CONTRATO</h3>' +
      '<p class="seg-sec__p">El certificado de tu contrato con su código de verificación y su QR. Se abre aquí para verlo, descargarlo o imprimirlo.' +
      (lista.length > 1 ? ' Escoge de cuál de tus contratos.' : '') + '</p>' + elegir +
      '<div class="seg-cert__botones"><button type="button" class="kit-btn kit-btn--marca">' + K.icono('documento', 17) + ' Generar certificación</button></div>';
    [].forEach.call(el.querySelectorAll('input[name="segCert"]'), function (r) {
      r.addEventListener('change', function () { CERT_ID = r.value; });
    });
    el.querySelector('.seg-cert__botones button').addEventListener('click', generarCert);
    if (CERT) mostrarCertListo(el);
  }

  function generarCert() {
    if (K.ocupado) return;
    K.ocupado = true;
    K.piezas.guardado.abrir({
      titulo: 'Generando tu certificación',
      sub: 'Tarda unos segundos. No cierres la app.',
      pasos: ['Leyendo tu contrato', 'Armando el documento', 'Poniendo el código de verificación', 'Pasándolo a PDF']
    });
    /* 27/11 · solo se manda un contrato que esté en la lista de ESTA sesión y si hay de dónde escoger */
    var lista = misContratos();
    var idPedido = (lista.length > 1 && lista.some(function (c) { return c.idContrato === CERT_ID; })) ? CERT_ID : '';
    if (!idPedido) CERT_ID = '';
    K.pedir('certificacion', idPedido ? { idContrato: idPedido } : {}, { ms: 150000 })
      .then(function (r) {
        K.ocupado = false;
        /* CORE anterior al 15/10: solo sabe la del contrato con que entraste */
        if (CERT_ID && r && r.idContrato !== CERT_ID && !(r.idContrato === undefined && misContratos()[0] && misContratos()[0].idContrato === CERT_ID)) {
          K.aviso('Por ahora sale la certificación del contrato con el que entraste. La de tus otros contratos se habilita con la próxima actualización.', 'aviso', 8000);
        }
        CERT = r;
        K.piezas.guardado.listo({ sub: 'Código ' + (r.idDoc || '') });
        var el = K.id('seg-certificacion');
        if (el) mostrarCertListo(el);
        setTimeout(verCert, 900);
      })
      ['catch'](function (e) {
        K.ocupado = false;
        K.piezas.guardado.fallo();
        K.aviso((e && e.message) || 'No se pudo generar la certificación.', 'malo', 8000);
      });
  }

  function mostrarCertListo(el) {
    var vieja = el.querySelector('.seg-cert__listo');
    if (vieja) vieja.remove();
    var n = K.nodo('<div class="seg-cert__listo">' + K.icono('check', 16) + '<span><b>' + K.esc(CERT.nombre) +
      '</b><small>Código de verificación ' + K.esc(CERT.idDoc || '') + '</small></span>' +
      '<button type="button" class="kit-btn">Ver</button></div>');
    n.querySelector('button').addEventListener('click', verCert);
    el.appendChild(n);
  }

  function verCert() {
    if (!CERT) return;
    K.piezas.visor.abrir([{ titulo: CERT.nombre, tipo: 'pdf', cargar: function () { return Promise.resolve(CERT); } }]);
  }

  /* ══════════════ reportar ══════════════ */

  function reportar(accion, tipo, informe) {
    var plan = accion === 'reportarPlan';
    var correccion = tipo === 'correccion';
    var titulo = plan
      ? (correccion ? '¿Avisas la corrección del plan de pagos?' : '¿Reportas el plan de pagos de la cuenta ' + informe + '?')
      : (correccion ? '¿Reportas la corrección de tu cuenta ' + informe + '?' : '¿Reportas tu cuenta ' + informe + '?');
    var nota = plan
      ? (correccion
          ? 'Hazlo solo si ya corregiste el plan de pagos en el SECOP II siguiendo al pie de la letra las indicaciones.'
          : 'Al reportar el plan de pagos pierdes el acceso a la carpeta de Drive. Aquí en la app vas a seguir viendo y descargando tus documentos.')
      : 'Revisa uno a uno tus documentos antes de reportar: planilla, baucher de pago y los anexos que te pidieron. Así evitas reprocesos.';
    K.piezas.confirmar.abrir({
      titulo: titulo,
      lista: [
        ['Cuenta', String(informe) + (S.totalInformes ? ' de ' + S.totalInformes : '')],
        ['Tipo', plan ? (correccion ? 'Corrección del plan de pagos' : 'Plan de pagos') : (correccion ? 'Corrección' : 'Reporte inicial')],
        ['Le avisamos a', S.supervisor || 'tu supervisor(a)']
      ],
      nota: nota,
      si: plan ? (correccion ? 'Avisar' : 'Reportar plan') : 'Reportar',
      no: 'Cancelar'
    }).then(function (ok) {
      if (!ok) return;
      K.ocupado = true;
      K.piezas.guardado.abrir({
        titulo: plan ? 'Reportando el plan de pagos' : 'Reportando tu cuenta',
        sub: 'Guardamos el reporte y le avisamos a tu supervisor(a).',
        pasos: ['Guardando el reporte', 'Avisando a tu supervisor(a)', 'Terminando']
      });
      olvidarVisto();   /* 18/11 · lo recordado ya no vale tras reportar */
      K.pedir(accion, { informe: informe, tipo: tipo || 'inicial' }, { ms: 90000 })
        .then(function (r) {
          K.ocupado = false;
          /* 19/11 · el inicio cambia ya, sin esperar a recargar (app.js, inicio en vivo).
             La corrección del plan no cambia el estado: sigue en PLAN DE PAGOS. */
          K.disparar('kit:cuentaEstado', { informe: informe, estado: plan ? 'PLAN DE PAGOS' : 'REPORTADA' });
          K.piezas.guardado.listo({ sub: plan ? (correccion ? 'Le avisamos a tu supervisor(a).' : 'Plan de pagos reportado. Le avisamos a tu supervisor(a).') : 'Cuenta reportada. Le avisamos a tu supervisor(a).' });
          var aviso = r && r.aviso;
          /* 14/11 · CORE nuevo: el WhatsApp al grupo quedó en cola. Se pide
             que salga ya, sin esperar ni mostrar nada: si BuilderBot falla,
             el CORE lo reintenta solo y, si no sale, avisa a DESARROLLO. */
          if (aviso && aviso.cola) avisarGrupo(aviso.cola);
          var fallo = aviso && aviso.ok === false && !aviso.enCola;
          setTimeout(function () {
            if (fallo) {
              /* lo mismo que avisarSiFalloElGrupo_ de la app vieja: el reporte
                 quedó, lo que no salió fue el WhatsApp */
              K.piezas.confirmar.avisar({
                titulo: 'Aviso no enviado al supervisor',
                texto: 'Tu reporte SÍ quedó registrado, pero el mensaje de WhatsApp al grupo de tu supervisor(a) no pudo enviarse.',
                nota: 'Infórmalo a la oficina de Contratación para que revisen la notificación.',
                si: 'Entendido'
              }).then(recargar);
            } else recargar();
          }, 1600);
        })
        ['catch'](function (e) {
          K.ocupado = false;
          K.piezas.guardado.fallo();
          if (e && (e.codigo === 'SIN_RED' || e.codigo === 'TIEMPO' || e.codigo === 'SERVIDOR' || e.codigo === 'RED_LENTA' || e.codigo === 'RESPUESTA_NO_JSON')) {
            /* la respuesta se perdió pero el servidor pudo terminar: se
               vuelve a leer el estado antes de dejar que reporte otra vez */
            K.piezas.confirmar.avisar({
              titulo: 'Se perdió la respuesta',
              texto: 'No sabemos si el reporte alcanzó a guardarse.',
              nota: 'Vamos a volver a leer el estado de tu cuenta. Si ya dice REPORTADA, no lo repitas.',
              si: 'Ver el estado'
            }).then(recargar);
            return;
          }
          /* 28/09 · la corrección del plan ya estaba avisada: se explica y se refresca (el botón desaparece) */
          if (e && e.codigo === 'PLAN_YA_REPORTADO') {
            K.piezas.confirmar.avisar({
              titulo: 'Ya le avisaste a tu supervisor(a)',
              texto: 'La corrección del plan de pagos de la cuenta ' + informe + ' ya quedó reportada.',
              nota: 'Espera su respuesta: si te pide otra corrección, podrás reportarla de nuevo.',
              si: 'Entendido'
            }).then(recargar);
            return;
          }
          K.aviso((e && e.message) || 'No se pudo reportar.', 'malo', 9000);
        });
    });
  }

  /* 14/11 · el aviso al grupo del supervisor que dejó el reporte en cola.
     Una sola vez, en silencio: el resultado no cambia nada en pantalla (si
     falla, ya lo tiene el reloj del CORE). */
  var AVISOS_PEDIDOS = {};
  function avisarGrupo(cola) {
    if (!cola || AVISOS_PEDIDOS[cola]) return;
    AVISOS_PEDIDOS[cola] = 1;
    try { K.pedir('reportarAviso', { cola: cola }, { ms: 150000 })['catch'](function () {}); } catch (e) {}
  }

  /* ══════════════ auxiliares ══════════════ */

  function errorCaja(e) {
    var c = K.nodo(
      '<section class="kit-tarjeta error">' +
      '  <p class="error__t">' + K.esc((e && e.message) || 'No se pudo cargar tu estado de cuenta.') + '</p>' +
      '  <button type="button" class="kit-btn kit-btn--plano">Reintentar</button>' +
      '</section>'
    );
    c.querySelector('button').addEventListener('click', recargar);
    return c;
  }

  /* 19/11 · un estado nuevo llegó en vivo: lo precargado y lo recordado ya no valen */
  K.cuando('kit:cuentasVivo', function () { CACHE = null; olvidarVisto(); });

  /* 27/11 · LO DE UNA SESIÓN NO PASA A LA SIGUIENTE. Al cerrar sesión la
     página no se recargaba y aquí quedaban la certificación generada y el
     contrato escogido (CERT_ID) de quien estaba antes: la siguiente persona
     pedía la certificación con el contrato del otro y el CORE respondía
     "Ese contrato no es tuyo" (TATIANA 1110599630, 27/11, 6 veces). */
  function olvidarTodo() { CACHE = null; DOCS = {}; PEDIDOS = {}; CERT = null; CERT_ID = ''; S = null; ULTIMO = null; }
  var DOC_SESION = '';
  K.cuando('kit:sesion', function (d) {
    var doc = String((d && d.yo && d.yo.documento) || '');
    if (!d || !d.entro || (DOC_SESION && doc && doc !== DOC_SESION)) olvidarTodo();
    DOC_SESION = (d && d.entro) ? doc : '';
  });

  window.SEGUIMIENTO = {
    abrir: function (sub) { abrir(sub); },
    /* 28/09 · al guardar la cuenta, cuenta.js trae a la persona aquí con
       una guía: revisa tus documentos y después toca el botón de reportar. */
    guiar: function (g) { GUIA = g || null; CACHE = null; DOCS = {}; olvidarVisto(); },
    precargar: precargar,
    /* 26/10 · para UNIFICAR Y DESCARGAR (planpagos.js) */
    docsDe: docsDe,
    datos: function () { return S ? Promise.resolve(S) : pedirTodo(false, false).seg; },
    /* 4.9: la ayuda (ayuda.js) habla con las mismas frases de esta vista */
    _detalle: detalle,
    _accion: textoAccion,
    /* para el banco de pruebas */
    _estado: function () { return S || ULTIMO; },
    _reportar: reportar,   /* 14/11 · banco del aviso en cola */
    _olvidar: olvidarTodo
  };
}());
