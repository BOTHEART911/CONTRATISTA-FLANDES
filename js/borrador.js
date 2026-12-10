/* ============================================================
   CONTRATISTA-FLANDES · BORRADOR DE ACTIVIDADES Y EVIDENCIAS
   Entrega 4.2

   QUÉ SE ARREGLA DE LA APP VIEJA
     La vieja pintaba las 26 obligaciones una debajo de otra, cada una con
     su cuadro de texto. En un teléfono eso es una pantalla de tres metros
     en la que nadie sabe por dónde va, cuántas lleva ni cuál se saltó, y
     donde cerrar sin querer borraba todo lo escrito.

   CÓMO QUEDA
     Dos pantallas, como el formulario de SEP-AGENDA que ya funcionó bien:

       1. TABLERO  una tarjeta por obligación, con su estado de un vistazo.
          Se entra por donde se quiera: no hay orden obligatorio, porque
          estas no son secciones de un trámite sino obligaciones de un
          contrato y cada quien redacta por donde puede.

       2. EDITOR   una obligación a pantalla completa, con su texto
          delante, el cuadro de actividades y su evidencia, y flechas para
          pasar a la siguiente sin volver al tablero.

   LO QUE SE AÑADE Y ANTES NO EXISTÍA
     · Progreso real: cuántas escritas y cuántas con evidencia.
     · Respaldo en el propio teléfono mientras se escribe, para que una
       llamada entrante o un cierre accidental no se lleve el trabajo.
     · Las evidencias suben solas y quedan guardadas en el acto.
     · Varias fotos para una misma obligación se juntan solas en una (la
       hoja guarda una por obligación; antes el collage lo tenía que armar
       la persona a mano, y por eso muchos subían solo una).
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var app = K.id('app');

  var E = null;        /* lo que devolvió borradorEstado */
  var textos = [];     /* lo que hay escrito ahora mismo, por obligación */
  var evidencias = []; /* url de la evidencia de cada obligación */
  /* 05/10 · ARCHIVO DE EVIDENCIA por obligación ({nombre, id, ext} o null).
     ARCH_ON solo si el CORE ya lo sabe manejar (borradorEstado.archivosEv):
     con un CORE viejo el bloque no sale y nada se rompe. */
  var archivos = [], ARCH_ON = false;
  /* 23/10 · archivos[i] es la LISTA de adjuntos (hasta 5). ARCH_MULTI solo si
     el CORE ya los maneja (borradorEstado.adjuntosTope): con un CORE de antes
     queda uno por obligación, como antes. */
  var ARCH_MULTI = false;
  var subiendoArch = {};  /* i -> {nombre, reemplaza} mientras sube (no bloquea nada); con .error quedó sin guardar y espera Reintentar (25/11) */
  var fotosPend = {};     /* 25/11 · i -> {items, rid, error}: fotos ya en Drive que no alcanzaron a registrarse */
  var localArch = {};     /* id -> File recién subido: Ver lo abre sin viaje */
  var sucio = false;   /* hay cambios sin mandar al CORE */
  var guardando = false;

  /* ── 23/10 · ANCLA (Oss: no cruzar cuentas) ──
     Si se llegó desde INGRESAR / CORREGIR / EDITAR CUENTA (botón ACTIVIDADES),
     el borrador se abre sobre ESA cuenta (fila de CUENTAS + informe + ID
     CONTRATO) y no sobre la última. Todo viaje que escribe lleva el ancla de
     lo que está abierto: el CORE comprueba la fila fresca y, si iba a escribir
     en otra, se detiene (CUENTA_CAMBIO). */
  var ANCLA0 = null;   /* la que mandó la vista de la cuenta */
  var LLAVE_ANCLA = 'contratista.ancla';
  function anclaDeCuenta() {
    try {
      var a = JSON.parse(sessionStorage.getItem(LLAVE_ANCLA) || 'null');
      if (a && a.t && Date.now() - a.t < 2 * 3600 * 1000 && (a.fila || a.informe)) return a;
    } catch (e) {}
    return null;
  }
  function anc() {
    return { fila: E.fila || null, informe: E.informe, idContrato: E.idContrato, editar: !!(ANCLA0 && ANCLA0.editar) };
  }
  /* A dónde vuelve "Ir a CORREGIR / EDITAR CUENTA": a la misma vista de la que se vino. */
  function volverCuenta() { return (ANCLA0 && ANCLA0.volver) || '#/cuenta'; }
  /* 25/11 · FILA DE ESCRITURAS PROPIAS (caso Oss, cuenta 11: «Otra persona está
     guardando…» al adjuntar). El adjunto, las fotos y el guardado automático salían
     a la vez y peleaban por el mismo candado del CORE. Ahora las escrituras de
     esta vista salen de UNA en UNA: la siguiente espera a que la anterior responda.
     Las lecturas (ver un adjunto, actividades anteriores) no hacen fila. El ancla
     de la cuenta se arma al SALIR, no al pedir: si una escritura anterior creó la
     fila de la cuenta, la siguiente ya viaja con ella. */
  var ESCRIBE_B = { borradorGuardar: 1, evidenciaPreparar: 1, evidenciaListo: 1, evidenciaSubir: 1, evidenciaQuitar: 1,
                    evidenciaArchivoPreparar: 1, evidenciaArchivoListo: 1, evidenciaArchivoSubir: 1, evidenciaArchivoQuitar: 1 };
  var colaEsc = Promise.resolve();
  function enFila(fn) {
    var p = colaEsc.then(fn, fn);
    colaEsc = p.then(function () {}, function () {});
    return p;
  }

  function pedirB(accion, datos, opciones) {
    datos = datos || {};
    if (!(K.esLectura && K.esLectura(K.app, accion))) olvidarVisto();   /* 18/11 */
    var salir = function () {
      if (E && E.idContrato) datos.ancla = anc();
      return K.pedir(accion, datos, opciones);
    };
    return (ESCRIBE_B[accion] ? enFila(salir) : salir())['catch'](function (e) {
      if (e && e.codigo === 'CUENTA_CAMBIO') {
        K.aviso(e.message || 'Tu cuenta cambió. Volvemos a abrirla.', 'malo', 8000);
        E = null;
        setTimeout(function () { abrir(); }, 0);
      }
      throw e;
    });
  }

  /* ── respaldo en el aparato ──
     No sustituye al guardado: es la red por si el teléfono se apaga a
     media redacción. Se borra en cuanto el CORE confirma. */

  function llaveRespaldo() {
    return 'borrador:' + (E ? E.idContrato : '') + ':' + (E ? E.informe : '');
  }

  /* 10/11 · CELULAR Y COMPUTADOR A LA VEZ. Oss guardó la obligación 3 en el celular y el computador
     no la mostraba: el computador tenía un respaldo local VIEJO (con esa casilla vacía) y el respaldo
     le ganaba siempre a lo guardado. Ahora el respaldo recuerda sobre qué versión del servidor se
     escribió (base) y se recupera CASILLA POR CASILLA solo lo que se cambió en este aparato y que el
     servidor no cambió desde entonces. Lo guardado desde otro aparato gana; un respaldo vacío nunca
     tapa un texto guardado. */
  var baseTextos = [];

  function respaldar() {
    try { K.guardar.escribir(llaveRespaldo(), { textos: textos, base: baseTextos, cuando: Date.now(), v: 2 }); }
    catch (e) {}
  }

  /** -> {recuperadas: n, otroEquipo: [obligaciones con lo guardado desde otro aparato]} */
  function recuperarRespaldo() {
    var out = { recuperadas: 0, otroEquipo: [] };
    try {
      var r = K.guardar.leer(llaveRespaldo(), null);
      if (!r || !r.textos || r.textos.length !== textos.length) { olvidarRespaldo(); return out; }
      var base = r.base && r.base.length === textos.length ? r.base : null;
      for (var i = 0; i < r.textos.length; i++) {
        var L = r.textos[i] || '', S = textos[i] || '', B = base ? (base[i] || '') : null;
        if (L === S) continue;
        if (B !== null) {
          if (L === B) continue;                                      /* aquí no se tocó: vale lo guardado */
          if (S === B) { textos[i] = L; out.recuperadas++; continue; } /* solo cambió aquí: se recupera */
          out.otroEquipo.push(i + 1);                                  /* cambió aquí Y en otro aparato: gana lo guardado */
          continue;
        }
        /* respaldo de antes del 10/11 (sin base): solo llena casillas vacías del servidor */
        if (!S.trim() && L.trim()) { textos[i] = L; out.recuperadas++; }
      }
      if (out.recuperadas) { sucio = true; respaldar(); } else olvidarRespaldo();
    } catch (e) {}
    return out;
  }

  function olvidarRespaldo() {
    try { K.guardar.borrar(llaveRespaldo()); } catch (e) {}
  }

  /* ══════════════ entrada ══════════════ */

  function abrir(sub) {
    app.innerHTML = '';
    var caja = K.nodo('<div class="kit-ancho vista"></div>');
    app.appendChild(caja);

    /* 23/10 · llegó otra ancla (o se perdió la de antes): lo cargado ya no vale */
    var a0 = anclaDeCuenta();
    var cambia = a0 ? !ANCLA0 || ANCLA0.t !== a0.t : !!ANCLA0;
    if (cambia) { ANCLA0 = a0; E = null; }
    /* 10/11 · lo cargado hace más de 1 minuto y sin cambios aquí se vuelve a pedir: así se ve lo que se guardó desde el celular */
    if (E && !sucio && !guardando && Date.now() - (E._t || 0) > 60000) E = null;
    if (E && E._viejo) E = null;   /* 18/11 · lo recordado nunca se reusa como fresco */
    if (E) { pintar(caja, sub); precargarAnteriores(); return; }

    var pedido = K.pedir('borradorEstado', ANCLA0 ? { ancla: ANCLA0 } : {});

    /* 18/11 · CABECERA ANTES QUE DATOS (regla 12). Medido: el viaje a Apps
       Script cuesta ~3 s aunque el CORE responda en 0,6 s, y la persona veía
       el esqueleto ~9 s. Ahora lo último que se vio en ESTE equipo se pinta
       al instante, solo para mirar (la vista queda inerte), y en cuanto llega
       lo fresco se repinta lista para trabajar. Escribir nada se hace sobre
       lo recordado: todo pasa por lo fresco. */
    var visto = sub ? null : leerVisto();
    if (visto) {
      cargar(visto);
      E._viejo = true;
      pintar(caja);
      marcarViejo(caja, true);
    }

    (visto ? pedido : K.piezas.esqueletos.mientras(caja, pedido, { forma: 'tarjetas', cuantos: 4 }))
      .then(function (d) {
        guardarVisto(d);
        cargar(d);
        if (!document.body.contains(caja)) return;   /* la persona ya se fue de la vista */
        marcarViejo(caja, false);
        var rec = recuperarRespaldo();
        if (rec.recuperadas) K.aviso('Recuperamos lo que estabas escribiendo la última vez en este equipo.', 'info', 5000);
        if (rec.otroEquipo.length) K.aviso('La obligación ' + rec.otroEquipo.join(', ') + ' se guardó desde otro equipo: dejamos esa versión.', 'aviso', 7000);
        recuperarPend();   /* 25/11 · adjuntos o fotos que quedaron subidos sin guardar */
        pintar(caja, sub);
        precargarAnteriores();
      })
      ['catch'](function (e) {
        if (visto) { E = null; caja.innerHTML = ''; marcarViejo(caja, false); }
        caja.appendChild(errorCaja(e));
      });
  }

  function cargar(d) {
    E = d;
    E._t = Date.now();
    textos = (d.actividades || []).slice();
    baseTextos = textos.slice();
    evidencias = (d.evidencias || []).map(listaEvi);
    ARCH_ON = Object.prototype.toString.call(d.archivosEv) === '[object Array]';
    archivos = ARCH_ON ? d.archivosEv.map(listaArch) : [];
    ARCH_MULTI = ARCH_ON && Number(d.adjuntosTope) > 1;
    ARCH_TOPE = ARCH_MULTI ? Number(d.adjuntosTope) : 1;
  }

  /* ── 18/11 · lo último que se vio (K.recordado: atado al token, 12 h) ── */
  function llaveVisto() { return 'borrador' + (ANCLA0 ? '.' + (ANCLA0.fila || '') + '.' + (ANCLA0.informe || '') : ''); }
  function leerVisto() {
    try {
      var v = K.recordado ? K.recordado.leer(llaveVisto()) : null;
      return (v && v.obligaciones && v.obligaciones.length) ? v : null;
    } catch (e) { return null; }
  }
  function guardarVisto(d) { try { if (K.recordado && d) K.recordado.guardar(llaveVisto(), d); } catch (e) {} }
  /* toda escritura de esta vista tira lo recordado: la próxima apertura no enseña algo de antes del guardado */
  function olvidarVisto() { try { K.guardar.borrar('recordado.' + llaveVisto()); } catch (e) {} }
  function marcarViejo(caja, si) {
    var era = caja.classList.contains('vista--vieja');
    caja.inert = !!si;
    caja.classList.toggle('vista--vieja', !!si);
    if (!si && era) caja.classList.add('vista--repinta');
    var n = caja.parentNode && caja.parentNode.querySelector('.vista-actualiza');
    if (si && !n) caja.parentNode.insertBefore(K.nodo('<p class="vista-actualiza" role="status">Actualizando…</p>'), caja);
    if (!si && n) n.parentNode.removeChild(n);
  }

  function pintar(caja, sub) {
    caja.innerHTML = '';
    /* Las puertas cerradas se explican y no se pinta nada más: enseñar un
       tablero que no se puede usar solo confunde. */
    if (E.puerta === 'devuelta' || E.puerta === 'espera' || E.puerta === 'completa') {
      caja.appendChild(puertaCerrada());
      K.piezas.creditos.montar(caja);
      return;
    }
    if (E.preguntarTotal && !E.total) { caja.appendChild(pedirTotal(caja)); return; }
    /* 26/11 · penúltima o última cuenta con una adición sin registrar: primero la pregunta (js/adicion.js) */
    if (E.preguntarAdicion && window.ADICION) { caja.appendChild(preguntaAdicion(caja, sub)); return; }

    var n = parseInt(String(sub || ''), 10);
    if (n >= 1 && n <= E.obligaciones.length) editor(caja, n);
    else tablero(caja);
  }

  /* ══════════════ puertas ══════════════ */

  function puertaCerrada() {
    var iconos = { devuelta: 'atras', espera: 'reloj', completa: 'check' };
    var titulos = {
      devuelta: 'Tu cuenta fue devuelta',
      espera: 'Tu cuenta sigue en trámite',
      completa: 'Ya terminaste tu contrato'
    };
    /* 28/09 · una sola cosa que hacer, con su botón: con una cuenta DEVUELTA
       o INCOMPLETA, corregirla (aunque ya exista el borrador de la
       siguiente); si la cuenta está en trámite, en qué va y qué sigue. El
       título y el destino los manda el CORE. */
    var c = K.nodo(
      '<section class="kit-tarjeta puerta">' +
      '  <p class="puerta__ico">' + K.icono(iconos[E.puerta] || 'aviso', 34) + '</p>' +
      '  <h3 class="puerta__t">' + K.esc(E.titulo || titulos[E.puerta] || 'Aviso') + '</h3>' +
      '  <p class="puerta__p">' + K.esc(E.motivo || '') + '</p>' +
      '</section>'
    );
    /* 26/11 · ya radicó todas y al contrato le falta una adición por registrar: que la pida */
    if (E.puerta === 'completa' && E.pedirAdicion) {
      var bA = K.nodo('<button type="button" class="kit-btn kit-btn--marca">' + K.icono('enviar', 17) + ' </button>');
      bA.appendChild(document.createTextNode(E.pedirAdicion.texto + ': pedirla'));
      bA.addEventListener('click', function () { K.vibrar(8); location.hash = '#/contratacion/adicion'; });
      c.appendChild(bA);
    }
    if (E.ir) {
      var b = K.nodo('<button type="button" class="kit-btn kit-btn--marca">' +
        K.esc(E.boton || (E.ir === 'cuenta' ? 'Ir a CORREGIR CUENTA' : 'Ir a ESTADO DE CUENTA')) + '</button>');
      b.addEventListener('click', function () { K.vibrar(8); location.hash = E.ir === 'cuenta' ? volverCuenta() : '#/' + E.ir; });
      c.appendChild(b);
    }
    return c;
  }

  /* 26/11 · ¿Tu contrato tiene adición? Con NO, el CORE devuelve el estado
     ya recalculado en el mismo viaje y se sigue con la cuenta. */
  function preguntaAdicion(caja, sub) {
    K.piezas.banner.vista('Mi informe ' + E.informe);
    return window.ADICION.tarjeta(E.preguntarAdicion, {
      vista: 'borrador',
      alResponder: function (d) {
        if (!d || !d.obligaciones) { E = null; abrir(sub); return; }
        guardarVisto(d);
        cargar(d);
        pintar(caja, sub);
        precargarAnteriores();
      }
    });
  }

  /* El total de pagos: se pregunta una sola vez por contrato y de ahí sale
     cuántos informes va a radicar. Va en su propia pantalla porque
     equivocarse aquí descuadra todas las cuentas del contrato. */
  function pedirTotal(caja) {
    var f = K.nodo(
      '<form class="kit-tarjeta total" novalidate>' +
      '  <h3 class="total__t">Antes de empezar</h3>' +
      '  <p class="total__p">Escribe el total de informes o pagos que fija el clausulado ' +
      '  de tu contrato. Si no estás seguro, míralo en tu contrato o pregúntale a tu ' +
      '  supervisor: este número ordena todas tus cuentas.</p>' +
      '  <label class="campo"><span>Total de informes o pagos según el clausulado del contrato</span>' +
      '    <input name="total" type="number" inputmode="numeric" min="1" max="24" required>' +
      '  </label>' +
      '  <p class="total__aviso" role="note">Revisa bien porque no podrás corregir después.</p>' +
      '  <button type="submit" class="kit-btn kit-btn--marca">Empezar mi informe</button>' +
      '</form>'
    );

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = parseInt(f.total.value, 10);
      if (!v || v < 1 || v > 24) {
        K.aviso('Escribe un número entre 1 y 24.', 'malo', 4000);
        return;
      }
      E.total = String(v);
      E.preguntarTotal = false;
      pintar(caja);
    });
    return f;
  }

  /* ══════════════ tablero ══════════════ */

  function tablero(caja) {
    K.piezas.banner.vista('Mi informe ' + E.informe);
    K.piezas.banner.atras(function () { salir(); });

    caja.appendChild(cabecera());
    /* 10/12 · CUENTA ANTICIPADA del cierre de diciembre: cómo escribir lo hecho y lo programado (con voz, una vez por cuenta) */
    var ant = tarjetaAnticipada();
    if (ant) caja.appendChild(ant);
    /* 27/10 · RECOMENDACIONES PARA TU PRÓXIMA CUENTA (las dejó tu supervisor al aprobar la anterior) */
    if (E.recomendaciones) caja.appendChild(tarjetaRecomendaciones());

    var rejilla = K.nodo('<div class="obl-rejilla"></div>');
    E.obligaciones.forEach(function (o, i) {
      rejilla.appendChild(tarjetaObligacion(o, i, caja));
    });
    caja.appendChild(rejilla);

    var pie = K.nodo(
      '<div class="obl-pie">' +
      '  <button type="button" class="kit-btn kit-btn--marca" id="obl-guardar">Guardar mi avance</button>' +
      '  <p class="obl-pie__p">Las fotos ya quedaron guardadas al subirlas. ' +
      '  Este botón guarda lo que escribiste.</p>' +
      '</div>'
    );
    pie.querySelector('#obl-guardar').addEventListener('click', function () {
      guardar(true);
    });
    caja.appendChild(pie);

    montarInsights();
    K.piezas.creditos.montar(caja);
  }

  /* ══════════════ 10/12 · CUENTA ANTICIPADA (cierre de diciembre) ══════════════
     Desde el día de liberación (Diciembre1210.gs), la penúltima y la última cuenta
     se reportan antes de que termine el periodo. El CORE manda E.anticipada
     ({ref: 'aaaa-mm-dd' de hoy, fin si ya se sabe}) en borradorEstado, sin viaje
     nuevo. Lo hecho va en pasado y lo de los días que aún no trabaja, como
     programado: los bombillos no lo castigan (kit/informe-cuentas.js). */
  function antCtx(per) {
    var a = E && E.anticipada;
    if (!a || !a.ref) return null;
    var V = K.piezas.variacion;
    var c = { ref: a.ref, fin: (per && per.hasta) || a.fin || '' };
    return V && V.anticipadaCtx ? V.anticipadaCtx(c) : c;
  }
  function fechaLarga(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (+m[3]) + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+m[2] - 1] : '';
  }
  var ANT_TXT = 'Tu cuenta va antes de que termine tu periodo. Lo que ya hiciste, escríbelo en pasado. ' +
    'Para los días que aún no has trabajado, escribe lo que tienes programado, en una frase aparte. ' +
    'Por ejemplo: «Del 18 al 24 de diciembre se tiene programado realizar dos jornadas recreativas con 40 niños de la vereda Kamala». ' +
    'No mezcles lo hecho con lo programado en la misma frase.';
  function tarjetaAnticipada() {
    var c = antCtx(null);
    if (!c) return null;
    var hasta = c.fin ? fechaLarga(c.fin) : '';
    var t = K.nodo(
      '<section class="var-ant" aria-labelledby="var-ant-t">' +
      '  <p class="var-ant__eti">' + K.icono('calendario', 14) + ' Cierre de diciembre · cuenta anticipada</p>' +
      '  <h3 class="var-ant__t" id="var-ant-t">Escribe lo que hiciste y lo que tienes programado</h3>' +
      '  <p class="var-ant__p">Tu cuenta ' + K.esc(String(E.informe)) + ' va antes de que termine tu periodo' + (hasta ? ' (' + K.esc(hasta) + ')' : '') +
           '. Puedes relacionar lo que proyectas hacer en los días que aún no has trabajado. Lo programado no te baja los bombillos y su soporte no se exige todavía.</p>' +
      '  <div class="var-ant__ej">' +
      '    <p><b>Lo que ya hiciste · en pasado</b>«El 5 de diciembre se entregaron 30 balones a la escuela de la vereda Kamala.»</p>' +
      '    <p><b>Lo que tienes programado · en una frase aparte</b>«Del 18 al 24 de diciembre se tiene programado realizar dos (2) jornadas recreativas con 40 niños de la vereda Kamala.»</p>' +
      '  </div>' +
      '  <p class="var-ant__p">No mezcles las dos cosas en la misma frase: si escribes en pasado algo de un día que todavía no llega, la app te lo avisa.</p>' +
      '  <div class="var-ant__acc"></div>' +
      '</section>');
    var D = window.DICIEMBRE;
    if (D && D.hablar) {
      var acc = t.querySelector('.var-ant__acc');
      var b = K.nodo('<button type="button" class="kit-btn kit-btn--plano"></button>');
      var pintarB = function (sn) { b.innerHTML = K.icono(sn ? 'parar' : 'altavoz', 16) + '<span>' + (sn ? 'Detener' : 'Escuchar') + '</span>'; };
      pintarB(false);
      b.addEventListener('click', function () { K.vibrar && K.vibrar(8); if (D.suena && D.suena()) D.parar(); else D.hablar(ANT_TXT); });
      if (D.oir) D.oir(function (sn) { if (b.isConnected) pintarB(sn); });
      acc.appendChild(b);
      /* la voz habla sola UNA vez por cuenta (no en cada obligación ni cada día) */
      if (D.decirUnaVez) setTimeout(function () { if (t.isConnected) D.decirUnaVez('anticipada-' + (E.idContrato || E.contrato || '') + '-' + E.informe, ANT_TXT); }, 700);
    }
    return t;
  }

  /* 27/10 · llegan en borradorEstado (mismo viaje). Se quedan hasta que las marque como leídas. */
  function tarjetaRecomendaciones() {
    var r = E.recomendaciones;
    var t = K.nodo(
      '<section class="kit-tarjeta obl-rec" aria-labelledby="obl-rec-t">' +
      '  <div class="obl-rec__cab">' + K.icono('info', 20) +
      '    <div><h3 class="obl-rec__t" id="obl-rec-t">Recomendaciones para tu próxima cuenta</h3>' +
      '    <p class="obl-rec__q"></p></div></div>' +
      '  <div class="obl-rec__x"></div>' +
      '  <button type="button" class="kit-btn kit-btn--plano obl-rec__b">' + K.icono('check', 16) + ' Marcar como leídas</button>' +
      '</section>'
    );
    t.querySelector('.obl-rec__q').textContent = 'De ' + (K.piezas.personas ? K.piezas.personas.nombrePropio(r.por) : r.por) +
      ', supervisor(a) del contrato · tras aprobar tu cuenta ' + r.informe + (r.fecha ? ' · ' + String(r.fecha).slice(0, 10) : '');
    var lista = t.querySelector('.obl-rec__x');
    String(r.texto || '').split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (l) {
      var p = K.nodo('<p class="obl-rec__l"></p>');
      p.textContent = l.replace(/^[-•*]\s*/, '');
      lista.appendChild(p);
    });
    var b = t.querySelector('.obl-rec__b');
    var hecho = false;
    var marcar = function () {
      if (hecho) return Promise.resolve();   /* ya quedó: un segundo toque no vuelve a escribir */
      b.disabled = true; b.classList.add('kit-ocupado');
      olvidarVisto();
      return K.pedir('recomendacionesLeidas', { fila: r.fila }, { ms: 45000 }).then(function () {
        hecho = true;
        E.recomendaciones = null;
        t.classList.add('obl-rec--fuera');
        setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 220);
        K.aviso('Listo. Las tendrás en cuenta en este informe.', 'ok', 3500);
      }, function (e) {
        b.disabled = false; b.classList.remove('kit-ocupado');
        K.aviso((e && e.message) || 'No se pudo guardar. Intenta de nuevo.', 'malo', 6000);
      });
    };
    b.addEventListener('click', (K.piezas.antidoble && K.piezas.antidoble.una) ? K.piezas.antidoble.una(marcar) : marcar);
    return t;
  }

  function cabecera() {
    var escritas = textos.filter(function (t) { return String(t || '').trim(); }).length;
    var conFoto = E.obligaciones.filter(function (o, k) { return (evidencias[k] && evidencias[k].length) || (archivos[k] && archivos[k].length); }).length;
    var total = E.obligaciones.length;
    var pct = total ? Math.round(escritas * 100 / total) : 0;
    /* 18/11 · el inicio muestra este avance en la tarjeta de la cuenta en
       curso. Se deja en el teléfono al pintar la cabecera: cero viajes. */
    try { K.guardar.escribir('inicio.progreso', { id: E.idContrato, informe: E.informe, escritas: escritas, conFoto: conFoto, total: total, cuando: Date.now() }); } catch (e) {}

    /* 28/09 (2) · corrigiendo la cuenta devuelta: se dice qué cuenta es, qué
       pidieron y que se termina en CORREGIR CUENTA (rehace los formatos). */
    var corr = null;
    if (E.puerta === 'corregir' || (E.anclada && E.ir === 'cuenta')) {
      corr = K.nodo(
        '<section class="kit-tarjeta obl-corrige">' +
        '  <h3 class="obl-corrige__t">' + K.esc(E.titulo || ('Corrige tu cuenta ' + E.informe)) + '</h3>' +
        (E.observaciones ? '  <div class="cta-devuelta"><b>' + (E.incompleta ? 'Lo que te pidieron completar' : 'Lo que te pidieron corregir') +
          '</b><p>' + K.esc(E.observaciones).replace(/\*([^*\n]{1,200})\*/g, '<b>$1</b>') + '</p></div>' : '') +
        '  <p class="obl-corrige__p">' + K.esc(E.motivo || '') + '</p>' +
        '  <button type="button" class="kit-btn kit-btn--plano">' + K.esc(E.boton || 'Ir a CORREGIR CUENTA') + '</button>' +
        '</section>'
      );
      corr.querySelector('button').addEventListener('click', function () {
        K.vibrar(8);
        if (!sucio) { location.hash = volverCuenta(); return; }
        guardar(false).then(function () { location.hash = volverCuenta(); }, function () {});
      });
    }
    var c = K.nodo(
      '<section class="kit-tarjeta resumen-inf">' +
      '  <div class="resumen-inf__alto">' +
      '    <div>' +
      '      <p class="resumen-inf__e">Informe</p>' +
      '      <p class="resumen-inf__n">' + E.informe +
             (E.total ? ' <span>de ' + K.esc(E.total) + '</span>' : '') + '</p>' +
      '    </div>' +
      '    <span class="kit-pastilla ' + (E.puerta === 'editar' || E.puerta === 'corregir' ? 'kit-pastilla--aviso' : 'kit-pastilla--ok') +
         '" aria-pressed="true">' + (E.puerta === 'corregir' ? 'Corrección' : E.puerta === 'editar' ? 'Borrador' : 'Nuevo') + '</span>' +
      '  </div>' +
      '  <div class="barra"><i style="width:' + Math.max(4, pct) + '%"></i></div>' +
      '  <p class="resumen-inf__p">' + escritas + ' de ' + total + ' obligaciones escritas' +
         ' · ' + conFoto + ' con evidencia</p>' +
      '</section>'
    );
    if (!corr) return c;
    var f = document.createDocumentFragment();
    f.appendChild(corr); f.appendChild(c);
    return f;
  }

  /* 19/11 · «Falta la evidencia» no aplica cuando la obligación no se mide
     (general, o entrega al cierre antes de la última cuenta), cuando la
     actividad dice que no requiere adjunto o cuando no se ejecutó en el
     periodo. Mismo criterio del motor de bombillos: cero viajes. */
  var NO_ADJ_TXT = /\bno\s+(requiere|requirio|necesita|genera|genero|aplica|lleva)\s+(de\s+)?(un\s+|una\s+|ningun\s+|ninguna\s+)?(adjunto|anexo|soporte|evidencia|archivo|documento)s?\b|\bsin\s+(adjunto|anexo|soporte)s?\s+(por|porque|ya)\b|\b(adjunto|anexo|soporte|evidencia)s?\s*:?\s*no\s+aplica\b/;
  function noPideEvidencia(o, texto) {
    var t = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (NO_ADJ_TXT.test(t)) return true;
    var I = K.piezas.informeCuentas;
    if (!I || !I._esGeneral) return false;
    try {
      if (I._esGeneral(o.texto)) return true;
      var ultima = Number(E.total) > 0 && Number(E.informe) >= Number(E.total);
      if (I._esCierre && I._esCierre(o.texto) && !ultima) return true;
      if (I._estr && I._estr.analizar && I._estr.preparar) {
        var R = I._estr.analizar(texto, I._estr.preparar(o.texto, [], E.contrato), { informe: E.informe, total: E.total });
        if (R && (R.estado === 'general' || R.estado === 'noreq')) return true;
      }
    } catch (e) {}
    return false;
  }

  function tarjetaObligacion(o, i, caja) {
    var escrito = String(textos[i] || '').trim();
    var foto = (evidencias[i] || []).length;
    var nArch = (archivos[i] || []).length + (subiendoArch[i] && !subiendoArch[i].reemplaza ? 1 : 0);
    var arch = nArch ? ((archivos[i] || [])[0] || subiendoArch[i]) : null;
    var estado = escrito ? (foto || arch || noPideEvidencia(o, escrito) ? 'lista' : 'escrita') : 'pendiente';
    var rotulos = { lista: 'Completa', escrita: 'Falta la evidencia', pendiente: 'Sin diligenciar' };

    var t = K.nodo(
      '<button type="button" class="obl obl--' + estado + '">' +
      '  <span class="obl__n">' + o.n + '</span>' +
      '  <span class="obl__cuerpo">' +
      '    <span class="obl__txt">' + K.esc(recortar(o.texto, 110)) + '</span>' +
      '    <span class="obl__pie">' +
      '      <span class="obl__estado">' + rotulos[estado] + '</span>' +
           (foto ? '<span class="obl__foto">' + K.icono('clip', 14) + ' ' + foto +
             (foto === 1 ? ' imagen' : ' imágenes') + '</span>' : '') +
           (arch ? '<span class="obl__foto">' + K.icono(iconoArch(arch), 14) + ' ' + nArch + (nArch === 1 ? ' adjunto' : ' adjuntos') + '</span>' : '') +
      '    </span>' +
      '  </span>' +
      '  <span class="obl__flecha">›</span>' +
      '</button>'
    );

    t.addEventListener('click', function () {
      K.vibrar(8);
      location.hash = '#/borrador/' + o.n;
    });
    return t;
  }

  function recortar(s, n) {
    var t = String(s || '').trim();
    return t.length > n ? (t.slice(0, n - 1) + '…') : t;
  }

  /* ══════════════ 30/10 · VARIACIÓN DE LA REDACCIÓN ══════════════
     02/11 · LOS 6 BOMBILLOS EN VIVO. Mientras escribe (300 ms después de la
     última tecla), el mismo motor del informe gerencial (kit/variacion.js)
     mide la FORMA de escribir frente a sus cuentas anteriores y enciende 6
     bombillos: qué hizo distinto, cuántos, para quién, resultado, cuándo y
     soporte. Cada uno dice qué detectó y, al tocarlo, resalta el fragmento.
     No genera texto ni bloquea radicar: es una guía. Las actividades
     anteriores viajan de FONDO al abrir el borrador: la vista no espera. */
  function claveAnt() { return E ? 'act:' + E.idContrato + ':' + E.informe : ''; }
  function precargarAnteriores() {
    var V = K.piezas.variacion;
    if (!V || !E) return null;
    if (!(Number(E.informe) > 1)) return Promise.resolve({ v: 2, obligaciones: [], cuentas: [], actual: null });
    return V.anteriores('actividadesAnteriores', { informe: E.informe, ev: 1 }, claveAnt());   /* 02/11 · ev: con las huellas de las evidencias anteriores */
  }
  /* ══════════ 02/11 · EVIDENCIAS YA USADAS EN UNA CUENTA ANTERIOR ══════════
     Al subir una imagen o un adjunto se compara (en el teléfono, sin viajes)
     con las evidencias de TODAS sus cuentas anteriores, que llegan de fondo
     con las actividades anteriores. Si ya la usó, se le AVISA y decide: no se
     bloquea. Imagen: su forma (kit/huella.js); adjunto: su huella exacta (md5). */
  function anterioresEv(ms) {
    var p = precargarAnteriores();
    if (!p || !K.piezas.huella) return Promise.resolve(null);
    return Promise.race([
      p.then(function (d) { return d; }, function () { return null; }),
      new Promise(function (r) { setTimeout(function () { r(null); }, ms || 2500); })   /* si no ha llegado, no se frena la subida */
    ]);
  }
  function yaUsada(q) {
    var H = K.piezas.huella;
    if (!H || !q || !E || !(Number(E.informe) > 1)) return Promise.resolve(null);
    return anterioresEv().then(function (d) {
      if (!d || !d.evid) return null;
      if (!d._hix) d._hix = H.indice(d);
      var m = H.buscar(d._hix, q)[0];
      return m ? { m: m, umbral: d.evid.umbral } : null;
    })['catch'](function () { return null; });
  }
  /** Con la imagen ya preparada: ¿es la MISMA (archivo contra archivo) o solo muy parecida? Como mucho 6 s. */
  function confirmarImagen(dataUrl, r) {
    var H = K.piezas.huella;
    var p = fetch(dataUrl).then(function (x) { return x.blob(); }).then(function (b) { return createImageBitmap(b); })
      .then(function (bm) { return H.confirmar(bm, r.m.id, r.umbral); });
    return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok(null); }, 6000); })])['catch'](function () { return null; });
  }
  /** true = sigue con la subida; false = elige otra. */
  function revisarRepetido(q, tipo, dataUrl) {
    return yaUsada(q).then(function (r) {
      if (!r) return true;
      var adj = tipo === 'adj';
      return (adj || !dataUrl ? Promise.resolve({ igual: adj }) : confirmarImagen(dataUrl, r)).then(function (f) {
        var igual = !!(f && f.igual);
        K.vibrar(20);
        return K.piezas.confirmar.preguntar({
          titulo: adj ? 'Este archivo ya lo usaste' : (igual ? 'Esta imagen ya la usaste' : 'Esta imagen se parece mucho a una anterior'),
          texto: adj ? 'Este archivo ya lo usaste en tu cuenta ' + r.m.informe + '. Sube la evidencia de este periodo.'
            : igual ? 'Esta imagen ya la usaste en tu cuenta ' + r.m.informe + '. Sube la evidencia de este periodo.'
            : 'Se parece mucho a una de tu cuenta ' + r.m.informe + '. Si es de este periodo, súbela; si no, sube la evidencia de este periodo.',
          si: adj ? 'Subirlo de todas formas' : 'Subirla de todas formas',
          no: adj ? 'Elegir otro archivo' : 'Elegir otra imagen'
        });
      });
    });
  }
  function revisarArchivoRepetido(file) {
    var H = K.piezas.huella;
    if (!H || !E || !(Number(E.informe) > 1)) return Promise.resolve(true);
    return H.md5(file).then(function (md5) { return revisarRepetido({ md5: md5 }, 'adj'); }, function () { return true; });
  }

  /** Un adjunto o una evidencia cambió: los bombillos de esa obligación se vuelven a medir. */
  function cambioSoporte(i) {
    try { document.dispatchEvent(new CustomEvent('var:soporte', { detail: i })); } catch (e) {}
  }

  /* 10/11 · obligaciones donde dijo «Sí, la subo» en «Redactemos juntos» (solo mientras la app está abierta) */
  var evidPend = {};

  /* 10/11 · «Redactemos una actividad juntos {nombre}»: el diálogo con voz o texto (kit/redactemos.js).
     Reemplaza la versión sugerida de «Te ayudo»: la app ya no le da un texto para copiar. */
  function botonRedactemos(donde, o, i, area) {
    var RD = K.piezas.redactemos, V = K.piezas.variacion;
    if (!RD || !donde) return;
    var yo = null;
    try { yo = K.piezas.sesion && K.piezas.sesion.yo ? K.piezas.sesion.yo() : null; } catch (e) {}
    var primera = !(Number(E.informe) > 1);
    var r = RD.crear({
      app: 'CONTRATISTA', n: o.n, informe: E.informe, obligacion: o.texto, area: area, anticipada: !!antCtx(null),
      nombre: (yo && (yo.nombre || yo.nombres)) || '',
      contexto: function () {
        var p = precargarAnteriores();
        if (!V || !p) return Promise.resolve(null);
        return Promise.all([p, V.ic()]).then(function (x) {
          var d = x[0] || {}, I = x[1];
          var prev = primera ? [] : V.previosDe(d, o.n);
          var P = V.preparar(I, o.texto, prev, d.contrato || E.contrato || '');
          var per = V.periodo(d);
          return {
            periodo: per.sinPeriodo ? null : per,
            anteriores: prev.map(function (x2) { return x2.texto; }),
            extra: d.redaccion || null,
            medir: function (t) { return V.medir(I, t, P, { obl: o.texto, desde: per.desde, hasta: per.hasta, soporte: ((evidencias[i] || []).length) + ((archivos[i] || []).length), nContrato: d.contrato || '', n: o.n || i + 1, hermanas: hermanas(i), informe: E.informe, total: E.total, anticipada: antCtx(per) }); }
          };
        });
      },
      alTerminar: function (f) { if (f && f.evid === 'si') evidPend[i] = 'si'; else delete evidPend[i]; }
    });
    donde.appendChild(r.nodo);
  }

  /** 10/11 · «La subo después»: el pendiente con «Ya la subí» (kit/redactemos.js) */
  function pendienteEvidencia(donde, o, i, area, vista) {
    var RD = K.piezas.redactemos;
    if (!RD || !RD.pendiente || !donde) return;
    var G = K.piezas.gemini, T = K.piezas.teayudo;
    var g = G && G.guionGuardado ? G.guionGuardado(o.texto) : null;
    var sug = (g && g.evidencia && g.evidencia.length ? g.evidencia : (T && T._tema ? T._tema(o.texto, '').ent : [])) || [];
    var p = RD.pendiente({
      app: 'CONTRATISTA', n: o.n, informe: E.informe, area: area, evidencias: sug,
      soporte: function () { return ((evidencias[i] || []).length) + ((archivos[i] || []).length); },
      alSubir: function () { var z = vista.querySelector('#edi-zona'); if (z) z.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });
    donde.appendChild(p.nodo);
    var alSop = function (ev) { if (!p.nodo.isConnected) { document.removeEventListener('var:soporte', alSop); return; } if (ev.detail === i) p.actualizar(); };
    document.addEventListener('var:soporte', alSop);
  }

  /** 12/11 · las demás obligaciones de esta cuenta, como están escritas ahora (misma actividad en dos obligaciones) */
  function hermanas(i) {
    return (E.obligaciones || []).map(function (ob, j) { return { n: ob.n || j + 1, texto: textos[j] || '', obl: ob.texto }; })
      .filter(function (h, j) { return j !== i; });
  }

  function tarjetaVariacion(donde, o, i, area, cuenta) {
    var V = K.piezas.variacion;
    if (!V || !donde) return;
    var primera = !(Number(E.informe) > 1);
    var t = K.nodo('<div class="var-bor" aria-live="polite">' +
      '<div class="var-bor__cab"><p class="var-bor__t">' + K.icono('grafica', 16) + ' Así va tu actividad</p></div>' +
      '<div class="var-bor__res"><span class="var-pas var-pas--gen">Preparando tus bombillos…</span></div>' +
      '</div>');
    donde.appendChild(t);
    var res = t.querySelector('.var-bor__res');
    var p = precargarAnteriores();
    if (K.vista && K.vista.adoptar && p && !primera) K.vista.adoptar(p);
    Promise.all([p, V.ic()]).then(function (r) {
      if (!t.isConnected) return;
      var d = r[0] || {}, I = r[1];
      var prev = primera ? [] : V.previosDe(d, o.n);
      var P = V.preparar(I, o.texto, prev, d.contrato || E.contrato || '');
      var per = V.periodo(d);
      var ultima = prev[prev.length - 1];
      res.innerHTML = '';
      var pas = K.nodo('<div class="var-bor__cab"></div>');
      var consejo = K.nodo('<p class="var-bor__consejo" hidden></p>');
      var luces = K.nodo('<div class="var-bor__luces"></div>');
      var ver = K.nodo('<div class="var-bor__ver" hidden></div>');
      var btns = K.nodo('<div class="var-bor__btns"></div>');
      /* 07/11 · Sin «Traer de la cuenta N» (reunión con supervisores: copiar la
         cuenta anterior es lo que se combate). Queda Ver qué se repite. */
      var verRep = null;
      if (ultima) {
        verRep = K.nodo('<button type="button" class="kit-btn kit-btn--plano">' + K.icono('buscar', 16) + ' Ver qué se repite</button>');
        btns.appendChild(verRep);
      }
      var guia = K.nodo('<details><summary>Cómo variar tu redacción (sin inventar)</summary><ul class="var-bor__tips"></ul></details>');
      V.preguntas.forEach(function (q) { guia.querySelector('ul').appendChild(K.nodo('<li>' + K.esc(q) + '</li>')); });
      guia.querySelector('ul').appendChild(K.nodo('<li>Los términos propios de tu obligación (visitas, expedientes, procesos…) puedes repetirlos: lo que se mide es la forma de escribir, no las palabras.</li>'));
      guia.querySelector('ul').appendChild(K.nodo('<li>Escribe solo lo que hiciste y puedes demostrar con tus evidencias.</li>'));
      /* 02/11 · «Te ayudo»: pistas al instante y una versión mejorada de SU texto (kit/teayudo.js) */
      var TA = K.piezas.teayudo, ayuda = null;
      if (TA) ayuda = TA.crear({
        app: 'CONTRATISTA', n: o.n, informe: E.informe, obligacion: o.texto, area: area,
        medir: function (txt) { return V.medir(I, txt, P, { obl: o.texto, desde: per.desde, hasta: per.hasta, soporte: soporte(), nContrato: d.contrato || '', n: o.n || i + 1, hermanas: hermanas(i), informe: E.informe, total: E.total, anticipada: antCtx(per) }); },
        alUsar: function (txt) {
          area.value = txt;
          try { area.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { textos[i] = area.value; cuenta.textContent = area.value.length; sucio = true; respaldar(); }
          clearTimeout(reloj); medirYa();
          TA.irAlHueco(area);
          K.aviso(/\[/.test(txt) ? 'Listo. Llena lo que está entre [corchetes] con tus datos reales y guarda cuando termines.' : 'Listo. Revísala y guarda cuando termines.', 'info', 7000);
        }
      });
      res.appendChild(pas); res.appendChild(consejo); res.appendChild(luces);
      if (ayuda) res.appendChild(ayuda.nodo);
      res.appendChild(ver);
      if (ultima) res.appendChild(btns);
      res.appendChild(guia);
      if (!ultima && !primera) res.appendChild(K.nodo('<p class="var-nada">Tus cuentas anteriores no tienen actividad en esta obligación: el primer bombillo no aplica.</p>'));

      var reloj = null, ultimo = null, modoVer = '';
      function soporte() { return ((evidencias[i] || []).length) + ((archivos[i] || []).length); }
      function pintarVer(rangos, clase) {
        if (!String(area.value || '').trim()) { ver.innerHTML = '<i>Sin texto.</i>'; return; }
        ver.innerHTML = V.resaltar(area.value, rangos, clase);
      }
      function medirYa() {
        var t0 = performance.now();
        var R = V.medir(I, area.value, P, { obl: o.texto, desde: per.desde, hasta: per.hasta, soporte: soporte(), nContrato: d.contrato || '', avisarPeriodo: true, n: o.n || i + 1, hermanas: hermanas(i), informe: E.informe, total: E.total, anticipada: antCtx(per) });
        ultimo = R;
        var vacio = !String(area.value || '').trim();
        pas.innerHTML = vacio ? '<span class="var-pas var-pas--gen">Escribe la actividad de este periodo y se encienden tus bombillos</span>' : V.pastilla(R);
        var c = vacio ? '' : V.consejo(R);
        consejo.hidden = !c; consejo.textContent = c;
        luces.innerHTML = '';
        if (!vacio) luces.appendChild(V.bombillos(R, 'contratista', function (k, rangos) {
          if (k < 0) { ver.hidden = modoVer !== 'rep'; if (!ver.hidden) pintarVer(R.rep, 'var-rep'); return; }
          modoVer = 'b'; ver.hidden = false; pintarVer(rangos, k === 0 ? 'var-rep' : k === 'proy' ? 'var-proy' : 'var-hit');
        }));
        /* 10/11 · dijo en «Redactemos juntos» que SÍ sube evidencia: el soporte queda naranja hasta que la suba */
        if (!vacio && evidPend[i] === 'si' && !soporte()) {
          var li6 = luces.querySelectorAll('.var-bom__i')[5];
          if (li6 && /var-bom__i--rojo|var-bom__i--amarillo/.test(li6.className)) { li6.classList.remove('var-bom__i--rojo', 'var-bom__i--amarillo'); li6.classList.add('var-bom__i--naranja'); }
        }
        if (modoVer === 'rep' && !ver.hidden) pintarVer(R.rep, 'var-rep');
        else if (modoVer === 'b') { ver.hidden = true; modoVer = ''; }
        if (ayuda) ayuda.actualizar(R);
        if (window.KIT_MED) window.KIT_MED.push(performance.now() - t0);
      }
      area.addEventListener('input', function () { clearTimeout(reloj); reloj = setTimeout(medirYa, V.ESPERA || 300); });
      var alSoporte = function (ev) { if (!t.isConnected) { document.removeEventListener('var:soporte', alSoporte); return; } if (ev.detail === i) medirYa(); };
      document.addEventListener('var:soporte', alSoporte);
      if (verRep) verRep.addEventListener('click', function () {
        var abrir = !(modoVer === 'rep' && !ver.hidden);
        modoVer = abrir ? 'rep' : ''; ver.hidden = !abrir;
        verRep.innerHTML = K.icono('buscar', 16) + (abrir ? ' Ocultar' : ' Ver qué se repite');
        if (abrir) pintarVer(ultimo ? ultimo.rep : [], 'var-rep');
      });
      medirYa();
    })['catch'](function () {
      /* CORE sin la ruta o sin red: la tarjeta se va sin estorbar */
      if (t.isConnected) t.remove();
    });
  }

  /* ══════════════ editor de una obligación ══════════════ */

  function editor(caja, n) {
    var i = n - 1;
    var o = E.obligaciones[i];

    K.piezas.banner.vista('Obligación ' + n + ' de ' + E.obligaciones.length);
    K.piezas.banner.atras(function () { location.hash = '#/borrador'; });

    /* El botón flotante de Insights es del tablero, no de aquí: en un
       teléfono se planta encima del botón Siguiente y hay que pelearse con
       él para pasar de obligación. Además, dentro de una obligación no hay
       nada que analizar. */
    /* 4.9 · Oss pidió Insights en TODAS las vistas, también aquí. Se
       queda, pero con su guía de redacción y SUBIDO (alto): así no tapa
       el Siguiente. Y con el clic sostenido se mueve adonde estorbe menos. */
    if (window.AYUDA) window.AYUDA.montar('borradorObligacion', { vista: 'Obligación ' + n });

    var v = K.nodo(
      '<section class="edi">' +
      '  <div class="kit-tarjeta edi__obl">' +
      '    <p class="edi__e">Obligación contractual</p>' +
      '    <p class="edi__texto">' + K.esc(o.texto) + '</p>' +
      '  </div>' +
      '  <div class="kit-tarjeta edi__campo">' +
      '    <label class="edi__lab" for="edi-act">Actividades ejecutadas para su cumplimiento</label>' +
      (antCtx(null)
        ? '    <p class="edi__ant">' + K.icono('calendario', 14) + ' <span>Cuenta anticipada: lo que ya hiciste, en pasado; lo de los días que aún no trabajas, en una frase aparte como programado («Del … al … se tiene programado…»).</span></p>' +
          '    <textarea id="edi-act" class="edi__area" rows="8" ' +
          '      placeholder="En pasado, lo que ya hiciste en este periodo. En una frase aparte, lo que tienes programado: Del 18 al 24 de diciembre se tiene programado…"></textarea>'
        : '    <textarea id="edi-act" class="edi__area" rows="8" ' +
          '      placeholder="Redacta de forma cuantitativa y usando verbos en pasado, las ' +
          '      actividades que realizaste en este periodo."></textarea>') +
      '    <p class="edi__cuenta"><span id="edi-cuenta">0</span> caracteres</p>' +
      '  </div>' +
      '  <div class="kit-tarjeta edi__evi edi__bloque">' +
      '    <p class="edi__bt">' + K.icono('imagen', 20) + '<span>IMÁGENES DE EVIDENCIAS DEL CUMPLIMIENTO</span></p>' +
      '    <p class="edi__bs">Opcional · hasta 3 imágenes (JPG o PNG). Los PDF, Word o Excel van en Archivo de evidencia.</p>' +
      '    <div id="edi-zona"></div>' +
      '  </div>' +
      (ARCH_ON
        ? '  <div class="kit-tarjeta edi__evi edi__bloque edi__bloque--arch">' +
          '    <p class="edi__bt">' + K.icono('documento', 20) + '<span>ARCHIVO DE EVIDENCIA DEL CUMPLIMIENTO</span></p>' +
          '    <p class="edi__bs">' + (ARCH_MULTI ? 'Opcional · hasta ' + ARCH_TOPE + ' adjuntos PDF, Word o Excel de hasta 10 MB cada uno' : 'Opcional · un archivo PDF, Word o Excel de hasta 10 MB') + '</p>' +
          '    <div id="edi-arch"></div>' +
          '  </div>'
        : '') +
      '  <div class="edi__nav">' +
      '    <button type="button" class="kit-btn kit-btn--plano" id="edi-ant">' + K.icono('atras', 17) + ' Anterior</button>' +
      '    <button type="button" class="kit-btn kit-btn--marca" id="edi-sig">Siguiente ' + K.icono('adelante', 17) + '</button>' +
      '  </div>' +
      '</section>'
    );
    caja.appendChild(v);

    var area = v.querySelector('#edi-act');
    var cuenta = v.querySelector('#edi-cuenta');
    area.value = textos[i] || '';
    cuenta.textContent = area.value.length;

    area.addEventListener('input', function () {
      textos[i] = area.value;
      cuenta.textContent = area.value.length;
      sucio = true;
      respaldar();
    });

    botonRedactemos(v.querySelector('.edi__campo'), o, i, area);
    pendienteEvidencia(v.querySelector('.edi__campo'), o, i, area, v);
    tarjetaVariacion(v.querySelector('.edi__campo'), o, i, area, cuenta);
    zonaEvidencia(v.querySelector('#edi-zona'), i);
    if (ARCH_ON) zonaArchivo(v.querySelector('#edi-arch'), i);

    var ant = v.querySelector('#edi-ant'), sig = v.querySelector('#edi-sig');
    ant.disabled = n <= 1;
    if (n >= E.obligaciones.length) sig.innerHTML = 'Terminar ' + K.icono('check', 17);

    ant.addEventListener('click', function () { mover(n - 1); });
    sig.addEventListener('click', function () {
      if (n >= E.obligaciones.length) { guardar(true).then(function () { location.hash = '#/borrador'; }); }
      else mover(n + 1);
    });

    K.piezas.creditos.montar(caja);

    /* En el teléfono conviene empezar escribiendo; en el computador no, que
       el salto del teclado virtual no existe y el foco roba el scroll. */
    if (window.matchMedia('(max-width: 720px)').matches) setTimeout(function () { area.focus(); }, 320);
  }

  /* Pasar de obligación guarda por el camino, en silencio. Es lo que hace
     que cerrar la app a mitad no duela: cada salto deja lo anterior a
     salvo sin que nadie tenga que acordarse de pulsar nada. */
  function mover(n) {
    guardar(false)['catch'](function () {});
    location.hash = '#/borrador/' + n;
  }

  /* ══════════════ evidencia ══════════════
     4.4: hasta TRES por obligación. Antes era una sola, y cuando la
     persona elegía varias fotos el navegador las pegaba en un collage
     para que cupieran en la única celda que había. El collage salía
     borroso y ya no se podía separar. Ahora cada foto sube entera y por
     su cuenta, y el formato de evidencias las acomoda lado a lado. */

  var EVI_TOPE = 3;

  /* El CORE devuelve una lista; las cuentas viejas traen una sola url en
     texto. Se admiten las dos formas para que un borrador de ayer siga
     abriéndose. */
  function listaEvi(v) {
    if (!v) return [];
    if (Object.prototype.toString.call(v) === '[object Array]') {
      return v.filter(function (u) { return !!u; });
    }
    return String(v).split(/\s*\|\s*|\s+/).filter(function (u) { return !!u; });
  }

  function evisDe(i) {
    if (!evidencias[i]) evidencias[i] = [];
    return evidencias[i];
  }

  function zonaEvidencia(destino, i) {
    destino.innerHTML = '';
    var lista = evisDe(i);

    lista.forEach(function (url, k) {
      destino.appendChild(fichaEvidencia(destino, i, url, k + 1, lista.length));
    });
    if (fotosPend[i]) { destino.appendChild(fichaFotosPend(destino, i)); return; }   /* 25/11 · primero reintentar o descartar */

    if (lista.length < EVI_TOPE) {
      var zona = K.nodo('<div id="evi-caja-' + i + '"></div>');
      destino.appendChild(zona);

      K.piezas.adjuntos.montar(zona, {
        acepta: 'image/*',
        varios: true,
        maximo: EVI_TOPE - lista.length,
        maximoMB: 25,
        alRechazar: function (f) { return aArchivoEvidencia(i, f); },   /* 27/10 */
        alCambiar: function (archivos) {
          if (archivos && archivos.length) subir(destino, i, archivos);
        }
      });

      destino.appendChild(K.nodo(
        '<p class="evi-nota">' +
        (lista.length
          ? 'Puedes añadir ' + (EVI_TOPE - lista.length) +
            (EVI_TOPE - lista.length === 1 ? ' evidencia más.' : ' evidencias más.')
          : 'Hasta ' + EVI_TOPE + ' imágenes por obligación. El formato las acomoda ' +
            'solo: ya no tienes que juntarlas en una sola foto.') +
        '</p>'
      ));
    }
  }

  /* 25/11 · Fotos que ya están en Drive y no alcanzaron a registrarse: Reintentar (mismo rid) o Descartar. */
  function fichaFotosPend(destino, i) {
    var p = fotosPend[i], n = p.items.length;
    var f = K.nodo(
      '<div class="evi-ok evi-ok--pend" role="status">' +
      '  <span class="arch-ok__ico">' + K.icono('imagen', 22) + '</span>' +
      '  <div class="evi-ok__txt">' +
      '    <p class="evi-ok__t">' + (n > 1 ? n + ' fotos sin guardar' : '1 foto sin guardar') + '</p>' +
      '    <p class="evi-ok__p">' + K.esc(p.error || '') + ' No se ' + (n > 1 ? 'perdieron' : 'perdió') + ': toca Reintentar.</p>' +
      '  </div>' +
      '  <div class="evi-ok__btns">' +
      '    <button type="button" class="kit-btn kit-btn--marca evi-ok__b" data-a="reintentar">' + K.icono('recargar', 16) + ' Reintentar</button>' +
      '    <button type="button" class="kit-btn kit-btn--plano evi-ok__b" data-a="descartar">' + K.icono('cerrar', 16) + ' Descartar</button>' +
      '  </div>' +
      '</div>');
    var re = f.querySelector('[data-a="reintentar"]');
    re.addEventListener('click', function () {
      if (re.disabled) return;
      re.disabled = true; re.classList.add('kit-ocupado');
      var t0 = Date.now();
      pedirB('evidenciaListo', { obligacion: i + 1, items: p.items, total: E.total || '', rid: p.rid }, { ms: 60000 })
        .then(function (r) {
          Object.keys(p.locales || {}).forEach(function (id) { eviLocal[id] = p.locales[id]; });
          evidencias[i] = listaEvi(r.urls);
          cambioSoporte(i);
          if (r.informe) E.informe = r.informe;
          if (r.fila && !E.fila) E.fila = r.fila;
          delete fotosPend[i];
          quitarPend('fotos', i);
          medir('evidenciasReintento', t0);
          K.aviso(n > 1 ? 'Las fotos quedaron guardadas.' : 'La foto quedó guardada.', 'ok', 4000);
          zonaEvidencia(destino, i);
        }, function (e) {
          re.disabled = false; re.classList.remove('kit-ocupado');
          if (reintentable(e)) { p.error = motivoAmable(e); K.aviso('Todavía no se pudo. ' + p.error + ' Inténtalo en un momento.', 'aviso', 6000); zonaEvidencia(destino, i); return; }
          delete fotosPend[i];
          quitarPend('fotos', i);
          K.aviso((e && e.message) || 'No se pudo guardar la foto.', 'malo', 6000);
          zonaEvidencia(destino, i);
        });
    });
    f.querySelector('[data-a="descartar"]').addEventListener('click', function () {
      delete fotosPend[i];
      quitarPend('fotos', i);
      zonaEvidencia(destino, i);
    });
    return f;
  }

  /* Cada evidencia ya cargada, con su número y sus tres acciones. */
  function fichaEvidencia(destino, i, url, ranura, cuantas) {
    var f = K.nodo(
      '<div class="evi-ok">' +
      '  <img class="evi-ok__mini" src="' + K.esc(miniatura(url)) + '" alt="Evidencia ' + ranura + '">' +
      '  <div class="evi-ok__txt">' +
      '    <p class="evi-ok__t">Evidencia ' + ranura + (cuantas > 1 ? ' de ' + cuantas : '') + '</p>' +
      '    <p class="evi-ok__p">Ya quedó guardada.</p>' +
      '  </div>' +
      '  <div class="evi-ok__btns">' +
      '    <button type="button" class="kit-btn evi-ok__b" data-a="ver">' + K.icono('buscar', 16) + ' Ver</button>' +
      '    <button type="button" class="kit-btn evi-ok__b" data-a="cambiar">' + K.icono('recargar', 16) + ' Cambiar</button>' +
      '    <button type="button" class="kit-btn kit-btn--malo evi-ok__b" data-a="quitar">' + K.icono('basura', 16) + ' Quitar</button>' +
      '  </div>' +
      '</div>'
    );

    f.querySelector('[data-a="ver"]').addEventListener('click', function () {
      /* El carrusel recibe TODAS las de la obligación y se abre en esta:
         así se comparan sin salir y sin volver a cargar. */
      var lista = evisDe(i);
      K.piezas.carrusel.abrir(lista.map(function (u, k) {
        return { url: verEnGrande(u), titulo: 'Obligación ' + (i + 1) + ' · evidencia ' + (k + 1) };
      }), { indice: ranura - 1 });
    });
    f.querySelector('[data-a="cambiar"]').addEventListener('click', function () {
      cambiar(destino, i, ranura);
    });
    f.querySelector('[data-a="quitar"]').addEventListener('click', function () {
      quitar(destino, i, ranura);
    });

    return f;
  }

  /* Cambiar una: se pide la foto nueva y se manda a ESA ranura. La vieja
     la borra el CORE cuando la nueva ya está arriba, no antes. */
  function cambiar(destino, i, ranura) {
    var caja = K.nodo('<div class="evi-cambiar"><p class="evi-nota">Elige la imagen que reemplaza a la ' + ranura + '.</p></div>');
    destino.innerHTML = '';
    destino.appendChild(caja);
    var zona = K.nodo('<div></div>');
    caja.appendChild(zona);

    K.piezas.adjuntos.montar(zona, {
      acepta: 'image/*', varios: false, maximo: 1, maximoMB: 25,
      alRechazar: function (f) { return aArchivoEvidencia(i, f); },   /* 27/10 */
      alCambiar: function (archivos) {
        if (archivos && archivos.length) subir(destino, i, [archivos[0]], ranura);
      }
    });

    var no = K.nodo('<button type="button" class="kit-btn kit-btn--plano">Dejarla como está</button>');
    no.addEventListener('click', function () { zonaEvidencia(destino, i); });
    caja.appendChild(no);
  }

  /* Las fotos suben de una en una y en fila: cada una queda guardada en su
     ranura antes de empezar la siguiente. Si la tercera falla, las dos
     primeras ya están a salvo. */
  function subir(destino, i, archivos, ranuraFija) {
    var lista = evisDe(i);
    var cupo = ranuraFija ? 1 : Math.max(0, EVI_TOPE - lista.length);
    var tanda = archivos.slice(0, cupo);
    if (!tanda.length) {
      K.aviso('Esta obligación ya tiene sus ' + EVI_TOPE + ' evidencias.', 'info', 4000);
      zonaEvidencia(destino, i);
      return;
    }

    /* 03/11 · SUBIDA DIRECTA A DRIVE. Medido en producción: cada foto viajaba
       entera por Apps Script (evidenciaSubir, mediana 9-10 s de servidor POR
       FOTO). Ahora UN viaje abre las subidas de todas las fotos — y sale ya,
       mientras el teléfono las comprime y revisa —, el teléfono las sube
       directo a Drive en paralelo y OTRO viaje las registra todas. Con un CORE
       sin las rutas nuevas (o sin cuota de Google) se sube como antes. */
    var t0 = Date.now(), tm = {};
    var vuelo = pedirB('evidenciaPreparar', {
      obligacion: i + 1, cantidad: tanda.length, ranura: ranuraFija || '', total: E.total || ''
    }, { ms: 60000 }).then(function (p) { tm.preparar = Date.now() - t0; return p; },
      function (e) { tm.preparar = Date.now() - t0; return { error: e }; });

    /* 02/11 · primero se preparan (y se miran contra las cuentas anteriores):
       si una ya la usó, se le avisa ANTES de subir y decide. */
    var listas = [];
    function prepararTodas(k) {
      if (k >= tanda.length) return Promise.resolve();
      return K.piezas.imagenes.preparar(tanda[k]).then(function (img) {
        return revisarRepetido(img.huella, 'img', img.dataUrl).then(function (ok) { if (ok) listas.push(img); });
      }).then(function () { return prepararTodas(k + 1); });
    }
    prepararTodas(0).then(function () {
      if (!listas.length) { zonaEvidencia(destino, i); return; }
      empezar();
    }, function (e) {
      K.aviso(e && e.message ? e.message : 'No se pudo leer la foto.', 'malo', 6000);
      zonaEvidencia(destino, i);
    });

    var puestas = 0;

    function empezar() {
      K.piezas.guardado.abrir({
        titulo: listas.length > 1 ? 'Subiendo tus evidencias' : 'Subiendo tu evidencia',
        sub: 'No cierres esta ventana hasta que termine.',
        pasos: ['Preparando la imagen…', 'Subiéndola a tu carpeta…', 'Dejándola guardada…']
      });
      vuelo.then(function (p) {
        var ses = p && !p.error && p.sesiones;
        if (!ses || ses.length < listas.length) {
          var e = p && p.error;
          /* un error de la regla (ya tiene sus 3, cuenta cerrada…) se dice; lo demás va por el camino de antes */
          if (e && e.message && e.codigo !== 'VIA_VIEJA' && e.codigo !== 'GOOGLE_OCUPADO' && !/no tiene la accion/i.test(e.message) &&
              ['SIN_RED', 'SERVIDOR', 'TIEMPO', 'RESPUESTA_NO_JSON', 'RED_LENTA', 'OCUPADO'].indexOf(e.codigo) < 0) {
            K.piezas.guardado.fallo();
            K.aviso(e.message, 'malo', 6000);
            zonaEvidencia(destino, i);
            return;
          }
          siguiente(0);
          return;
        }
        if (p.informe) E.informe = p.informe;
        if (p.fila && !E.fila) E.fila = p.fila;
        directo(ses);
      });
    }

    /* Los bytes directo a Drive (todas a la vez) y un solo registro al final.
       Si alguna no sube, las que sí quedan registradas y la que falta va por
       el camino de antes. */
    function directo(ses) {
      var t1 = Date.now(), bytes = 0;
      Promise.all(listas.map(function (img, k) {
        return fetch(img.dataUrl).then(function (x) { return x.blob(); }).then(function (b) {
          bytes += b.size;
          return ponerEnDrive(ses[k].sesion, b, 'image/jpeg', -1);
        }).then(function (id) { return { id: id, ranura: ses[k].ranura, huella: img.huella || '', _local: img.dataUrl }; },
          function () { return null; });
      })).then(function (subidas) {
        tm.drive = Date.now() - t1;
        var ok = subidas.filter(function (x) { return !!x; });
        var faltan = listas.filter(function (img, k) { return !subidas[k]; });
        if (!ok.length) { siguiente(0); return; }
        var t2 = Date.now();
        var items = ok.map(function (x) { return { id: x.id, ranura: x.ranura, huella: x.huella }; });
        /* 25/11 · ya están en Drive: quedan anotadas (y con su rid) hasta que el CORE las registre */
        var ridL = 'el' + t2.toString(36) + Math.random().toString(36).slice(2, 7);
        var locales = {};
        ok.forEach(function (x) { locales[x.id] = x._local; });
        anotarPend('fotos', i, { items: items, rid: ridL });
        return pedirB('evidenciaListo', { obligacion: i + 1, items: items, total: E.total || '', rid: ridL }, { ms: 60000 })
          .then(function (r) {
            tm.listo = Date.now() - t2;
            quitarPend('fotos', i);
            ok.forEach(function (x) { eviLocal[x.id] = x._local; });
            evidencias[i] = listaEvi(r.urls);
            cambioSoporte(i);
            if (r.informe) E.informe = r.informe;
            if (r.fila && !E.fila) E.fila = r.fila;
            puestas += r.puestas || ok.length;
            medir('evidenciasDirecto', t0, bytes, tm);
            if (faltan.length) { listas = faltan; siguiente(0); return; }
            siguiente(listas.length);
          }, function (e) {
            /* 25/11 · no es una regla: las fotos ya subidas NO se pierden, se quedan con Reintentar */
            if (reintentable(e)) {
              fotosPend[i] = { items: items, rid: ridL, locales: locales, error: motivoAmable(e) };
              K.piezas.guardado.fallo();
              K.aviso((items.length > 1 ? 'Las fotos no alcanzaron' : 'La foto no alcanzó') + ' a guardarse. ' + (items.length > 1 ? 'Quedaron' : 'Quedó') + ' en la obligación ' + (i + 1) + ': toca Reintentar.', 'aviso', 7000);
              zonaEvidencia(destino, i);
              return;
            }
            quitarPend('fotos', i);
            throw e;
          });
      })['catch'](function (e) {
        K.piezas.guardado.fallo();
        K.aviso(e && e.message ? e.message : 'No se pudo guardar la foto.', 'malo', 6000);
        zonaEvidencia(destino, i);
      });
    }

    function siguiente(k) {
      if (k >= listas.length) {
        K.piezas.guardado.listo({
          sub: puestas > 1 ? 'Las ' + puestas + ' evidencias quedaron guardadas.'
                           : 'La evidencia quedó guardada.'
        });
        zonaEvidencia(destino, i);
        return;
      }
      Promise.resolve(listas[k])
        .then(function (img) {
          return pedirB('evidenciaSubir', {
            obligacion: i + 1,
            imagen: img.dataUrl,
            huella: img.huella || '',   /* 02/11 · la guarda el CORE (Huellas1102.gs) */
            ranura: ranuraFija || (evisDe(i).length + 1),
            total: E.total || ''
          });
        })
        .then(function (r) {
          evidencias[i] = listaEvi(r.urls && r.urls.length ? r.urls : r.url);
          cambioSoporte(i);
          if (r.informe) E.informe = r.informe;
          if (r.fila && !E.fila) E.fila = r.fila;   /* 23/10 · la fila nueva viaja en el ancla */
          puestas++;
          siguiente(k + 1);
        })
        ['catch'](function (e) {
          K.piezas.guardado.fallo();
          K.aviso(e && e.message ? e.message : 'No se pudo subir la foto.', 'malo', 6000);
          zonaEvidencia(destino, i);
        });
    }
  }

  function quitar(destino, i, ranura) {
    /* 4.5: era un window.confirm, con el dominio de GitHub de título.
       Ahora la pregunta es de la app, y se ve de qué obligación habla. */
    K.piezas.confirmar.preguntar({
      titulo: 'Quitar la evidencia',
      texto: 'Vas a quitar la evidencia ' + ranura + ' de la obligación ' + (i + 1) +
             '. Se borra también de tu carpeta de Drive y esto no se puede deshacer.',
      si: 'Sí, quitarla',
      no: 'Dejarla',
      peligro: true
    }).then(function (ok) {
      if (!ok) return;
      K.piezas.guardado.abrir({ titulo: 'Quitando la evidencia' });
      pedirB('evidenciaQuitar', { obligacion: i + 1, ranura: ranura })
        .then(function (r) {
          evidencias[i] = listaEvi(r && r.urls);
          cambioSoporte(i);
          K.piezas.guardado.listo({ sub: 'Ya la quitamos.' });
          zonaEvidencia(destino, i);
        })
        ['catch'](function (e) {
          K.piezas.guardado.fallo();
          K.aviso(e && e.message ? e.message : 'No se pudo quitar.', 'malo', 5000);
        });
    });
  }

  /* Drive entrega el enlace /view, que dentro de un <img> no pinta nada.
     La miniatura tiene su propia dirección y la vista grande, otra. */
  /* 03/11 · las fotos recién subidas directo se ven con su copia del teléfono:
     su permiso por enlace lo pone el reloj del CORE en unos minutos. */
  var eviLocal = {};

  function miniatura(url) {
    var id = idDrive(url);
    if (id && eviLocal[id]) return eviLocal[id];
    return id ? ('https://drive.google.com/thumbnail?id=' + id + '&sz=w320') : url;
  }

  function verEnGrande(url) {
    var id = idDrive(url);
    if (id && eviLocal[id]) return eviLocal[id];
    return id ? ('https://drive.google.com/thumbnail?id=' + id + '&sz=w1600') : url;
  }

  function idDrive(url) {
    var m = String(url || '').match(/(?:\/d\/|id=)([a-zA-Z0-9_-]{15,})/);
    return m ? m[1] : '';
  }


  /* ══════════════ adjuntos de evidencia (05/10 · 23/10) ══════════════
     23/10 · hasta CINCO adjuntos por obligación (PDF, Word o Excel, hasta
     10 MB cada uno): el primero y "Agregar otro adjunto". Se adjuntan
     tocando, arrastrando o con Ctrl+V. El CORE los numera en Drive por
     obligación y orden: 1.1., 1.2.… (si se quita uno, los demás se
     renumeran). Suben DE FONDO: se puede seguir escribiendo o pasar a otra
     obligación mientras tanto. Reemplazar o quitar borra el anterior de
     Drive para siempre (lo hace el CORE, en cola). */

  var ARCH_TOPE = 5;
  var ARCH_ACEPTA = '.pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,' +
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
    'application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  var ARCH_EXT = { pdf: 1, doc: 1, docx: 1, xls: 1, xlsx: 1 };
  var RE_NUM = /^\s*\d+\.\d+\.\s+/;

  /* Lo que manda el CORE por obligación: null, un objeto (CORE de antes) o
     un objeto con .todos (23/10). Siempre se guarda como LISTA. */
  function listaArch(v) {
    if (!v) return [];
    if (Object.prototype.toString.call(v) === '[object Array]') return v.filter(Boolean);
    if (Object.prototype.toString.call(v.todos) === '[object Array]') return v.todos.filter(Boolean);
    return v.id ? [v] : [];
  }
  function archDe(i) {
    if (!archivos[i]) archivos[i] = [];
    return archivos[i];
  }

  function extDe(nombre) {
    var m = /\.([a-z0-9]{2,5})$/i.exec(String(nombre || ''));
    var e = m ? m[1].toLowerCase() : '';
    return ARCH_EXT[e] ? e : '';
  }

  function esOficina(file) {
    return !!(extDe(file && file.name) || /pdf|msword|wordprocessingml|ms-excel|spreadsheetml/.test((file && file.type) || ''));
  }

  function iconoArch(a) {
    var e = (a && (a.ext || extDe(a.nombre))) || '';
    return e === 'pdf' ? 'pdf' : (e === 'xls' || e === 'xlsx') ? 'hoja' : 'documento';
  }

  /* Lo mismo que limpia el CORE (FCEV_limpiarNombre_), para que lo que la
     persona ve en el campo sea lo que va a quedar en Drive (sin el 1.1.,
     que lo pone el CORE). */
  function limpiarNombre(s) {
    var t = String(s || '').replace(/\.(pdf|docx?|xlsx?)$/i, '').replace(RE_NUM, '');
    t = t.replace(/[\\\/:*?"<>|#%{}~&·\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    t = t.replace(/^[.\-\s]+|[.\-\s]+$/g, '');
    return t.length > 80 ? t.slice(0, 80).trim() : t;
  }

  /* 27/10 · NOMBRE GENÉRICO: misma regla que el CORE (FC1027_generico_).
     Un nombre hecho solo de números, fechas, símbolos o palabras que no dicen
     qué contiene ("3", "_5", "WPS Office", "IMG-2026…", "Documento") no se
     deja guardar. */
  var GENERICAS = ('img image imagen imagenes whatsapp scan scanned escaneo escaneado escaneada captura capturas ' +
    'pantalla screenshot pdf doc docx xls xlsx archivo archivos documento documentos document file files nuevo nueva new ' +
    'untitled sin titulo copia copy wps office microsoft word excel camscanner adobe libro book hoja hojas calculo anexo ' +
    'anexos evidencia evidencias soporte soportes prueba pruebas test download descarga descargas foto fotos photo photos ' +
    'informe del de la las los el y para con por obligacion obligaciones mi tu').split(' ');
  function nombreGenerico(nombre) {
    var t = String(nombre || '').replace(RE_NUM, '').replace(/\.(pdf|docx?|xlsx?)$/i, '').toLowerCase()
      .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i').replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u')
      .replace(/\(\d+\)/g, ' ');
    var pal = t.replace(/[^a-zñ]+/g, ' ').trim().split(' ').filter(function (p) { return p.length >= 3; });
    if (!pal.length || pal.join('').length < 4) return true;
    for (var k = 0; k < pal.length; k++) if (GENERICAS.indexOf(pal[k]) < 0) return false;
    return true;
  }

  /* "1.2." del nombre, o el que le toca por su lugar. */
  function numDe(i, k, a) {
    var m = /^\s*(\d+\.\d+)\./.exec((a && a.nombre) || '');
    return m ? m[1] : (i + 1) + '.' + (k + 1);
  }
  function sinNum(nombre) { return String(nombre || '').replace(RE_NUM, ''); }

  /* Repinta el bloque solo si la persona sigue en esa obligación. */
  function repintarArch(i) {
    var d = document.getElementById('edi-arch');
    if (d && location.hash === '#/borrador/' + (i + 1)) zonaArchivo(d, i);
  }

  /* 27/10 · CANDADO DE EVIDENCIAS (caso ANGELA JIMENEZ 359).
     Antes había aquí un escuchador de pegado en TODA la página: un PDF
     pegado con Ctrl+V en cualquier parte —también encima de las imágenes—
     se iba sin avisar al archivo de evidencia, con el nombre original
     ("3", "_5", "WPS Office"). Ahora cada casilla recibe solo lo suyo y
     solo si el puntero está encima (kit/adjuntos.js). Si en la casilla de
     imágenes llega un PDF, Word o Excel, se avisa y se lleva a la persona
     al bloque "Archivo de evidencia" de esa misma obligación. */
  function aArchivoEvidencia(i, f) {
    if (!esOficina(f)) return false;   /* otro tipo: el aviso de siempre */
    K.vibrar(30);
    var d = document.getElementById('edi-arch');
    if (!ARCH_ON || !d) {
      K.aviso('«' + (f.name || 'Ese archivo') + '» no es una imagen. Aquí solo van imágenes (JPG o PNG).', 'malo', 7000);
      return true;
    }
    K.aviso('«' + (f.name || 'Ese archivo') + '» no es una imagen. Los PDF, Word o Excel van en ARCHIVO DE EVIDENCIA ' +
            'de esta obligación: te llevamos ahí. Pon el puntero encima de esa casilla y pégalo (Ctrl+V) o tócala para elegirlo.', 'aviso', 9000);
    var bloque = d.closest ? d.closest('.edi__bloque') : d;
    /* si ya hay adjuntos, se abre la casilla de "Agregar otro" para que quede lista */
    var otro = d.querySelector('.arch-otro');
    if (otro && !otro.disabled) otro.click();
    try { bloque.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { bloque.scrollIntoView(); }
    bloque.classList.remove('edi__bloque--lleva');
    void bloque.offsetWidth;
    bloque.classList.add('edi__bloque--lleva');
    setTimeout(function () { bloque.classList.remove('edi__bloque--lleva'); }, 2600);
    return true;
  }

  function zonaArchivo(destino, i) {
    destino.innerHTML = '';
    destino.removeAttribute('data-reemplaza');
    var lista = archDe(i), sub = subiendoArch[i];

    lista.forEach(function (a, k) {
      if (sub && sub.reemplaza === a.id) { destino.appendChild(sub.error ? fichaPendiente(i, sub) : fichaSubiendo(sub)); return; }
      destino.appendChild(fichaArchivo(destino, i, a, k));
    });
    if (sub && !sub.reemplaza) destino.appendChild(sub.error ? fichaPendiente(i, sub) : fichaSubiendo(sub));

    var cuantos = lista.length + (sub && !sub.reemplaza ? 1 : 0);
    if (!cuantos) { elegirArchivo(destino, i, '', null); return; }
    if (cuantos < ARCH_TOPE && !sub) {
      var otro = K.nodo('<button type="button" class="kit-btn kit-btn--plano arch-otro">' + K.icono('mas', 17) +
        ' Agregar otro adjunto <span class="arch-otro__n">' + cuantos + ' de ' + ARCH_TOPE + '</span></button>');
      otro.addEventListener('click', function () {
        K.vibrar(8);
        var hueco = K.nodo('<div class="arch-hueco"></div>');
        otro.replaceWith(hueco);
        elegirArchivo(hueco, i, '', destino);
      });
      destino.appendChild(otro);
    } else if (cuantos >= ARCH_TOPE && ARCH_MULTI) {
      destino.appendChild(K.nodo('<p class="evi-nota">Llegaste a los ' + ARCH_TOPE + ' adjuntos de esta obligación. Para cambiar uno, toca Reemplazar.</p>'));
    }
  }

  function fichaSubiendo(sub) {
    return K.nodo(
      '<div class="arch-ok arch-ok--sube" aria-live="polite">' +
      '  <span class="arch-ok__ico">' + K.icono(iconoArch(sub), 22) + '</span>' +
      '  <div class="arch-ok__txt"><p class="arch-ok__t">' + K.esc(sub.nombre) + '</p>' +
      '  <p class="arch-ok__p"><span class="arch-giro"></span> Subiendo <b class="arch-pct">' + (sub.pct || 0) + ' %</b> · puedes seguir escribiendo.</p></div>' +
      '</div>');
  }

  function fichaArchivo(destino, i, a, k) {
    var f = K.nodo(
      '<div class="arch-ok">' +
      '  <span class="arch-ok__num">' + K.esc(numDe(i, k, a)) + '</span>' +
      '  <span class="arch-ok__ico">' + K.icono(iconoArch(a), 22) + '</span>' +
      '  <div class="arch-ok__txt"><p class="arch-ok__t">' + K.esc(sinNum(a.nombre)) + '</p>' +
      '  <p class="arch-ok__p">Guardado en tu carpeta de la cuenta.</p></div>' +
      '  <div class="evi-ok__btns">' +
      '    <button type="button" class="kit-btn evi-ok__b" data-a="ver">' + K.icono('buscar', 16) + ' Ver</button>' +
      '    <button type="button" class="kit-btn evi-ok__b" data-a="cambiar">' + K.icono('recargar', 16) + ' Reemplazar</button>' +
      '    <button type="button" class="kit-btn kit-btn--malo evi-ok__b" data-a="quitar">' + K.icono('basura', 16) + ' Quitar</button>' +
      '  </div>' +
      '</div>');
    f.querySelector('[data-a="ver"]').addEventListener('click', function () { verArchivo(i, a.id); });
    /* precarga de lo que se va a ver (Word/Excel: la librería; PDF: los bytes) */
    if (K.piezas.visor && K.piezas.visor.precalentarOficina && (a.ext || extDe(a.nombre)) !== 'pdf') K.piezas.visor.precalentarOficina(a.ext || extDe(a.nombre));
    else if (K.drive && K.drive.precargar && !localArch[a.id]) K.drive.precargar(a.id);
    f.querySelector('[data-a="cambiar"]').addEventListener('click', function () {
      if (subiendoArch[i]) { K.aviso(subiendoArch[i].error ? 'Primero toca Reintentar o Descartar en el adjunto que quedó sin guardar.' : 'Espera a que termine de subir el adjunto anterior.', 'aviso', 4000); return; }
      var hueco = K.nodo('<div class="arch-hueco"></div>');
      f.replaceWith(hueco);
      destino.setAttribute('data-reemplaza', a.id);
      elegirArchivo(hueco, i, a.id, destino);
    });
    f.querySelector('[data-a="quitar"]').addEventListener('click', function () { quitarArchivo(destino, i, a); });
    return f;
  }

  /* Elegir (o reemplazar): la zona de siempre (tocar, arrastrar o pegar), y
     en cuanto hay archivo, el campo del nombre, que es obligatorio. */
  function elegirArchivo(hueco, i, reemplaza, bloque) {
    hueco.innerHTML = '';
    var destino = bloque || hueco;
    var zona = K.nodo('<div></div>');
    hueco.appendChild(zona);
    var adj = K.piezas.adjuntos.montar(zona, {
      acepta: ARCH_ACEPTA, varios: false, maximo: 1, maximoMB: 10,
      etiqueta: 'El adjunto de evidencia',
      alCambiar: function (lista) {
        if (!lista.length) return;
        var file = lista[0];
        if (!esOficina(file)) {
          K.aviso('Solo se admiten PDF, Word (.doc, .docx) o Excel (.xls, .xlsx).', 'malo', 5000);
          adj.limpiar();
          return;
        }
        /* 26/10 · PDF protegido: se revisa en el teléfono antes de seguir */
        if (window.PDFSEGURO) {
          window.PDFSEGURO.revisar(file, { campo: 'El adjunto de la obligación ' + (i + 1), maxMB: 10 }).then(function (f) {
            if (!f) { adj.limpiar(); return; }
            revisarArchivoRepetido(f).then(function (ok) { if (ok) pedirNombre(hueco, i, f, reemplaza, destino); else adj.limpiar(); });   /* 02/11 */
          });
          return;
        }
        revisarArchivoRepetido(file).then(function (ok) { if (ok) pedirNombre(hueco, i, file, reemplaza, destino); else adj.limpiar(); });   /* 02/11 */
      }
    });
    hueco.appendChild(K.nodo('<p class="evi-nota">' + (reemplaza
      ? 'Elige el archivo que reemplaza al actual. El anterior se borra de tu carpeta para siempre.'
      : 'Tócalo para elegirlo, arrástralo aquí o pégalo con Ctrl+V. Luego le pones nombre.') + '</p>'));
    if (bloque) {
      var no = K.nodo('<button type="button" class="kit-btn kit-btn--plano arch-no">' + (reemplaza ? 'Dejarlo como está' : 'Cancelar') + '</button>');
      no.addEventListener('click', function () { zonaArchivo(bloque, i); });
      hueco.appendChild(no);
    }
  }

  function pedirNombre(hueco, i, file, reemplaza, bloque) {
    var destino = bloque || document.getElementById('edi-arch') || hueco;
    hueco.innerHTML = '';
    var ext = extDe(file.name) || (/pdf/.test(file.type) ? 'pdf' : '');
    var lista = archDe(i), k = lista.length;
    lista.forEach(function (x, j) { if (x.id === reemplaza) k = j; });
    var f = K.nodo(
      '<form class="arch-nombre" novalidate>' +
      '  <div class="arch-ok arch-ok--elegido">' +
      '    <span class="arch-ok__num">' + (i + 1) + '.' + (k + 1) + '</span>' +
      '    <span class="arch-ok__ico">' + K.icono(iconoArch({ ext: ext }), 22) + '</span>' +
      '    <div class="arch-ok__txt"><p class="arch-ok__t">' + K.esc(file.name || 'Archivo pegado') + '</p>' +
      '    <p class="arch-ok__p">' + (file.size / 1048576).toFixed(1).replace('.', ',') + ' MB</p></div>' +
      '  </div>' +
      '  <label class="edi__lab" for="arch-n-' + i + '">Nombre del archivo <em class="arch-oblig">obligatorio</em></label>' +
      '  <div class="arch-nombre__fila"><span class="arch-nombre__num">' + (i + 1) + '.' + (k + 1) + '.</span>' +
      '    <input id="arch-n-' + i + '" class="edi__area arch-nombre__in" maxlength="80" autocomplete="off" ' +
      '    placeholder="Ej.: Informe de visitas de septiembre">' + (ext ? '<span class="arch-nombre__ext">.' + ext + '</span>' : '') + '</div>' +
      '  <p class="arch-nombre__err" hidden>Escribe el nombre del archivo.</p>' +
      '  <div class="arch-nombre__btns">' +
      '    <button type="button" class="kit-btn kit-btn--plano" data-a="no">Cancelar</button>' +
      '    <button type="submit" class="kit-btn kit-btn--marca">' + K.icono('nube', 17) + ' Guardar archivo</button>' +
      '  </div>' +
      '</form>');
    var inp = f.querySelector('input'), err = f.querySelector('.arch-nombre__err');
    var sugerido = limpiarNombre(file.name);
    /* 27/10 · si el archivo trae un nombre corto o genérico, el campo sale
       vacío: el contratista escribe qué es */
    inp.value = nombreGenerico(sugerido) ? '' : sugerido;
    if (!inp.value) { err.textContent = 'Escribe qué contiene este archivo (por ejemplo: "Acta de reunión con la comunidad").'; err.hidden = false; }
    f.querySelector('[data-a="no"]').addEventListener('click', function () { zonaArchivo(destino, i); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var nombre = limpiarNombre(inp.value);
      if (!nombre) { err.textContent = 'Escribe el nombre del archivo.'; err.hidden = false; inp.focus(); return; }
      if (nombreGenerico(nombre)) {   /* 27/10 */
        err.textContent = '«' + nombre + '» es muy corto o genérico. Ponle un nombre que diga qué contiene, ' +
                          'por ejemplo "Acta de reunión con la comunidad" o "Listado de asistencia de octubre".';
        err.hidden = false; K.vibrar(30); inp.focus(); inp.select(); return;
      }
      subirArchivo(i, file, nombre, reemplaza);
    });
    hueco.appendChild(f);
    setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 60);
  }

  /* 05/10 noche · SUBIDA DIRECTA A DRIVE. Medido en producción: pasar el
     archivo por Apps Script costaba 10,4 s de servidor y las respuestas
     grandes se cortaban. Ahora:
       1. evidenciaArchivoPreparar (respuesta < 1 KB): nombre libre y sesión.
       2. El teléfono sube los bytes DIRECTO a Drive, con su avance.
       3. evidenciaArchivoListo: el CORE lo registra (y lo comparte).
     Con un CORE que no tenga la ruta nueva se sube como antes.
     Uno a la vez por obligación; el formulario sigue libre mientras sube. */
  function subirArchivo(i, file, nombre, reemplaza, pend) {
    /* 25/11 · pend = lo que quedó de un intento anterior ({rid, id, nombreFinal}): se reintenta
       con el MISMO rid, y si el archivo ya está en Drive (id) solo se registra, sin volver a subirlo */
    if (subiendoArch[i] && !(pend && subiendoArch[i].error)) return;
    var fin = K.piezas.antidoble ? K.piezas.antidoble.escudo() : function () {};
    var ext = (file && extDe(file.name)) || (file && /pdf/.test(file.type) ? 'pdf' : '') || (pend && pend.ext) || '';
    var t0 = Date.now(), tm = {};
    var rid = (pend && pend.rid) || ('ev' + t0.toString(36) + Math.random().toString(36).slice(2, 7));
    subiendoArch[i] = { nombre: (pend && pend.nombreFinal) || (nombre + (ext ? '.' + ext : '')), ext: ext, pct: pend && pend.id ? 99 : 0,
                        reemplaza: reemplaza || '', file: file || null, nombreBase: nombre, rid: rid, id: (pend && pend.id) || '' };
    repintarArch(i);
    fin(); fin = function () {};

    function listo(id) {
      var t2 = Date.now();
      /* 27/10 · rid PROPIO: con el de preparar, el CORE devolvía la respuesta
         de preparar y el archivo quedaba en Drive sin registrar */
      return pedirB('evidenciaArchivoListo', { obligacion: i + 1, id: id, total: E.total || '', reemplaza: reemplaza || '', rid: rid + 'L' }, { ms: 60000 })
        .then(function (r) { tm.listo = Date.now() - t2; return r; });
    }

    var flujo;
    if (pend && pend.id) flujo = listo(pend.id);
    else {
      var meta = { obligacion: i + 1, nombre: nombre, tipo: file.type || '', nombreOriginal: file.name || '', bytes: file.size,
                   total: E.total || '', reemplaza: reemplaza || '', rid: rid };
      flujo = pedirB('evidenciaArchivoPreparar', meta, { ms: 60000 })
        .then(function (p) {
          tm.preparar = Date.now() - t0;
          /* 26/11 · la fila de la cuenta (la nueva, si preparar la creó) viaja ya en el ancla del listo:
             el CORE solo la verifica y no recalcula el borrador (Borrador1126.gs) */
          if (p && p.informe) E.informe = p.informe;
          if (p && p.fila && !E.fila) E.fila = p.fila;
          if (subiendoArch[i]) subiendoArch[i].nombre = sinNum(p.nombre);
          repintarArch(i);
          var t1 = Date.now();
          return ponerEnDrive(p.sesion, file, p.mime, i).then(function (id) {
            tm.drive = Date.now() - t1;
            /* 25/11 · ya está en Drive: queda anotado en este equipo hasta que el CORE lo registre */
            if (subiendoArch[i]) subiendoArch[i].id = id;
            anotarPend('arch', i, { id: id, rid: rid, nombre: sinNum(p.nombre), reemplaza: reemplaza || '', ext: ext });
            return listo(id);
          });
        }, function (e) {
          /* CORE sin la ruta nueva, o Google sin cupo para abrir la subida directa (03/11): el camino de antes */
          if (e && (/no tiene la accion/i.test(e.message || '') || e.codigo === 'GOOGLE_OCUPADO' || e.codigo === 'VIA_VIEJA')) return subirPorCore(i, file, nombre, reemplaza);
          throw e;
        });
    }

    flujo
      .then(function (r) {
        delete subiendoArch[i];
        quitarPend('arch', i);
        aplicarLista(i, r, reemplaza);
        if (file) localArch[r.archivo.id] = file;
        if (r.informe) E.informe = r.informe;
        if (r.fila && !E.fila) E.fila = r.fila;   /* 23/10 · la fila nueva viaja en el ancla */
        medir('subirArchivo', t0, file ? file.size : 0, tm);
        K.aviso('Adjunto ' + numDe(i, archDe(i).length - 1, r.archivo) + ' de la obligación ' + (i + 1) + ' guardado: «' + sinNum(r.archivo.nombre) + '».', 'ok', 4500);
        repintarArch(i);
      })
      ['catch'](function (e) {
        fin();
        var s = subiendoArch[i];
        /* 25/11 · si no es una regla (red, Google, la cuenta ocupada), el adjunto NO se pierde:
           se queda en su casilla con Reintentar (mismo rid; si ya subió, solo se registra) */
        if (s && reintentable(e)) {
          s.error = motivoAmable(e);
          medir('subirArchivoPendiente', t0, file ? file.size : 0, tm);
          K.aviso('El adjunto «' + sinNum(s.nombre) + '» no alcanzó a guardarse. Quedó en la obligación ' + (i + 1) + ': toca Reintentar.', 'aviso', 7000);
          repintarArch(i);
          return;
        }
        delete subiendoArch[i];
        quitarPend('arch', i);
        K.aviso((e && e.message) || 'No se pudo subir el archivo.', 'malo', 6000);
        repintarArch(i);
      });
  }

  /* ── 25/11 · lo que quedó sin guardar (adjuntos y fotos ya subidos a Drive) ──
     Se anota en ESTE equipo por cuenta. Al volver a abrir el borrador aparece con
     su botón Reintentar: nada se reintenta solo (regla de reintentos). */
  var COD_REINTENTO = ['OCUPADO', 'SIN_RED', 'SERVIDOR', 'TIEMPO', 'RESPUESTA_NO_JSON', 'RED_LENTA', 'REPETIR', 'GOOGLE_OCUPADO', 'CANCELADA'];
  function reintentable(e) {
    if (!e) return false;
    if (COD_REINTENTO.indexOf(e.codigo) >= 0 || e.red) return true;
    return /guardando|otra escritura|otro guardado|No se pudo subir el archivo a Drive|Google est|intermitencia|Lock timeout/i.test(e.message || '');
  }
  function motivoAmable(e) {
    if (e && (e.codigo === 'SIN_RED' || e.red || /internet/i.test(e.message || ''))) return 'Se fue el internet antes de terminar.';
    if (e && (e.codigo === 'OCUPADO' || /guardando|otra escritura|otro guardado/i.test(e.message || ''))) return 'Tu cuenta se estaba guardando en ese momento.';
    return 'Google tardó en responder.';
  }
  function llavePend() { return 'borrador:pend:' + (E ? E.idContrato : '') + ':' + (E ? E.informe : ''); }
  function leerPend() { var v = K.guardar.leer(llavePend(), null); return v && typeof v === 'object' ? v : { arch: {}, fotos: {} }; }
  function anotarPend(tipo, i, dato) { var v = leerPend(); v[tipo] = v[tipo] || {}; v[tipo][i] = dato; K.guardar.escribir(llavePend(), v); }
  function quitarPend(tipo, i) {
    var v = leerPend();
    if (!v[tipo] || !v[tipo][i]) return;
    delete v[tipo][i];
    if (!Object.keys(v.arch || {}).length && !Object.keys(v.fotos || {}).length) K.guardar.borrar(llavePend()); else K.guardar.escribir(llavePend(), v);
  }
  /* Al abrir: lo anotado que el CORE ya registró se olvida; lo demás vuelve a su casilla con Reintentar. */
  function recuperarPend() {
    var v = leerPend(), n = [];
    Object.keys(v.arch || {}).forEach(function (k) {
      var i = Number(k), a = v.arch[k];
      if (!a || !a.id) { quitarPend('arch', i); return; }
      if ((archivos[i] || []).some(function (x) { return x.id === a.id; })) { quitarPend('arch', i); return; }
      if (!subiendoArch[i]) subiendoArch[i] = { nombre: a.nombre, ext: a.ext, pct: 99, reemplaza: a.reemplaza || '', file: null, nombreBase: a.nombre, rid: a.rid, id: a.id,
                                               error: 'Quedó subido pero no alcanzó a guardarse en tu cuenta.' };
      n.push(i + 1);
    });
    Object.keys(v.fotos || {}).forEach(function (k) {
      var i = Number(k), f = v.fotos[k], puestas = evisDe(i).join(' ');
      if (!f || !f.items || !f.items.length || f.items.every(function (x) { return puestas.indexOf(x.id) >= 0; })) { quitarPend('fotos', i); return; }
      if (!fotosPend[i]) fotosPend[i] = { items: f.items, rid: f.rid, error: 'Quedaron subidas pero no alcanzaron a guardarse en tu cuenta.' };
      if (n.indexOf(i + 1) < 0) n.push(i + 1);
    });
    if (n.length) setTimeout(function () { K.aviso('En ' + (n.length === 1 ? 'la obligación ' : 'las obligaciones ') + n.join(', ') + ' hay evidencias que quedaron sin guardar. Toca Reintentar en esa obligación.', 'aviso', 9000); }, 600);
  }

  function fichaPendiente(i, s) {
    var f = K.nodo(
      '<div class="arch-ok arch-ok--pend" role="status">' +
      '  <span class="arch-ok__ico">' + K.icono(iconoArch(s), 22) + '</span>' +
      '  <div class="arch-ok__txt"><p class="arch-ok__t">' + K.esc(sinNum(s.nombre)) + '</p>' +
      '  <p class="arch-ok__p">Sin guardar. ' + K.esc(s.error || '') + ' No se perdió: toca Reintentar.</p></div>' +
      '  <div class="evi-ok__btns">' +
      '    <button type="button" class="kit-btn kit-btn--marca evi-ok__b" data-a="reintentar">' + K.icono('recargar', 16) + ' Reintentar</button>' +
      '    <button type="button" class="kit-btn kit-btn--plano evi-ok__b" data-a="descartar">' + K.icono('cerrar', 16) + ' Descartar</button>' +
      '  </div>' +
      '</div>');
    var re = f.querySelector('[data-a="reintentar"]');
    if (!s.file && !s.id) re.hidden = true;   /* sin el archivo ni su id no hay qué reintentar */
    re.addEventListener('click', function () {
      K.vibrar(8);
      subirArchivo(i, s.file, s.nombreBase || sinNum(s.nombre).replace(/\.[a-z0-9]{2,5}$/i, ''), s.reemplaza, { rid: s.rid, id: s.id, nombreFinal: s.nombre, ext: s.ext });
    });
    f.querySelector('[data-a="descartar"]').addEventListener('click', function () {
      delete subiendoArch[i];
      quitarPend('arch', i);
      repintarArch(i);
    });
    return f;
  }

  /* La lista que manda el CORE manda (trae los números al día); con un CORE
     de antes se arma aquí. */
  function aplicarLista(i, r, reemplaza) {
    setTimeout(function () { cambioSoporte(i); }, 0);   /* 02/11 · los bombillos se vuelven a medir */
    if (r && Object.prototype.toString.call(r.todos) === '[object Array]') { archivos[i] = r.todos.slice(); return; }
    var lista = archDe(i), hecho = false;
    lista.forEach(function (x, j) { if (reemplaza && x.id === reemplaza) { lista[j] = r.archivo; hecho = true; } });
    if (!hecho) { if (lista.length && !reemplaza && !ARCH_MULTI) lista[0] = r.archivo; else lista.push(r.archivo); }
  }

  /* Los bytes van del teléfono a Drive (sin Apps Script), con su avance. Si
     la red se corta, se pregunta a Drive cuánto llegó y se sigue desde ahí
     (subida reanudable), hasta 3 veces. */
  function ponerEnDrive(sesion, file, mime, i) {
    var intentos = 0;
    function enviar(desde) {
      return new Promise(function (res, rej) {
        var x = new XMLHttpRequest();
        x.open('PUT', sesion, true);
        if (desde > 0) x.setRequestHeader('Content-Range', 'bytes ' + desde + '-' + (file.size - 1) + '/' + file.size);
        x.upload.onprogress = function (ev) {
          if (!ev.lengthComputable || !subiendoArch[i]) return;
          var pct = Math.min(99, Math.round((desde + ev.loaded) * 100 / file.size));
          if (pct !== subiendoArch[i].pct) { subiendoArch[i].pct = pct; pintarAvance(i); }
        };
        x.onload = function () {
          if (x.status === 200 || x.status === 201) {
            var j = {}; try { j = JSON.parse(x.responseText || '{}'); } catch (e) {}
            if (j.id) { res(j.id); return; }
          }
          rej({ red: x.status === 0 || x.status >= 500, status: x.status });
        };
        x.onerror = function () { rej({ red: true, status: 0 }); };
        x.send(desde > 0 ? file.slice(desde) : file);
      });
    }
    function cuanto() {
      return new Promise(function (res) {
        var x = new XMLHttpRequest();
        x.open('PUT', sesion, true);
        x.setRequestHeader('Content-Range', 'bytes */' + file.size);
        x.onload = function () {
          if (x.status === 200 || x.status === 201) { var j = {}; try { j = JSON.parse(x.responseText || '{}'); } catch (e) {} res({ id: j.id }); return; }
          var r = x.getResponseHeader('Range'); var m = r && /bytes=0-(\d+)/.exec(r);
          res({ desde: m ? Number(m[1]) + 1 : 0 });
        };
        x.onerror = function () { res({ desde: 0 }); };
        x.send();
      });
    }
    function intentar(desde) {
      return enviar(desde)['catch'](function (e) {
        if (!(e && e.red) || ++intentos > 3) throw new Error('No se pudo subir el archivo a Drive. Revisa tu internet e inténtalo otra vez.');
        return new Promise(function (r) { setTimeout(r, 800 * intentos); })
          .then(cuanto).then(function (c) { return c.id ? c.id : intentar(c.desde || 0); });
      });
    }
    return intentar(0);
  }

  function pintarAvance(i) {
    var d = document.getElementById('edi-arch');
    var p = d && d.querySelector('.arch-ok--sube .arch-pct');
    if (p && subiendoArch[i]) p.textContent = subiendoArch[i].pct + ' %';
  }

  /* El camino de antes (CORE sin la ruta nueva): el archivo viaja por Apps Script. */
  function subirPorCore(i, file, nombre, reemplaza) {
    return new Promise(function (res, rej) {
      var lector = new FileReader();
      lector.onload = function () {
        var s = String(lector.result || '');
        pedirB('evidenciaArchivoSubir', {
          obligacion: i + 1, nombre: nombre, archivo: s.slice(s.indexOf(',') + 1),
          tipo: file.type || '', nombreOriginal: file.name || '', total: E.total || '', reemplaza: reemplaza || ''
        }, { ms: 180000 }).then(res, rej);
      };
      lector.onerror = function () { rej(new Error('No se pudo leer el archivo. Intenta elegirlo otra vez.')); };
      lector.readAsDataURL(file);
    });
  }

  /* Ver: si se acaba de subir desde aquí, sale del teléfono sin viaje; si
     no, directo de Drive con la llave (Word y Excel los pinta el teléfono);
     si Drive no lo entrega, lo trae el CORE. Nunca el visor de Google
     embebido. Los demás adjuntos de la obligación van en el mismo visor
     (flechas), ya precargados. */
  function itemVisor(i, a) {
    var file = localArch[a.id];
    var ext = a.ext || extDe(a.nombre);
    var titulo = 'Obligación ' + (i + 1) + ' · ' + a.nombre;
    if (file) {
      return { titulo: titulo, ext: ext, tipo: ext === 'pdf' ? 'pdf' : undefined, cargar: function () {
        var t0 = Date.now();
        return new Promise(function (res, rej) {
          var l = new FileReader();
          l.onload = function () { medir('verArchivoLocal', t0); res({ bytes: new Uint8Array(l.result), mime: file.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'), nombre: a.nombre, tipo: ext === 'pdf' ? 'pdf' : 'otro' }); };
          l.onerror = function () { rej(new Error('No se pudo leer el archivo.')); };
          l.readAsArrayBuffer(file);
        });
      } };
    }
    return { titulo: titulo, ext: ext, tipo: ext === 'pdf' ? 'pdf' : undefined,
      enlace: 'https://drive.google.com/file/d/' + a.id + '/view',
      drive: { id: a.id, nombre: a.nombre },
      cargar: function () { return pedirB('evidenciaArchivoVer', { obligacion: i + 1, id: a.id }, { ms: 90000 }); } };
  }

  function verArchivo(i, id) {
    var lista = archDe(i);
    if (!lista.length || !K.piezas.visor) return;
    var k = 0;
    lista.forEach(function (x, j) { if (x.id === id) k = j; });
    K.piezas.visor.abrir(lista.map(function (a) { return itemVisor(i, a); }), { indice: k });
  }

  function quitarArchivo(destino, i, a) {
    if (!a) return;
    if (subiendoArch[i]) { K.aviso(subiendoArch[i].error ? 'Primero toca Reintentar o Descartar en el adjunto que quedó sin guardar.' : 'Espera a que termine de subir el adjunto anterior.', 'aviso', 4000); return; }
    K.piezas.confirmar.preguntar({
      titulo: 'Quitar el adjunto',
      texto: 'Vas a quitar «' + sinNum(a.nombre) + '» de la obligación ' + (i + 1) +
             '. Se borra de tu carpeta de Drive para siempre y no se puede deshacer.' +
             (archDe(i).length > 1 ? ' Los demás adjuntos se renumeran.' : ''),
      si: 'Sí, quitarlo', no: 'Dejarlo', peligro: true
    }).then(function (ok) {
      if (!ok) return;
      K.piezas.guardado.abrir({ titulo: 'Quitando el adjunto' });
      pedirB('evidenciaArchivoQuitar', { obligacion: i + 1, id: a.id })
        .then(function (r) {
          if (r && Object.prototype.toString.call(r.todos) === '[object Array]') archivos[i] = r.todos.slice();
          else archivos[i] = archDe(i).filter(function (x) { return x.id !== a.id; });
          cambioSoporte(i);
          delete localArch[a.id];
          K.piezas.guardado.listo({ sub: 'Ya lo quitamos.' });
          zonaArchivo(destino, i);
        })
        ['catch'](function (e) {
          K.piezas.guardado.fallo();
          K.aviso((e && e.message) || 'No se pudo quitar.', 'malo', 5000);
        });
    });
  }

  /* Medición de pantalla (regla 15): queda en la consola y en K.medidas si existe. */
  function medir(que, t0, bytes, partes) {
    var ms = Date.now() - t0;
    try { (window.__MEDIDAS = window.__MEDIDAS || []).push({ que: que, ms: ms, kb: bytes ? Math.round(bytes / 1024) : 0, partes: partes || null }); } catch (e) {}
    try { if (K.medir) K.medir(que, ms); } catch (e2) {}
  }

  /* ══════════════ guardar ══════════════ */

  function guardar(conAviso) {
    if (guardando) return Promise.resolve();
    if (!sucio) {
      if (conAviso) K.aviso('No hay cambios nuevos que guardar.', 'info', 3000);
      return Promise.resolve();
    }
    guardando = true;

    var paso = pedirB('borradorGuardar', {
      actividades: textos,
      base: baseTextos,   /* 10/11 · lo que había al abrir: el CORE no pisa lo que otro equipo guardó en las casillas que aquí no se tocaron */
      total: E.total || ''
    });

    if (conAviso) {
      K.piezas.guardado.abrir({
        titulo: 'Guardando tu informe',
        sub: 'No cierres esta ventana hasta que termine.',
        pasos: ['Revisando lo que escribiste…', 'Enviando al servidor…', 'Guardando en tu cuenta…']
      });
    }

    return paso
      .then(function (r) {
        sucio = false;
        guardando = false;
        olvidarRespaldo();
        /* 10/11 · si el CORE conservó casillas guardadas desde otro equipo, las trae */
        if (r && r.actividades && r.actividades.length === textos.length) textos = r.actividades.slice();
        baseTextos = textos.slice();
        if (r && r.conservadas && r.conservadas.length) setTimeout(function () { K.aviso('La obligación ' + r.conservadas.join(', ') + ' se había guardado desde otro equipo: se conservó esa versión.', 'aviso', 8000); }, conAviso ? 2200 : 0);
        if (r && r.informe) E.informe = r.informe;
        if (r && r.fila && !E.fila) E.fila = r.fila;   /* 23/10 */
        /* 02/11 · «Te ayudo»: quedó algún dato por llenar entre [corchetes] */
        /* 17/11 · solo los marcadores del asistente (la regla del motor); dice obligación y actividad */
        var huecos = [], MK = K.piezas.informeCuentas && K.piezas.informeCuentas._estr && K.piezas.informeCuentas._estr.marcadores;
        textos.forEach(function (t, j) {
          if (MK) { var act = []; MK(t || '').forEach(function (x) { if (act.indexOf(x.actividad) < 0) act.push(x.actividad); });
                    if (act.length) huecos.push((j + 1) + ' (actividad ' + act.join(', ') + ')'); }
          else if (/\[[^\[\]\n]{1,80}\]/.test(t || '')) huecos.push(j + 1);
        });
        if (huecos.length) setTimeout(function () { K.aviso('Guardado, pero en ' + (huecos.length === 1 ? 'la obligación ' : 'las obligaciones ') + huecos.join(', ') + ' quedan datos que dejó el asistente por completar. Complétalos antes de ingresar la cuenta.', 'aviso', 9000); }, conAviso ? 1800 : 0);
        if (conAviso) {
          K.piezas.guardado.listo({
            titulo: '¡Guardado!',
            sub: E.puerta === 'corregir'
              ? 'Ahora ve a CORREGIR CUENTA y toca Guardar la corrección para rehacer tus formatos.'
              : r.escritas + ' de ' + r.obligaciones + ' obligaciones escritas'
          });
          /* El tablero se repinta para que el progreso refleje lo guardado. */
          if (location.hash.indexOf('/borrador/') < 0) abrirDeNuevo();
        }
        return r;
      })
      ['catch'](function (e) {
        guardando = false;
        if (conAviso) K.piezas.guardado.fallo();
        K.aviso(e && e.message ? e.message : 'No se pudo guardar.', 'malo', 6000);
        throw e;
      });
  }

  function abrirDeNuevo() {
    app.innerHTML = '';
    var caja = K.nodo('<div class="kit-ancho vista"></div>');
    app.appendChild(caja);
    pintar(caja);
  }

  function salir() {
    if (!sucio) { location.hash = '#/inicio'; return; }
    K.piezas.confirmar.preguntar({
      titulo: 'Tienes cambios sin guardar',
      texto: 'Lo que escribiste queda guardado en este teléfono, así que no lo vas a ' +
             'perder, pero todavía no está en el servidor y tu supervisor no lo ve.',
      si: 'Salir de todos modos',
      no: 'Seguir escribiendo'
    }).then(function (ok) {
      if (ok) location.hash = '#/inicio';
    });
  }

  /* ══════════════ insights ══════════════ */

  /* 4.4 · Insights que sirven para algo.
     Lo de antes contaba tres cosas (obligaciones, escritas, con evidencia)
     y eso ya se ve en la barra de arriba: era repetir la pantalla con
     otras palabras. Ahora responde lo que de verdad decide si la cuenta
     pasa o la devuelven: si la redacción es CUANTITATIVA (que es lo que
     pide el formato), si hay obligaciones flacas de texto, cuántas
     evidencias lleva cada una y qué falta exactamente para radicar. */

  function cifrasDe(txt) {
    return (String(txt || '').match(/\d+([.,]\d+)?/g) || []).length;
  }

  function montarInsights() {
    if (!K.piezas.insights) return;
    /* 4.9 · la guía de la vista (ayuda.js) + las cifras de aquí */
    (window.AYUDA ? function (c) { window.AYUDA.montar('borrador', c); } : K.piezas.insights.montar)({
      vista: 'Mi informe ' + E.informe,
      filas: function () {
        return E.obligaciones.map(function (o, i) {
          var txt = String(textos[i] || '').trim();
          var palabras = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
          return {
            n: o.n,
            escrita: txt ? 'Sí' : 'No',
            evidencias: (evidencias[i] || []).length,
            archivo: (archivos[i] || []).map(function (a) { return a.nombre; }).join(' · '),
            adjuntos: (archivos[i] || []).length,
            palabras: palabras,
            cifras: cifrasDe(txt),
            /* "verbos en pasado" no se puede comprobar de verdad sin
               analizar la frase; lo que sí se puede es avisar de que no
               hay NINGUNA cifra, que es el error que se repite. */
            cuantitativa: (txt && cifrasDe(txt) > 0) ? 'Sí' : 'No'
          };
        });
      },
      medidas: [
        { titulo: 'Obligaciones', calcula: function (f) { return f.length; } },
        { titulo: 'Escritas', calcula: function (f) {
            return f.filter(function (x) { return x.escrita === 'Sí'; }).length; } },
        { titulo: 'Con evidencia', calcula: function (f) {
            return f.filter(function (x) { return x.evidencias > 0; }).length; } },
        { titulo: 'Imágenes en total', calcula: function (f) {
            return f.reduce(function (s, x) { return s + x.evidencias; }, 0); } },
        { titulo: 'Con archivo de evidencia', calcula: function (f) {
            return f.filter(function (x) { return !!x.archivo; }).length; } },
        { titulo: 'Palabras por obligación', calcula: function (f) {
            var e = f.filter(function (x) { return x.escrita === 'Sí'; });
            if (!e.length) return 0;
            return Math.round(e.reduce(function (s, x) { return s + x.palabras; }, 0) / e.length); } },
        { titulo: 'Con cifras', calcula: function (f) {
            return f.filter(function (x) { return x.cuantitativa === 'Sí'; }).length; } }
      ],
      botones: [
        { texto: '¿Qué me falta para radicar?', responde: function (f) {
            var sinTexto = f.filter(function (x) { return x.escrita === 'No'; })
                            .map(function (x) { return x.n; });
            var sinFoto = f.filter(function (x) { return x.escrita === 'Sí' && !x.evidencias && !x.archivo; })
                           .map(function (x) { return x.n; });
            if (!sinTexto.length && !sinFoto.length) {
              return 'Nada: las ' + f.length + ' obligaciones están escritas y con su evidencia. ' +
                     'Ya puedes ir a INGRESAR CUENTA.';
            }
            var s = '';
            if (sinTexto.length) {
              s += 'Sin escribir (' + sinTexto.length + '): ' + sinTexto.join(', ') + '.\n' +
                   'Sin estas no se puede radicar.\n';
            }
            if (sinFoto.length) {
              s += 'Escritas pero sin imágenes ni archivo de evidencia (' + sinFoto.length + '): ' + sinFoto.join(', ') + '.\n' +
                   'La cuenta se radica igual; esas obligaciones no aparecen en el formato de evidencias (solo van las que tienen imágenes).';
            }
            return s;
          } },
        { texto: '¿Estoy redactando en cuantitativo?', responde: function (f) {
            var escritas = f.filter(function (x) { return x.escrita === 'Sí'; });
            if (!escritas.length) return 'Todavía no has escrito ninguna obligación.';
            var sinCifras = escritas.filter(function (x) { return x.cuantitativa === 'No'; })
                                    .map(function (x) { return x.n; });
            if (!sinCifras.length) {
              return 'Bien: las ' + escritas.length + ' que escribiste traen cifras. ' +
                     'Es lo que pide el formato: cuántos, cuánto, en cuántos días.';
            }
            return 'Estas ' + sinCifras.length + ' no tienen ni una cifra: ' + sinCifras.join(', ') + '.\n' +
                   'El informe se lee mejor con números: cuántas visitas, cuántos expedientes, ' +
                   'cuántos días. Y es lo que el supervisor busca cuando revisa.';
          } },
        { texto: '¿Voy corto de texto?', responde: function (f) {
            var escritas = f.filter(function (x) { return x.escrita === 'Sí'; });
            if (!escritas.length) return 'Todavía no has escrito ninguna obligación.';
            var cortas = escritas.filter(function (x) { return x.palabras < 12; });
            var media = Math.round(escritas.reduce(function (s, x) { return s + x.palabras; }, 0) / escritas.length);
            if (!cortas.length) {
              return 'Todas las que escribiste tienen cuerpo. Promedio: ' + media + ' palabras.';
            }
            return 'Promedio: ' + media + ' palabras por obligación.\n' +
                   'Estas ' + cortas.length + ' quedaron por debajo de doce y puede que al ' +
                   'supervisor le sepan a poco: ' +
                   cortas.map(function (x) { return x.n + ' (' + x.palabras + ')'; }).join(', ') + '.';
          } },
        { texto: '¿Cómo van mis evidencias?', responde: function (f) {
            var con = f.filter(function (x) { return x.evidencias > 0; });
            if (!con.length) return 'Todavía no has subido ninguna evidencia.';
            var una = f.filter(function (x) { return x.evidencias === 1; }).length;
            var dos = f.filter(function (x) { return x.evidencias === 2; }).length;
            var tres = f.filter(function (x) { return x.evidencias === 3; }).length;
            var total = f.reduce(function (s, x) { return s + x.evidencias; }, 0);
            return total + (total === 1 ? ' evidencia' : ' evidencias') + ' en ' + con.length +
                   ' obligaciones.\n' +
                   'Con una: ' + una + ' · con dos: ' + dos + ' · con tres: ' + tres + '.\n' +
                   'Desde esta versión el formato acomoda hasta tres por obligación y las reparte ' +
                   'solo: ya no tienes que juntarlas en una sola foto.';
          } }
      ]
    });
  }


  function errorCaja(e) {
    var msg = (e && e.message) ? e.message : 'No se pudo cargar.';
    var c = K.nodo(
      '<section class="kit-tarjeta error">' +
      '  <p class="error__t">' + K.esc(msg) + '</p>' +
      '  <button type="button" class="kit-btn kit-btn--plano">Reintentar</button>' +
      '</section>'
    );
    c.querySelector('button').addEventListener('click', function () { E = null; abrir(); });
    return c;
  }

  /*
   * 4.5 · AQUÍ ESTABA EL CUADRO DEL SISTEMA
   *
   * Había un beforeunload para que el navegador preguntara al cerrar la
   * pestaña con algo sin guardar. Esa es la captura que mandó Oss:
   *
   *     botheart911.github.io dice
   *     Tienes cambios sin guardar. ¿Salir de todos modos?
   *
   * El navegador no deja vestir ese cuadro: pone el dominio, escribe en el
   * idioma del sistema y no admite el texto que se le pase. Se quita.
   *
   * Y no hace falta, que es la clave: lo que la persona escribe se guarda
   * en ESTE aparato en cuanto lo teclea (el respaldo local de más arriba),
   * así que cerrar la pestaña no le pierde una palabra; al volver a entrar
   * se le ofrece recuperarlo. Lo único que quedaba pendiente era avisar de
   * que no está en el servidor, y eso ya lo dice la capa de salir() con
   * las palabras de la app.
   */

  window.BORRADOR = {
    abrir: abrir,
    olvidar: function () { E = null; sucio = false; },
    haySinGuardar: function () { return sucio; }
  };
}());
