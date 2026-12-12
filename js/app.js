/* ============================================================
   CONTRATISTA-FLANDES · APP
   Ecosistema Flandes · Fase 4, entrega 4.3 (4.8: el inicio por bloques,
   como el menú de siempre, y las vistas de trámites e institucional)

   Lo que entra en esta entrega
     · Ingresar y corregir cuenta (vive en cuenta.js).
     · Los rótulos de siempre: BORRADOR ACTIVIDADES, DATOS DEL
       CONTRATO y DATOS PERSONALES. Son los términos con los que la
       gente lleva años trabajando; los de la 4.1 me los inventé yo.
     · El archivo de versión: la app se actualiza sola en todos los
       teléfonos cuando se publica algo nuevo.

   Lo que NO entra todavía (va en 4.4)
     Trámites, estado de cuenta y tutoriales.

   Reglas que se respetan aquí
     · Todo dato de la hoja pasa por KIT.esc antes de entrar al HTML.
     · La app no conoce ninguna URL: todo sale de marca.js.
     · Modo oscuro incluido de serie (el botón vive en el banner).
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var M = window.MARCA || {};
  var app = K.id('app');

  var YO = null;          /* quién entró */
  var CONTRATO = null;    /* su contrato, tal como lo da el CORE */

  /* ══════════════ el arranque, en UNA sola llamada ══════════════
   *
   * PUNTO 5 DEL PLIEGO. Abrir la app eran CINCO viajes seguidos a Apps
   * Script: 'yo' para validar la sesión, 'config' del kit, 'configPush'
   * para los avisos, 'inicio' para el contrato y 'misAvisos' para la
   * burbuja. Medido: cada viaje cuesta entre 2 y 3 segundos de red aunque
   * el servidor conteste en 50 ms, porque Apps Script obliga a una
   * redirección. Diez o doce segundos hasta ver la pantalla, y de ahí el
   * aviso de "el servidor tarda demasiado".
   *
   * Ahora la ruta 'inicio' del CORE devuelve las cinco cosas juntas y esto
   * las reparte. El catálogo de municipios solo viaja si el teléfono no lo
   * tiene ya: se manda el sello que guardó y el servidor decide.
   */
  var ARRANQUE = null;
  var FRESCO = false;     /* 01/10 · el arranque vino del CORE (no del recuerdo del teléfono) */
  var MUNI_K = 'municipios.v2';

  function selloMunicipiosGuardado() {
    var g = K.guardar.leer(MUNI_K, null);
    return (g && g.sello) || '';
  }

  /** El catálogo que usa el cascadeo departamento → municipio. */
  function catalogoMunicipios() {
    if (ARRANQUE && ARRANQUE.municipios && ARRANQUE.municipios.mapa) return ARRANQUE.municipios;
    return K.guardar.leer(MUNI_K, null);
  }

  function arranque(opc) {
    opc = opc || {};
    /* 25/09 · al abrir con la sesión ya iniciada: se pinta YA con el último
       arranque guardado y el viaje al CORE se hace por detrás */
    var recordado = (opc.abrir && K.recuerdo) ? K.recuerdo.leer() : null;
    /*
     * 4.6 · NI UN INSTANTE EN BLANCO AL ENTRAR
     *
     * Entre cerrar la portada y pintar el inicio hay UNA llamada al CORE.
     * Antes, durante ese viaje la pantalla estaba literalmente vacía: la
     * puerta ya se había ido y la vista todavía no existía. En el teléfono
     * de Oss eso se veía como un blancazo de un par de segundos.
     *
     * Ahora el esqueleto entra en cuanto arranca la llamada, y si tarda
     * más de la cuenta sale encima el cohete de "Cargando datos".
     */
    var quitar = (!recordado && !opc.datos && K.piezas.esqueletos && app)
      ? K.piezas.esqueletos.poner(app, { forma: 'ficha', cuantos: 1, sitio: 'reemplaza', espera: 'Cargando tus datos' })
      : function () {};

    return (recordado ? Promise.resolve(recordado) : opc.datos ? Promise.resolve(opc.datos) : pedirInicio()).then(function (d) {
      ARRANQUE = d;
      FRESCO = !recordado;
      YO = d.yo || YO;
      CONTRATO = d.contrato;
      LISTAS = d.listas || LISTAS;

      /* Los municipios se quedan en el teléfono. Son 1.121 con su
         departamento: viajan una vez y no vuelven a viajar nunca, salvo
         que cambie la hoja (entonces cambia el sello). */
      if (d.municipios && d.municipios.mapa) {
        K.guardar.escribir(MUNI_K, d.municipios);
      } else if (d.municipios && d.municipios.sinCambios) {
        ARRANQUE.municipios = K.guardar.leer(MUNI_K, null) || d.municipios;
      }

      /* 24/10 · ASISTENTE: la base viaja SOLO si cambió su sello (como los
         municipios) y queda en el teléfono. */
      if (d.asistente && d.asistente.temas && K.piezas.asistente) K.piezas.asistente.base(d.asistente.temas, d.asistente.sello);

      /* 4.9 · nombre y foto de la gente de las otras apps: el teléfono
         resuelve cada cara (quien aprobó, quien hizo la orden) sin viajar. */
      if (d.personas && K.piezas.personas) K.piezas.personas.cargar(d.personas);

      /* Los avisos: la burbuja ya no necesita su propia llamada. */
      if (d.avisos && K.piezas.buzon) K.piezas.buzon.recordar(d.avisos.noLeidos || 0);

      /* 4.8 · los comunicados y los sitios web también vienen en el
         arranque: el número de sin leer del inicio no cuesta un viaje. */
      if (window.INSTITUCIONAL) {
        window.INSTITUCIONAL.configurar({
          documento: (d.yo && d.yo.documento) || (YO && YO.documento) || '',
          comunicados: d.comunicados,
          sitios: d.config && d.config.SITIOS_WEB
        });
      }

      /* Y la configuración de Firebase tampoco: se le entrega hecha a la
         pieza de avisos para que no pida 'configPush' por su cuenta. */
      if (d.push && K.piezas.avisos && K.piezas.avisos.configurar) {
        K.piezas.avisos.configurar(d.push);
      }

      /* Lo mismo con el pie de la firma, que pedía 'config' en la primera
         vista que se pintara. Con esto, abrir la app es UNA llamada y no
         hay ninguna más escondida detrás. */
      if (d.config && K.piezas.guia) K.piezas.guia.configurar(d.config);   /* guías rápidas: el id del PDF de cada app llega en la configuración pública */
      if (d.config && K.piezas.creditos && K.piezas.creditos.configurar) {
        K.piezas.creditos.configurar(d.config);
      }
      if (K.recuerdo) { if (recordado) setTimeout(refrescarArranque, 30); else K.recuerdo.guardar(ligero(d)); }
      quitar();
      setTimeout(vivoAbrir, 0);   /* 19/11 · el inicio en vivo */
      return d;
    }, function (e) {
      quitar();
      throw e;
    });
  }
  /* lo que se recuerda va sin el catálogo de municipios (ya vive aparte) */
  function ligero(d) {
    var c = {}, k;
    for (k in d) if (Object.prototype.hasOwnProperty.call(d, k)) c[k] = d[k];
    if (c.municipios && c.municipios.mapa) c.municipios = { sinCambios: true };
    return c;
  }

  /** 24/10 · el sello de la base del asistente que ya tiene el teléfono */
  function selloAsistente() { return (K.piezas.asistente && K.piezas.asistente.selloGuardado()) || ''; }

  function pedirInicio() {
    return K.pedir('inicio', {
      avisos: 1,
      selloMunicipios: selloMunicipiosGuardado(),
      selloAsistente: selloAsistente()   /* 24/10 */
    });
  }

  /* 25/09 · el 'inicio' de verdad, por detrás: se aplica, se guarda y, si la
     persona sigue en el inicio, se vuelve a pintar con lo nuevo. */
  function refrescarArranque() {
    pedirInicio().then(function (d) {
      return arranque({ datos: d });
    }).then(function () {
      var v = String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'inicio';
      if (v === 'inicio') enrutar();
    }, function (e) {
      var m = String((e && e.message) || '');
      if (/SESION|SIN_SESION/.test((e && e.codigo) || '') || (/sesi[oó]n/i.test(m) && /(venci|no valida|no válida|inicia)/i.test(m))) {
        try { K.piezas.sesion.salir(true); } catch (x) {}
      }
    });
  }


  /* ══════════════ arranque ══════════════ */

  K.listo(function () {
    registrarSW();
    if (K.piezas.instalar) K.piezas.instalar.vigilar();

    /* El vigilante de la versión: cuando se publica algo nuevo, la app lo
       nota al volver a ella, borra SUS cachés y se recarga. Sin esto, lo
       publicado se veía a la segunda apertura. */
    if (K.piezas.version) K.piezas.version.vigilar();

    /* Lo primero de todo es la puerta: instalar o seguir en el navegador.
       Solo sale la primera vez y solo si la app no está ya instalada. */
    var puerta = K.piezas.bienvenida
      ? K.piezas.bienvenida.abrir({
          titulo: 'Contratista',
          sub: M.MUNICIPIO || 'Alcaldía de Flandes',
          imagen: M.APP_ICON || 'img/icono-512.png'
        })
      : Promise.resolve('saltada');

    puerta.then(function () {
      K.piezas.sesion.entrar({
        titulo: 'CONTRATISTA',
        sub: 'Ingresa con tu documento y contraseña',
        imagen: M.APP_ICON || 'img/icono-512.png',
        /* 4.5: la comprobación de la sesión y la carga del inicio son la
           MISMA llamada. Ver `arranque()` aquí arriba. Se le devuelve a la
           pieza de sesión SOLO el usuario, que es lo que ella guarda. */
        comprobar: function (login) {
          /* 29/09 · el login trae el inicio en el MISMO viaje (antes eran dos
             seguidos: login ~1,8 s + inicio ~2,4 s de servidor, más ~2 s de
             plataforma cada uno). Si no lo trae (varios contratos, CORE viejo),
             se pide como siempre. */
          var ya = login && login.arranque;
          return arranque(ya ? { datos: ya } : { abrir: true }).then(function (d) { return d.yo; });
        },
        arranqueEnLogin: true,
        /* lo que el inicio del contratista necesita para no mandar de nuevo el
           catálogo de municipios ni contar los avisos de más */
        datosArranque: function () { return { avisos: 1, selloMunicipios: selloMunicipiosGuardado(), selloAsistente: selloAsistente() }; },
        /* 26/09 · sin contrato activo o sin registro: la solicitud a
           Contratación (solicitudes.js). El caso llega en la MISMA respuesta
           del login fallido; no hay viaje extra. */
        sinAcceso: function (datos, doc) { if (window.SOLCON) window.SOLCON.sinAcceso(datos, doc); },
        alEntrar: arrancar
      });
      /* 24/10 · el asistente también en la entrada (olvidé mi contraseña,
         no tengo acceso, cómo instalo la app), sin datos de estado */
      if (K.piezas.asistente && window.CONTRATISTA_ASISTENTE && !K.token()) {
        K.piezas.asistente.enEntrada(window.CONTRATISTA_ASISTENTE.entrada);
      }
    });
  });

  /**
   * El service worker del caché (sw.js) va en el scope de la app.
   * El de los avisos tiene el suyo y lo registra kit/avisos.js: si los
   * dos pidieran './', el segundo reemplazaría al primero.
   */
  function registrarSW() {
    if (!('serviceWorker' in navigator)) return;
    /* 25/09 · updateViaCache 'none': sw.js toma su número de version.js y,
       sin esto, el navegador revisaba version.js en su caché de 10 minutos
       y no se enteraba de la publicación: el service worker nuevo no se
       instalaba y la app seguía con el armazón viejo. */
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })['catch'](function () {});
  }

  function arrancar(yo) {
    YO = yo || {};
    if (K.piezas.asistente) K.piezas.asistente.salirEntrada();   /* 24/10 */
    montarBanner();

    /* 4.9 · LOS AVISOS SE ACTIVAN SOLOS Y ESCONDIDOS (pliego de Oss).
       Ya no sale ninguna hoja preguntando. El permiso se pidió en el toque
       de "Entrar" (kit/sesion.js); aquí solo se registra el teléfono si
       quedó dado. Quien venía con la sesión abierta recibe el cuadro del
       sistema en su primer toque dentro de la app, una vez. */
    if (K.piezas.avisos) {
      K.piezas.avisos.autoActivar();
      K.piezas.avisos.alLlegar(function (a) {
        K.aviso(a.titulo ? (a.titulo + ': ' + a.cuerpo) : a.cuerpo, 'info', 6000);
      });
    }

    /* 4.9 · la ayuda de cada vista lee de aquí lo que ya se sabe */
    if (window.AYUDA) {
      window.AYUDA.configurar(function () {
        return { yo: YO, contrato: CONTRATO, arranque: ARRANQUE };
      });
    }

    /* 4.9 · la foto cambió (aquí o en el perfil): banner, saludo y datos */
    K.cuando('kit:foto', function (r) {
      YO.imagen = r.url || '';
      K.piezas.banner.perfil({ foto: r.foto || '' });
      var cara = document.querySelector('.saludo .kit-perfil-cara');
      if (cara && K.piezas.perfil) {
        cara.parentNode.replaceChild(caraPerfil(), cara);
      }
    });

    /* 28/09 · sin foto de perfil: se le pide UNA vez con el modal de la foto
       ("Ahora no" la pospone 7 días). Espera a que no haya otro modal abierto. */
    if (K.piezas.perfil && K.piezas.perfil.invitar) {
      setTimeout(function () { K.piezas.perfil.invitar({ nombre: YO.nombre || '', foto: YO.imagen || '' }); }, 2500);
    }

    window.addEventListener('hashchange', enrutar);
    enrutar();
  }

  /** Mi foto, lista para <img> (Drive guarda /view, que no es una imagen). */
  function miFoto(ancho) {
    return K.miniDrive ? K.miniDrive(YO.imagen || '', ancho || 200) : (YO.imagen || '');
  }

  function abrirFoto() {
    if (!K.piezas.perfil) return;
    K.piezas.perfil.abrir({ nombre: YO.nombre || '', foto: miFoto(512) });
  }

  function caraPerfil() {
    return K.piezas.perfil.cara(YO.nombre || '', miFoto(200), {
      tam: 66, fotoActual: function () { return miFoto(512); }
    });
  }

  function montarBanner() {
    K.piezas.banner.montar({
      titulo: 'Contratista',
      nombre: YO.nombre || '',
      rol: YO.rol || 'CONTRATISTA',
      foto: miFoto(200),
      menu: [
        /* 4.9 · la foto de perfil: subir, recortar, cambiar o quitar */
        { texto: 'Foto de perfil', al: abrirFoto },
        { texto: 'Datos personales', al: function () { irA('personales'); } },
        { texto: 'Actualizar contraseña', al: function () { K.piezas.sesion.cambiarClave(); } },
        { texto: 'Instalar la app', al: function () { K.piezas.instalar.abrir(); } },
        /* guías rápidas: el PDF de esta app (carpeta GUÍAS RÁPIDAS de Drive) */
        { texto: 'Mis registros (descargar mis cuentas)', al: function () { irA('misregistros'); } },
        { texto: 'Descargar guía rápida', al: function () { if (K.piezas.guia) K.piezas.guia.descargar('CONTRATISTA'); } },
        { texto: 'Soporte', al: function () { if (K.piezas.soporte) K.piezas.soporte.abrir(); } },
        { texto: 'Cerrar sesión', al: salir, peligro: true }
      ]
    });
    /* 4.6.2 · LA BARRA LLEVA LA VERSIÓN SIN NODOS.
       La barra es position:fixed y dentro va el menú del perfil. La versión
       con nodos le ponía position:relative (se iba con el scroll y dejaba un
       hueco blanco arriba) e isolation:isolate (el menú quedaba atrapado y
       salía por detrás de las tarjetas). soloFondo() pinta la misma luz en
       el fondo y no toca ni la posición ni el apilado. */
    if (K.piezas.cielo) K.piezas.cielo.soloFondo(document.querySelector('.kit-banner'));
  }

  function salir() {
    if (K.piezas.avisos) K.piezas.avisos.olvidar();
    if (window.MISREGISTROS) window.MISREGISTROS.olvidar();   /* 06/10 */
    if (K.piezas.insights) K.piezas.insights.quitar();
    if (K.piezas.asistente) K.piezas.asistente.olvidar();   /* 24/10 · la conversación no pasa a otra sesión */
    K.piezas.sesion.salir();
    location.hash = '';
    /* 27/11 · al cerrar sesión la página se vuelve a abrir limpia: sin esto,
       lo que cada vista guardaba en memoria (la certificación y el contrato
       escogido, el borrador, el estado de cuenta, trámites) pasaba a la
       siguiente persona que entraba en el mismo equipo. La puerta ya está
       pintada; esto solo borra la memoria de la página. */
    setTimeout(function () { if (!K.token()) location.replace(location.pathname + location.search); }, 1200);
  }

  /* ══════════════ vistas ══════════════ */

  var VISTAS = {
    inicio: vistaInicio,
    proceso: vistaProceso,
    personales: vistaPersonales,
    borrador: vistaBorrador,
    cuenta: vistaCuenta,
    avisos: vistaAvisos,
    seguimiento: vistaSeguimiento,
    /* 26/10 · UNIFICAR Y DESCARGAR el plan de pagos de una cuenta (planpagos.js) */
    unificar: function (sub) { window.PLANPAGOS.abrir(sub); },
    /* 06/10 · MIS REGISTROS: todas mis cuentas, para descargarlas */
    misregistros: function () { window.MISREGISTROS.configurar({ app: app }); window.MISREGISTROS.vista(); },
    /* 4.8 · trámites (tramites.js) e institucional (institucional.js) */
    comunicaciones: function (sub) { window.TRAMITES.comunicaciones(sub); },
    tesoreria: function (sub) { window.TRAMITES.tesoreria(sub); },
    /* 26/09 · SOLICITUD CONTRATACIÓN (solicitudes.js) */
    contratacion: function (sub) { window.SOLCON.vista(sub); },
    comunicados: function (sub) { window.INSTITUCIONAL.comunicados(sub); },
    directorio: function () { window.INSTITUCIONAL.directorio(); },
    /* ajuste 4 · ADMIN enciende o apaga los tutoriales: apagados, el enlace
       guardado lleva al inicio (el CORE tampoco entrega nada) */
    tutoriales: function (sub) {
      if (tutorialesActivos()) { window.TUTORIALES.vista(sub); return; }
      if (ARRANQUE) { location.hash = '#/inicio'; return; }
      cargarInicio().then(function () {
        if (tutorialesActivos()) window.TUTORIALES.vista(sub); else location.hash = '#/inicio';
      }, function () { location.hash = '#/inicio'; });
    },
    sitios: function () { window.INSTITUCIONAL.sitios(); }
  };

  function irA(v) {
    /* 23/10 · desde el inicio y los avisos el borrador se abre sin ancla (lo decide el CORE) */
    if (v === 'borrador') { try { sessionStorage.removeItem('contratista.ancla'); } catch (x) {} }
    location.hash = '#/' + v;
  }

  /** Ajuste 4 · TUTORIALES_ACTIVO llega con la configuración pública del
      arranque (sin viaje extra). Sin arranque todavía, se esconde. */
  function tutorialesActivos() {
    var c = (ARRANQUE && ARRANQUE.config) || {};
    var v = c.TUTORIALES_ACTIVO;
    return v === true || K.norm(String(v === undefined || v === null ? '' : v)) === 'SI';
  }

  function esNotificado() { return !!(CONTRATO && K.norm(CONTRATO.estado || '') === 'NOTIFICADO'); }

  function enInicio() {
    var v = String(location.hash || '').replace(/^#\/?/, '').split('/')[0];
    return !v || v === 'inicio';
  }

  function enrutar() {
    /* La ruta puede traer un tramo más (#/borrador/7). El primero elige la
       vista; el segundo se lo queda ella. */
    var partes = String(location.hash || '').replace(/^#\/?/, '').split('/');
    var v = partes[0] || 'inicio';
    if (!VISTAS[v]) v = 'inicio';

    /* 10.3 · CONTRATO NOTIFICADO: su última cuenta ya se pagó y solo le
       queda descargar la certificación (el CORE también lo corta). Lo demás
       lo devuelve a la certificación en vez de abrir una vista que no sirve. */
    /* 25/11 · también los TUTORIALES (el 4 enseña a conseguir el clausulado del contrato nuevo) */
    if (esNotificado() && ['inicio', 'seguimiento', 'avisos', 'contratacion', 'tutoriales'].indexOf(v) < 0) {
      K.aviso('Tu contrato terminó: aquí solo queda descargar la certificación.', 'info', 5000);
      irA('seguimiento/certificacion');
      return;
    }
    /* 11/12 · CONTRATO ANTERIOR CON SU ÚLTIMA CUENTA EN PAGO (NuevoContrato1211.gs): solo se mira
       su estado de cuenta y su certificación (el CORE también corta lo que escribe) */
    if (anteriorEnPago() && ['inicio', 'seguimiento', 'avisos', 'tutoriales'].indexOf(v) < 0) {
      K.aviso('Este es tu contrato anterior: aquí solo ves su estado de cuenta y su certificación.', 'info', 5000);
      irA('inicio');
      return;
    }

    /* 28/09 · con una cuenta por corregir, la opción se llama CORREGIR CUENTA */
    K.piezas.banner.vista(v === 'inicio' ? 'Contratista' : (v === 'cuenta' && porCorregir() ? 'CORREGIR CUENTA' : titulos[v]));
    K.piezas.banner.atras(v === 'inicio' ? null : function () { irA('inicio'); });

    /* El borrador pinta su propia pantalla y se encarga de avisar si hay
       algo sin guardar; el enrutador no le vacía el sitio por debajo. */
    if (v !== 'borrador') app.innerHTML = '';

    /* 4.9 · INSIGHTS EN TODAS LAS VISTAS. La guía de la vista se monta
       aquí; las vistas con cifras propias (el borrador) la completan. */
    if (window.AYUDA) window.AYUDA.montar(v);

    /* El rótulo de la cuenta cambia según lo que toque hacer hoy, y eso
       solo lo sabe el CORE: se ajusta cuando la vista lo averigua. */
    VISTAS[v](partes[1]);
  }

  /* Los rótulos son los de la app de siempre, no invenciones nuevas: la
     gente lleva años oyendo "borrador de actividades" y "corregir cuenta",
     y en la migración lo que no se puede perder es el vocabulario. */
  var titulos = {
    inicio: 'Contratista',
    proceso: 'DATOS DEL CONTRATO',
    personales: 'DATOS PERSONALES',
    borrador: 'BORRADOR ACTIVIDADES',
    cuenta: 'INGRESAR CUENTA',
    avisos: 'MIS NOTIFICACIONES',
    seguimiento: 'ESTADO DE CUENTA',
    unificar: 'UNIFICAR Y DESCARGAR',
    misregistros: 'MIS REGISTROS',
    comunicaciones: 'SOLICITUD A COMUNICACIONES',
    tesoreria: 'SOLICITUD TESORERÍA',
    contratacion: 'SOLICITUD CONTRATACIÓN',
    comunicados: 'COMUNICADOS',
    directorio: 'DIRECTORIO INSTITUCIONAL',
    tutoriales: 'TUTORIALES DE USO',
    sitios: 'SITIOS WEB'
  };

  /* ---------- inicio ---------- */

  /* 10/12 · el aviso de diciembre del 'inicio' (null fuera de diciembre o si ya reportó todas) */
  function tarjetaDiciembre() {
    if (!ARRANQUE || !ARRANQUE.diciembre || !window.DICIEMBRE) return null;
    return window.DICIEMBRE.tarjeta(ARRANQUE.diciembre);
  }

  function vistaInicio() {
    /* 18/11/2026 · NUEVO INICIO (maqueta aprobada por Oss).
       Arriba la cuenta en curso, con su paso y el botón para seguir; luego
       lo último que pasó, cuatro accesos rápidos, los avisos que piden algo
       y el resto en listas cortas. Todo sale del arranque que ya viaja con
       el inicio (cuentasResumen, contrato.informes, avisos): CERO viajes
       nuevos. El avance del borrador lo deja borrador.js en el teléfono. */
    var caja = K.nodo('<div class="kit-ancho vista ini"></div>');
    var saludo = K.nodo(
      '<section class="ini-hola">' +
      '  <div class="ini-hola__txt">' +
      '    <h2 class="ini-hola__t">Hola, ' + K.esc(nombreCapital(nombreCorto(YO.nombre))) + '</h2>' +
      '    <p class="ini-hola__meta">Documento ' + K.esc(YO.documento || '') + '</p>' +
      '  </div>' +
      '</section>'
    );
    /* la cara, tocable: abre la foto de perfil para subirla o cambiarla */
    if (K.piezas.perfil && K.piezas.personas) saludo.appendChild(caraPerfil());
    caja.appendChild(saludo);

    /* 10.3 · NOTIFICADO: un solo aviso y la certificación, nada más */
    if (esNotificado()) { inicioNotificado(caja); return; }
    /* 11/12 · la sesión está en el contrato anterior (pago en curso): solo mirar */
    if (anteriorEnPago()) { inicioAnterior(caja); return; }

    /* 11/12 · con el contrato nuevo: el anterior cuya última cuenta aún se está pagando */
    var tAnt = tarjetaAnterior();
    if (tAnt) caja.appendChild(tAnt);

    /* 18/11 · ACTIVO con su última cuenta PAGADA: la pregunta del nuevo contrato del SECOP II */
    var tNuevo = tarjetaNuevoContrato();
    if (tNuevo) caja.appendChild(tNuevo);
    /* 10/12 · CIERRE DE DICIEMBRE: el aviso por grupo, con voz (js/diciembre.js); llega en el mismo 'inicio' */
    var tDic = tarjetaDiciembre();
    if (tDic) caja.appendChild(tDic);

    /* dos columnas en PC (principal y lado); en el celular se intercalan
       con 'order' para que lo último pagado quede bajo la cuenta en curso */
    var rejilla = K.nodo('<div class="ini-rejilla"><div class="ini-col ini-col--principal"></div><div class="ini-col ini-col--lado"></div></div>');
    var colP = rejilla.firstChild, colL = rejilla.lastChild;
    var hero = K.nodo('<section class="ini-hero" aria-label="Tu cuenta en curso"></section>');
    /* 19/11 (Oss) · sin la tarjeta de la cuenta anterior: Estado de cuenta ya lleva ahí */
    var reciente = null;
    colP.appendChild(hero);

    /* 19/11 (Oss) · LOS PROCESOS DE CUENTA DE SIEMPRE, con el diseño nuevo.
       Son las cuatro tarjetas del bloque PROCESOS DE CUENTA de la app anterior,
       con su misma lógica: el borrador SIEMPRE está a la mano (la vista del
       borrador decide si ya se puede empezar la siguiente cuenta, con la regla
       INGRESA_SIGUIENTE_DESDE del CORE) e INGRESAR CUENTA pasa a CORREGIR CUENTA
       con alerta si hay una devuelta o incompleta, o se marca si faltan datos. */
    var rapidos = K.nodo('<section class="ini-rapidos" aria-label="Procesos de cuenta"></section>');
    colP.appendChild(rapidos);
    pintarRapidos(rapidos);

    /* lo demás, en listas cortas por sección */
    var listas = K.nodo('<div class="ini-listas"></div>');
    listas.appendChild(lista('Trámites y solicitudes', [
      fila('Certificación del contrato', 'Genera el certificado de tu contrato en PDF', 'documento', function () { irA('seguimiento/certificacion'); }),
      fila('Comunicaciones', 'Fotos, video y piezas gráficas', 'camara', function () { irA('comunicaciones'); }),
      fila('Tesorería', 'Pregunta por el pago de una cuenta', 'moneda', function () { irA('tesoreria'); }),
      fila('Contratación', 'Adición, cesión, modificación o suspensión', 'intercambiar', function () { irA('contratacion'); })
    ]));
    /* 19/11 (Oss) · activar los avisos al teléfono va en MIS NOTIFICACIONES: si
       este teléfono aún no los recibe, el toque (el gesto que pide el navegador)
       los activa y después abre la vista. */
    var filaAvisos = fila('Mis notificaciones', textoNotificaciones(), 'campana', function () {
      var e = K.piezas.avisos ? K.piezas.avisos.estado() : 'listo';
      if (e === 'listo' || e === 'no-soportado') { irA('avisos'); return; }
      K.piezas.avisos.activar({ forzar: true }).then(function () { irA('avisos'); }, function () { irA('avisos'); });
    });
    var filaCom = fila('Comunicados', 'De la Alcaldía y las oficinas', 'megafono', function () { irA('comunicados'); });
    var filaTut = fila('Tutoriales de uso', 'Videos cortos de cada paso de la app', 'play', function () { irA('tutoriales'); });
    filaTut.hidden = !tutorialesActivos();
    listas.appendChild(lista('Tu contrato y la Alcaldía', [
      fila('Datos del contrato', 'Valor, plazo y quién lo supervisa', 'hoja', function () { irA('proceso'); }),
      filaAvisos,
      filaCom,
      fila('Directorio institucional', 'Dependencias, correos y teléfonos', 'ubicacion', function () { irA('directorio'); }),
      fila('Sitios web', 'SECOP II, SIA Observa, la DIAN y más', 'globo', function () { irA('sitios'); }),
      filaTut
    ]));
    colL.appendChild(listas);
    pintarBurbujaComunicados(filaCom);
    pintarBurbuja(filaAvisos);

    caja.appendChild(rejilla);
    app.appendChild(caja);
    K.piezas.creditos.montar(caja);

    /* La cabecera con lo que ya se sabe (recordado o fresco); si el
       contrato aún no llegó, esqueleto con la forma de la tarjeta. */
    if (CONTRATO && ARRANQUE) { pintarHolaContrato(saludo); pintarHero(hero, reciente); }
    else {
      K.piezas.esqueletos.mientras(hero, cargarInicio(), { forma: 'ficha', cuantos: 1 })
        .then(function () {
          if (esNotificado()) { enrutar(); return; }
          if (!tNuevo) { tNuevo = tarjetaNuevoContrato(); if (tNuevo) caja.insertBefore(tNuevo, rejilla); }
          if (!tDic) { tDic = tarjetaDiciembre(); if (tDic) caja.insertBefore(tDic, rejilla); }
          filaTut.hidden = !tutorialesActivos();
          pintarHolaContrato(saludo);
          pintarHero(hero, reciente);
        })
        ['catch'](function (e) { hero.appendChild(errorCaja(e)); });
    }
  }

  /* "OSCAR MAURICIO" → "Oscar Mauricio" (los títulos van en frase normal) */
  function nombreCapital(n) {
    var chicas = { de: 1, del: 1, la: 1, las: 1, los: 1, y: 1, e: 1, a: 1, en: 1, por: 1 };
    return String(n || '').toLowerCase().split(/(\s+)/).map(function (w, i) {
      return (i && chicas[w]) ? w : w.charAt(0).toUpperCase() + w.slice(1);
    }).join('');
  }

  function pintarHolaContrato(saludo) {
    var c = CONTRATO || {};
    var meta = saludo.querySelector('.ini-hola__meta');
    meta.innerHTML = 'Contrato ' + K.esc(c.contrato || '—') + ' · ' + K.esc(nombreCapital(c.secretaria || '')) + ' ' + pastillaEstado(c.estado);
  }

  /* ---------- la cuenta en curso ---------- */

  var PASOS = ['Borrador', 'Radicar', 'Supervisión', 'Contratación', 'Pago'];
  var PASO_DE = {
    'NUEVA': 0, 'BORRADOR': 0, 'EN PROCESO': 0,
    'INGRESADA': 1, 'DEVUELTA': 1, 'INCOMPLETA': 1,
    'REPORTADA': 2,
    'REVISADA POR SUPERVISOR': 3,
    'APROBADA': 4, 'PLAN DE PAGOS': 4, 'CERRADA': 4, 'ORDEN DE PAGO': 4, 'EGRESO': 4,
    'PAGADA': 5
  };
  /* 19/11 (Oss) · en la etapa Pago, el paso exacto en vez de "Pago".
     CERRADA en la hoja = el supervisor ACEPTÓ el plan de pagos (FC61_cerrarPlan);
     la palabra "Cerrada" nunca se le muestra al contratista. */
  var SUBPASO_PAGO = { 'APROBADA': 'Plan', 'PLAN DE PAGOS': 'Plan', 'CERRADA': 'Orden', 'ORDEN DE PAGO': 'Egreso', 'EGRESO': 'Egreso', 'PAGADA': 'Pagada' };
  /* la pastilla corta de cada estado, también para "lo último que pasó" */
  var PASTILLA = {
    'NUEVA': 'Por empezar', 'BORRADOR': 'En borrador', 'EN PROCESO': 'A medio ingresar', 'INGRESADA': 'Ingresada',
    'DEVUELTA': 'Devuelta', 'INCOMPLETA': 'Incompleta', 'REPORTADA': 'Reportada', 'REVISADA POR SUPERVISOR': 'Revisada',
    'APROBADA': 'Aprobada', 'PLAN DE PAGOS': 'En revisión', 'CERRADA': 'Plan aceptado', 'ORDEN DE PAGO': 'En Tesorería',
    'EGRESO': 'Egreso emitido', 'PAGADA': 'Pagada'
  };
  function pastillaDe(e) { return PASTILLA[e] || 'En trámite'; }

  function cuentasDelArranque() {
    var l = (ARRANQUE && ARRANQUE.cuentasResumen) || [];
    return l.map(function (c) { return { n: Number(c.informe) || 0, e: K.norm(c.estado || '') }; })
      .filter(function (c) { return c.n > 0; })
      .sort(function (a, b) { return a.n - b.n; });
  }

  /** -> { n, e, total } la cuenta que hoy pide algo de la persona */
  function cuentaEnCurso() {
    var l = cuentasDelArranque();
    var inf = CONTRATO && CONTRATO.informes;
    var total = Number(inf && inf.total) || 0;
    var pc = porCorregir();
    if (pc) return { n: Number(pc.informe) || 0, e: K.norm(pc.estado || 'DEVUELTA'), total: total, corregir: true };
    var u = l.length ? l[l.length - 1] : null;
    if (!u) return { n: 1, e: 'NUEVA', total: total };
    /* 19/11 · pagada: se dice que se pagó; si no es la última, invita a adelantar la siguiente */
    if (u.e === 'PAGADA') return { n: u.n, e: 'PAGADA', total: total, ultima: !!(total && u.n >= total) };
    return { n: u.n, e: u.e, total: total };
  }

  /* 19/11 · textos aprobados por Oss: título · línea · pastilla · botón */
  function textoHero(c) {
    var n = c.n, ver = ['Ver estado de cuenta', 'reloj', 'seguimiento'];
    if (c.corregir) return { t: (c.e === 'INCOMPLETA' ? 'Completa tu cuenta ' : 'Corrige tu cuenta ') + n,
      chip: c.e === 'INCOMPLETA' ? 'Incompleta' : 'Devuelta', tono: 'malo',
      b1: ['Corregir cuenta', 'lapiz', 'cuenta'], b2: ['Ver qué te pidieron', 'info', 'seguimiento'] };
    switch (c.e) {
      case 'NUEVA': return { t: 'Empieza las actividades de tu cuenta ' + n, chip: 'Por empezar', tono: 'curso',
        b1: ['Empezar el borrador', 'lapiz', 'borrador'] };
      case 'BORRADOR': return { t: 'Escribe las actividades de tu cuenta ' + n, chip: 'En borrador', tono: 'curso',
        b1: ['Seguir con el borrador', 'lapiz', 'borrador'], b2: ['Ingresar cuenta', 'enviar', 'cuenta'] };
      case 'EN PROCESO': return { t: 'Termina de ingresar tu cuenta ' + n, chip: 'A medio ingresar', tono: 'curso',
        b1: ['Seguir ingresando', 'enviar', 'cuenta'], b2: ['Ver el borrador', 'lapiz', 'borrador'] };
      case 'INGRESADA': return { t: 'Reporta tu cuenta ' + n + ' a tu supervisor(a)', chip: 'Ingresada', tono: 'curso',
        b1: ['Ir a reportar', 'enviar', 'seguimiento'] };
      case 'REPORTADA': return { t: 'Tu supervisor(a) está revisando tu cuenta ' + n, chip: 'Reportada', tono: 'espera', b1: ver };
      case 'REVISADA POR SUPERVISOR': return { t: 'Tu cuenta ' + n + ' espera la aprobación de Contratación', chip: 'Revisada', tono: 'espera', b1: ver };
      case 'APROBADA': return { t: 'Reporta el plan de pagos de tu cuenta ' + n, p: 'Tu cuenta ya fue aprobada', chip: 'Aprobada', tono: 'curso',
        b1: ['Reportar plan de pagos', 'enviar', 'seguimiento'] };
      case 'PLAN DE PAGOS': return { t: 'Tu plan de pagos de la cuenta ' + n + ' está en revisión', p: 'Pendiente de aceptación de tu supervisor', chip: 'En revisión', tono: 'espera', b1: ver };
      case 'CERRADA': return { t: 'Contabilidad elaborará la Orden de Pago de tu cuenta ' + n, p: 'Tu plan de pagos fue aceptado', chip: 'Plan aceptado', tono: 'espera', b1: ver };
      case 'ORDEN DE PAGO': return { t: 'Según presupuesto, se elaborará el Egreso de tu cuenta ' + n, p: 'La orden de pago ya está en Tesorería', chip: 'En Tesorería', tono: 'espera', b1: ver };
      case 'EGRESO': return { t: 'Se emitió el Egreso de tu cuenta ' + n, p: 'El pago está en camino', chip: 'Egreso emitido', tono: 'ok', b1: ver };
      case 'PAGADA': return c.ultima
        ? { t: 'Ya se pagó tu última cuenta', p: 'Tu contrato quedó al día', chip: 'Pagada', tono: 'ok', b1: ver }
        : { t: 'Ya se pagó tu cuenta ' + n, p: 'Adelanta el borrador de actividades de tu cuenta ' + (n + 1), chip: 'Pagada', tono: 'ok',
            b1: ['Crear borrador de la cuenta ' + (n + 1), 'lapiz', 'borrador'] };
      default: return { t: 'Tu cuenta ' + n + ' sigue su trámite', chip: pastillaDe(c.e), tono: 'espera', b1: ver };
    }
  }

  /* 19/11 · la tarjeta y "lo último que pasó" se recuerdan para repintarlas en
     vivo sin volver a armar la vista */
  var INI_SITIOS = null;

  function pintarHero(hero, reciente) {
    INI_SITIOS = { hero: hero, reciente: reciente };
    var c = cuentaEnCurso();
    var h = textoHero(c);
    var pagada = c.e === 'PAGADA';
    var paso = PASO_DE[c.e] === undefined ? 0 : PASO_DE[c.e];
    var etiqueta = 'CUENTA ' + c.n + (c.total ? ' DE ' + c.total : '');

    var pasos = PASOS.map(function (p, i) {
      var hecho = i < paso || pagada;
      var ahora = i === paso && !pagada;
      var cls = hecho ? 'ini-paso ini-paso--hecho' : (ahora ? 'ini-paso ini-paso--ahora' : 'ini-paso');
      /* la etapa Pago dice el paso exacto (Plan, Orden, Egreso, Pagada) */
      var txt = (i === 4 && SUBPASO_PAGO[c.e] && !c.corregir) ? SUBPASO_PAGO[c.e] : p;
      return '<li class="' + cls + '"' + (ahora ? ' aria-current="step"' : '') + (txt !== p ? ' aria-label="Pago: ' + txt + '"' : '') + '>' +
        '<span class="ini-paso__n" aria-hidden="true">' + (hecho ? K.icono('check', 14) : (i + 1)) + '</span>' +
        '<span class="ini-paso__t">' + txt + '</span></li>';
    }).join('');

    hero.innerHTML =
      '<div class="ini-hero__cab">' +
      '  <span class="ini-hero__eti">' + etiqueta + '</span>' +
      '  <span class="ini-hero__chip ini-hero__chip--' + h.tono + '">' + K.esc(h.chip) + '</span>' +
      '</div>' +
      '<h3 class="ini-hero__t">' + K.esc(h.t) + '</h3>' +
      (h.p ? '<p class="ini-hero__p ini-hero__linea">' + K.esc(h.p) + '</p>' : '') +
      '<div class="ini-hero__avance"></div>' +
      '<ol class="ini-pasos" aria-label="Pasos de la cuenta">' + pasos + '</ol>' +
      '<div class="ini-hero__botones"></div>';
    hero.setAttribute('data-estado', c.e + ':' + c.n);

    /* el avance del borrador, solo si este teléfono lo conoce (lo deja borrador.js) */
    if (paso === 0 && !c.corregir) {
      var av = hero.querySelector('.ini-hero__avance');
      var p = K.guardar.leer('inicio.progreso', null);
      var obl = (CONTRATO && CONTRATO.obligaciones && CONTRATO.obligaciones.length) || 0;
      if (p && p.id === (CONTRATO && CONTRATO.idContrato) && Number(p.informe) === c.n && p.total) {
        av.innerHTML = barra('Obligaciones escritas', p.escritas, p.total) + barra('Con evidencia', p.conFoto, p.total);
      } else if (obl) {
        av.innerHTML = '<p class="ini-hero__p">' + (c.e === 'NUEVA' ? 'Tus ' + obl + ' obligaciones te esperan en el borrador.' : 'Tienes ' + obl + ' obligaciones en esta cuenta.') + '</p>';
      }
    }

    /* candado de datos: lo dice aquí, donde la persona va a seguir */
    var cand = candadoContrato();
    var bots = hero.querySelector('.ini-hero__botones');
    if (cand && !c.corregir && paso <= 1) {
      hero.querySelector('.ini-hero__avance').appendChild(K.nodo(
        '<p class="ini-hero__alerta">' + K.icono('aviso', 18) + '<span>Antes de ingresar la cuenta completa tus datos: sin ellos no radicas ni reportas.</span></p>'));
    }
    [h.b1, h.b2].forEach(function (b, i) {
      if (!b) return;
      var el = K.nodo('<button type="button" class="ini-btn' + (i ? ' ini-btn--sec' : '') + '">' + K.icono(b[1], i ? 18 : 20) + '<span>' + K.esc(b[0]) + '</span></button>');
      el.addEventListener('click', function () { K.vibrar(8); irA(b[2]); });
      bots.appendChild(el);
    });

    /* 18/11 · el mismo cielo de la portada (aurora y globos) para que la
       tarjeta no quede plana. Idempotente; solo transform y opacity. */
    if (K.piezas.cielo) K.piezas.cielo.poner(hero, { burbujas: 4 });
    /* 20/11 · los accesos de abajo se ajustan a los botones que acaba de poner la tarjeta */
    if (INI_RAPIDOS && document.body.contains(INI_RAPIDOS)) pintarRapidos(INI_RAPIDOS);
  }

  function barra(txt, n, total) {
    var pct = total ? Math.round((Number(n) || 0) * 100 / total) : 0;
    return '<div class="ini-barra"><div class="ini-barra__t"><span>' + txt + '</span><b>' + (Number(n) || 0) + ' de ' + total + '</b></div>' +
      '<div class="ini-barra__b" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + (Number(n) || 0) + '" aria-label="' + txt + '">' +
      '<i style="width:' + pct + '%"></i></div></div>';
  }

  /* ══════════════ 19/11 · EL INICIO EN VIVO ══════════════
   *
   * Oss: reportó el plan de pagos de la cuenta 10, volvió al inicio y seguía
   * "Reporta el plan de pagos"; con la vista abierta la supervisora lo aceptó
   * y la tarjeta tampoco cambió. La tarjeta sale de 'cuentasResumen', que
   * solo viajaba con el 'inicio' al abrir la app.
   *
   * Ahora:
   *   · el CORE publica el número y el estado de las cuentas del contrato en
   *     Firebase Realtime Database (/vivo/<llave>, Vivo1119.gs) cada vez que
   *     cambian, y la app lo escucha con EventSource (sin SDK, sin reloj);
   *   · lo que la propia app reporta o lo que trae el estado de cuenta se
   *     aplica al instante, sin esperar a Firebase;
   *   · con la app escondida la escucha se cierra (la capa gratuita admite
   *     100 conexiones) y al volver se reabre: Firebase manda lo último.
   * Si Firebase no responde, todo sigue como antes con el 'inicio'.
   */
  var VIVO = { es: null, llave: '', medidas: [] };

  function selloCuentas(l) {
    return (l || []).map(function (c) { return (Number(c.informe) || 0) + ':' + K.norm(c.estado || ''); }).join('|');
  }

  /** Aplica una lista [{informe, estado}] al arranque y repinta lo que se ve. -> true si cambió */
  function aplicarCuentas(lista, origen, tServidor) {
    if (!ARRANQUE || !lista || !lista.length) return false;
    var nueva = lista.map(function (c) { return { informe: Number(c.informe) || 0, estado: K.norm(c.estado || '') }; })
      .filter(function (c) { return c.informe > 0; });
    if (selloCuentas(nueva) === selloCuentas(ARRANQUE.cuentasResumen)) return false;
    var t0 = Date.now();
    ARRANQUE.cuentasResumen = nueva;
    /* la cuenta por corregir también se sigue: devuelta o incompleta la pone, corregida la quita */
    var pc = nueva.filter(function (c) { return c.estado === 'DEVUELTA' || c.estado === 'INCOMPLETA'; }).pop();
    if (pc) { if (!porCorregir() || Number(ARRANQUE.porCorregir.informe) !== pc.informe || K.norm(ARRANQUE.porCorregir.estado || '') !== pc.estado) ARRANQUE.porCorregir = { informe: pc.informe, estado: pc.estado }; }
    else if (porCorregir()) ARRANQUE.porCorregir = null;
    if (K.recuerdo) K.recuerdo.guardar(ligero(ARRANQUE));
    if (origen === 'vivo') K.disparar('kit:cuentasVivo', nueva);
    if (enInicio() && INI_SITIOS && document.body.contains(INI_SITIOS.hero)) {
      pintarHero(INI_SITIOS.hero, INI_SITIOS.reciente);
      if (INI_RAPIDOS && document.body.contains(INI_RAPIDOS)) pintarRapidos(INI_RAPIDOS);
      INI_SITIOS.hero.classList.remove('ini-hero--vivo');
      void INI_SITIOS.hero.offsetWidth;
      INI_SITIOS.hero.classList.add('ini-hero--vivo');
    }
    VIVO.medidas.push({ origen: origen, pintarMs: Date.now() - t0, desdeServidorMs: tServidor ? Date.now() - tServidor : null, en: new Date().toISOString() });
    if (VIVO.medidas.length > 30) VIVO.medidas.shift();
    return true;
  }

  function vivoCerrar() { if (VIVO.es) { try { VIVO.es.close(); } catch (e) {} VIVO.es = null; } }

  function vivoAbrir() {
    var v = ARRANQUE && ARRANQUE.vivo;
    if (!v || !v.url || !v.llave || typeof EventSource === 'undefined' || document.hidden || esNotificado()) return;
    if (VIVO.es && VIVO.llave === v.llave) return;
    vivoCerrar();
    VIVO.llave = v.llave;
    var nodo = null, es;
    try { es = new EventSource(v.url + '/vivo/' + encodeURIComponent(v.llave) + '.json'); } catch (e) { return; }
    VIVO.es = es;
    var llegar = function (ev, parche) {
      var d; try { d = JSON.parse(ev.data); } catch (e) { return; }
      if (!d || (d.path !== '/' && d.path !== '')) {
        /* un cambio más adentro del nodo (no lo manda el CORE, pero se respeta) */
        if (d && nodo && d.path) { var k = d.path.replace(/^\//, '').split('/')[0]; if (k === 'r' || k === 't') nodo[k] = d.data; }
      } else if (parche) { nodo = nodo || {}; for (var k2 in (d.data || {})) nodo[k2] = d.data[k2]; }
      else nodo = d.data;
      if (!nodo || !nodo.r) return;
      var lista = [];
      for (var i in nodo.r) { var x = nodo.r[i]; if (x) lista.push({ informe: x[0], estado: x[1] }); }
      aplicarCuentas(lista, 'vivo', Number(nodo.t) || 0);
    };
    es.addEventListener('put', function (ev) { llegar(ev, false); });
    es.addEventListener('patch', function (ev) { llegar(ev, true); });
    /* reglas o llave que ya no sirven: no se insiste */
    es.addEventListener('cancel', vivoCerrar);
    es.addEventListener('auth_revoked', vivoCerrar);
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden) vivoCerrar(); else vivoAbrir(); });
  K.cuando('kit:sesion', function (d) { if (!d.entro) { vivoCerrar(); VIVO.llave = ''; } });
  /* lo que la app misma reporta (seguimiento.js) y lo que trae el estado de cuenta */
  K.cuando('kit:cuentaEstado', function (d) {
    if (!ARRANQUE || !d || !d.informe || !d.estado) return;
    var l = (ARRANQUE.cuentasResumen || []).map(function (c) { return { informe: c.informe, estado: Number(c.informe) === Number(d.informe) ? d.estado : c.estado }; });
    if (!l.some(function (c) { return Number(c.informe) === Number(d.informe); })) l.push({ informe: d.informe, estado: d.estado });
    aplicarCuentas(l, 'app');
  });
  K.cuando('kit:cuentasResumen', function (l) { if (l && l.length) aplicarCuentas(l, 'estadoCuenta'); });

  /* 19/11 · el bloque PROCESOS DE CUENTA (lógica de tarjetaCuenta de la app anterior) */
  function pintarRapidos(sitio) {
    if (!sitio) return;
    INI_RAPIDOS = sitio;
    sitio.innerHTML = '';
    var pc = porCorregir();
    sitio.appendChild(rapido('Borrador de actividades', pc
      ? 'Corrige las actividades y evidencias de tu cuenta ' + pc.informe
      : 'Escribe tus actividades y sube las evidencias', 'lapiz', function () { irA('borrador'); }));
    var tc;
    if (pc) {
      tc = rapido('Corregir cuenta', pc.estado === 'INCOMPLETA' ? 'Tu cuenta ' + pc.informe + ' quedó incompleta: complétala aquí'
        : 'Tu cuenta ' + pc.informe + ' fue devuelta: corrígela aquí', 'enviar', function () { irA('cuenta'); });
    } else if (candadoContrato()) {
      tc = rapido('Ingresar cuenta', 'Primero completa tus datos: sin ellos no radicas ni reportas', 'enviar', function () { irA('cuenta'); });
    } else {
      tc = rapido('Ingresar cuenta', 'Fechas, planilla y documentos para radicar', 'enviar', function () { irA('cuenta'); });
    }
    if (pc || candadoContrato()) {
      tc.classList.add('ini-rapido--alerta');
      tc.appendChild(K.nodo('<span class="acceso__burbuja" aria-hidden="true">!</span>'));
    }
    sitio.appendChild(tc);
    sitio.appendChild(rapido('Estado de cuenta', 'Dónde va, reportar, tus documentos y pagos', 'reloj', function () { irA('seguimiento'); }));
    sitio.appendChild(rapido('Mis registros', 'Tus cuentas en PDF o Excel', 'descargar', function () { irA('misregistros'); }));

    /* 20/11 (Oss) · NO REPETIR BOTONES: si la tarjeta de la cuenta ya tiene un
       botón que lleva al mismo sitio, el acceso de abajo se ESCONDE (no se quita:
       vuelve solo en cuanto la tarjeta cambia de botón, también en vivo).
       La tarjeta manda; los accesos completan. */
    var destinos = destinosHero(), d = ['borrador', 'cuenta', 'seguimiento', 'misregistros'], vis = 0;
    Array.prototype.forEach.call(sitio.children, function (el, i) {
      el.setAttribute('data-destino', d[i]);
      el.hidden = destinos.indexOf(d[i]) >= 0;
      if (!el.hidden) vis++;
    });
    sitio.setAttribute('data-visibles', String(vis));
  }

  /** a dónde llevan los botones que la tarjeta muestra ahora ([] si aún no hay tarjeta) */
  function destinosHero() {
    if (!(INI_SITIOS && INI_SITIOS.hero && document.body.contains(INI_SITIOS.hero)) || !CONTRATO || !ARRANQUE) return [];
    var h = textoHero(cuentaEnCurso());
    return [h.b1, h.b2].filter(Boolean).map(function (b) { return b[2]; });
  }
  var INI_RAPIDOS = null;

  function textoNotificaciones() {
    var e = K.piezas.avisos ? K.piezas.avisos.estado() : 'listo';
    if (e === 'listo' || e === 'no-soportado') return 'Todo lo que te hemos avisado';
    return textoAvisos();
  }

  function rapido(titulo, texto, icono, al) {
    var b = K.nodo(
      '<button type="button" class="ini-rapido">' +
      '  <span class="ini-rapido__ico" aria-hidden="true">' + K.icono(icono, 26) + '</span>' +
      '  <span class="ini-rapido__t">' + K.esc(titulo) + '</span>' +
      '  <span class="ini-rapido__p">' + K.esc(texto) + '</span>' +
      '</button>');
    b.addEventListener('click', function () { K.vibrar(8); al(); });
    return b;
  }

  function fila(titulo, texto, icono, al) {
    var b = K.nodo(
      '<button type="button" class="ini-fila">' +
      '  <span class="ini-fila__ico" aria-hidden="true">' + K.icono(icono, 20) + '</span>' +
      '  <span class="ini-fila__txt"><span class="ini-fila__t">' + K.esc(titulo) + '</span>' +
      '  <span class="ini-fila__p">' + K.esc(texto) + '</span></span>' +
      '  <span class="ini-flecha" aria-hidden="true">' + K.icono('adelante', 18) + '</span>' +
      '</button>');
    b.addEventListener('click', function () { K.vibrar(8); al(); });
    return b;
  }

  function lista(titulo, filas) {
    var s = K.nodo('<section class="ini-lista" aria-label="' + K.esc(titulo) + '"><h3 class="ini-lista__t">' + K.esc(titulo) + '</h3><div class="ini-lista__caja"></div></section>');
    var c = s.querySelector('.ini-lista__caja');
    filas.forEach(function (f) { c.appendChild(f); });
    return s;
  }


  /* 18/11 · CONTRATO TERMINADO: la tarjeta "¿Ya aceptaste un nuevo contrato en el
     SECOP II?" (js/solicitudes.js). El estado viene con el inicio (sin viaje);
     al pedir, se parcha el arranque en memoria y en su recuerdo. */
  function tarjetaNuevoContrato() {
    var est = ARRANQUE && ARRANQUE.nuevoContrato;
    if (!est || !est.termino || !window.SOLCON || !window.SOLCON.tarjetaNuevo) return null;
    return window.SOLCON.tarjetaNuevo(est, {
      nombre: (YO && YO.nombre) || (CONTRATO && CONTRATO.nombre) || '',
      secretaria: (CONTRATO && CONTRATO.secretaria) || '',   /* 25/11 · la que sale marcada en los datos del contrato nuevo */
      alCambiar: function (n) {
        if (!ARRANQUE) return;
        ARRANQUE.nuevoContrato = n;
        if (K.recuerdo) K.recuerdo.guardar(ligero(ARRANQUE));
      }
    });
  }

  /* ══════ 11/12 · CONTRATO ANTERIOR CON SU ÚLTIMA CUENTA EN PAGO (NuevoContrato1211.gs) ══════
     Con la última cuenta en CERRADA, ORDEN DE PAGO o EGRESO, Contratación ya puede
     registrar el contrato nuevo: el anterior sigue ACTIVO hasta que se pague y entonces
     se cierra solo. Al entrar va directo al nuevo; desde su inicio mira el anterior.
     Todo viene con el inicio (ARRANQUE.contratoAnterior): cero viajes; cambiar de
     contrato es el mismo 'elegirContrato' del login. */
  function anteriorEnPago() { var a = ARRANQUE && ARRANQUE.contratoAnterior; return (a && a.enPago) || null; }
  function anterioresEnPago() { var a = ARRANQUE && ARRANQUE.contratoAnterior; return (a && a.anteriores) || []; }

  var PASOS_PAGO = [['CERRADA', 'Plan aceptado'], ['ORDEN DE PAGO', 'Orden de pago'], ['EGRESO', 'Egreso'], ['PAGADA', 'Pagada']];
  function pasoPago(estado) {
    var e = K.norm(estado || ''), n = 0;
    PASOS_PAGO.forEach(function (p, i) { if (p[0] === e) n = i; });
    return n;
  }
  function pasosPago(estado) {
    var n = pasoPago(estado), h = '<ol class="ant-pasos" aria-label="Cómo va el pago de tu última cuenta">';
    PASOS_PAGO.forEach(function (p, i) {
      h += '<li class="ant-paso' + (i < n ? ' ant-paso--hecho' : (i === n ? ' ant-paso--ahora' : '')) + '"' + (i === n ? ' aria-current="step"' : '') + '>' +
        '<span class="ant-paso__punto" aria-hidden="true">' + (i < n ? K.icono('check', 12) : '') + '</span>' + K.esc(p[1]) + '</li>';
    });
    return h + '</ol>';
  }

  function tarjetaAnt(x, eti, texto) {
    return K.nodo(
      '<section class="kit-tarjeta ant-tarjeta" aria-label="Contrato anterior ' + K.esc(x.contrato || '') + '">' +
      '  <div class="ant-cab"><span class="ant-ico" aria-hidden="true">' + K.icono('moneda', 22) + '</span>' +
      '  <div class="ant-txt"><p class="ant-eti">' + K.esc(eti) + '</p>' +
      '  <h3 class="ant-t">Contrato ' + K.esc(x.contrato || '') + ' · pago en curso</h3>' +
      '  <p class="ant-p">' + texto + '</p></div></div>' +
      pasosPago(x.estado) +
      '  <div class="ant-pie"></div>' +
      '</section>');
  }

  /* En el inicio del contrato NUEVO: una tarjeta por cada anterior en pago */
  function tarjetaAnterior() {
    var l = anterioresEnPago();
    if (!l.length) return null;
    var caja = K.nodo('<div class="ant-lista"></div>');
    l.forEach(function (x) {
      var paso = PASOS_PAGO[pasoPago(x.estado)][1].toLowerCase();
      var t = tarjetaAnt(x, 'Contrato anterior',
        'Tu última cuenta' + (x.informe ? ' (la ' + K.esc(x.informe) + ')' : '') + ' va en <b>' + K.esc(paso) + '</b>. Cuando quede pagada, ese contrato se cierra solo.');
      var b = K.nodo('<button type="button" class="kit-btn kit-btn--plano">' + K.icono('reloj', 16) + ' Ver su estado de cuenta</button>');
      b.addEventListener('click', function () { cambiarContrato(x.idContrato, 'seguimiento', b); });
      t.querySelector('.ant-pie').appendChild(b);
      caja.appendChild(t);
    });
    return caja;
  }

  /* La sesión en el contrato ANTERIOR: su pago, su certificación y volver al nuevo */
  function inicioAnterior(caja) {
    var x = anteriorEnPago();
    var paso = PASOS_PAGO[pasoPago(x.estado)][1].toLowerCase();
    var t = tarjetaAnt(x, 'Estás viendo tu contrato anterior',
      'Su última cuenta' + (x.informe ? ' (la ' + K.esc(x.informe) + ')' : '') + ' va en <b>' + K.esc(paso) + '</b>. Aquí solo ves su estado de cuenta y su certificación; ' +
      'cuando quede pagada, este contrato se cierra solo. Para trabajar, vuelve a tu contrato ' + K.esc(x.contratoNuevo || '') + '.');
    var b = K.nodo('<button type="button" class="kit-btn kit-btn--marca">' + K.icono('atras', 16) + ' Volver a mi contrato ' + K.esc(x.contratoNuevo || '') + '</button>');
    b.addEventListener('click', function () { cambiarContrato(x.idNuevo, 'inicio', b); });
    t.querySelector('.ant-pie').appendChild(b);
    caja.appendChild(t);
    caja.appendChild(lista('De este contrato', [
      fila('Estado de cuenta', 'En qué va el pago de tu última cuenta', 'reloj', function () { irA('seguimiento'); }),
      fila('Certificación del contrato', 'Genera el certificado de este contrato en PDF', 'documento', function () { irA('seguimiento/certificacion'); }),
      fila('Mis notificaciones', 'Todo lo que te hemos avisado', 'campana', function () { irA('avisos'); })
    ]));
    app.appendChild(caja);
    K.piezas.creditos.montar(caja);
  }

  /* Cambiar de contrato sin salir: el mismo 'elegirContrato' del login (lectura, sin rid).
     La app recarga con el token nuevo; lo recordado era del otro contrato y se olvida. */
  function cambiarContrato(id, destino, boton) {
    if (!id || (boton && boton.disabled)) return;
    if (boton) { boton.disabled = true; boton.classList.add('kit-ocupado'); }
    K.pedir('elegirContrato', { token: K.token(), idContrato: id }, { sinToken: true, app: 'CORE' })
      .then(function (d) {
        if (!d || !d.token) throw new Error('El servidor no devolvió la sesión del contrato.');
        try { if (K.recuerdo) K.recuerdo.borrar(); if (K.recordado) K.recordado.olvidarTodo(); } catch (e) {}
        K.ponerToken(d.token);
        location.hash = '#/' + (destino || 'inicio');
        location.reload();
      })
      ['catch'](function (e) {
        if (boton) { boton.disabled = false; boton.classList.remove('kit-ocupado'); }
        K.aviso((e && e.message) || 'No se pudo abrir ese contrato. Inténtalo de nuevo.', 'malo', 5000);
      });
  }

  /* 10.3 · el inicio del contrato NOTIFICADO (la notificación final de ADMIN) */
  function inicioNotificado(caja) {
    var hasta = (CONTRATO && CONTRATO.accesoHasta) || '';
    var aviso = K.nodo(
      '<section class="kit-tarjeta notif-fin" role="status">' +
      '  <span class="notif-fin__ico" aria-hidden="true">' + K.icono('documento', 26) + '</span>' +
      '  <div><h3 class="notif-fin__t">Tu contrato terminó</h3>' +
      '  <p class="notif-fin__p"></p></div>' +
      '</section>');
    aviso.querySelector('.notif-fin__p').innerHTML = 'Tu última cuenta ya fue pagada. Descarga la <b>certificación de tu contrato ' + K.esc((CONTRATO && CONTRATO.contrato) || '') +
      '</b> para actualizar tu hoja de vida del SIGEP' + (hasta ? '. Tienes hasta el <b>' + K.esc(hasta) + '</b>; después se cierra tu acceso a la app.' : ' antes de que se cierre tu acceso a la app.');
    caja.appendChild(aviso);
    /* 18/11 · ¿ya aceptó un nuevo contrato en el SECOP II? (solicitud a Contratación) */
    var tNuevo = tarjetaNuevoContrato();
    if (tNuevo) caja.appendChild(tNuevo);
    var s = K.nodo('<section class="bloque" aria-label="Tu certificación"><h3 class="bloque__t">TU CERTIFICACIÓN</h3></section>');
    var r = K.nodo('<div class="kit-rejilla kit-rejilla--auto accesos"></div>');
    r.appendChild(acceso('CERTIFICACIÓN CONTRATO', 'Genera el certificado de tu contrato en PDF', 'img/datos_de_procesos.webp', function () { irA('seguimiento/certificacion'); }));
    r.appendChild(acceso('MIS NOTIFICACIONES', 'Todo lo que te hemos avisado', 'img/notificacion.webp', function () { irA('avisos'); }));
    /* 26/09 · lo que pidió a Contratación y sus respuestas (ya no puede pedir nada nuevo) */
    r.appendChild(acceso('SOLICITUD CONTRATACIÓN', 'Tus solicitudes a Contratación y sus respuestas', 'img/tramites_y_solicitudes.webp', function () { irA('contratacion'); }));
    s.appendChild(r);
    caja.appendChild(s);
    /* 25/11 · los TUTORIALES también con el contrato terminado */
    if (tutorialesActivos()) {
      caja.appendChild(lista('Aprende a usar la app', [
        fila('Tutoriales de uso', 'Videos cortos: cómo conseguir tu clausulado, entrar y cada paso de la app', 'play', function () { irA('tutoriales'); })
      ]));
    }
    app.appendChild(caja);
    K.piezas.creditos.montar(caja);
  }

  function cargarInicio() {
    if (CONTRATO) return Promise.resolve(CONTRATO);
    /* Normalmente ya viene del arranque y esto no llega a viajar. Se queda
       por si la sesión se recuperó por otro camino (un enlace directo a
       una vista concreta, por ejemplo). */
    return arranque().then(function () { return CONTRATO; });
  }


  /* 28/09 · CUENTA DEVUELTA O INCOMPLETA (Oss). El arranque dice si hay una
     cuenta por corregir; entonces la tarjeta INGRESAR CUENTA pasa a ser
     CORREGIR CUENTA, destacada, y lleva a la cuenta devuelta. Al guardar la
     corrección, cuenta.js avisa con 'kit:cuentaGuardada' y vuelve a ser
     INGRESAR CUENTA sin otro viaje al servidor. */
  function porCorregir() {
    return (ARRANQUE && ARRANQUE.porCorregir && ARRANQUE.porCorregir.informe) ? ARRANQUE.porCorregir : null;
  }
  K.cuando('kit:cuentaGuardada', function () {
    if (ARRANQUE && (ARRANQUE.porCorregir || ARRANQUE.primeraCuenta)) {
      ARRANQUE.porCorregir = null;
      ARRANQUE.primeraCuenta = false;   /* 01/10 · ya hay cuenta: el candado no vuelve */
      if (K.recuerdo) K.recuerdo.guardar(ligero(ARRANQUE));
      if (INI_RAPIDOS && document.body.contains(INI_RAPIDOS)) pintarRapidos(INI_RAPIDOS);   /* 19/11 */
    }
  });

  /*
   * 01/10 · CANDADO DE LA PRIMERA CUENTA (Oss).
   * La primera cuenta de cada contrato (también la de un contrato NUEVO del
   * mismo contratista) no se ingresa sin los datos del contrato, que van
   * impresos en los formatos. Lo que hace falta para saberlo ya viene en el
   * arranque (contrato.faltanContrato y primeraCuenta): cero viajes nuevos.
   * Solo se usa con un arranque FRESCO; con el recordado se le pregunta al
   * CORE, que tiene el mismo candado. Con un CORE viejo no llegan esos dos
   * datos y cuenta.js lo deduce de cuentaEstado y de yaDiligenciado.
   */
  /* 30/10 · CANDADO DE DATOS (Oss): el mismo candado, ampliado a TODAS las
     cuentas y a REPORTAR, y con los DATOS PERSONALES. Sale del arranque
     (contrato.faltanContrato y contrato.faltanPersonales): cero viajes.
     Con un CORE que aún no manda faltanPersonales, se queda en la regla del
     01/10 (solo contrato y solo la primera cuenta), que es la que ese CORE cumple. */
  function candadoContrato() {
    var c = CONTRATO;
    if (!c || !FRESCO || !ARRANQUE) return null;
    var nuevo = Array.isArray(c.faltanPersonales);
    if (!nuevo && ARRANQUE.primeraCuenta !== true) return null;
    var fc = c.faltanContrato || [], fp = nuevo ? c.faltanPersonales : [];
    if (!fc.length && !fp.length) return null;
    return { faltan: fc, personales: fp, deContratacion: fc.length ? !!c.faltanDeContratacion : false };
  }
  /* 24/10 · lo que el asistente (js/asistente-app.js) lee de la app, sin viajar */
  window.CONTRATISTA_APP = {
    arranque: function () { return ARRANQUE; },
    /* 19/11 · el inicio en vivo: medidas y banco de pruebas */
    vivo: { medidas: function () { return VIVO.medidas.slice(); }, abierto: function () { return !!VIVO.es && VIVO.es.readyState; },
            _aplicar: function (l) { return aplicarCuentas(l, 'prueba'); } },
    yo: function () { return YO; },
    abrirFoto: abrirFoto,
    irA: irA
  };
  window.CONTRATISTA_CANDADO = {
    estado: candadoContrato,
    contrato: function () { return CONTRATO; },
    /* 15/10 · todos sus contratos (ya vienen con el inicio): certificación de los anteriores */
    contratos: function () { return (ARRANQUE && ARRANQUE.contratos) || []; },
    /* 19/10 · la configuración pública que llegó con el arranque (porcentajes de los aportes) */
    config: function () { return (ARRANQUE && ARRANQUE.config) || {}; }
  };


  function acceso(titulo, texto, medio, al) {
    var b = K.nodo(
      '<button type="button" class="kit-tarjeta acceso">' +
      '  <img class="acceso__img" src="' + K.esc(K.medio(medio)) + '" alt="" loading="lazy">' +
      '  <span class="acceso__txt">' +
      '    <span class="acceso__t">' + K.esc(titulo) + '</span>' +
      '    <span class="acceso__p">' + K.esc(texto) + '</span>' +
      '  </span>' +
      '</button>'
    );
    b.addEventListener('click', function () { K.vibrar(8); al(); });
    return b;
  }

  /* ---------- borrador actividades ---------- */

  function vistaBorrador(sub) {
    window.BORRADOR.abrir(sub);
  }

  /* ---------- ingresar y corregir cuenta ---------- */

  function vistaCuenta(sub) {
    window.CUENTA.abrir(sub);
  }

  /* ---------- estado de cuenta (4.7) ---------- */

  function vistaSeguimiento(sub) {
    window.SEGUIMIENTO.abrir(sub);
  }

  /* ---------- mis avisos ---------- */

  function vistaAvisos() {
    var caja = K.nodo('<div class="kit-ancho vista"></div>');
    app.appendChild(caja);

    var zona = K.nodo('<section id="buzon"></section>');
    caja.appendChild(zona);

    var b = K.piezas.buzon.montar(zona, {
      pedir: function () { return K.pedir('misAvisos'); },
      marcar: function (ids) { return K.pedir('avisoLeido', { ids: ids }); },
      alContar: function (n) { K.piezas.buzon.recordar(n); },
      /* Un aviso de cuenta lleva al informe: leerlo y no poder hacer nada
         desde ahí obliga a volver al inicio y buscar. */
      alTocar: function (aviso) {
        if (/CUENTA|INFORME|DEVUEL/i.test(aviso.tipo || '')) irA('borrador');
      }
    });

    K.piezas.esqueletos.mientras(zona, b.cargar(), { forma: 'tarjetas', cuantos: 3 })
      ['catch'](function (e) { caja.appendChild(errorCaja(e)); });

    K.piezas.creditos.montar(caja);
  }

  /* El número rojo de avisos sin leer. Se pide aparte y en segundo plano:
     si tarda o falla, el inicio ya está pintado y nadie se queda mirando
     una pantalla en blanco por una burbuja. */
  var quitarOidoBuzon = null;

  function pintarBurbuja(tarjeta) {
    /* 4.5: el número ya viene en el arranque, así que esto no pide nada.
       Era la quinta llamada de las cinco que costaba abrir la app.

       4.7 · Y SE VA CUANDO LEES. Antes se pintaba SIEMPRE con el número
       del arranque, que no cambia nunca: leías el comunicado, volvías y
       la burbuja seguía ahí. Ahora manda lo que sabe el buzón (el
       arranque se lo entrega al empezar) y la burbuja escucha el aviso
       'kit:buzon', así que baja a cero en cuanto el buzón marca leído,
       aunque ya estés de vuelta en el inicio. Sin un viaje más. */
    var ya = K.piezas.buzon ? K.piezas.buzon.noLeidos()
      : ((ARRANQUE && ARRANQUE.avisos) ? (ARRANQUE.avisos.noLeidos || 0) : 0);
    poner(ya || 0);

    if (quitarOidoBuzon) quitarOidoBuzon();
    quitarOidoBuzon = K.cuando('kit:buzon', function (d) {
      if (ARRANQUE && ARRANQUE.avisos) ARRANQUE.avisos.noLeidos = d.noLeidos || 0;
      if (document.body.contains(tarjeta)) poner(d.noLeidos || 0);
    });

    function poner(n) {
      var vieja = tarjeta.querySelector('.acceso__burbuja');
      if (vieja) vieja.remove();
      if (!n) return;
      tarjeta.appendChild(K.nodo(
        '<span class="acceso__burbuja">' + (n > 9 ? '9+' : n) + '</span>'
      ));
    }
  }

  /* 4.8 · la burbuja de los comunicados sin leer. Lo leído se guarda en
     este teléfono (institucional.js); al leer, esa pieza avisa con
     'kit:comunicados' y la burbuja baja sin volver al servidor. */
  var quitarOidoCom = null;
  function pintarBurbujaComunicados(tarjeta) {
    var I = window.INSTITUCIONAL;
    poner(I ? I.noLeidos() : 0);
    if (quitarOidoCom) quitarOidoCom();
    quitarOidoCom = K.cuando('kit:comunicados', function (d) {
      if (document.body.contains(tarjeta)) poner(d.noLeidos || 0);
    });
    function poner(n) {
      var vieja = tarjeta.querySelector('.acceso__burbuja');
      if (vieja) vieja.remove();
      if (!n) return;
      tarjeta.appendChild(K.nodo('<span class="acceso__burbuja">' + (n > 9 ? '9+' : n) + '</span>'));
    }
  }

  function textoAvisos() {
    if (!K.piezas.avisos) return 'Avisos de tus cuentas';
    var e = K.piezas.avisos.estado();
    if (e === 'listo') return 'Este teléfono ya recibe avisos';
    if (e === 'bloqueado') return 'Están bloqueados: toca para ver cómo se desbloquean';
    if (e === 'ios-sin-instalar') return 'Instala la app para recibirlos';
    if (e === 'no-soportado') return 'Este navegador no los permite';
    return 'Toca para activarlos en este teléfono';
  }



  /* ---------- datos del contrato ---------- */
  /*
   * 4.4: esta vista era solo lectura y le faltaban nueve campos que sí
   * enseña la app vieja. Ahora enseña el contrato completo y, debajo, deja
   * DILIGENCIARLO, que es lo que el contratista tiene que hacer al empezar:
   * el N° de proceso, las fechas del acta de inicio, el RP y las tres
   * preguntas del RUT (régimen simple, factura electrónica y costos).
   *
   * Lo que se puede editar NO lo decide esta vista: lo decide el CORE con
   * la columna CONTRACTUAL y lo manda en `modoEdicion`. En un contrato
   * cedido o adicionado, lo único que se toca es el RP que corresponde.
   */

  /* 01/10 · #/proceso/completar llega desde el candado de la primera cuenta:
     el formulario se abre solo y, al guardar completo, vuelve a la cuenta. */
  var DESDE_CANDADO = false;

  function vistaProceso(sub) {
    DESDE_CANDADO = sub === 'completar';
    var caja = K.nodo('<div class="kit-ancho vista"></div>');
    app.appendChild(caja);

    /* Las listas hacen falta para las tres preguntas de si/no del
       formulario: se piden de una vez con el contrato. */
    var todo = Promise.all([cargarInicio(), listas()]);
    K.piezas.esqueletos.mientras(caja, todo, { forma: 'texto', cuantos: 6 })
      .then(function () { pintarContrato(caja); })
      ['catch'](function (e) { caja.appendChild(errorCaja(e)); });
  }

  function pintarContrato(caja) {
    caja.innerHTML = '';
    var c = CONTRATO || {};

    /* 4.9 · quien te supervisa, con su cara */
    if (c.supervisor && K.piezas.personas) {
      var sup = K.nodo('<section class="kit-tarjeta grupo grupo--persona"><h3 class="grupo__t">Te supervisa</h3></section>');
      sup.appendChild(K.piezas.personas.chip(c.supervisor, c.secretaria ? K.piezas.personas.nombrePropio(c.secretaria) : 'Supervisor(a)', { tam: 44 }));
      caja.appendChild(sup);
    }

    caja.appendChild(grupo('El contrato', [
      dato('Número', c.contrato),
      dato('N° de proceso SECOP II', c.numProceso),
      dato('Tipo', c.tipo),
      dato('Objeto', c.objeto, true),
      dato('Secretaría', c.secretaria),
      dato('Supervisor', c.supervisor),
      dato('Fecha del contrato', c.fechaContrato),
      dato('Tramo', c.tramo),
      dato('Régimen simple', c.regimen),
      dato('Factura electrónica', c.factura),
      dato('Costos o deducciones', c.costos)
    ]));

    /* 01/12 · terminación anticipada registrada por Contratación (Terminacion1201.gs) */
    var tA = c.terminacion;
    caja.appendChild(grupo('El plazo', [
      dato('Fecha de inicio', c.fechaInicio),
      dato('Fecha de terminación', c.fechaTermino),
      dato('Tiempo de ejecución', c.ejecucion),
      tA ? dato('Terminación anticipada', 'Prestas servicios hasta el ' + tA.fecha + (tA.acta ? ' (acta del ' + tA.acta + ')' : '') +
        ' · ' + tA.informes + ' informes · valor ejecutado ' + plata(tA.ejecutado), true) : null
    ]));

    caja.appendChild(grupo('La plata', [
      dato('Valor inicial', plata(c.valorInicial)),
      dato('1ª adición', plata(c.adicion1)),
      dato('2ª adición', plata(c.adicion2)),
      dato('Valor final', plata(c.valorFinal))
    ].concat(informesPorTramo(c))));

    caja.appendChild(grupo('Respaldos presupuestales', [
      dato('CDP', c.cdp),
      dato('RP', c.rp),
      dato('CDP adición', c.cdpAdicion),
      dato('RP adición', c.rpAdicion),
      dato('CDP 2ª adición', c.cdpAdicion2),
      dato('RP 2ª adición', c.rpAdicion2)
    ]));

    if (K.norm(c.cesion) === 'SI' || c.nombreCedente) {
      caja.appendChild(grupo('Cesión', [
        dato('Fecha', c.fechaCesion),
        dato('Cedente', c.nombreCedente),
        dato('Documento del cedente', c.documentoCedente),
        dato('Inicio del cesionario', c.inicioCesionario)
      ]));
    }

    /* Las obligaciones son el contrato de verdad: es lo que el supervisor
       revisa una por una y lo que hay que responder en el informe. */
    if ((c.obligaciones || []).length) {
      var g = K.nodo('<section class="kit-tarjeta grupo"><h3 class="grupo__t">Tus obligaciones (' +
        c.obligaciones.length + ')</h3></section>');
      c.obligaciones.forEach(function (o) {
        g.appendChild(K.nodo(
          '<div class="obl-lista__i">' +
          '  <span class="obl-lista__n">' + o.n + '</span>' +
          '  <span class="obl-lista__t">' + K.esc(o.texto) + '</span>' +
          '</div>'
        ));
      });
      caja.appendChild(g);
    }

    caja.appendChild(zonaEditarContrato(caja, c));
    K.piezas.creditos.montar(caja);
  }

  /**
   * 5.2 · LOS INFORMES POR TRAMO (la misma cuenta que ve Contratación).
   * La hoja guarda en TOTAL INFORMES 1RA ADICION el ACUMULADO (8 del
   * primario + 3 de la adición = 11): decir "informes de la 1ª adición: 11"
   * era falso. El CORE manda cada tramo y el total; lo que sale del valor
   * y no de la hoja se dice.
   */
  function informesPorTramo(c) {
    var inf = c.informes;
    if (!inf) return [dato('Informes del primario', c.totalInformesPrimario)];
    var calc = function (k) { return (inf.calculado || []).indexOf(k) >= 0 ? ' (según el valor)' : ''; };
    var r = [dato('Informes del primario', inf.primario || '')];
    if (inf.adicion1) r.push(dato('Informes de la 1ª adición', inf.adicion1 + calc('adicion1')));
    if (inf.adicion2) r.push(dato('Informes de la 2ª adición', inf.adicion2 + calc('adicion2')));
    if (inf.adicion1 || inf.adicion2) r.push(dato('Total de informes', inf.total));
    return r;
  }

  /* Lo que se puede tocar, dicho en el idioma de cada caso. */
  var ROTULO_MODO = {
    primario: 'Actualizar los datos de mi contrato',
    adicion1: 'Actualizar el RP de la 1ª adición',
    adicion2: 'Actualizar el RP de la 2ª adición',
    cedido: 'Completar mis datos del contrato cedido'
  };

  function zonaEditarContrato(caja, c) {
    var s = K.nodo('<section class="kit-tarjeta grupo"></section>');

    if (!c.yaDiligenciado) {
      var faltan = c.faltanContrato || [];
      s.appendChild(K.nodo(
        '<p class="formulario__nota formulario__nota--fuerte">Todavía te faltan datos ' +
        'obligatorios del contrato. Sin ellos no puedes radicar ni reportar tus cuentas' +
        (faltan.length ? ': <b>' + faltan.map(K.esc).join(', ') + '</b>.' : '.') + '</p>'
      ));
      /* 21/11 · el N° de proceso lo registra Contratación: aquí no se puede llenar */
      if (faltan.some(function (x) { return /proceso/i.test(x); })) {
        var pide = K.nodo('<p class="formulario__nota">El <b>N° de proceso SECOP II</b> lo registra Contratación. ' +
          'Pídeselo en <a href="#/contratacion">SOLICITUD CONTRATACIÓN</a>.</p>');
        s.appendChild(pide);
      }
    }

    var b = K.nodo('<button type="button" class="kit-btn kit-btn--marca">' +
      K.icono('llave', 17) + ' ' + K.esc(ROTULO_MODO[c.modoEdicion] || ROTULO_MODO.primario) +
      '</button>');
    b.addEventListener('click', function () {
      b.disabled = true;
      s.appendChild(formularioContrato(caja, c, function () { b.disabled = false; }));
      s.querySelector('.formulario').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    s.appendChild(b);
    /* desde el candado: el formulario ya abierto, sin otro toque */
    if (DESDE_CANDADO && !c.yaDiligenciado) {
      setTimeout(function () { if (!b.disabled && b.isConnected) b.click(); }, 0);
    }
    return s;
  }

  function formularioContrato(caja, c, alCerrar) {
    var f = K.nodo('<form class="formulario" novalidate></form>');
    var D = {};

    if (c.modoEdicion === 'primario') {
      f.appendChild(K.nodo('<h3 class="grupo__t">Datos de tu contrato</h3>'));
      f.appendChild(K.nodo(
        '<p class="formulario__nota">Estos datos salen de tu <b>clausulado</b> y de tu ' +
        '<b>acta de inicio</b>. Ténlos a la mano: van impresos en todos los formatos de tus cuentas.</p>'
      ));

      /* 21/11 · (Oss) el N° de proceso SECOP II ya no se escribe aquí: lo registra
         Contratación (o ADMIN) al crear el contrato. Se enseña arriba, en El contrato. */

      var fIni = campoFecha(f, D, 'fechaInicio', 'Fecha de inicio',
        'La que dice tu ACTA DE INICIO.', c.fechaInicio);
      var fFin = campoFecha(f, D, 'fechaTermino', 'Fecha de terminación',
        c.terminacion ? 'Tu contrato tuvo terminación anticipada: esta fecha la registró Contratación con el acta.' : 'Corrobórala en el acta de inicio.', c.terminacion ? c.terminacion.fecha : c.fechaTermino);
      /* 01/12 · con terminación anticipada la fecha no se cambia (el CORE tampoco la toma) */
      if (c.terminacion) { fFin.removeAttribute('data-kit-fecha'); fFin.disabled = true; fFin.classList.add('campo--quieto'); }

      /* 26/11 · la adición no se configura alargando la fecha (caso YOHAINA):
         aviso fijo junto a la fecha y, si el plazo crece, la casilla del acta */
      f.appendChild(avisoAdicionFijo());
      var acta = casillaActa(c, D);
      f.appendChild(acta.nodo);

      /* El plazo lo calcula el CORE con las dos fechas. Aquí solo se
         enseña, y se deja editar para el caso de siempre: que el acta diga
         otra cosa. */
      var plazo = K.nodo(
        '<div class="campo"><span>Tiempo de ejecución</span>' +
        '  <input type="text" class="campo--quieto" readonly value="' + K.esc(c.ejecucion || '') + '">' +
        '  <p class="campo__ayuda">Se calcula con las dos fechas. Edita los meses o los días ' +
        '     <b>solo si no coincide</b> con tu acta de inicio.</p>' +
        '</div>'
      );
      f.appendChild(plazo);

      var fila = K.nodo('<div class="campo-fila"></div>');
      var inMeses = campoTexto(fila, D, 'meses', 'Meses', '', { valor: c.meses || '', numerico: 3, marcador: 'Automático' });
      var inDias = campoTexto(fila, D, 'dias', 'Días', '', { valor: c.dias || '', numerico: 3, marcador: 'Automático' });
      f.appendChild(fila);
      enlazarPlazo(c, D, fIni, fFin, inMeses, inDias, plazo.querySelector('input'), plazo);
      /* si deja de alargar el plazo, la casilla se va sola (y se desmarca) */
      [fIni, fFin].forEach(function (x) { x.addEventListener('change', acta.revisar); });
      [inMeses, inDias].forEach(function (x) { x.addEventListener('input', acta.revisar); });

      campoRP(f, D, 'rp', 'Registro Presupuestal (RP)',
        'Escribe <b>solo los últimos dígitos</b>, los que trae tu RP después de los ceros. ' +
        'El año y los ceros los pone el sistema.',
        { final: c.rpFinal || '', anio: c.rpAnio });

      campoSiNo(f, D, 'regimen', '¿Perteneces al Régimen Simple de Tributación?',
        'Revisa tu RUT. Si aparece que perteneces al “Régimen Simple de Tributación”, marca SÍ.',
        c.regimen);
      campoSiNo(f, D, 'factura', '¿Estás obligado a facturar electrónicamente?',
        'Revisa tu RUT. Si dice que estás obligado, o ya facturas electrónicamente ante la DIAN, marca SÍ.',
        c.factura);
      campoSiNo(f, D, 'costos', '¿Tomarás costos y deducciones en tu declaración de renta?',
        'Es si vas a descontar gastos de este contrato: arriendo de oficina, internet, equipos, ' +
        'transporte, software o personal de apoyo.',
        c.costos);

    } else if (c.modoEdicion === 'cedido') {
      /* 5.2 · CONTRATO RECIBIDO POR CESIÓN. Antes este modo estaba muerto y,
         cuando funcionaba, el cesionario escribía el RP de la cesión ENCIMA
         del RP original del contrato. Ahora: las tres preguntas del RUT
         (son suyas, no del cedente) y, si el contrato va en una adición, su
         RP. El RP de la cesión se pide en cada cuenta, no aquí. */
      f.appendChild(K.nodo('<h3 class="grupo__t">Tu contrato cedido</h3>'));
      f.appendChild(K.nodo('<p class="formulario__nota">Recibiste este contrato por <b>cesión</b>' +
        (c.nombreCedente ? ' de ' + K.esc(c.nombreCedente) : '') + '. Las fechas, el valor y el RP del contrato no cambian. ' +
        'Responde las preguntas de <b>tu</b> RUT. El <b>RP de la cesión</b> te lo pedimos al ingresar tu cuenta.</p>'));
      campoSiNo(f, D, 'regimen', '¿Perteneces al Régimen Simple de Tributación?',
        'Revisa tu RUT. Si aparece que perteneces al “Régimen Simple de Tributación”, marca SÍ.', c.regimen);
      campoSiNo(f, D, 'factura', '¿Estás obligado a facturar electrónicamente?',
        'Revisa tu RUT. Si dice que estás obligado, o ya facturas electrónicamente ante la DIAN, marca SÍ.', c.factura);
      campoSiNo(f, D, 'costos', '¿Tomarás costos y deducciones en tu declaración de renta?',
        'Es si vas a descontar gastos de este contrato: arriendo de oficina, internet, equipos, transporte, software o personal de apoyo.', c.costos);
      var tramo = K.norm(c.tramo || '');
      if (/ADICION/.test(tramo)) {
        var dos = /2DA/.test(tramo);
        campoRP(f, D, 'rpAdicion', 'RP de la ' + (dos ? '2ª' : '1ª') + ' adición',
          'Solo si ya lo tienes. Escribe <b>solo los últimos dígitos</b>.',
          { final: (dos ? c.rpAdicion2Final : c.rpAdicionFinal) || '', anio: c.rpAnio });
      }
    } else {
      var rotulo = c.modoEdicion === 'adicion1' ? 'RP de la 1ª adición'
                 : c.modoEdicion === 'adicion2' ? 'RP de la 2ª adición'
                 : 'Registro Presupuestal (RP)';
      var explica = c.modoEdicion === 'cedido'
        ? 'Tu contrato es <b>cedido</b>: lo único que tienes que actualizar es el RP.'
        : 'Tu contrato tiene <b>adición</b>: lo único que tienes que actualizar es el RP de la adición.';
      f.appendChild(K.nodo('<h3 class="grupo__t">' + K.esc(rotulo) + '</h3>'));
      f.appendChild(K.nodo('<p class="formulario__nota">' + explica + '</p>'));
      campoRP(f, D, 'rp', rotulo,
        'Escribe <b>solo los últimos dígitos</b>. El año y los ceros los pone el sistema.', {
        final: (c.modoEdicion === 'adicion1' ? c.rpAdicionFinal
              : c.modoEdicion === 'adicion2' ? c.rpAdicion2Final
              : c.rpFinal) || '',
        anio: c.rpAnio
      });
    }

    var botones = K.nodo('<div class="campo-fila campo-fila--botones"></div>');
    var cancelar = K.nodo('<button type="button" class="kit-btn kit-btn--plano">Cancelar</button>');
    var guardar = K.nodo('<button type="submit" class="kit-btn kit-btn--marca">Guardar cambios</button>');
    botones.appendChild(cancelar);
    botones.appendChild(guardar);
    f.appendChild(botones);

    cancelar.addEventListener('click', function () {
      f.remove();
      if (alCerrar) alCerrar();
    });

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      mandarContrato(caja, c, D, acta || null);
    });

    /* La rueda de fechas se engancha una vez, con el formulario ya montado. */
    if (K.piezas.fechas) K.piezas.fechas.montar(f);
    return f;
  }

  /*
   * 01/10 · EL PLAZO AUTOMÁTICO, COMO EN LA APP VIEJA (Oss).
   * Al poner o cambiar las fechas se llenan solos los meses y los días, y el
   * TIEMPO DE EJECUCIÓN se escribe solo. Meses y días se pueden corregir a
   * mano (cuando el acta dice otra cosa) y el texto sigue a lo escrito.
   * La cuenta es la misma del CORE (FC_plazoContrato_), recuperada de la
   * hoja CONTRATISTAS: meses de calendario contados desde el día de inicio,
   * con el día final incluido; lo que sobra son días.
   */
  function fechaDe(v) {
    var t = String(v || '').trim();
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    var i = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    return i ? new Date(+i[1], +i[2] - 1, +i[3]) : null;
  }
  function mesDesde(a, k) {
    var d = new Date(a.getFullYear(), a.getMonth() + k, a.getDate());
    if (d.getDate() !== a.getDate()) d = new Date(a.getFullYear(), a.getMonth() + k + 1, 1);
    return d;
  }
  function plazoContrato(ini, fin) {
    var a = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate());
    var tope = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() + 1);
    if (tope.getTime() <= a.getTime()) return null;
    var meses = 0;
    while (mesDesde(a, meses + 1).getTime() <= tope.getTime()) meses++;
    return { meses: meses, dias: Math.round((tope.getTime() - mesDesde(a, meses).getTime()) / 86400000) };
  }
  function enLetras(n) {
    var u = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];   /* 'UN': VEINTIUN en todo */
    var esp = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
    var d = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    var c = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
    function dec(x) {
      if (x < 10) return u[x];
      if (x < 20) return esp[x - 10];
      if (x === 20) return 'VEINTE';
      if (x < 30) return 'VEINTI' + u[x % 10];
      return d[Math.floor(x / 10)] + (x % 10 ? ' Y ' + u[x % 10] : '');
    }
    if (n === 100) return 'CIEN';
    if (n > 100) return (c[Math.floor(n / 100)] + ' ' + dec(n % 100)).trim();
    return dec(n) || 'CERO';
  }
  /* 'SEIS (6) MESES Y QUINCE (15) DIAS', igual que FC_tiempoEjecucion_ del CORE */
  function tiempoEjecucion(meses, dias) {
    meses = parseInt(meses, 10) || 0; dias = parseInt(dias, 10) || 0;
    var t = '';
    /* delante de MESES/DIAS: 'VEINTIUN', 'TREINTA Y UN' (FC_letrasAntesDe_ del CORE) */
    var antes = function (n) { return enLetras(n).replace(/UNO$/, 'UN'); };
    if (meses > 0) t += (meses === 1 ? 'UN' : antes(meses)) + ' (' + meses + ') ' + (meses === 1 ? 'MES' : 'MESES');
    if (dias > 0) { if (t) t += ' Y '; t += (dias === 1 ? 'UN' : antes(dias)) + ' (' + dias + ') ' + (dias === 1 ? 'DIA' : 'DIAS'); }
    return t;
  }
  function enlazarPlazo(c, D, fIni, fFin, inMeses, inDias, inTiempo, caja) {
    var aviso = K.nodo('<p class="campo__error" hidden>La fecha de terminación es anterior a la de inicio.</p>');
    caja.appendChild(aviso);
    function texto() { inTiempo.value = tiempoEjecucion(inMeses.value, inDias.value); }
    function desdeFechas(escribir) {
      var a = fechaDe(D.fechaInicio || fIni.value), b = fechaDe(D.fechaTermino || fFin.value);
      if (!a || !b) { texto(); return; }
      var p = plazoContrato(a, b);
      aviso.hidden = !!p;
      if (!p) return;
      inMeses.value = String(p.meses);
      inDias.value = String(p.dias);
      if (escribir) { D.meses = inMeses.value; D.dias = inDias.value; }
      texto();
    }
    fIni.addEventListener('change', function () { desdeFechas(true); });
    fFin.addEventListener('change', function () { desdeFechas(true); });
    inMeses.addEventListener('input', texto);
    inDias.addEventListener('input', texto);
    /* al abrir: lo guardado manda; si hay fechas pero faltan los meses, se calculan */
    if (!String(c.meses || '').trim() && !String(c.dias || '').trim()) desdeFechas(true);
    else inTiempo.value = c.ejecucion || tiempoEjecucion(c.meses, c.dias);
  }

  /*
   * 26/11 · DATOS DEL CONTRATO: EL PLAZO NO CRECE SIN PREGUNTAR (Oss).
   * Caso YOHAINA: con la adición hecha pero sin configurar, alargó más de un
   * mes la fecha de terminación creyendo que así la configuraba. No se
   * bloquea ni se avisa a Contratación: se persuade al contratista.
   *   · Plazo igual o más corto (corrección del acta de inicio): guarda como hoy.
   *   · Plazo que CRECE: tiene forma de adición -> «¿Tu contrato tiene 1ª
   *     adición?». SÍ lleva a la solicitud; NO enseña la casilla «Mi acta de
   *     inicio dice esta fecha de terminación», que es la única forma de
   *     guardarlo (actaConfirma). El CORE hace la misma cuenta (Plazo1126.gs)
   *     y frena con PLAZO_CRECE a una app vieja.
   * El plazo de antes sale de las fechas guardadas, no de MESES_CONTRATO
   * (va sin la suspensión); si los meses guardados son mayores, manda el mayor.
   */
  function cmpPlazo(a, b) { return ((a.meses || 0) - (b.meses || 0)) || ((a.dias || 0) - (b.dias || 0)); }
  function plazoTexto(p) {
    var t = [];
    if (p.meses) t.push(p.meses + (p.meses === 1 ? ' mes' : ' meses'));
    if (p.dias) t.push(p.dias + (p.dias === 1 ? ' día' : ' días'));
    return t.join(' y ') || '0 días';
  }
  /** {antes, nuevo} si lo que se va a guardar alarga el plazo; si no, null. */
  function plazoQueCrece(c, D) {
    var vacio = function (x) { return x === undefined || x === null || String(x).trim() === ''; };
    var hayIni = !vacio(D.fechaInicio), hayFin = !vacio(D.fechaTermino);
    var conM = !vacio(D.meses), conD = !vacio(D.dias);
    if (!(hayIni || hayFin || conM || conD)) return null;
    var a0 = fechaDe(c.fechaInicio), b0 = fechaDe(c.fechaTermino);
    if (!a0 || !b0) return null;   /* primera vez: no hay con qué comparar */
    var p0 = plazoContrato(a0, b0) || { meses: 0, dias: 0 };
    var g = { meses: parseInt(c.meses, 10) || 0, dias: parseInt(c.dias, 10) || 0 };
    var antes = cmpPlazo(g, p0) > 0 ? g : p0;
    var a = fechaDe(hayIni ? D.fechaInicio : c.fechaInicio), b = fechaDe(hayFin ? D.fechaTermino : c.fechaTermino);
    var p = (a && b) ? plazoContrato(a, b) : null;
    var nuevo = {
      meses: conM ? (parseInt(D.meses, 10) || 0) : ((hayIni || hayFin) && p) ? p.meses : g.meses,
      dias: conD ? (parseInt(D.dias, 10) || 0) : ((hayIni || hayFin) && p) ? p.dias : g.dias
    };
    return cmpPlazo(nuevo, antes) > 0 ? { antes: antes, nuevo: nuevo } : null;
  }

  function avisoAdicionFijo() {
    return K.nodo(
      '<div class="dc-adi" role="note">' +
      '  <p class="dc-adi__p"><b>¿Te hicieron una adición?</b> No cambies aquí las fechas: la adición se pide a Contratación.</p>' +
      '  <a class="kit-btn dc-adi__btn" href="#/contratacion/adicion">' + K.icono('enviar', 17) + ' Pedir la adición</a>' +
      '</div>');
  }

  /* La casilla del acta: escondida hasta que la persona dice NO en el modal. */
  function casillaActa(c, D) {
    var nodo = K.nodo(
      '<div class="dc-acta" hidden>' +
      '  <p class="dc-acta__p" role="alert"></p>' +
      '  <label class="dc-acta__op">' +
      '    <input type="checkbox" class="dc-acta__chk">' +
      '    <span><b>Mi acta de inicio dice esta fecha de terminación</b>' +
      '    <small>Márcalo solo si tu acta lo dice. Si es una adición, no la marques: pídela a Contratación.</small></span>' +
      '  </label>' +
      '</div>');
    var chk = nodo.querySelector('input'), p = nodo.querySelector('.dc-acta__p');
    chk.addEventListener('change', function () {
      if (chk.checked) D.actaConfirma = true; else delete D.actaConfirma;
    });
    function pintar(r) {
      p.textContent = 'Estás alargando el plazo de tu contrato de ' + plazoTexto(r.antes) + ' a ' + plazoTexto(r.nuevo) +
        '. El plazo lo fija tu clausulado y no cambia con el acta de inicio.';
    }
    return {
      nodo: nodo,
      mostrar: function (r, texto) {
        if (r) pintar(r); else if (texto) p.textContent = texto;
        nodo.hidden = false;
        try { nodo.scrollIntoView({ behavior: 'smooth', block: 'center' }); chk.focus({ preventScroll: true }); } catch (e) {}
      },
      /* tras cada cambio de fechas o plazo: si ya no crece, se va y se desmarca */
      revisar: function () {
        if (nodo.hidden) return;
        var r = plazoQueCrece(c, D);
        if (r) { pintar(r); return; }
        nodo.hidden = true; chk.checked = false; delete D.actaConfirma;
      }
    };
  }

  /* El modal: 'si', 'no' o null (cerró sin responder: no pasa nada). */
  function preguntarAdicion(c, r) {
    return new Promise(function (res) {
      var num = String(c.contrato || '').trim();
      var capa = K.nodo(
        '<div class="kit-capa dc-modal" role="dialog" aria-modal="true" aria-labelledby="dc-modal-t">' +
        '  <div class="kit-capa__velo"></div>' +
        '  <section class="kit-capa__hoja">' +
        '    <header class="kit-capa__h"><span id="dc-modal-t">¿Tu contrato tiene 1ª adición?</span>' +
        '      <button type="button" class="kit-capa__x" aria-label="Cerrar">' + K.icono('cerrar', 18) + '</button></header>' +
        '    <div class="kit-capa__cuerpo">' +
        '      <p class="dc-modal__p"></p>' +
        '      <p class="dc-modal__nota">La adición no se configura cambiando las fechas: se pide a Contratación y ellos la registran.</p>' +
        '    </div>' +
        '    <div class="kit-capa__pie">' +
        '      <button type="button" class="kit-btn kit-btn--plano dc-modal__no">No, es lo que dice mi acta</button>' +
        '      <button type="button" class="kit-btn kit-btn--marca dc-modal__si">' + K.icono('enviar', 17) + ' Sí, pedir la adición</button>' +
        '    </div>' +
        '  </section>' +
        '</div>');
      capa.querySelector('.dc-modal__p').textContent = 'Estás alargando el plazo de tu contrato' + (num ? ' ' + num : '') +
        ' de ' + plazoTexto(r.antes) + ' a ' + plazoTexto(r.nuevo) + '.';
      var listo = false;
      function cerrar(v) {
        if (listo) return;
        listo = true;
        document.removeEventListener('keydown', esc);
        capa.classList.remove('kit-capa--on');
        setTimeout(function () { capa.remove(); }, 200);
        res(v);
      }
      function esc(ev) { if (ev.key === 'Escape') cerrar(null); }
      capa.querySelector('.dc-modal__si').addEventListener('click', function () { cerrar('si'); });
      capa.querySelector('.dc-modal__no').addEventListener('click', function () { cerrar('no'); });
      capa.querySelector('.kit-capa__x').addEventListener('click', function () { cerrar(null); });
      capa.querySelector('.kit-capa__velo').addEventListener('click', function () { cerrar(null); });
      document.addEventListener('keydown', esc);
      document.body.appendChild(capa);
      setTimeout(function () {
        capa.classList.add('kit-capa--on');
        try { capa.querySelector('.dc-modal__si').focus(); } catch (e) {}
      }, 10);
    });
  }

  /* El resumen antes de guardar. La app vieja lo tenía y no era adorno: un
     dedazo en el RP se descubre cuando el pago no sale. */
  function mandarContrato(caja, c, D, acta) {
    /* 26/11 · si el plazo crece y no marcó la casilla del acta, primero la pregunta */
    if (acta && c.modoEdicion === 'primario' && !D.actaConfirma) {
      var crece = plazoQueCrece(c, D);
      if (crece) {
        preguntarAdicion(c, crece).then(function (v) {
          if (v === 'si') { location.hash = '#/contratacion/adicion'; return; }
          if (v === 'no') acta.mostrar(crece);
        });
        return;
      }
    }
    var ROTULOS = {
      fechaInicio: 'Fecha de inicio',
      fechaTermino: 'Fecha de terminación', meses: 'Meses', dias: 'Días',
      rp: 'RP', rpAdicion: 'RP de la adición', regimen: 'Régimen simple', factura: 'Factura electrónica',
      costos: 'Costos o deducciones'
    };
    var lista = [];
    Object.keys(ROTULOS).forEach(function (k) {
      var v = String(D[k] === undefined || D[k] === null ? '' : D[k]).trim();
      if (!v) return;
      /* 4.5: en el campo se escribe el final, pero en el resumen tiene que
         salir el número entero, que es lo que va a quedar en la hoja. */
      if (k === 'rp' || k === 'rpAdicion') v = String(c.rpAnio || new Date().getFullYear()) + ('000000' + v).slice(-6);
      /* las del RUT se guardan como frase completa: en el resumen, SÍ/NO */
      if (k === 'regimen' || k === 'factura' || k === 'costos') v = /^SI/i.test(v) ? 'SÍ' : 'NO';
      lista.push([ROTULOS[k], v]);
    });
    if (D.actaConfirma && lista.length) lista.push(['Plazo más largo', 'Lo dice mi acta de inicio']);

    if (!lista.length) {
      K.aviso('No cambiaste ningún dato.', 'info', 4000);
      return;
    }

    K.piezas.confirmar.abrir({
      titulo: 'Resumen de cambios',
      lista: lista,
      nota: 'Revísalo con calma: estos datos van impresos en los formatos de todas tus cuentas.',
      si: 'Confirmar', no: 'Editar'
    }).then(function (ok) {
      if (!ok) return;
      K.piezas.guardado.abrir({
        titulo: 'Guardando los datos de tu contrato',
        sub: 'No cierres esta ventana hasta que termine.'
      });
      K.pedir('guardarContrato', D)
        .then(function (r) {
          CONTRATO = r.contrato;
          /* Un CORE sin desplegar devuelve el contrato leído ANTES de escribir
             (no trae faltanContrato). Ese CORE solo acepta el primer guardado
             con los siete datos, así que si respondió bien, quedó completo. */
          if (CONTRATO && CONTRATO.faltanContrato === undefined && (r.modo === 'primario' || r.modo === 'cedido')) {
            CONTRATO.yaDiligenciado = true;
          }
          /* 01/10 · se parcha el arranque en memoria (y en el recuerdo): el
             candado de la primera cuenta se abre sin recargar ni viajar */
          if (ARRANQUE) {
            ARRANQUE.contrato = CONTRATO;
            if (K.recuerdo) K.recuerdo.guardar(ligero(ARRANQUE));
          }
          var completo = !!(CONTRATO && CONTRATO.yaDiligenciado);
          /* 30/10 · si aún faltan datos personales, la cuenta lo dice al llegar */
          var faltaP = !!(CONTRATO && (CONTRATO.faltanPersonales || []).length);
          K.piezas.guardado.listo({ sub: completo && DESDE_CANDADO
            ? (faltaP ? 'Tu contrato quedó completo. Ahora completa tus datos personales.' : 'Tu contrato quedó completo. Ya puedes radicar tu cuenta.')
            : 'Tu contrato quedó al día.' });
          if (completo && DESDE_CANDADO) { DESDE_CANDADO = false; irA('cuenta'); return; }
          pintarContrato(caja);
        })
        ['catch'](function (e) {
          K.piezas.guardado.fallo();
          /* 26/11 · el CORE frenó el plazo (la cuenta de aquí no lo vio): la casilla */
          if (e && e.codigo === 'PLAZO_CRECE' && acta) {
            acta.mostrar(plazoQueCrece(c, D), e.message);
            K.aviso('Revisa la fecha de terminación: el plazo de tu contrato quedaría más largo.', 'aviso', 7000);
            return;
          }
          K.aviso(e && e.message ? e.message : 'No se pudo guardar.', 'malo', 7000);
        });
    });
  }

  function plata(v) {
    if (!v) return '';
    return v.texto ? ('$ ' + v.texto) : '';
  }

  /* Solo se pintan los campos con contenido: una ficha llena de rayas
     no informa, y en la hoja hay columnas vacías a propósito. */
  function grupo(titulo, filas) {
    var vivas = filas.filter(function (f) { return !!f; });
    if (!vivas.length) return document.createComment('');
    var g = K.nodo('<section class="kit-tarjeta grupo"><h3 class="grupo__t">' + K.esc(titulo) + '</h3></section>');
    vivas.forEach(function (f) { g.appendChild(f); });
    return g;
  }

  function dato(etiqueta, valor, largo) {
    var v = String(valor === null || valor === undefined ? '' : valor).trim();
    if (!v) return null;
    return K.nodo(
      '<div class="dato' + (largo ? ' dato--largo' : '') + '">' +
      '  <span class="dato__e">' + K.esc(etiqueta) + '</span>' +
      '  <span class="dato__v">' + K.esc(v) + '</span>' +
      '</div>'
    );
  }

  function pastillaEstado(estado) {
    var e = K.norm(estado);
    var clase = e === 'ACTIVO' ? 'kit-pastilla--ok' : 'kit-pastilla--aviso';
    return '<span class="kit-pastilla ' + clase + '">' + K.esc(estado || '—') + '</span>';
  }

  /* ---------- mis datos ---------- */
  /*
   * 4.4: pasa de tres campos a los trece de la app vieja. Los diez que
   * faltaban (municipio de expedición, residencia, cuenta bancaria, EPS,
   * AFP, ARL, firma y fecha de nacimiento) son justo los que salen
   * impresos en los formatos de la cuenta: un banco mal escrito o una
   * cuenta sin el cero de la izquierda devuelve el pago.
   */

  var LISTAS = null;

  function listas() {
    /* 4.5: las listas (bancos, EPS, AFP, ARL, tipos de cuenta) llegan en el
       arranque. Esto solo viaja si alguien entró sin pasar por ahí. */
    if (LISTAS) return Promise.resolve(LISTAS);
    return K.pedir('listasDatos').then(function (l) { LISTAS = l; return l; });
  }

  /* 30/10 · #/personales/completar llega desde el candado de datos: al quedar
     completos, vuelve a la cuenta sola, como #/proceso/completar. */
  var DESDE_CANDADO_P = false;

  /* 30/10 · DATOS PERSONALES AL INSTANTE.
     Lo último que se vio de esta vista queda en la MEMORIA de la sesión (no
     en el disco: trae la cuenta bancaria y la dirección), atado al token. Al
     volver se pinta YA con eso y la lectura va de fondo; si llega algo
     distinto y la persona no ha tocado nada, se repinta solo. La primera vez
     se pinta la cabecera con lo que ya se sabe (nombre, documento y lo que
     falta) mientras llegan los datos. Al guardar se parcha la memoria. */
  var MISDATOS = null;
  function huellaSesion() { var t = K.token ? K.token() : ''; return t ? String(t).slice(-24) : ''; }
  function misDatosRecordados() {
    var h = huellaSesion();
    return (MISDATOS && h && MISDATOS.h === h) ? MISDATOS.d : null;
  }
  function recordarMisDatos(d) { if (d) MISDATOS = { h: huellaSesion(), d: d }; }

  function vistaPersonales(sub) {
    DESDE_CANDADO_P = sub === 'completar';
    var caja = K.nodo('<div class="kit-ancho vista"></div>');
    app.appendChild(caja);

    var rec = misDatosRecordados();
    if (rec && LISTAS) {
      pintarFormulario(caja, rec);
      K.pedir('misDatos', {}, { fondo: true })
        .then(function (d) {
          recordarMisDatos(d);
          if (!caja.isConnected || !caja.__md) return;
          if (caja.__md.tocado) { caja.__md.d = d; parcharPersonales(d); return; }
          if (JSON.stringify(d) !== JSON.stringify(caja.__md.d)) pintarFormulario(caja, d);
          else parcharPersonales(d);
        })
        ['catch'](function () { /* se queda lo recordado; guardar sigue validando en el CORE */ });
      return;
    }

    pintarCabecera(caja);
    var cuerpo = K.nodo('<div></div>');
    caja.appendChild(cuerpo);
    var todo = Promise.all([K.pedir('misDatos'), listas()]);
    K.piezas.esqueletos.mientras(cuerpo, todo, { forma: 'texto', cuantos: 6 })
      .then(function (r) { recordarMisDatos(r[0]); pintarFormulario(caja, r[0]); })
      ['catch'](function (e) { caja.appendChild(errorCaja(e)); });
  }

  /* La cabecera con lo que ya se sabe del arranque, antes de que llegue misDatos */
  function pintarCabecera(caja) {
    var y = YO || {}, faltan = (CONTRATO && Array.isArray(CONTRATO.faltanPersonales)) ? CONTRATO.faltanPersonales : [];
    var c = K.nodo('<div class="kit-tarjeta formulario formulario--cabecera"></div>');
    c.appendChild(K.nodo('<h3 class="grupo__t">DATOS PERSONALES</h3>'));
    if (faltan.length) {
      c.appendChild(K.nodo('<p class="formulario__nota formulario__nota--fuerte">Te faltan datos obligatorios. ' +
        'Sin ellos no puedes radicar ni reportar tus cuentas: <b>' + faltan.map(K.esc).join(', ') + '</b>.</p>'));
    }
    if (y.nombre) c.appendChild(K.nodo('<div class="dato"><span class="dato__e">Nombre</span><span class="dato__v">' + K.esc(y.nombre) + '</span></div>'));
    if (y.documento) c.appendChild(K.nodo('<div class="dato"><span class="dato__e">Documento</span><span class="dato__v">' + K.esc(y.documento) + '</span></div>'));
    caja.appendChild(c);
  }

  /* 30/10 · lo que falta, con la respuesta de misDatos / guardarMisDatos:
     se parcha el arranque (y su recuerdo) para que el candado se abra sin viajar */
  function parcharPersonales(d) {
    if (!d || !Array.isArray(d.faltanPersonales) || !CONTRATO) return;
    CONTRATO.faltanPersonales = d.faltanPersonales.slice();
    if (ARRANQUE) {
      ARRANQUE.contrato = CONTRATO;
      if (K.recuerdo) K.recuerdo.guardar(ligero(ARRANQUE));
    }
  }

  function pintarFormulario(caja, d) {
    caja.innerHTML = '';
    parcharPersonales(d);
    var D = {};
    var f = K.nodo('<form class="kit-tarjeta formulario" novalidate></form>');
    /* 30/10 · estado de la vista: la base contra la que se compara (la
       refresca la lectura de fondo) y si la persona ya tocó algo */
    caja.__md = { d: d, D: D, tocado: false, ocupado: false };
    var tocar = function (ev) {
      caja.__md.tocado = true;
      var c = ev && ev.target && ev.target.closest ? ev.target.closest('.campo') : null;
      if (c) quitarError(c);
    };
    f.addEventListener('input', tocar);
    f.addEventListener('change', tocar);

    f.appendChild(K.nodo('<h3 class="grupo__t">DATOS PERSONALES</h3>'));
    /* 30/10 · candado de datos: lo que falta, arriba y en una línea */
    var faltanP = Array.isArray(d.faltanPersonales) ? d.faltanPersonales : [];
    if (faltanP.length) {
      f.appendChild(K.nodo('<p class="formulario__nota formulario__nota--fuerte">Te faltan datos obligatorios. ' +
        'Sin ellos no puedes radicar ni reportar tus cuentas: <b>' + faltanP.map(K.esc).join(', ') + '</b>.</p>'));
    }
    f.appendChild(K.nodo(
      '<p class="formulario__nota">El nombre y el documento los cambia Contratación, no la app. ' +
      'Todo lo demás lo puedes corregir tú, y queda al día en todos tus contratos a la vez.</p>'
    ));
    f.appendChild(K.nodo('<div class="dato"><span class="dato__e">Nombre</span>' +
      '<span class="dato__v">' + K.esc(d.nombre || '') + '</span></div>'));
    f.appendChild(K.nodo('<div class="dato"><span class="dato__e">Documento</span>' +
      '<span class="dato__v">' + K.esc(d.documento || '') + '</span></div>'));

    var R = caja.__md.R = {};
    R.expedida = campoMunicipio(f, D, 'expedida', 'Municipio de expedición del documento',
      'Escribe y elige de la lista. No aplica para personas jurídicas.', d.expedida);
    R.telefono = campoTexto(f, D, 'telefono', 'Teléfono (línea de WhatsApp)',
      'Diez dígitos. Por aquí te llegan los avisos de tus cuentas.',
      { valor: d.telefono || '', numerico: 10, marcador: '3XXXXXXXXX' });
    campoTexto(f, D, 'direccion', 'Dirección de residencia',
      'Usa abreviaciones y no escribas el municipio. Ejemplo: Mz 5 Casa 16 B/ Orquídeas II',
      { valor: d.direccion || '', area: true });
    R.municipio = campoMunicipio(f, D, 'municipio', 'Municipio de residencia',
      'Escribe y elige de la lista.', d.municipio);
    R.correo = campoTexto(f, D, 'correo', 'Correo personal',
      'Uno que sea tuyo, no el institucional. Aquí llegan la orden de pago y el pago. Si lo cambias, tus carpetas de Drive pasan solas al correo nuevo.',
      { valor: d.correo || '', marcador: 'tucorreo@gmail.com' });

    f.appendChild(K.nodo('<h3 class="grupo__t grupo__t--sub">Para el pago</h3>'));
    campoLista(f, D, 'tipoCuenta', 'Tipo de cuenta', '', LISTAS.tiposCuenta, d.tipoCuenta);
    R.numeroCuenta = campoTexto(f, D, 'numeroCuenta', 'Número de cuenta',
      'Sin puntos ni guiones. Si empieza por cero, escríbelo: hace falta.',
      { valor: d.numeroCuenta || '', numerico: 16 });
    campoLista(f, D, 'banco', 'Banco', '', LISTAS.bancos, d.banco);

    f.appendChild(K.nodo('<h3 class="grupo__t grupo__t--sub">Seguridad social</h3>'));
    campoLista(f, D, 'eps', 'EPS', '', LISTAS.eps, d.eps);
    campoLista(f, D, 'pension', 'Fondo de pensiones (AFP)',
      'Si eres pensionado(a) elige N/A. Eso implica que en cada cuenta tienes que presentar ' +
      'la certificación de pensionado, la resolución de pensión o la certificación de ' +
      'devolución de saldo por vejez.', LISTAS.afp, d.pension);
    campoLista(f, D, 'arl', 'ARL', '', LISTAS.arl, d.arl);

    f.appendChild(K.nodo('<h3 class="grupo__t grupo__t--sub">Firma y nacimiento</h3>'));
    campoFirma(f, D, d);
    R.nacimiento = campoFecha(f, D, 'nacimiento', 'Fecha de nacimiento',
      'No aplica para personas jurídicas.', d.nacimiento, { desde: 1930, hastaHoy: true });

    var botones = K.nodo('<div class="campo-fila campo-fila--botones"></div>');
    var guardar = K.nodo('<button type="submit" class="kit-btn kit-btn--marca">Guardar cambios</button>');
    botones.appendChild(guardar);
    f.appendChild(botones);

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      mandarMisDatos(caja, guardar);
    });

    caja.appendChild(f);
    if (K.piezas.fechas) K.piezas.fechas.montar(f);
    K.piezas.creditos.montar(caja);
  }

  /* 30/10 · VALIDAR EN EL TELÉFONO ANTES DE VIAJAR. Las mismas reglas del CORE
     (FC_guardarMisDatos), solo sobre lo que cambió: así el error se ve en el
     campo, al instante, y no tras 3 segundos de viaje. El CORE sigue validando. */
  var CORREO_OK = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]{2,}$/;
  function validarMisDatos(campos) {
    var mal = [];
    if (campos.telefono !== undefined && !/^3\d{9}$/.test(campos.telefono)) {
      mal.push(['telefono', 'Son 10 dígitos y empieza por 3.']);
    }
    if (campos.correo !== undefined && !CORREO_OK.test(campos.correo)) {
      mal.push(['correo', 'Ese correo no está bien escrito. Ejemplo: tucorreo@gmail.com']);
    }
    if (campos.numeroCuenta !== undefined && (campos.numeroCuenta.length < 7 || campos.numeroCuenta.length > 16)) {
      mal.push(['numeroCuenta', 'El número de cuenta tiene entre 7 y 16 dígitos.']);
    }
    ['expedida', 'municipio'].forEach(function (k) {
      if (campos[k] === undefined) return;
      if (!municipioEnLista(campos[k])) mal.push([k, 'Ese municipio no está en la lista oficial. Elige el departamento y el municipio.']);
    });
    if (campos.nacimiento !== undefined) {
      var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(campos.nacimiento);
      var f = m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
      var anios = f ? (Date.now() - f.getTime()) / 31557600000 : -1;
      if (!f || anios < 18 || anios > 100) mal.push(['nacimiento', 'Revisa la fecha de nacimiento.']);
    }
    return mal;
  }

  /* Sin catálogo (arranque viejo) no se puede saber aquí: decide el CORE. */
  function municipioEnLista(nombre) {
    var cat = catalogoMunicipios();
    if (!cat || !cat.mapa) return true;
    var n = K.norm(nombre);
    for (var dp in cat.mapa) {
      if (!Object.prototype.hasOwnProperty.call(cat.mapa, dp)) continue;
      var l = cat.mapa[dp] || [];
      for (var i = 0; i < l.length; i++) if (K.norm(l[i]) === n) return true;
    }
    return false;
  }

  function marcarError(nodo, msg) {
    var c = nodo && nodo.closest ? nodo.closest('.campo') : null;
    if (!c) return;
    quitarError(c);
    c.classList.add('campo--mal');
    c.appendChild(K.nodo('<p class="campo__error">' + K.esc(msg) + '</p>'));
  }
  function quitarError(c) {
    if (!c || !c.classList.contains('campo--mal')) return;
    c.classList.remove('campo--mal');
    var e = c.querySelector('.campo__error');
    if (e) e.parentNode.removeChild(e);
  }

  function mandarMisDatos(caja, boton) {
    var md = caja.__md;
    if (!md || md.ocupado) return;              /* ya hay un guardado en marcha */
    var d = md.d, D = md.D;
    var ROTULOS = {
      expedida: 'Municipio de expedición', telefono: 'Teléfono',
      direccion: 'Dirección', municipio: 'Municipio de residencia',
      correo: 'Correo', tipoCuenta: 'Tipo de cuenta',
      numeroCuenta: 'Número de cuenta', banco: 'Banco', eps: 'EPS',
      pension: 'Fondo de pensiones', arl: 'ARL', nacimiento: 'Fecha de nacimiento'
    };

    /* Solo lo que CAMBIÓ de verdad: mandar los trece campos cada vez
       escribiría en trece columnas por gusto y llenaría la traza. */
    var campos = {}, lista = [];
    Object.keys(ROTULOS).forEach(function (k) {
      if (D[k] === undefined) return;
      var v = String(D[k]).trim();
      if (!v || v === String(d[k] || '').trim()) return;
      campos[k] = v;
      lista.push([ROTULOS[k], v]);
    });
    if (D.firma) { campos.firma = D.firma; lista.push(['Firma', 'una imagen nueva']); }

    if (!lista.length) {
      K.aviso('No cambiaste ningún dato.', 'info', 4000);
      return;
    }

    var mal = validarMisDatos(campos);
    if (mal.length) {
      mal.forEach(function (x) { marcarError(md.R && md.R[x[0]], x[1]); });
      var primero = md.R && md.R[mal[0][0]];
      /* el foco solo a un campo de escribir: en la fecha abriría la rueda */
      if (primero && primero.focus && !primero.readOnly && primero.tagName !== 'SELECT') { try { primero.focus({ preventScroll: true }); } catch (e0) {} }
      if (primero && primero.scrollIntoView) { try { primero.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e1) {} }
      K.aviso(mal.length === 1 ? 'Revisa el campo marcado en rojo.' : 'Revisa los ' + mal.length + ' campos marcados en rojo.', 'malo', 5000);
      return;
    }

    /* botón ocupado desde el primer toque: nada de doble envío */
    md.ocupado = true;
    if (boton) boton.disabled = true;
    var soltar = function () { md.ocupado = false; if (boton) boton.disabled = false; };

    K.piezas.confirmar.abrir({
      titulo: 'Resumen de cambios',
      lista: lista,
      nota: 'Estos datos salen impresos en los formatos de tus cuentas.',
      si: 'Confirmar', no: 'Editar'
    }).then(function (ok) {
      if (!ok) { soltar(); return; }
      var finEscudo = (K.piezas.antidoble && K.piezas.antidoble.escudo) ? K.piezas.antidoble.escudo() : function () {};
      K.piezas.guardado.abrir({
        titulo: 'Guardando tus datos',
        sub: 'No cierres esta ventana hasta que termine.'
      });
      /* el kit le pone su 'rid': un reintento por red no repite el guardado */
      K.pedir('guardarMisDatos', { campos: campos })
        .then(function (r) {
          finEscudo(); soltar();
          if (YO && campos.telefono) YO.telefono = campos.telefono;
          var dd = r.datos || d;
          recordarMisDatos(dd);                 /* la memoria de la vista queda con lo guardado */
          var quedan = Array.isArray(dd.faltanPersonales) ? dd.faltanPersonales.length : -1;
          /* 05/11 · Drive1105: el CORE pasa sus carpetas al correo nuevo en la cola del reloj */
          var subOk = quedan === 0 && DESDE_CANDADO_P ? 'Tus datos quedaron completos. Ya puedes seguir con tu cuenta.' : 'Tus datos quedaron al día.';
          if (campos.correo !== undefined) subOk += ' En unos minutos tus carpetas de Drive quedan con el correo nuevo.';
          K.piezas.guardado.listo({ sub: subOk });
          if (quedan === 0 && DESDE_CANDADO_P) { parcharPersonales(dd); DESDE_CANDADO_P = false; irA('cuenta'); return; }
          if (caja.isConnected) pintarFormulario(caja, dd); else parcharPersonales(dd);
        })
        ['catch'](function (e) {
          finEscudo(); soltar();
          /* fallo() solo cierra el cohete; el porqué se dice con un aviso,
             que es donde el usuario está mirando. */
          K.piezas.guardado.fallo();
          K.aviso(e && e.message ? e.message : 'No se pudo guardar', 'malo', 7000);
        });
    }, function () { soltar(); });
  }

  /* ══════════════ piezas de formulario ══════════════ */

  function conAyuda(campo, ayuda) {
    if (ayuda) campo.appendChild(K.nodo('<p class="campo__ayuda">' + ayuda + '</p>'));
    return campo;
  }

  function campoTexto(donde, D, clave, titulo, ayuda, o) {
    o = o || {};
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var inp = o.area
      ? K.nodo('<textarea rows="2" placeholder="' + K.esc(o.marcador || '') + '"></textarea>')
      : K.nodo('<input type="text" ' +
          (o.numerico ? 'inputmode="numeric" ' : '') +
          'placeholder="' + K.esc(o.marcador || '') + '">');
    inp.value = o.valor || '';
    c.appendChild(inp);
    conAyuda(c, ayuda);

    inp.addEventListener('input', function () {
      if (o.numerico) {
        inp.value = inp.value.replace(/\D/g, '').slice(0, o.numerico);
      }
      /* El borde verde del RP: la señal que la gente ya conoce de la app
         vieja de que el número tiene la pinta correcta. */
      if (o.rp) {
        var v = inp.value;
        inp.classList.toggle('campo--ok', v.length === 10 && v.indexOf(String(new Date().getFullYear())) === 0);
      }
      D[clave] = inp.value.trim();
    });
    if (o.rp && (o.valor || '').length === 10) inp.classList.add('campo--ok');

    donde.appendChild(c);
    return inp;
  }

  /**
   * 4.5 · PUNTO 7 · EL RP SE ESCRIBE POR EL FINAL
   *
   * Regla de Oss, dictada el 22/09: el RP tiene SIEMPRE 10 dígitos —
   * el año, ceros de relleno y al final lo que registra el contratista.
   * Si teclea 87, se guarda 2026000087.
   *
   * Hasta la 4.4 había que escribir los diez, y eso es pedirle a la
   * persona que teclee "2026" y siete ceros cada vez, contándolos. Ahora:
   *
   *     en la vista de lectura ..... 2026000087   (completo)
   *     en este campo .............. [2026] 87    (solo el final)
   *
   * El año no se escribe ni se puede tocar: lo pone el servidor, que es
   * quien sabe si el RP ya traía año (ver FC_rpCompleto_ en el CORE). Aquí
   * solo se ENSEÑA, para que la persona vea el número que va a quedar
   * mientras lo escribe y no tenga que fiarse.
   */
  function campoRP(donde, D, clave, titulo, ayuda, o) {
    o = o || {};
    var anio = String(o.anio || new Date().getFullYear());
    var c = K.nodo('<label class="campo campo--rp"><span>' + K.esc(titulo) + '</span></label>');
    var caja = K.nodo('<div class="rp"></div>');
    var pre = K.nodo('<span class="rp__anio" aria-hidden="true">' + K.esc(anio) + '</span>');
    var inp = K.nodo('<input type="text" inputmode="numeric" class="rp__final" ' +
      'autocomplete="off" maxlength="6" placeholder="Ej: 87">');
    inp.value = String(o.final || '');
    caja.appendChild(pre);
    caja.appendChild(inp);
    c.appendChild(caja);

    var eco = K.nodo('<p class="rp__eco" aria-live="polite"></p>');
    c.appendChild(eco);
    conAyuda(c, ayuda);

    function completo() {
      var d = inp.value.replace(/\D/g, '');
      if (!d) return '';
      return anio + ('000000' + d).slice(-6);
    }

    function repintar() {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
      var full = completo();
      D[clave] = inp.value;            /* al CORE va SOLO el final */
      c.classList.toggle('campo--ok', full.length === 10);
      eco.textContent = full ? 'Va a quedar como ' + full : '';
    }

    inp.addEventListener('input', repintar);
    /* tocar el año lleva el foco al sitio donde de verdad se escribe */
    pre.addEventListener('click', function () { inp.focus(); });
    repintar();

    donde.appendChild(c);
    return inp;
  }

  function campoLista(donde, D, clave, titulo, ayuda, opciones, valor) {
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var sel = K.nodo('<select><option value="">Selecciona</option></select>');
    (opciones || []).forEach(function (op) {
      var o = K.nodo('<option></option>');
      o.value = op;
      o.textContent = op;
      if (K.norm(op) === K.norm(valor || '')) o.selected = true;
      sel.appendChild(o);
    });
    c.appendChild(sel);
    conAyuda(c, ayuda);
    sel.addEventListener('change', function () { D[clave] = sel.value; });
    donde.appendChild(c);
    return sel;
  }

  /* Sí / No que guarda la frase completa que espera la hoja. */
  function campoSiNo(donde, D, clave, titulo, ayuda, valor) {
    var opciones = (LISTAS && LISTAS[clave]) || [];
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var sel = K.nodo('<select><option value="">Selecciona</option></select>');
    opciones.forEach(function (op) {
      var o = K.nodo('<option></option>');
      o.value = op.valor;
      o.textContent = op.etiqueta;
      if (K.norm(op.valor) === K.norm(valor || '')) o.selected = true;
      sel.appendChild(o);
    });
    c.appendChild(sel);
    conAyuda(c, ayuda);
    sel.addEventListener('change', function () { D[clave] = sel.value; });
    donde.appendChild(c);
    return sel;
  }

  function campoFecha(donde, D, clave, titulo, ayuda, valor, o) {
    o = o || {};
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var inp = K.nodo('<input type="text" readonly data-kit-fecha placeholder="dd/mm/aaaa" ' +
      'data-titulo="' + K.esc(titulo) + '"' +
      (o.desde ? ' data-desde="' + o.desde + '"' : '') +
      (o.hastaHoy ? ' max="' + isoDeHoy() + '"' : '') + '>');
    inp.value = valor || '';
    c.appendChild(inp);
    conAyuda(c, ayuda);
    inp.addEventListener('change', function () {
      /* La rueda del kit deja el valor en ISO y el texto en dd/mm/aaaa.
         A la hoja va SIEMPRE dd/mm/aaaa: es como está escrito el resto de
         CONTRATISTAS. Es el mismo cabo que se cazó en la 4.3. */
      D[clave] = K.fecha(inp.value.trim());
    });
    donde.appendChild(c);
    return inp;
  }

  /* Municipio con sugerencias del CORE. La lista son 1.121 nombres: no se
     bajan al teléfono, se pregunta a medida que se escribe. */
  /**
   * 4.5 · PUNTO 9 · DEPARTAMENTO Y DESPUÉS MUNICIPIO
   *
   * Antes esto era un autocompletar que VIAJABA AL SERVIDOR por cada
   * búsqueda: 871 ms de media solo del servidor, más dos o tres segundos
   * de transporte, y eso por cada palabra que se teclea. Buscar "Flandes"
   * eran cuatro viajes.
   *
   * Ahora es como la vista Comercial de SEP-GROUP, que fue lo que Oss
   * mandó mirar: el catálogo entero (1.121 municipios con su departamento)
   * llega UNA vez dentro de la llamada de arranque, se guarda en este
   * teléfono y el cascadeo pasa aquí dentro. Cero viajes.
   *
   * Lo que se guarda en la hoja es SOLO el municipio, con su nombre
   * propio tal como está escrito en la hoja MUNICIPIOS. El departamento
   * no se guarda: solo sirve para no tener que buscar entre mil.
   */
  function campoMunicipio(donde, D, clave, titulo, ayuda, valor) {
    var cat = catalogoMunicipios();
    var c = K.nodo('<div class="campo campo--ubic"><span>' + K.esc(titulo) + '</span></div>');
    var fila = K.nodo('<div class="ubic"></div>');

    var selD = K.nodo('<select class="ubic__depto" aria-label="Departamento"><option value="">Departamento</option></select>');
    var selM = K.nodo('<select class="ubic__mun" aria-label="Municipio"><option value="">Municipio</option></select>');
    fila.appendChild(selD);
    fila.appendChild(selM);
    c.appendChild(fila);
    conAyuda(c, ayuda);
    donde.appendChild(c);

    /* Si no hay catálogo (un arranque viejo en caché, o el CORE caído) se
       deja el campo escribible y el servidor sigue validando: vale más un
       campo de texto que un desplegable vacío. */
    if (!cat || !cat.departamentos || !cat.departamentos.length) {
      fila.innerHTML = '';
      var suelto = K.nodo('<input type="text" autocomplete="off" placeholder="Escribe el municipio">');
      suelto.value = valor || '';
      fila.appendChild(suelto);
      suelto.addEventListener('input', function () { D[clave] = suelto.value.trim(); });
      return suelto;
    }

    cat.departamentos.forEach(function (dp) {
      var o = K.nodo('<option></option>');
      o.value = dp;
      o.textContent = nombrePropio(dp);
      selD.appendChild(o);
    });

    function llenarMunicipios(dp, marcar) {
      selM.innerHTML = '';
      var vacio = K.nodo('<option value="">' + (dp ? 'Municipio' : 'Elige el departamento') + '</option>');
      selM.appendChild(vacio);
      selM.disabled = !dp;
      if (!dp) return;
      (cat.mapa[dp] || []).forEach(function (m) {
        var o = K.nodo('<option></option>');
        o.value = m;
        o.textContent = m;
        if (K.norm(m) === K.norm(marcar || '')) o.selected = true;
        selM.appendChild(o);
      });
    }

    /* Al abrir, el municipio que ya está guardado manda: se busca en qué
       departamento vive y se dejan los dos desplegables puestos. El
       departamento no está en la hoja de contratistas, así que se deduce
       del catálogo; es exactamente para lo que sirve. */
    var deptoDe = '';
    if (valor) {
      var objetivo = K.norm(valor);
      for (var i = 0; i < cat.departamentos.length && !deptoDe; i++) {
        var lista = cat.mapa[cat.departamentos[i]] || [];
        for (var j = 0; j < lista.length; j++) {
          if (K.norm(lista[j]) === objetivo) { deptoDe = cat.departamentos[i]; break; }
        }
      }
    }
    if (deptoDe) selD.value = deptoDe;
    llenarMunicipios(deptoDe, valor);

    /* Si el municipio guardado no aparece en el catálogo (un nombre viejo
       escrito a mano), no se pierde: se enseña y se avisa. */
    if (valor && !deptoDe) {
      c.classList.add('campo--ojo');
      conAyuda(c, 'Tienes guardado <b>' + K.esc(valor) + '</b>, que no está en la lista oficial. ' +
                  'Elige el departamento y el municipio para dejarlo al día.');
    }

    selD.addEventListener('change', function () {
      llenarMunicipios(selD.value, '');
      delete D[clave];
      c.classList.remove('campo--ok');
    });
    selM.addEventListener('change', function () {
      D[clave] = selM.value;                 /* SOLO el municipio va al CORE */
      c.classList.toggle('campo--ok', !!selM.value);
    });

    if (valor && deptoDe) c.classList.add('campo--ok');
    return selM;
  }

  /** ANTIOQUIA → Antioquia. Los desplegables no se gritan. */
  function nombrePropio(s) {
    return String(s || '').toLowerCase().replace(/(^|[\s(.\u2010-\u2015/-])([a-záéíóúñü])/g,
      function (todo, antes, letra) { return antes + letra.toUpperCase(); })
      .replace(/\bD\.c\./i, 'D.C.');
  }

  /* La firma: una imagen que va impresa en los formatos. Se comprime en el
     teléfono antes de subirla, como las evidencias. */
  function campoFirma(donde, D, d) {
    var c = K.nodo('<div class="campo"><span>Firma</span></div>');
    if (d.firma) {
      c.appendChild(K.nodo('<img class="campo__firma" alt="Tu firma actual" src="' +
        K.esc(miniaturaDrive(d.firma)) + '">'));
    }
    var zona = K.nodo('<div></div>');
    c.appendChild(zona);
    conAyuda(c, d.firma
      ? 'Si subes otra, reemplaza la que está. Tiene que ser una imagen clara y sin marcas de agua.'
      : 'Todavía no tienes firma cargada. Sin ella, los formatos salen sin firmar.');

    K.piezas.adjuntos.montar(zona, {
      acepta: 'image/*', varios: false, maximo: 1, maximoMB: 10,
      alCambiar: function (archivos) {
        if (!archivos || !archivos.length) { delete D.firma; return; }
        K.piezas.imagenes.preparar(archivos[0])
          .then(function (img) {
            D.firma = img.dataUrl;
            K.aviso('Firma lista. Toca Guardar cambios para dejarla.', 'info', 4000);
          })
          ['catch'](function (e) {
            K.aviso(e && e.message ? e.message : 'No se pudo preparar la imagen.', 'malo', 5000);
          });
      }
    });

    donde.appendChild(c);
  }

  function isoDeHoy() {
    var h = new Date();
    return h.getFullYear() + '-' + ('0' + (h.getMonth() + 1)).slice(-2) + '-' + ('0' + h.getDate()).slice(-2);
  }

  function miniaturaDrive(url) {
    var m = String(url || '').match(/(?:\/d\/|id=)([a-zA-Z0-9_-]{15,})/);
    var id = m ? m[1] : (/^[a-zA-Z0-9_-]{20,}$/.test(String(url || '').trim()) ? String(url).trim() : '');
    return id ? ('https://drive.google.com/thumbnail?id=' + id + '&sz=w480') : url;
  }

  /* ══════════════ auxiliares ══════════════ */

  function nombreCorto(n) {
    var p = String(n || '').trim().split(/\s+/);
    if (!p[0]) return '';
    return p.length > 1 ? (p[0] + ' ' + p[1]) : p[0];
  }

  function errorCaja(e) {
    var msg = (e && e.message) ? e.message : 'No se pudo cargar.';
    var c = K.nodo(
      '<section class="kit-tarjeta error">' +
      '  <p class="error__t">' + K.esc(msg) + '</p>' +
      '  <button type="button" class="kit-btn kit-btn--plano">Reintentar</button>' +
      '</section>'
    );
    c.querySelector('button').addEventListener('click', function () { CONTRATO = null; enrutar(); });
    return c;
  }
}());
