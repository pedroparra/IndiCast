# Enunciado de partida

> **Reconstruido, pendiente de validar.** No tenemos el texto original de la prueba. Esto se ha reconstruido a partir del enunciado público conocido de la prueba "Podcaster". Cuando tengamos el original, se sustituye y se revisan las specs que dependan de él.

## Aplicación

SPA para escuchar podcasts musicales, con tres vistas y navegación en cliente sin `#` en las URLs.

### Cabecera (todas las vistas)

- Título de la aplicación, que enlaza a la vista principal.
- Indicador visual en la esquina superior derecha mientras se navega o se cargan datos.

### Vista principal — `/`

- Lista de los 100 podcasts más populares de música, según Apple:
  `https://itunes.apple.com/us/rss/toppodcasts/limit=100/genre=1310/json`
- La lista se guarda en el cliente y solo se vuelve a pedir si ha pasado más de un día desde la última petición.
- Filtro inmediato por título y autor, con el número de resultados.
- Al pulsar un podcast se navega a su detalle.

### Detalle de podcast — `/podcast/{podcastId}`

- Barra lateral: imagen, título, autor y descripción.
- Sección principal: número de episodios y lista con título, fecha de publicación y duración.
- Al pulsar un episodio se navega a su detalle.
- Datos: `https://itunes.apple.com/lookup?id={podcastId}&media=podcast&entity=podcastEpisode&limit=20`
- El detalle se guarda en el cliente y solo se vuelve a pedir si ha pasado más de un día.

### Detalle de episodio — `/podcast/{podcastId}/episode/{episodeId}`

- La misma barra lateral; la imagen, el título y el autor enlazan al detalle del podcast.
- Sección principal: título, descripción (interpretando su HTML) y reproductor de audio nativo.

## Requisitos técnicos

- Modo desarrollo: assets sin minimizar. Modo producción: assets concatenados y minimizados.
- Si hay problemas de CORS, se puede usar un proxy como `allorigins.win`.
- Se valoran los tests y un README con instrucciones.

## Más allá del enunciado

No vienen del enunciado; responden a lo que nos contaron del equipo:

- Arquitectura de microfrontends.
- Presupuestos de bundle controlados en CI.
- Detección y atribución de peticiones duplicadas.
- Observabilidad con Sentry.
- Design system de Web Components, independiente de framework.
- Pensada primero para PDA: pantallas de 360 px, teclado físico y conectividad irregular.
