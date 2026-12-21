import { createDataClient, type DataClient, type Query } from '@indicast/data';
import { cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataContext, MfeScope, useQuery } from './index';

const top: Query<string[]> = {
  key: 'top-podcasts',
  url: 'https://itunes.example/top.json',
  maxAge: 24 * 60 * 60 * 1000,
  select: (raw) => (raw as { names: string[] }).names,
};

function Top() {
  const { data, fetching } = useQuery(top);
  if (!data) return <p>{fetching ? 'Cargando…' : 'Sin datos'}</p>;
  return (
    <ul>
      {data.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}

function setup() {
  const calls: string[] = [];
  const client: DataClient = createDataClient({
    fetch: (url) => {
      calls.push(url);
      return Promise.resolve(new Response(JSON.stringify({ names: ['Song Exploder'] })));
    },
    storage: null,
    events: new EventTarget(),
    isOnline: () => true,
    isVisible: () => true,
    expose: false,
    observeResources: () => () => undefined,
  });
  return { client, calls };
}

afterEach(cleanup);

describe('useQuery', () => {
  it('Montar dos veces un componente no duplica la petición', async () => {
    const { client, calls } = setup();

    render(
      <StrictMode>
        <DataContext value={client}>
          <MfeScope name="mf-catalog">
            <Top />
          </MfeScope>
        </DataContext>
      </StrictMode>,
    );

    await screen.findByText('Song Exploder');
    expect(calls).toHaveLength(1);
    // La identidad la pone el shell con MfeScope: el componente no la declara.
    expect(client.records().map((r) => [r.mfe, r.source])).toEqual([
      ['mf-catalog', 'shared'],
      ['mf-catalog', 'network'],
    ]);
  });

  it('fuera de un remote, las peticiones son del shell', async () => {
    const { client } = setup();
    render(
      <DataContext value={client}>
        <Top />
      </DataContext>,
    );
    await screen.findByText('Song Exploder');
    expect(client.records()[0]?.mfe).toBe('shell');
  });

  it('sin el cliente del shell, explica el error', () => {
    // React informa por consola del error de render antes de propagarlo.
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Top />)).toThrow('useQuery() solo funciona dentro del shell de IndiCast');
    error.mockRestore();
  });
});
