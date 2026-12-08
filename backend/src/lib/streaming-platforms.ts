// Respaldo por plataforma (DF74): id de la plataforma en TMDB → home de esa plataforma en Argentina.
// TMDB NO da un link directo al título en cada plataforma (esos datos son de JustWatch y no incluyen deep links), así
// que el link que abre el título es `watchLink` (la página "dónde ver" de TMDB para Argentina) y esta tabla es el
// respaldo: si un título no tiene `watchLink`, el ícono lleva al menos a la home de la plataforma.
// Para sumar una plataforma: el id sale de GET /watch/providers/movie?watch_region=AR (o del campo `providerId` que
// guarda cada título tras `npm run resync:tmdb`) y la URL tiene que ser la home pública, de preferencia en versión AR.
// Las que no están acá devuelven `homepage: null` y el front muestra el ícono sin link propio.
const PLATFORM_HOMEPAGES: Record<number, string> = {
  8: "https://www.netflix.com/ar/", // Netflix
  119: "https://www.primevideo.com/", // Amazon Prime Video
  10: "https://www.primevideo.com/", // Amazon Video (alquiler y compra: se ve en Prime Video)
  337: "https://www.disneyplus.com/es-ar", // Disney+ (Star+ se fusionó con Disney+ y ya no figura en AR)
  1899: "https://www.hbomax.com/ar/es", // HBO Max (la ex Max)
  531: "https://www.paramountplus.com/ar/", // Paramount+
  350: "https://tv.apple.com/ar", // Apple TV (ex Apple TV+)
  2: "https://tv.apple.com/ar", // Apple TV Store
  2302: "https://play.mercadolibre.com.ar/", // Mercado Play
  339: "https://www.movistar.com.ar/", // Movistar TV
  167: "https://www.clarovideo.com/argentina", // Claro video
  457: "https://vix.com/", // ViX
  467: "https://www.directvgo.com/ar", // DIRECTV GO
  283: "https://www.crunchyroll.com/", // Crunchyroll
  11: "https://mubi.com/es", // MUBI
  300: "https://pluto.tv/latam", // Pluto TV
  538: "https://watch.plex.tv/", // Plex
  190: "https://curiositystream.com/", // Curiosity Stream
  // Canales que se contratan dentro de otra plataforma: se ven ahí.
  582: "https://www.primevideo.com/", // Paramount+ Amazon Channel
  201: "https://www.primevideo.com/", // MUBI Amazon Channel
  1968: "https://www.primevideo.com/", // Crunchyroll Amazon Channel
  1866: "https://www.primevideo.com/", // ViX Premium Amazon Channel
  1853: "https://tv.apple.com/ar", // Paramount+ Apple TV channel
  1889: "https://www.primevideo.com/", // Universal+ Amazon Channel
  2243: "https://www.primevideo.com/", // Apple TV Amazon Channel
  2161: "https://www.primevideo.com/", // Sony One Amazon Channel
  2358: "https://www.primevideo.com/", // Lionsgate+ Amazon Channel
  2807: "https://www.primevideo.com/", // Diamond Films Plus Amazon Channel
  2141: "https://www.primevideo.com/", // MGM Plus Amazon Channel
  2142: "https://tv.apple.com/ar", // MGM+ Apple TV Channel
};

// Home de la plataforma, o null si no sabemos cuál es (o el título no guardó el id: altas manuales, o todavía no se
// resincronizó). Nunca tira: es un dato de respaldo.
export function platformHomepage(providerId: number | undefined | null): string | null {
  if (providerId === undefined || providerId === null) return null;
  return PLATFORM_HOMEPAGES[providerId] ?? null;
}
