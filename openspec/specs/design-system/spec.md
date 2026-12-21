# design-system Specification

## Purpose

Define los componentes y estilos compartidos por todos los microfrontends, de forma que cualquier MFE, esté escrito en el framework que esté, ofrezca la misma experiencia accesible y apta para móviles sin descargar el design system más de una vez.

## Requirements

### Requirement: Componentes independientes del framework
Los componentes del design system SHALL funcionar en cualquier página mediante APIs estándar del navegador, sin depender de un framework de UI, y registrarlos más de una vez en la misma página MUST NOT producir errores.

#### Scenario: Los componentes funcionan en una página sin framework
- **WHEN** se abre la página de demostración, que no carga ningún framework de UI
- **THEN** el buscador responde al atajo «/» y la tabla se ordena al pulsar una cabecera

#### Scenario: Registrar los componentes dos veces no falla
- **WHEN** los componentes se registran dos veces en la misma página
- **THEN** el segundo registro se ignora sin errores y los componentes siguen funcionando

### Requirement: Mejora progresiva sobre HTML nativo
Cada componente SHALL mejorar HTML nativo que ya es usable sin él. Mientras los componentes no se hayan registrado, el contenido MUST seguir visible y operable.

#### Scenario: El contenido funciona antes de que carguen los componentes
- **WHEN** la página se pinta antes de registrar los componentes
- **THEN** el campo de búsqueda admite texto y la tabla muestra todas sus filas, y al registrarlos se añaden sus mejoras sin recrear el contenido

### Requirement: Búsqueda con teclado físico y entrada rápida
El buscador SHALL ofrecer un atajo de teclado para llevar el foco a él, que MUST poder desactivarse o cambiarse, y SHALL distinguir de la escritura manual las ráfagas de teclas terminadas en Intro, como las de un dispositivo que teclea un código de golpe.

#### Scenario: Pulsar «/» lleva el foco al buscador
- **WHEN** el foco no está en un campo editable y se pulsa «/»
- **THEN** el foco pasa al campo de búsqueda y «/» no se escribe

#### Scenario: «/» se escribe con normalidad dentro de un campo de texto
- **WHEN** el foco está en un campo editable y se pulsa «/»
- **THEN** se escribe «/» y el foco no se mueve

#### Scenario: Una ráfaga de teclas terminada en Intro se distingue de la escritura manual
- **WHEN** llega al buscador una ráfaga de al menos 4 caracteres, con menos de 35 ms entre teclas, terminada en Enter
- **THEN** el componente emite un evento con el código completo, el campo muestra exactamente ese código, y la misma secuencia tecleada a ritmo humano no emite nada

#### Scenario: Una ráfaga que contiene «/» no activa el atajo
- **WHEN** el foco está fuera del buscador y llega en una ráfaga un código que contiene «/», como `AB/2026/CD`
- **THEN** el atajo no se activa a mitad de la ráfaga y no se emite un código incompleto

#### Scenario: El atajo de teclado se puede desactivar
- **WHEN** la página desactiva el atajo del buscador o lo cambia por otra tecla
- **THEN** «/» deja de mover el foco, y el campo anuncia a las tecnologías de apoyo el atajo vigente, si lo hay

### Requirement: Tablas ordenables accesibles
Una tabla ordenable SHALL permitir ordenar sus filas por una columna desde un botón en su cabecera, indicar el orden con `aria-sort` y anunciar el resultado una sola vez.

#### Scenario: Ordenar una columna lo indica en su cabecera y lo anuncia
- **WHEN** se pulsa el botón de cabecera de una columna ordenable
- **THEN** las filas se ordenan de forma ascendente por el valor de esa columna (numérico o de fecha si así se declara), solo esa cabecera indica el orden con `aria-sort`, un único mensaje de estado anuncia la columna, el sentido y el número de filas, y una segunda pulsación invierte el orden

#### Scenario: Ordenar conserva las filas existentes
- **WHEN** se ordena una tabla
- **THEN** las filas son los mismos elementos que antes, en otro orden, y el foco sigue en el botón pulsado

### Requirement: Alternativas sin conexión
Los componentes que dependen de la red SHALL seguir mostrando información útil cuando esta falla, y el estado de la conexión SHALL anunciarse, también cuando la red es simulada.

#### Scenario: Una portada que no carga muestra las iniciales
- **WHEN** la imagen de una portada no se puede cargar
- **THEN** se oculta la imagen rota y se muestran las iniciales del título sobre un color derivado del propio título

#### Scenario: El indicador de conexión cambia al perder la red
- **WHEN** el navegador pierde la conexión y después la recupera
- **THEN** el indicador muestra «Sin conexión» y luego «En línea», expuesto como mensaje de estado

#### Scenario: El indicador de conexión dice cuándo la red es simulada
- **WHEN** el indicador recibe que la red se simula lenta y después sin conexión
- **THEN** muestra «Red lenta (simulada)» y luego «Sin conexión (simulada)», con el icono de sin conexión solo en el segundo, expuesto como mensaje de estado

### Requirement: Antigüedad de los datos visible
El design system SHALL mostrar la antigüedad de un dato en texto relativo en español, actualizado sin intervención, con un único temporizador para toda la página.

#### Scenario: La antigüedad se muestra en texto relativo y se actualiza sola
- **WHEN** un componente de antigüedad recibe una fecha de hace 3 minutos y pasa un minuto más
- **THEN** muestra «hace 3 minutos» y después «hace 4 minutos», con la fecha exacta en el atributo `datetime` de un elemento `<time>`

#### Scenario: Todas las antigüedades comparten un temporizador
- **WHEN** hay varios componentes de antigüedad en la página
- **THEN** se actualizan con un único temporizador, que se detiene cuando ya no queda ninguno en la página

### Requirement: Accesibilidad de base
Los tokens y estilos del design system SHALL garantizar contraste AA, objetivos táctiles de al menos 44 px y un indicador de foco visible que la cabecera fija no tape.

#### Scenario: Los colores del design system cumplen el contraste AA
- **WHEN** se comprueban los pares de texto y fondo declarados en los tokens
- **THEN** cada par alcanza al menos 4,5:1, o 3:1 si es texto grande o un indicador no textual

#### Scenario: Los controles miden al menos 44 px
- **WHEN** se renderizan en un móvil la página de demostración y el shell
- **THEN** cada enlace, botón y campo interactivo mide al menos 44 × 44 px

#### Scenario: El foco del teclado siempre es visible
- **WHEN** se recorre con el teclado, hacia delante y hacia atrás, la página de demostración con scroll bajo la cabecera fija
- **THEN** cada control enfocado muestra un contorno de foco de al menos 3 px, de tinta sobre fondo claro o amarillo sobre la cabecera oscura, y la cabecera no lo tapa

### Requirement: Carga única desde el shell
El shell SHALL cargar el design system una sola vez para todos los microfrontends, sin bloquear el primer render, y los remotes MUST NOT empaquetar su código.

#### Scenario: Un remote no empaqueta el design system
- **WHEN** se genera el build de producción de un remote
- **THEN** su JavaScript no contiene el código del design system

#### Scenario: El primer render no espera al design system
- **WHEN** se carga el shell y el código de los componentes tarda en llegar
- **THEN** la cabecera y el contenido se pintan antes, y los componentes se activan al llegar su código

### Requirement: Diseño en pantallas anchas
Con un viewport ancho, el contenido SHALL ocupar una columna centrada de 72rem como máximo, con la cabecera y la navegación alineadas con ella. Las vistas SHALL adaptarse al ancho de su contenedor: el catálogo en columnas, en el mismo orden que recorre el teclado, y las respuestas del resumen de la página de rendimiento de dos en dos. Ninguna vista MUST hacer scroll horizontal entre 320 y 1920 px de ancho.

#### Scenario: En una pantalla ancha, el contenido se centra y la cabecera se alinea con él
- **WHEN** se abren el catálogo y el detalle de un podcast con un viewport de 1280 px
- **THEN** el contenido de ambas vistas ocupa la misma columna centrada de 72rem como máximo, y la marca de la cabecera y el primer enlace de la navegación empiezan dentro de esa columna

#### Scenario: En una pantalla ancha, el catálogo reparte los podcasts en columnas sin cambiar su orden
- **WHEN** se abre el catálogo con un viewport de 1280 px
- **THEN** los tres primeros podcasts comparten fila, de izquierda a derecha en el orden de la lista, el cuarto queda bajo el primero, y a 360 px la lista vuelve a una sola columna

#### Scenario: En una pantalla ancha, la página de rendimiento coloca sus bloques en dos columnas
- **WHEN** se abre `/rendimiento` con un viewport de 1280 px
- **THEN** las cuatro respuestas del resumen van de dos en dos, en el orden en que se leen, el detalle técnico ocupa el ancho entero, y a 360 px todos los bloques van uno debajo de otro

#### Scenario: Las cifras de las tablas de rendimiento quedan bajo su cabecera
- **WHEN** se abre `/rendimiento` con un viewport de 1280 px y se despliega su detalle técnico
- **THEN** en cada columna numérica de sus tablas, la cabecera y las cifras se alinean por la derecha

#### Scenario: Ninguna vista hace scroll horizontal entre 320 y 1920 px
- **WHEN** se abren el catálogo, el detalle de un podcast, el de un episodio y `/rendimiento` a 320, 768, 1280 y 1920 px de ancho
- **THEN** ninguna página es más ancha que el viewport

### Requirement: Iconos ligeros
El design system SHALL ofrecer iconos SVG embebidos en su CSS, sin peticiones propias, que tomen el color del texto del elemento que los lleva y que se vean con colores forzados. Los iconos SHALL ser decorativos: el nombre accesible de cada control sale de su texto, nunca del icono.

#### Scenario: Los iconos no hacen peticiones y siguen el color del texto
- **WHEN** se abre el catálogo y el buscador muestra su lupa
- **THEN** ninguna petición descarga un icono, y la lupa se pinta con el color del texto de su campo

#### Scenario: Con colores forzados los iconos se ven
- **WHEN** se ven «Volver», «Reintentar» y el estado «Sin conexión» con colores forzados, en esquema claro y en oscuro
- **THEN** cada icono contrasta al menos 3:1 con el fondo sobre el que está

#### Scenario: Los iconos no cambian el nombre accesible
- **WHEN** se leen con el árbol de accesibilidad «Volver al podcast» y «Reintentar», que llevan icono
- **THEN** su nombre accesible es solo su texto

### Requirement: Movimiento breve y opcional
Las animaciones del design system SHALL ser breves y SHALL desaparecer con movimiento reducido: las vistas aparecen con un fundido de 200 ms como mucho, y el brillo de los esqueletos solo existe sin la preferencia de movimiento reducido y se para solo antes de 5 s.

#### Scenario: Las vistas aparecen con un fundido breve
- **WHEN** aparece la lista del catálogo tras cargar sus datos
- **THEN** lo hace con un fundido de 200 ms o menos

#### Scenario: El brillo de los esqueletos se para solo
- **WHEN** el catálogo tarda en cargar sin la preferencia de movimiento reducido
- **THEN** el brillo del esqueleto recorre las formas y se detiene antes de 5 s, aunque los datos sigan sin llegar

#### Scenario: Con movimiento reducido no hay fundido ni brillo
- **WHEN** con la preferencia de movimiento reducido se abre el catálogo mientras cargan sus datos
- **THEN** el esqueleto se ve sin brillo y la lista aparece sin fundido
