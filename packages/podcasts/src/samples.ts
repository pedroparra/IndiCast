/** Muestras reales de iTunes (2026-12-21), recortadas para los tests. */
export const topSample: unknown = {
  feed: {
    entry: [
      {
        'im:name': {
          label: 'The Joe Budden Podcast',
        },
        'im:image': [
          {
            label:
              'https://is1-ssl.mzstatic.com/image/thumb/Podcasts113/v4/f2/21/fa/f221fabd-017f-5125-633b-f1fe4f39802a/mza_182995249085044287.jpg/55x55bb.png',
            attributes: {
              height: '55',
            },
          },
          {
            label:
              'https://is1-ssl.mzstatic.com/image/thumb/Podcasts113/v4/f2/21/fa/f221fabd-017f-5125-633b-f1fe4f39802a/mza_182995249085044287.jpg/60x60bb.png',
            attributes: {
              height: '60',
            },
          },
          {
            label:
              'https://is1-ssl.mzstatic.com/image/thumb/Podcasts113/v4/f2/21/fa/f221fabd-017f-5125-633b-f1fe4f39802a/mza_182995249085044287.jpg/170x170bb.png',
            attributes: {
              height: '170',
            },
          },
        ],
        summary: {
          label:
            'Tune into Joe Budden and his friends. Follow along the crazy adventures of these very random friends.',
        },
        title: {
          label: 'The Joe Budden Podcast - The Joe Budden Network',
        },
        id: {
          label: 'https://podcasts.apple.com/us/podcast/the-joe-budden-podcast/id1535809341?uo=2',
          attributes: {
            'im:id': '1535809341',
          },
        },
        'im:artist': {
          label: 'The Joe Budden Network',
          attributes: {
            href: 'https://podcasts.apple.com/us/artist/the-joe-budden-network/1535844019?uo=2',
          },
        },
      },
      {
        'im:name': {
          label: 'New Rory & MAL',
        },
        'im:image': [
          {
            label:
              'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/10/a1/37/10a1376f-ec38-93c6-bac0-1fe2667fba54/mza_17497927755659124151.jpg/55x55bb.png',
            attributes: {
              height: '55',
            },
          },
          {
            label:
              'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/10/a1/37/10a1376f-ec38-93c6-bac0-1fe2667fba54/mza_17497927755659124151.jpg/60x60bb.png',
            attributes: {
              height: '60',
            },
          },
          {
            label:
              'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/10/a1/37/10a1376f-ec38-93c6-bac0-1fe2667fba54/mza_17497927755659124151.jpg/170x170bb.png',
            attributes: {
              height: '170',
            },
          },
        ],
        summary: {
          label: 'New stories, new laughs, new random hot takes that no one asked for... New Rory & Mal',
        },
        title: {
          label: 'New Rory & MAL - iHeartPodcasts and The Volume',
        },
        id: {
          label: 'https://podcasts.apple.com/us/podcast/new-rory-mal/id1572182022?uo=2',
          attributes: {
            'im:id': '1572182022',
          },
        },
        'im:artist': {
          label: 'iHeartPodcasts and The Volume',
        },
      },
    ],
  },
};

export const lookupSample: unknown = {
  resultCount: 3,
  results: [
    {
      wrapperType: 'track',
      kind: 'podcast',
      collectionId: 1535809341,
      trackId: 1535809341,
      artistName: 'The Joe Budden Network',
      collectionName: 'The Joe Budden Podcast',
      trackName: 'The Joe Budden Podcast',
      artworkUrl100:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts113/v4/f2/21/fa/f221fabd-017f-5125-633b-f1fe4f39802a/mza_182995249085044287.jpg/100x100bb.jpg',
      artworkUrl600:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts113/v4/f2/21/fa/f221fabd-017f-5125-633b-f1fe4f39802a/mza_182995249085044287.jpg/600x600bb.jpg',
      trackCount: 789,
    },
    {
      wrapperType: 'podcastEpisode',
      kind: 'podcast-episode',
      trackId: 1000808380829,
      trackName: 'Episode 991 | "The No Matter What Club"',
      releaseDate: '2026-12-19T10:00:00Z',
      trackTimeMillis: 13042000,
      description:
        "Joe makes the mistake of bringing up Christmas bonuses (29:15) before he and Ice give two VERY different reviews of 'Avengers: Doomsday' (43:25) SPOILER ALERT. ",
      episodeUrl:
        'https://verifi.podscribe.com/rss/p/traffic.libsyn.com/secure/jbpod/Joe_Budden_Podcast_991.mp3?dest-id=2422538',
      collectionId: 1535809341,
    },
    {
      wrapperType: 'podcastEpisode',
      kind: 'podcast-episode',
      trackId: 1000807819628,
      trackName: 'Episode 990 | "Wallahi"',
      releaseDate: '2026-12-16T10:00:00Z',
      trackTimeMillis: 10896000,
      description:
        'B.Dot returns to the JBP in its latest episode as the cast begins with the latest on the continued beef between Papoose & Eazy The Block Captain (26:20). Kai Ce',
      episodeUrl:
        'https://verifi.podscribe.com/rss/p/traffic.libsyn.com/secure/jbpod/Joe_Budden_Podcast_990.mp3?dest-id=2422538',
      collectionId: 1535809341,
    },
  ],
};
