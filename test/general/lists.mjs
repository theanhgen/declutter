// "Necessary, statistics and marketing": [and, necessary, statistics, marketing, a kind most lists do not have, only necessary].
export const LISTS = {
  en: ['and', 'Necessary', 'statistics', 'marketing', 'chat widgets', 'Only necessary'], de: ['und', 'Notwendige', 'Statistik', 'Marketing', 'Kartendienste', 'Nur notwendige'],
  fr: ['et', 'Nécessaires', 'statistiques', 'marketing', 'cartographie', 'Nécessaires uniquement'], es: ['y', 'Necesarias', 'estadísticas', 'publicidad', 'mapas', 'Solo necesarias'],
  it: ['e', 'Necessari', 'statistici', 'marketing', 'mappe', 'Solo necessari'], pt: ['e', 'Necessários', 'estatísticas', 'publicidade', 'mapas', 'Apenas necessários'],
  nl: ['en', 'Noodzakelijke', 'statistieken', 'marketing', 'kaarten', 'Alleen noodzakelijke'], da: ['og', 'Nødvendige', 'statistik', 'marketing', 'kortvisning', 'Kun nødvendige'],
  sv: ['och', 'Nödvändiga', 'statistik', 'marknadsföring', 'kartor', 'Endast nödvändiga'], nb: ['og', 'Nødvendige', 'statistikk', 'markedsføring', 'kartvisning', 'Kun nødvendige'],
  fi: ['ja', 'Välttämättömät', 'tilastot', 'markkinointi', 'karttapalvelut', 'Vain välttämättömät'], is: ['og', 'Nauðsynlegar', 'tölfræði', 'markaðssetning', 'kortasjá', 'Aðeins nauðsynlegar'],
  et: ['ja', 'Vajalikud', 'statistika', 'turundus', 'kaardid', 'Ainult vajalikud'], lv: ['un', 'Nepieciešamās', 'statistikas', 'mārketinga', 'kartes', 'Tikai nepieciešamās'],
  lt: ['ir', 'Būtini', 'statistiniai', 'rinkodaros', 'žemėlapiai', 'Tik būtini'], pl: ['i', 'Niezbędne', 'statystyczne', 'marketingowe', 'mapy', 'Tylko niezbędne'],
  cs: ['a', 'Nezbytné', 'statistické', 'marketingové', 'mapové podklady', 'Pouze nezbytné'], sk: ['a', 'Nevyhnutné', 'štatistické', 'marketingové', 'mapové podklady', 'Iba nevyhnutné'],
  sl: ['in', 'Nujni', 'statistični', 'trženjski', 'zemljevidi', 'Samo nujni'], hr: ['i', 'Nužni', 'statistički', 'marketinški', 'zemljovidi', 'Samo nužni'],
  sr: ['и', 'Неопходни', 'статистички', 'маркетиншки', 'мапе', 'Само неопходни'], bg: ['и', 'Необходими', 'статистически', 'маркетингови', 'карти', 'Само необходими'],
  mk: ['и', 'Неопходни', 'статистички', 'маркетинг', 'мапи', 'Само неопходни'], uk: ['та', 'Необхідні', 'статистичні', 'маркетингові', 'карти', 'Лише необхідні'],
  el: ['και', 'Απαραίτητα', 'στατιστικά', 'μάρκετινγκ', 'χάρτες', 'Μόνο απαραίτητα'], ro: ['și', 'Necesare', 'statistici', 'marketing', 'hărți', 'Doar necesare'],
  hu: ['és', 'Szükséges', 'statisztikai', 'marketing', 'térképek', 'Csak szükséges'], tr: ['ve', 'Gerekli', 'istatistik', 'pazarlama', 'haritalar', 'Sadece gerekli'],
  sq: ['dhe', 'Të nevojshme', 'statistikore', 'marketing', 'hartat', 'Vetëm të nevojshme'], mt: ['u', 'Meħtieġa', 'statistika', 'kummerċjalizzazzjoni', 'mapep', 'Meħtieġa biss'],
  ga: ['agus', 'Riachtanach', 'staitisticí', 'margaíocht', 'léarscáileanna', 'Riachtanach amháin'], ca: ['i', 'Necessàries', 'estadístiques', 'màrqueting', 'mapes', 'Només necessàries'],
  gl: ['e', 'Necesarias', 'estatísticas', 'mercadotecnia', 'mapas', 'Só necesarias'], eu: ['eta', 'Beharrezkoak', 'estatistikak', 'marketina', 'mapak', 'Beharrezkoak bakarrik'],
};
// Every way to write such a list, both orders. known: with kinds the word lists have; else one they do not.
export function* listLabels(lang) {
  const [and, need, stats, ads, odd] = LISTS[lang];
  for (const [known, more] of [[true, [stats, ads]], [true, [stats]], [true, [ads]], [false, [odd]], [false, [odd, stats]]]) {
    for (const items of [[need, ...more], [...more, need]]) {
      const last = items.at(-1), rest = items.slice(0, -1).join(', ');
      for (const text of [`${rest} ${and} ${last}`, `${rest}, ${last}`, `${rest} & ${last}`, items.join(' + '), items.join(' / ')]) yield { known, text };
    }
  }
}
