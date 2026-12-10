/* ============================================================
   CONTRATISTA-FLANDES · AYUDA POR VISTA (Insights)
   Ecosistema Flandes · Fase 4, entrega 4.9

   El pliego: "Insights en TODAS las vistas del contratista, según la
   vista donde esté: información de esa vista y/o que le diga qué hacer,
   con botones de información que ayuden".

   Cada vista tiene aquí:
     · una GUÍA: qué es esto y qué te toca hacer AHORA, con tus datos
       (tu cuenta, tu estado, tu supervisor), no un texto genérico. Es lo
       que la voz lee apenas se abre el robot.
     · PREGUNTAS RÁPIDAS con la respuesta ya calculada en el teléfono.

   Los datos salen de lo que la app ya trajo en el arranque (contrato,
   avisos, comunicados, personas) y del estado de cada módulo. Ninguna
   pregunta viaja al servidor: la respuesta es inmediata.

   El borrador de actividades trae sus propias cifras (borrador.js): allí
   esta ayuda se completa con las de la vista, no se pisa.
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var CTX = function () { return {}; };

  /* ---------- utilidades ---------- */

  function pesos(v) { return '$ ' + K.pesos(v || 0).replace(/^\$\s*/, ''); }
  function nombre(s) { return K.piezas.personas ? K.piezas.personas.nombrePropio(s) : String(s || ''); }
  function primerNombre(s) { return nombre(String(s || '').trim().split(/\s+/)[0] || ''); }
  function ctx() { try { return CTX() || {}; } catch (e) { return {}; } }
  function contrato() { return ctx().contrato || {}; }
  function seg() { try { return window.SEGUIMIENTO && window.SEGUIMIENTO._estado ? window.SEGUIMIENTO._estado() : null; } catch (e) { return null; } }

  function cuentaActual(S) {
    if (!S || !(S.cuentas || []).length) return null;
    var n = S.actual, c = null;
    S.cuentas.forEach(function (x) { if (x.informe === n) c = x; });
    return c || S.cuentas[S.cuentas.length - 1];
  }

  function hola() {
    var y = ctx().yo || {};
    return y.nombre ? primerNombre(y.nombre) + ', ' : '';
  }

  /* Lo que responde "¿Quién me atiende?": caras que el contratista ve. */
  function quienMeAtiende() {
    var c = contrato();
    var S = seg();
    var t = '';
    if (c.supervisor) t += 'Tu supervisor(a) es **' + nombre(c.supervisor) + '**: revisa tus cuentas y acepta el plan de pagos.\n';
    var a = cuentaActual(S);
    if (a && a.aprobo) t += 'Tu última cuenta la aprobó en Contratación **' + nombre(a.aprobo) + '**.\n';
    if (a && a.ordenQuien) t += 'La orden de pago la hizo en Contabilidad **' + nombre(a.ordenQuien) + '**.\n';
    if (a && a.egresoQuien) t += 'El egreso lo registró en Tesorería **' + nombre(a.egresoQuien) + '**.\n';
    if (!t) t = 'Todavía no hay nadie registrado atendiendo tus cuentas.';
    return t.trim();
  }

  /* ══════════════ las guías ══════════════ */

  var GUIAS = {

    inicio: function () {
      var S = seg(), a = cuentaActual(S), c = contrato(), ar = ctx().arranque || {};
      var t = hola() + 'este es tu inicio. ';
      /* 10.3 · NOTIFICADO: lo único que le queda es la certificación */
      if (String(c.estado || '').toUpperCase() === 'NOTIFICADO') {
        return {
          guia: t + 'Tu contrato ' + (c.contrato || '') + ' terminó: su última cuenta ya se pagó. Descarga tu **certificación** del contrato' +
            (c.accesoHasta ? ' antes del **' + c.accesoHasta + '**' : '') + ', que es cuando se cierra tu acceso a la app.',
          botones: [{ texto: '¿Para qué me sirve la certificación?', responde: function () {
            return 'Es el documento que certifica tu contrato (objeto, valor y fechas) con un **código QR** de validación. Sirve para actualizar tu hoja de vida en el **SIGEP** y para presentarla en otros procesos.';
          } }]
        };
      }
      if (a && window.SEGUIMIENTO && window.SEGUIMIENTO._detalle) {
        t += window.SEGUIMIENTO._detalle(a)[1] + ' ';
        if ((S.acciones || []).length && window.SEGUIMIENTO._accion) t += '**Lo que te toca ahora:** ' + window.SEGUIMIENTO._accion(S.acciones[0])[0] + '. ';
      } else if (c.contrato) {
        t += 'Tu contrato ' + c.contrato + ' está ' + String(c.estado || '').toLowerCase() + '. ';
      }
      var sin = (ar.avisos && ar.avisos.noLeidos) || 0;
      if (sin) t += 'Tienes ' + sin + (sin === 1 ? ' notificación sin leer.' : ' notificaciones sin leer.');
      return {
        guia: t,
        botones: [
          { texto: '¿Por dónde empiezo mi cuenta?', responde: function () {
              return 'El orden es siempre el mismo:\n1. **BORRADOR ACTIVIDADES**: escribes qué hiciste en cada obligación y subes hasta 3 fotos de evidencia.\n' +
                     '2. **INGRESAR CUENTA**: fechas, planilla y documentos. Ahí se generan tus formatos.\n' +
                     '3. **ESTADO DE CUENTA**: reportas la cuenta a tu supervisor(a) y sigues cada paso hasta el pago.'; } },
          { texto: '¿Quién me atiende?', responde: quienMeAtiende },
          { texto: '¿Cómo cambio mi foto?', responde: function () {
              return 'Toca tu foto (o tus iniciales) arriba en el saludo, o el menú de tu perfil → **Foto de perfil**. La recortas con el dedo y queda la misma en todas las apps de la Alcaldía.'; } },
          { texto: '¿Cómo me llegan los avisos?', responde: function () {
              var e = K.piezas.avisos ? K.piezas.avisos.estado() : '';
              if (e === 'listo') return 'Este teléfono ya recibe avisos. Te llegan cuando tu cuenta cambia de estado, aunque tengas la app cerrada.';
              if (e === 'ios-sin-instalar') return 'En iPhone los avisos solo llegan con la app instalada en la pantalla de inicio. Menú de tu perfil → **Instalar la app**.';
              if (e === 'bloqueado') return 'Los avisos están bloqueados en este navegador. Toca la tarjeta **AVISOS AL TELÉFONO** y te decimos dónde se desbloquean.';
              return 'Toca la tarjeta **AVISOS AL TELÉFONO** y acepta el permiso del teléfono.'; } }
        ]
      };
    },

    borrador: function () {
      return {
        guia: 'Aquí escribes lo que hiciste en cada obligación de tu contrato y subes la evidencia. ' +
              '**Escribe en pasado y con cifras** (cuántas visitas, cuántos informes, cuántas personas): es lo que el formato pide y lo que más devuelve Contratación cuando falta. ' +
              'Lo que escribes se guarda en este teléfono mientras tanto; toca **Guardar mi avance** para que quede en el servidor.',
        botones: [
          { texto: '¿Cómo redacto una actividad?', responde: function () {
              return 'Empieza con un verbo en pasado y pon una cifra. Por ejemplo:\n«**Realicé 12 visitas** de seguimiento a las veredas El Paso y Bocas, con **48 familias** atendidas.»\nEvita «apoyar», «colaborar» sin decir cuánto ni dónde.'; } },
          { texto: '¿Cuántas fotos puedo subir?', responde: function () {
              return 'Hasta **3 imágenes por obligación**. Van en el formato de evidencias, una al lado de la otra y sin deformarse. **En el formato solo aparecen las obligaciones que tienen imágenes**: las que no tienen no dejan filas vacías, y si ninguna tiene, no se genera formato de evidencias. La app las reduce antes de subirlas, así que no gastan tus datos.'; } },
          { texto: '¿Dónde adjunto un PDF, Word o Excel?', responde: function () {
              return 'Dentro de cada obligación, en **ARCHIVO DE EVIDENCIA DEL CUMPLIMIENTO**: hasta **5 adjuntos por obligación** (PDF, Word o Excel, hasta 10 MB cada uno), cada uno con el **nombre** que tú le pongas. El primero va en la casilla y los demás con **Agregar otro adjunto**. Puedes tocar para elegirlo, **arrastrarlo** o **pegarlo con Ctrl+V**. En tu carpeta quedan numerados por obligación: **1.1.**, **1.2.**… (obligación 2: **2.1.**, **2.2.**…). Si reemplazas o quitas uno, el anterior se borra de tu carpeta para siempre y los demás se renumeran.'; } },
          { texto: '¿Por qué no puedo pasar a la siguiente cuenta?', responde: function () {
              return 'Las cuentas van **en orden, una a la vez**. El borrador de la siguiente no se abre mientras una cuenta anterior esté **DEVUELTA**, **INCOMPLETA**, **EN PROCESO** o en **BORRADOR** sin terminar.\n' +
                     'La app te dice cuál es y te lleva con un botón: **Ir a CORREGIR CUENTA** (si te la devolvieron) o **Ir a INGRESAR CUENTA** (si quedó a medias). ' +
                     'Cuando esa cuenta queda **INGRESADA** o más adelante, se abre el borrador de la siguiente.'; } }
        ]
      };
    },

    borradorObligacion: function () {
      return {
        guia: 'Escribe **qué hiciste, cuánto y dónde**, en pasado. Abajo sube hasta 3 imágenes y, si lo tienes, hasta **5 archivos de evidencia** (PDF, Word o Excel) con su nombre: el primero en la casilla y los demás con **Agregar otro adjunto** (también arrastrándolos o con Ctrl+V). Con **Siguiente** pasas a la próxima obligación sin perder lo escrito. Mientras escribes se encienden **6 bombillos**: qué hiciste distinto, **cuántos**, **para quién**, qué **resultado** quedó, **cuándo** y si se puede **demostrar o verificar** (verde = está, naranja = a medias, rojo = falta, gris = no aplica). Toca uno y se resalta el fragmento que lo cumple. Los términos de tu obligación los puedes repetir: se mide la **forma** de escribir, no las palabras. Desde tu segunda cuenta, **Ver qué se repite** te resalta lo que ya se parece a tus cuentas anteriores: cuenta lo que hiciste **distinto** en este periodo, con tus propias palabras. Si algún bombillo está en rojo, toca **Te ayudo**: te dice qué le falta y te propone una versión mejorada de tu texto, con lo que falte entre **[corchetes]** para que lo llenes tú. Es una guía: no te impide radicar (salvo los datos que deja el asistente entre [corchetes] o < > sin completar; los corchetes que escribas tú, como normas o siglas, no frenan). Si subes una imagen o un archivo que ya usaste en una cuenta anterior, te avisa antes de subirlo.',
        alto: true,
        botones: [
          { texto: 'Dame un ejemplo', responde: function () {
              return '«**Elaboré 4 informes** técnicos de interventoría y **asistí a 6 comités** de obra en el barrio Villa Magdalena.»'; } },
          { texto: '¿Qué son los bombillos?', responde: function () {
              return 'Seis preguntas que hace un buen revisor: **¿Qué hiciste en ESTE periodo que no hiciste en el anterior?** (rojo si la forma de escribir es igual a tu cuenta anterior o si solo cambiaste cifras y fechas) · **¿Cuántos?** (una cifra junto a lo que contaste: «18 visitas técnicas»; una fecha o el número de un anexo no cuentan) · **¿Para quién o con quién?** · **¿Qué quedó?** (se entregó, se radicó, quedó el acta…) · **¿Cuándo?** (naranja si la fecha cae fuera del periodo; si aún no ingresas el periodo, se determina al ingresarlo) · **Escribe solo lo que puedes demostrar o tu supervisor puede verificar**: verde con evidencias o adjuntos cargados, o si escribes que la actividad **no requiere adjunto**; naranja si solo dices dónde verificarlo (ej. «en la carpeta física 12»). Si repites una cantidad de la cuenta anterior te lo avisa, pero es válido si es verdad y tus evidencias lo soportan.'; } },
          { texto: 'Mi cuenta va antes de que termine el periodo', responde: function () {
              return 'En el **cierre de diciembre**, desde el día de liberación, tu **penúltima y última cuenta** se reportan antes de que termine tu periodo. Escribe **en pasado lo que ya hiciste** y, **en una frase aparte, lo que tienes programado** para los días que aún no trabajas: «Del 18 al 24 de diciembre **se tiene programado** realizar dos (2) jornadas recreativas con 40 niños de la vereda Kamala». Lo programado **no te baja los bombillos** y su soporte no se exige todavía. Si escribes en pasado algo de un día que aún no llega (o como programado algo que ya pasó), sale un aviso **¿Ya pasó o lo tienes programado?** para que lo separes. Toca **Separaste lo que ya hiciste…** y se resalta lo programado.'; } },
          { texto: '¿Qué hace «Te ayudo»?', responde: function () {
              return 'Cuando algún bombillo de tu actividad está en rojo sale **Te ayudo**: te dice **qué le falta** a tu texto (por ejemplo «falta cuántos: [número] estudiantes» o «falta qué quedó: listados de asistencia o registro fotográfico»). Ya no te propone un texto para copiar: lo completas tú con tus datos reales, o tocas el robot **Redactemos una actividad juntos** y lo redactamos con tus respuestas. Lo que el asistente deje entre **[corchetes]** o **< >** sigue en rojo hasta que lo completes, y no se puede ingresar la cuenta mientras quede alguno: la app te dice en qué obligación y actividad está. Los corchetes que escribas tú (normas como [Ley 80 de 1993] o siglas como [SECOP II]) no frenan.'; } },
          { texto: '¿Cómo funciona «Redactemos una actividad juntos»?', responde: function () {
              return 'Toca el robot **Redactemos una actividad juntos**, debajo de tu actividad. Te pregunta, por voz o por texto: si la **realizaste** en el periodo (si no, por qué no), **cuántas** cosas hiciste, **para quién o con quién**, **qué días** del periodo, si tienes **evidencia** y unos **detalles** de tu trabajo. No avanza si no te entiende: dilo con un número («2 aplicaciones») o una fecha («15 de octubre»); si no te entiende la voz, escríbelo. Con tus respuestas arma el párrafo y lo pone **debajo** de lo que ya tenías, con una línea en blanco. Todo queda sujeto a verificación: no inventes nada. Si dijiste que subes evidencia, el bombillo de soporte queda **naranja** hasta que la subas. Tu supervisor(a) ve que esa actividad se redactó con el asistente. Puedes editar el texto; guardas tú.'; } },
          { texto: '¿Qué foto sirve como evidencia?', responde: function () {
              return 'Una que muestre la actividad: la reunión con su lista de asistencia, el sitio intervenido, la pantalla del informe entregado. Nada de fotos personales ni capturas borrosas. Debe ser **de este periodo**: si subes una imagen o un archivo que ya usaste en una cuenta anterior, la app te avisa («Esta imagen ya la usaste en tu cuenta N») y tu supervisor(a) también lo ve.'; } },
          { texto: '¿Por qué me dice que ya usé una imagen?', responde: function () {
              return 'Al subir, la app compara tu imagen o archivo con las evidencias de **todas tus cuentas anteriores** (también las que no son la última). **«Ya la usaste en tu cuenta N»**: es la misma imagen o el mismo archivo. **«Se parece mucho»**: se ve igual, por ejemplo la misma pantalla con otros datos; si es de este periodo, súbela. No te bloquea: decides tú, pero Supervisión y Contratación ven la marca. Sube la evidencia de **este** periodo.'; } },
          { texto: '¿Qué va en el archivo de evidencia?', responde: function () {
              return 'El soporte que no es una foto: el informe entregado, el listado, el acta, la base de datos. **Hasta 5 por obligación**, PDF, Word o Excel de hasta 10 MB cada uno. Ponle a cada uno un nombre claro (ej. «Informe de visitas de septiembre»): queda en tu carpeta numerado (**1.1. Informe de visitas de septiembre**, **1.2. …**) y así lo ven tu supervisor(a) y Contratación, y sale en tu informe de actividades. Sube de fondo: puedes seguir escribiendo mientras tanto.'; } }
        ]
      };
    },

    cuenta: function () {
      var c = contrato();
      var primera = c && (!c.yaDiligenciado || (c.faltanPersonales || []).length);
      return {
        guia: 'Aquí radicas tu cuenta en **cuatro bloques**: fechas y periodo, relación de pago, relación de planilla y documentos. Entra al que quieras; el índice te dice cuál está listo. ' +
              'Los tres documentos **obligatorios** son la **certificación bancaria**, la **planilla** y su **baucher** de pago.' +
              (primera ? ' Antes completa tus **DATOS PERSONALES** y tus **DATOS DEL CONTRATO**: sin ellos no puedes radicar ni reportar tu cuenta.' : ''),
        botones: [
          { texto: '¿Qué documentos necesito?', responde: function () {
              return 'Siempre: certificación bancaria, planilla (PDF sin protección: si eliges uno protegido, la app te ofrece quitársela) y el baucher de la planilla (foto o PDF).\n' +
                     'Si aplica, abre la **pestaña** que te corresponde y sube ahí el documento (ninguna es obligatoria; la abres y la cierras cuando quieras):\n' +
                     '· **Adjuntaré planilla anexa**: baucher y planilla anexa.\n' +
                     '· **La Alcaldía realiza mis aportes a ARL**: planilla ARL suministrada por la Alcaldía.\n' +
                     '· **Mi supervisor(a) solicitó un documento**: otro documento requerido.\n' +
                     '· **En mi RUT SÍ soy responsable de IVA**: RUT (Régimen Simple).\n' +
                     '· **Manejo factura electrónica**: factura electrónica.\n' +
                     '· **Presento certificado de aportes parafiscales**: certificado parafiscales.\n' +
                     '· **No aporto a pensión**: certificado de NO aportes a pensión.\n' +
                     'Solo en la primera cuenta, adición o novedades: acta de inicio, clausulados, CDP, RP, RUT y certificado de ARL.'; } },
          { texto: '¿Puedo cambiar algo después de guardar?', responde: function () {
              return 'Sí, mientras no la hayas reportado. En **ESTADO DE CUENTA** (o aquí mismo) toca **EDITAR CUENTA**; si es una corrección, **EDITAR CORRECCIÓN**. ' +
                     'Cambia lo que necesites y vuelve a guardar: tus formatos se rehacen. Después la reportas.'; } },
          { texto: '¿Por qué no puedo cambiar el saldo?', responde: function () {
              return 'El **Saldo actual** lo pone el sistema y es de solo lectura: en la primera cuenta es el valor de tu contrato y después es lo que quedó de tu cuenta anterior. ' +
                     'Si te hicieron una **adición**, Contratación ya la sumó al registrarla, junto con los pagos nuevos. Tú solo escribes el **Valor por cobrar**; el **Nuevo saldo** se calcula solo.\n' +
                     'Si ves un saldo que no cuadra, pregúntale a Contratación en **SOLICITUD A CONTRATACIÓN**.'; } },
          { texto: '¿De dónde sale la fecha de inicio?', responde: function () {
              return 'Desde tu **segunda cuenta**, el **Inicio del periodo** aparece solo: es el **día siguiente** al **Fin del periodo** de tu cuenta anterior del mismo contrato (si terminó el 19/10/2026, empieza el 20/10/2026). ' +
                     'Si tu periodo empieza otro día, cámbialo. En la primera cuenta, en una cuenta devuelta o en una corrección, la fecha no se toca: queda la que escribiste.'; } },
          { texto: '¿Cómo se llenan los aportes?', responde: function () {
              var c = (window.CONTRATISTA_CANDADO && window.CONTRATISTA_CANDADO.config && window.CONTRATISTA_CANDADO.config()) || {};
              var p = function (v, d) { return String(v || d).replace('.', ','); };
              return 'En **RELACIÓN DE PLANILLA** escribe primero la **Base de cotización**: mientras esté vacía, salud, pensión y ARL quedan bloqueados. ' +
                     'Al escribirla se llenan solos: **salud ' + p(c.PLANILLA_PCT_SALUD, '12.5') + ' %**, **pensión ' + p(c.PLANILLA_PCT_PENSION, '16') + ' %** y **ARL ' + p(c.PLANILLA_PCT_ARL, '0.522') + ' %** de la base, redondeados hacia arriba a la centena (base 1.750.905: 218.900, 280.200 y 9.200).\n' +
                     '**Deben quedar iguales a los de la planilla que adjuntas.** Si tu planilla dice otra cosa, corrígelos a mano. Lo mismo pasa en la **planilla anexa**.'; } },
          { texto: '¿Cuál es la base mínima?', responde: function () {
              return 'La **base de cotización** tiene que ser **mínimo el 40 % de lo que cobras** en la cuenta (cobras 2.600.000: base de 1.040.000 o más).\n' +
                     'Si la planilla es la del mes en que **empezó tu contrato**, el mínimo va en proporción a los días de contrato de ese mes (empezaste el 12 de septiembre: 19 días, base mínima de 658.667). Con **planilla anexa** se suman las dos bases.\n' +
                     'Si te quedas corto, la app te lo dice debajo de la base y no deja radicar hasta que la corrijas. No aplica a la planilla de empleados de una empresa (NIT).'; } },
          { texto: 'Mi empresa paga la planilla de sus empleados', responde: function () {
              return 'Si tu contrato está a nombre de una **empresa (NIT)** y la planilla que pagas es la de tus **empleados** (tipo E, sin base de cotización propia), en **RELACIÓN DE PLANILLA** marca **«Mi planilla es de los empleados de la empresa»**.\n' +
                     'La base de cotización desaparece. Escribe el **total a pagar de cada subsistema** de tu soporte: en salud, la suma de todas las EPS; en pensión, la de todas las AFP (con el fondo de solidaridad); en ARL, el total de la ARL. Y la **fecha de pago** que dice tu soporte.\n' +
                     'Si pagas una planilla propia con tu IBC, no la marques. La planilla anexa tiene su propia casilla.'; } },
          { texto: '¿Cuándo es obligatoria la planilla anexa?', responde: function () {
              return 'La **planilla anexa** va **completa o no va**. Si subes en **Documentos** el **PDF de la planilla anexa** o su **baucher**, en **RELACIÓN DE PLANILLA** → «Tengo una planilla anexa» tienes que relacionar su **N°**, el **mes**, la **base de cotización** y los aportes a **salud**, **pensión** y **ARL** (si alguno es cero, escribe 0).\n' +
                     'Al revés también: si relacionas datos de una planilla anexa, tienes que subir **los dos adjuntos**. La app te señala lo que falta apenas lo escribes o lo subes, y no deja radicar ni reportar sin eso.\n' +
                     'Si no tienes planilla anexa, toca **«Limpiar la planilla anexa»** y quita sus adjuntos.'; } },
          { texto: '¿Puedo repetir la planilla de otra cuenta?', responde: function () {
              return 'No. Cada cuenta lleva **su propia planilla**, la que pagaste para ese periodo. ' +
                     'El **N° de planilla** y el de la **planilla anexa** no pueden ser uno que ya usaste en otra cuenta **del mismo contrato**, y la anexa no puede llevar el mismo número de la planilla. La app te avisa apenas lo escribes.\n' +
                     'Tampoco se puede subir el **mismo PDF** de otra cuenta del mismo contrato: al subirlo te dice en qué cuenta ya lo usaste.\n' +
                     'Si empiezas un **contrato nuevo** y la planilla del mes en que terminó el anterior también cubre este periodo, sí puedes usarla.'; } },
          { texto: '¿Qué pasa si se me va la señal?', responde: function () {
              return 'Nada se pierde: lo escrito queda en este teléfono y cada PDF que subes queda guardado al instante. Vuelve a entrar y sigues donde ibas.'; } },
          { texto: '¿Cuál es el siguiente paso?', responde: function () {
              return 'Cuando termines, ve a **ESTADO DE CUENTA** y toca **REPORTAR CUENTA**. Hasta que no la reportes, tu supervisor(a) no la ve. ' +
                     'Si dejaste algo pendiente, antes de reportar toca **EDITAR CUENTA**.'; } }
        ]
      };
    },

    seguimiento: function () {
      var S = seg(), a = cuentaActual(S);
      var t = 'Aquí ves dónde va cada cuenta, en cinco pasos: ingresada, aprobada, orden, egreso y pagada. ';
      if (a && window.SEGUIMIENTO._detalle) t += window.SEGUIMIENTO._detalle(a)[1] + ' ';
      if (S && (S.acciones || []).length && window.SEGUIMIENTO._accion) {
        var ac = window.SEGUIMIENTO._accion(S.acciones[0]);
        t += '**Ahora te toca:** ' + ac[0] + '.';
      }
      if (S && S.habil && S.habil.ok === false && S.habil.motivo) t += ' ' + S.habil.motivo;
      return {
        guia: t,
        filas: function () { var s = seg(); return s ? s.cuentas || [] : []; },
        medidas: [
          { titulo: 'Valor del contrato', calcula: function () { var s = seg(); return s && s.valorFinal ? pesos(s.valorFinal) : null; } },
          { titulo: 'Pagado', calcula: function () { var s = seg(); return s ? pesos(s.pagado) : null; } },
          { titulo: 'En trámite', calcula: function () { var s = seg(); return s ? pesos(s.enTramite) : null; } },
          { titulo: 'Por pagar', calcula: function () { var s = seg(); return s ? pesos(s.porPagar) : null; } }
        ],
        botones: [
          { texto: '¿Qué me toca hacer?', responde: function () {
              var s = seg();
              if (!s || !(s.acciones || []).length) return 'Por ahora nada: tu cuenta está en manos de la Alcaldía. Te avisamos cuando cambie.';
              return s.acciones.map(function (x) { var q = window.SEGUIMIENTO._accion(x); return '**' + q[0] + '.** ' + q[1]; }).join('\n\n'); } },
          { texto: '¿Cuánto me han pagado?', responde: function () {
              var s = seg();
              if (!s) return 'Todavía no cargó tu estado de cuenta.';
              var pagadas = (s.cuentas || []).filter(function (c) { return c.estado === 'PAGADA'; }).length;
              return 'Llevas **' + pagadas + (pagadas === 1 ? ' cuenta pagada' : ' cuentas pagadas') + '** por ' + pesos(s.pagado) +
                     (s.netoPagado ? ' (neto girado a tu cuenta: ' + pesos(s.netoPagado) + ')' : '') + '.\n' +
                     'En trámite: ' + pesos(s.enTramite) + '. Te falta por cobrar: ' + pesos(s.porPagar) + '.'; } },
          { texto: '¿Por qué me la devolvieron?', responde: function () {
              var s = seg(), d = [];
              (s ? s.cuentas || [] : []).forEach(function (c) { (c.devoluciones || []).forEach(function (x) { d.push({ n: c.informe, x: x }); }); });
              if (!d.length) return 'Ninguna de tus cuentas tiene devoluciones registradas.';
              var u = d[d.length - 1];
              return 'La última devolución fue en la cuenta ' + u.n + (u.x.fecha ? ', el ' + u.x.fecha : '') +
                     (u.x.quien ? ', por ' + nombre(u.x.quien) : '') + ':\n«' + (u.x.motivo || 'sin motivo escrito') + '»\n' +
                     'Corrígela en **CORREGIR CUENTA** y vuelve a reportarla eligiendo **CORRECCIÓN**.'; } },
          { texto: '¿Cómo saco mi certificación?', responde: function () {
              var l = (window.CONTRATISTA_CANDADO && window.CONTRATISTA_CANDADO.contratos()) || [];
              return 'Baja hasta **CERTIFICACIÓN CONTRATO** y toca **Generar certificación**: se abre aquí mismo para verla, descargarla o imprimirla, con su código y su QR.\n' +
                     (l.length > 1 ? 'Tienes **' + l.length + ' contratos**: antes de generarla escoge de cuál (el actual o uno anterior, aunque ya haya terminado).\n'
                                   : 'Si tienes más de un contrato con la Alcaldía, ahí mismo escoges de cuál (el actual o uno anterior).\n') +
                     'Si el contrato tuvo **cesión**, la certificación lo dice: al **cedente** le certifica su parte (hasta el día antes de la cesión y por el valor que le correspondió) y al **cesionario** desde el día en que empezó, con su propio valor. Cada uno la saca desde su app.'; } },
          { texto: '¿Quién me atiende?', responde: quienMeAtiende }
        ]
      };
    },

    avisos: function () {
      var ar = ctx().arranque || {};
      var n = K.piezas.buzon ? K.piezas.buzon.noLeidos() : ((ar.avisos && ar.avisos.noLeidos) || 0);
      return {
        guia: 'Aquí queda **todo lo que te hemos avisado**, aunque el aviso del teléfono se haya perdido. ' +
              (n ? 'Tienes ' + n + (n === 1 ? ' sin leer. ' : ' sin leer. ') : 'No tienes avisos sin leer. ') +
              'Si un aviso es de tu cuenta, al tocarlo te lleva a ella.',
        botones: [
          { texto: '¿Por qué no me llegan al teléfono?', responde: GUIAS.inicio().botones[3].responde }
        ]
      };
    },

    proceso: function () {
      var c = contrato();
      var t = 'Aquí está tu contrato completo: plazo, valor, respaldos presupuestales y tus obligaciones. ';
      if (!c.yaDiligenciado) t += '**Te faltan datos obligatorios**: toca el botón de abajo y llénalos con tu clausulado y tu acta de inicio. Sin ellos no puedes radicar ni reportar tus cuentas.';
      else t += 'Si algo no coincide con tu acta de inicio, corrígelo con el botón de abajo.';
      return {
        guia: t,
        botones: [
          { texto: '¿Cuántas obligaciones tengo?', responde: function () {
              var o = (contrato().obligaciones || []).length;
              return o ? 'Tu contrato tiene **' + o + ' obligaciones**. En cada cuenta tienes que contar qué hiciste en cada una.' : 'No encontramos obligaciones cargadas en tu contrato. Avísale a Contratación.'; } },
          { texto: '¿Cómo escribo el RP?', responde: function () {
              return 'Solo los **últimos dígitos**, los que van después de los ceros. Si tu RP es 2026000087, escribes 87: el año y los ceros los pone el sistema.'; } },
          { texto: '¿Quién me supervisa?', responde: function () {
              var c2 = contrato();
              return c2.supervisor ? 'Te supervisa **' + nombre(c2.supervisor) + '**' + (c2.secretaria ? ', de ' + nombre(c2.secretaria) : '') + '.' : 'Tu contrato no tiene supervisor(a) registrado.'; } }
        ]
      };
    },

    personales: function () {
      return {
        guia: 'Estos datos salen impresos en los formatos de tus cuentas. Revisa sobre todo el **número de cuenta y el banco**: un error ahí devuelve el pago. ' +
              'El nombre y el documento los cambia Contratación. Lo demás lo corriges tú y queda al día en todos tus contratos.',
        botones: [
          { texto: '¿Por qué importa el correo?', responde: function () {
              return 'A tu correo personal llegan la **orden de pago** y el **comprobante de pago**. Usa uno tuyo, no el institucional.'; } },
          { texto: 'Cambié mi correo: ¿y mis carpetas de Drive?', responde: function () {
              return 'Pasan solas al **correo nuevo** en unos minutos: se comparten las carpetas de las cuentas que aún no han reportado el **plan de pagos**, y el correo anterior deja de verlas. ' +
                     'Para abrirlas en Drive el correo debe tener **cuenta de Google**; si no la tiene, Contratación recibe el aviso. En la app sigues viendo tus documentos igual.'; } },
          { texto: '¿Por qué sale un campo en rojo?', responde: function () {
              return 'La app revisa antes de guardar: el **teléfono** son 10 dígitos y empieza por 3, el **correo** tiene que estar bien escrito, el **número de cuenta** tiene de 7 a 16 dígitos, el **municipio** se elige de la lista y la **fecha de nacimiento** es de mayor de edad. Corrige lo marcado en rojo y vuelve a tocar **Guardar cambios**.'; } },
          { texto: 'Mi cuenta empieza por cero', responde: function () {
              return 'Escríbelo con el cero: el campo lo respeta. Sin ese cero el banco rechaza la transferencia.'; } },
          { texto: '¿Cómo cambio mi foto?', responde: function () {
              return 'Menú de tu perfil (arriba a la derecha) → **Foto de perfil**. La misma foto la ven tu supervisor(a) y las demás oficinas.'; } }
        ]
      };
    },

    comunicaciones: function () {
      return {
        guia: 'Aquí pides a Comunicaciones fotos, video, piezas gráficas o publicaciones para tu secretaría. Se pide con **7 días de antelación** (desde hoy + 7); si el día que eliges ya tiene muchas solicitudes, te pedimos elegir otro (puedes dejarlo igual). Tu contrato tiene que estar **activo**. Abajo ves tus solicitudes y quién las atiende.',
        botones: [
          { texto: '¿Qué datos piden?', responde: function () {
              return 'Nombre del evento, fecha y hora de inicio y fin, lugar, qué necesitas (foto, video, pieza, publicación) y los detalles. Mientras más claro, mejor sale.'; } }
        ]
      };
    },

    tesoreria: function () {
      return {
        guia: 'Aquí le preguntas a Tesorería por el pago de una cuenta. Se puede cuando la cuenta ya tiene **egreso** o está **pagada** y han pasado **3 días hábiles**. La respuesta te llega aquí mismo.',
        botones: [
          { texto: '¿Por qué no me deja preguntar?', responde: function () {
              return 'Porque tu cuenta todavía no tiene egreso, o no han pasado 3 días hábiles desde él. Mira en **ESTADO DE CUENTA** en qué paso va.'; } }
        ]
      };
    },

    /* 26/09 · SOLICITUD CONTRATACIÓN */
    contratacion: function () {
      var D = window.SOLCON && window.SOLCON.datos ? window.SOLCON.datos() : null;
      var L = (D && D.lista) || [];
      var sin = L.filter(function (x) { return x.tipo !== 'GESTION' && x.estado !== 'RESPONDIDA'; }).length;
      var resp = L.filter(function (x) { return x.estado === 'RESPONDIDA'; }).length;
      var gest = L.reduce(function (n, x) { return n + ((x.gestiones && x.gestiones.length) || 0); }, 0);
      return {
        guia: 'Aquí le recuerdas o le pides a Contratación un trámite de tu contrato: **adición, cesión, modificación o corrección** y **suspensión**. ' +
              (L.length ? 'Tienes **' + L.length + '** en total: ' + sin + ' sin responder, ' + resp + ' respondidas y ' + gest + (gest === 1 ? ' gestión registrada' : ' gestiones registradas') + '. ' : '') +
              'La respuesta y las gestiones te llegan como notificación y quedan aquí.',
        botones: [
          { texto: '¿Qué es una gestión?', responde: function () {
              return 'Algo que Contratación **hizo** por tu contrato (te atendió, envió un documento, tramitó tu adición). La registran para que tengas el rastro aquí, aunque no hayas pedido nada.'; } },
          { texto: '¿Puedo pedir dos veces lo mismo?', responde: function () {
              return 'No mientras la primera siga sin respuesta: se tramita una solicitud por trámite. Cuando Contratación responda, puedes hacer otra.'; } },
          { texto: '¿Y si no tengo acceso a la app?', responde: function () {
              return 'Desde la entrada, cuando tu contrato está inactivo o todavía no estás registrado, la app te pregunta si ya aceptaste el contrato en el SECOP II y te deja pedir el acceso. Esa solicitud también la ves aquí.'; } }
        ]
      };
    },

    comunicados: function () {
      var I = window.INSTITUCIONAL;
      var n = I && I.noLeidos ? I.noLeidos() : 0;
      return {
        guia: 'Lo que te informan la Alcaldía, Contratación, Contabilidad, Tesorería y tu supervisor(a). ' +
              (n ? 'Tienes **' + n + (n === 1 ? ' sin leer' : ' sin leer') + '**. ' : '') +
              'Si un comunicado trae documentos, tócalo y usa **Ver documento**: se abre aquí mismo, con zoom, descarga e impresión.',
        botones: [
          { texto: '¿Qué documentos se pueden ver?', responde: function () {
              return 'PDF e imágenes se ven directo. Word, Excel y PowerPoint se muestran convertidos a PDF, y **Descargar** te baja el archivo original.'; } }
        ]
      };
    },

    directorio: function () {
      return {
        guia: 'Dónde queda cada dependencia de la Alcaldía, con su correo y su teléfono. Toca el WhatsApp o el teléfono para escribir o llamar de una.',
        botones: []
      };
    },

    tutoriales: function () {
      return {
        guia: 'Videos cortos de cada paso de la app. En el celular se ven como Shorts y en el computador como video. Dale me gusta y deja tu pregunta en los comentarios: el desarrollador te responde.',
        botones: [
          { texto: '¿Cuál veo primero?', responde: function () {
              return 'Empieza por el **1 · Entra a la app** y sigue en orden: en **Sigue con** está el próximo que te falta.'; } },
          { texto: '¿Cómo paso al siguiente?', responde: function () {
              return 'En el celular **desliza hacia arriba** sobre el título o toca **Siguiente**. En el computador, elige uno de la columna **Siguientes**.'; } }
        ]
      };
    },

    sitios: function () {
      return {
        guia: 'Los sitios que usas para tu contrato: SECOP II (donde subes el plan de pagos), SIA Observa, la página de la Alcaldía, Small PDF y la DIAN.',
        botones: [
          { texto: '¿Necesito Small PDF para unir mi cuenta?', responde: function () {
              return 'Ya no. En **ESTADO DE CUENTA → Mi cuenta Drive** toca **UNIFICAR Y DESCARGAR**: la app une los documentos de tu cuenta aprobada en un solo PDF, en el orden de la guía y con el nombre listo.'; } }
        ]
      };
    },

    /* 26/10 · UNIFICAR Y DESCARGAR (planpagos.js) */
    unificar: function () {
      return {
        guia: 'Tu cuenta en **un solo PDF**, en el orden de la guía del plan de pagos. Revisa la lista: puedes **quitar** un documento, **subirlo o bajarlo**, **girarlo** o poner un **Excel vertical u horizontal**. Cuando todos digan listo, toca **UNIFICAR Y DESCARGAR**: baja con el nombre de tu cuenta, listo para el SECOP II.',
        botones: [
          { texto: '¿Qué hago con el PDF?', responde: function () {
              return 'Súbelo al **Plan de pagos** del SECOP II, **valida la planilla** de aportes y toma **«Enviar a la entidad»**. Después vuelve a ESTADO DE CUENTA y toca **REPORTAR PLAN DE PAGOS**.'; } },
          { texto: 'Un documento dice «Tiene clave»', responde: function () {
              return 'Ese PDF está protegido con contraseña y no se puede unir. Ábrelo, guárdalo sin clave y súbelo de nuevo en tu cuenta (o pídeselo a quien te lo dio).'; } },
          { texto: '¿Por qué un archivo sale sin marcar al final?', responde: function () {
              return 'Porque está en tu carpeta pero **no está en la guía** del plan de pagos. Márcalo solo si te lo pidieron.'; } },
          { texto: '¿Se guarda el orden que puse?', responde: function () {
              return 'Sí, en este teléfono y para esta cuenta. **Orden de la guía** lo deja como al principio.'; } }
        ]
      };
    },

    /* 06/10 · MIS REGISTROS: dónde descargo lo que hice */
    misregistros: function () {
      return {
        guia: 'Aquí están **todas tus cuentas** del contrato: el periodo, lo cobrado, el estado, la orden de pago y el egreso. Descárgalas en **PDF** (una cuenta por bloque, con o sin las actividades) o en **Excel** (una fila por cuenta).',
        botones: [
          { texto: '¿Cómo las descargo?', responde: function () {
              return 'Toca **Descargar PDF** o **Descargar Excel**. Si quieres que el PDF traiga lo que escribiste en cada obligación, marca **Incluir las actividades** antes.'; } },
          { texto: '¿Y los documentos de cada cuenta?', responde: function () {
              return 'Cada documento (informe de supervisión, orden de pago, egreso…) está en **ESTADO DE CUENTA → Mi cuenta Drive**. Al descargarlo baja con el mismo nombre que tiene en Drive.'; } }
        ]
      };
    }
  };

  /* ══════════════ montar ══════════════ */

  var TITULOS = {
    inicio: 'Tu inicio', borrador: 'BORRADOR ACTIVIDADES', borradorObligacion: 'Tu obligación',
    cuenta: 'INGRESAR CUENTA', seguimiento: 'ESTADO DE CUENTA', avisos: 'MIS NOTIFICACIONES',
    proceso: 'DATOS DEL CONTRATO', personales: 'DATOS PERSONALES', comunicaciones: 'SOLICITUD A COMUNICACIONES',
    tesoreria: 'SOLICITUD TESORERÍA', contratacion: 'SOLICITUD CONTRATACIÓN', comunicados: 'COMUNICADOS', directorio: 'DIRECTORIO INSTITUCIONAL',
    tutoriales: 'TUTORIALES DE USO', sitios: 'SITIOS WEB', misregistros: 'MIS REGISTROS', unificar: 'UNIFICAR Y DESCARGAR'
  };

  /** La ayuda de una vista. extra: lo que la vista añade (sus cifras). */
  function montar(vista, extra) {
    if (!K.piezas.insights) return;
    var g = GUIAS[vista];
    if (!g) return;
    /* la guía se calcula AL ABRIR, no al montar: así habla de lo que hay
       en pantalla en ese momento (el estado de cuenta llega después). */
    var cfg = {
      clave: vista,   /* 24/10 · el asistente sabe en qué vista está (preguntas frecuentes) */
      vista: (extra && extra.vista) || TITULOS[vista] || vista,
      guia: function () { return g().guia; },
      botones: [],
      alto: false
    };
    var base = g();
    cfg.alto = !!base.alto;
    cfg.botones = base.botones || [];
    if (base.filas) { cfg.filas = base.filas; cfg.medidas = base.medidas; }
    if (extra) {
      if (extra.filas) { cfg.filas = extra.filas; cfg.medidas = extra.medidas; cfg.filtros = extra.filtros; }
      if (extra.botones) cfg.botones = extra.botones.concat(cfg.botones);
      if (extra.guia) { var gg = extra.guia; cfg.guia = function (f) { return (typeof gg === 'function' ? gg(f) : gg) + '\n\n' + g().guia; }; }
      if (extra.alto !== undefined) cfg.alto = extra.alto;
    }
    K.piezas.insights.montar(cfg);
  }

  window.AYUDA = {
    configurar: function (fn) { if (typeof fn === 'function') CTX = fn; },
    montar: montar,
    tiene: function (v) { return !!GUIAS[v]; },
    _guias: GUIAS
  };
}());
