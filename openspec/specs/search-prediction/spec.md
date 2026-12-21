# search-prediction Specification

## Purpose

Define cómo el shell aprende en el dispositivo qué destinos abre cada persona y con qué búsquedas, y cómo prepara el destino probable antes de que se abra sin cargar de más la red ni el backend compartido.

## Requirements

### Requirement: Aprendizaje en el dispositivo
El shell SHALL aprender en el propio dispositivo qué destinos abre la persona y con qué búsqueda llegó a ellos, con más peso para lo reciente y frecuente. Solo SHALL contar las navegaciones de la persona hacia rutas marcadas para prepararse; ir atrás o adelante MUST NOT contar. El historial SHALL estar acotado, lo que no se repite SHALL caducar y nada de él MUST salir del dispositivo.

#### Scenario: Abrir un destino tras una búsqueda enseña al predictor la búsqueda y el destino
- **WHEN** se busca «disgr» y se abre el podcast que aparece
- **THEN** el predictor cuenta una visita a ese podcast y asocia la búsqueda con él, y volver atrás no suma otra visita

#### Scenario: Lo que no se repite pierde peso y acaba caducando
- **WHEN** pasa una semana sin volver a abrir un destino visitado
- **THEN** su peso queda en la mitad, y tras unos 30 días sin visitas sale del historial

#### Scenario: El historial del predictor no crece sin límite
- **WHEN** se abren más destinos distintos que el máximo del historial
- **THEN** se conservan los de más peso y el historial guardado no supera el máximo

### Requirement: Señales de intención, búsqueda e historial
El shell SHALL preparar un destino cuando una señal indique que probablemente se abrirá: la intención sobre su enlace (pulsarlo con ratón, lápiz o el dedo, o detenerse en él con el foco), una búsqueda que deja un único resultado o que antes llevó a él con una probabilidad estimada de al menos el 60 %, o, con el buscador vacío, su peso en el historial. Sin un destino claramente probable MUST NOT preparar nada.

#### Scenario: Pulsar un enlace prepara su destino antes de soltarlo
- **WHEN** se pulsa el enlace a un podcast con ratón o lápiz
- **THEN** su remote y sus datos se empiezan a pedir antes de soltarlo, con prioridad normal

#### Scenario: Un toque en pantalla prepara su destino, pero cuenta como prefetch especulativo
- **WHEN** se toca con el dedo el enlace a un podcast, que también puede ser el inicio de un scroll por la lista
- **THEN** se prepara con prioridad normal y gasta budget, y con el budget agotado o con ahorro de datos no se prepara

#### Scenario: Detenerse con el foco en un enlace prepara su destino
- **WHEN** el foco del teclado se queda al menos 300 ms en el enlace a un podcast
- **THEN** se prepara ese podcast, y los enlaces por los que el foco solo pasa no se preparan

#### Scenario: Una búsqueda con un único resultado prepara ese resultado
- **WHEN** un texto que llega entero de una vez deja un único resultado y pasan 400 ms sin cambios en el buscador
- **THEN** se prepara ese resultado

#### Scenario: Repetir una búsqueda que ya llevó a un destino lo prepara
- **GIVEN** una búsqueda que llevó varias veces al mismo podcast
- **WHEN** se vuelve a escribir el principio de esa búsqueda y quedan varios resultados
- **THEN** se prepara ese podcast y ninguno de los demás

#### Scenario: Una búsqueda sin un destino claramente probable no prepara nada
- **WHEN** una búsqueda deja varios resultados y ninguno alcanza el 60 % de probabilidad estimada
- **THEN** no se prepara ninguno

#### Scenario: Con el buscador vacío se preparan los destinos más consultados
- **GIVEN** un historial con varios destinos
- **WHEN** se abre la vista principal con el buscador vacío
- **THEN** se preparan como mucho los dos destinos de más peso que tengan cada uno al menos el 30 % del peso total

### Requirement: Prefetch acotado
La preparación SHALL ser acotada. MUST NOT ocurrir sin conexión ni con la app oculta. Con ahorro de datos o red 2G solo SHALL prepararse lo que se pulsa con ratón o lápiz. SHALL tener como mucho 8 prefetch especulativos de red seguidos, de uno en uno, y recuperar uno por minuto; no cuentan los de un enlace pulsado con ratón o lápiz. Los del historial SHALL esperar un tiempo aleatorio de entre 1 y 5 s. Cambiar la búsqueda o la vista SHALL cancelar el que aún no ha empezado.

#### Scenario: Sin conexión no se prepara nada
- **WHEN** no hay conexión y se pulsa un enlace o una búsqueda deja un único resultado
- **THEN** no se hace ninguna petición para preparar destinos

#### Scenario: Con ahorro de datos o red 2G solo se prepara lo que se pulsa
- **WHEN** el navegador indica ahorro de datos o una red 2G
- **THEN** ni el foco, ni las búsquedas, ni el historial, ni un toque en pantalla preparan destinos, y pulsar un enlace con ratón o lápiz sí lo prepara

#### Scenario: Los prefetch especulativos tienen un máximo seguido y se recuperan con el tiempo
- **WHEN** las señales piden más prefetch especulativos de los que quedan
- **THEN** se hacen 8 seguidos como mucho, uno detrás de otro; pulsar un enlace con ratón o lápiz sigue preparando su destino, y al minuto se puede hacer uno más

#### Scenario: Los prefetch desde el historial esperan un tiempo aleatorio
- **WHEN** se abre la vista principal con el buscador vacío y un historial
- **THEN** el prefetch empieza tras una espera aleatoria de entre 1 y 5 s, y no antes

#### Scenario: Cambiar la búsqueda o la vista cancela el prefetch pendiente
- **WHEN** hay un prefetch programado que aún no ha empezado y la búsqueda cambia o se navega a otra vista
- **THEN** ese prefetch no se hace

### Requirement: Destino preparado sin esperas
Abrir un destino ya preparado SHALL mostrarlo con sus datos sin esperar a la red y sin el aviso de carga de su remote.

#### Scenario: Una predicción acertada abre el detalle sin esperar a la red
- **GIVEN** una búsqueda que deja un único podcast, y su preparación terminada
- **WHEN** la red deja de responder y se abre ese podcast
- **THEN** el detalle muestra sus episodios sin aviso de carga y sin pedir nada más, y las métricas de prefetch cuentan un acierto
