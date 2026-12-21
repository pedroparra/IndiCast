# Spec Delta

## ADDED Requirements

### Requirement: Avisos hacia fuera

La capa de datos SHALL avisar a quien la crea de cada petición duplicada que detecte y de cada petición que salga fuera de ella, en el momento en que la detecta. El aviso SHALL llevar la URL y, si se saben, las claves y los microfrontends implicados. Las URLs que se excluyen de la vigilancia SHALL NOT generar aviso.

#### Scenario: La capa de datos avisa de cada petición duplicada y de cada petición fuera de ella

- **WHEN** dos microfrontends piden la misma URL con claves distintas y, después, sale una petición que no pasa por la capa de datos
- **THEN** quien creó la capa de datos recibe dos avisos: el primero con la URL, las dos claves y los dos microfrontends; el segundo con la URL de la petición sin atribuir
