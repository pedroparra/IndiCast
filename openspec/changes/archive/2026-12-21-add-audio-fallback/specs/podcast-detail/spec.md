## MODIFIED Requirements

### Requirement: Detalle de episodio
El detalle de un episodio SHALL mostrar la misma barra lateral, cuya portada, título y autor enlazan al detalle del podcast, y una sección principal con el título del episodio, un reproductor de audio nativo y su descripción. El reproductor SHALL NOT descargar audio hasta que se pulse reproducir. Si el audio no se puede cargar, la vista SHALL decirlo junto al reproductor, en un aviso que se anuncie, y SHALL ofrecer un enlace para abrir el audio en otra pestaña.

#### Scenario: La barra lateral del episodio enlaza al detalle del podcast
- **WHEN** se pulsa el título del podcast en la barra lateral de un episodio
- **THEN** se navega al detalle de ese podcast

#### Scenario: El reproductor no descarga audio hasta que se pulsa reproducir
- **WHEN** se abre el detalle de un episodio
- **THEN** se muestra un reproductor de audio nativo con controles y no se descarga audio

#### Scenario: Un episodio que no existe se explica
- **WHEN** se abre el detalle de un episodio que no está entre los episodios del podcast
- **THEN** se muestra un mensaje que lo explica, con un enlace al detalle del podcast

#### Scenario: Si el audio no se puede cargar, se dice y se ofrece abrirlo en otra pestaña
- **WHEN** se pulsa reproducir y el navegador no puede cargar el audio (bloqueado, sin red o con un formato que no admite)
- **THEN** junto al reproductor aparece un aviso que se anuncia y que dice que no se ha podido cargar, con un enlace a la URL del audio que se abre en otra pestaña, y al pasar a otro episodio el aviso desaparece
