/* UTOPIA · mappa — quali luoghi mostrare. I più utili a chi guida (carburante, parcheggi, bagni, ospedali, farmacie,
   polizia, stazioni, porti, aeroporti) con icona e nome; tutti gli altri luoghi con un nome come piccoli punti:
   si tocca il punto per leggerlo. I tipi («kind») sono quelli dei dati OpenStreetMap preparati da Protomaps. */

/** Tipo del luogo → icona. Le «luogo-…» sono disegnate in mappa.js, le altre vengono dalle icone di Protomaps. */
export const IMPORTANTI = {
  fuel: "luogo-carburante", parking: "luogo-parcheggio", toilets: "toilets", hospital: "luogo-ospedale",
  pharmacy: "luogo-farmacia", police: "luogo-polizia", station: "train_station", train_station: "train_station",
  bus_station: "bus_stop", aerodrome: "aerodrome", ferry_terminal: "ferry_terminal",
};

/** Elementi della strada, fermate, ingressi e aree generiche: non sono luoghi da cercare, non si mostrano. */
export const RUMORE = [
  "tree", "crossing", "bench", "street_lamp", "clock", "traffic_signals", "give_way", "stop", "switch", "vending_machine",
  "tram_crossing", "tram_level_crossing", "subway_entrance", "train_station_entrance", "tram_stop", "bus_stop", "platform",
  "elevator", "footway", "pavement", "stairs", "railway", "parking_entrance", "bicycle_parking", "bicycle_rental",
  "motorcycle_parking", "waste_basket", "recycling", "post_box", "telephone", "shelter", "picnic_table", "parcel_locker", "wifi",
  "yes", "other", "m", "message", "proposed", "building", "apartment", "pedestrian", "census", "administrative",
  "low_emission_zone", "limited_traffic_zone", "residential", "commercial", "industrial", "construction", "grass",
  "flowerbed", "water", "garages", "allotments", "brownfield", "station_site", "boundary_stone",
];

const NOMI = {
  // i più utili a chi guida
  fuel: "distributore di carburante", parking: "parcheggio", toilets: "bagni pubblici", hospital: "ospedale",
  pharmacy: "farmacia", police: "polizia o carabinieri", station: "stazione", train_station: "stazione",
  bus_station: "autostazione", aerodrome: "aeroporto", ferry_terminal: "imbarco traghetti",
  // mangiare e bere
  restaurant: "ristorante", cafe: "bar", bar: "bar", pub: "pub", biergarten: "birreria", fast_food: "fast food",
  food_court: "area ristoro", ice_cream: "gelateria", pastry: "pasticceria", bakery: "panificio", confectionery: "dolciumi",
  chocolate: "cioccolateria", coffee: "torrefazione", tea: "tè", wine: "enoteca", alcohol: "alcolici", beverages: "bevande",
  deli: "gastronomia", cheese: "formaggi", butcher: "macelleria", seafood: "pescheria", greengrocer: "frutta e verdura",
  pasta: "pastificio", spices: "spezie", dairy: "latteria", frozen_food: "surgelati", caterer: "catering", winery: "cantina",
  supermarket: "supermercato", convenience: "minimarket", grocery: "alimentari", food: "alimentari", general: "emporio",
  marketplace: "mercato", drinking_water: "acqua potabile",
  // negozi
  clothes: "abbigliamento", shoes: "calzature", bag: "borse", leather: "pelletteria", jewelry: "gioielleria",
  jeweller: "gioielleria", goldsmith: "orafo", gold_buyer: "compro oro", watches: "orologeria", watch: "orologeria",
  watchmaker: "orologiaio", fashion_accessories: "accessori moda", boutique: "boutique", tailor: "sartoria",
  dressmaker: "sartoria", wedding: "abiti da sposa", fabric: "tessuti", sewing: "merceria", cosmetics: "cosmetici",
  perfumery: "profumeria", beauty: "centro estetico", hairdresser: "parrucchiere", hairdresser_supply: "forniture per parrucchieri",
  massage: "massaggi", tattoo: "tatuaggi", piercing: "piercing", spa: "centro benessere", optician: "ottico",
  hearing_aids: "apparecchi acustici", chemist: "drogheria", herbalist: "erboristeria", medical_supply: "articoli sanitari",
  orthopedics: "ortopedia", books: "libreria", stationery: "cartoleria", newsagent: "edicola", kiosk: "chiosco",
  tobacco: "tabaccheria", "e-cigarette": "sigarette elettroniche", gift: "articoli da regalo", toys: "giocattoli",
  games: "giochi", video_games: "videogiochi", model: "modellismo", collector: "collezionismo", philately: "filatelia",
  anime: "anime e manga", art: "arte", art_supplies: "belle arti", frame: "cornici", antiques: "antiquariato",
  second_hand: "usato", vintage: "vintage", charity: "negozio solidale", variety_store: "bazar",
  department_store: "grande magazzino", mall: "centro commerciale", houseware: "casalinghi", household: "casalinghi",
  tableware: "articoli per la tavola", cutlery: "coltelleria", knives: "coltelleria", kitchen: "cucine", furniture: "mobili",
  interior_decoration: "arredamento", bathroom_furnishing: "arredo bagno", bed: "materassi", carpet: "tappeti",
  curtain: "tende", household_linen: "biancheria per la casa", lighting: "illuminazione", candles: "candele",
  garden_furniture: "arredo giardino", garden_centre: "vivaio", florist: "fiorista", pet: "animali",
  pet_grooming: "toelettatura", animal_boarding: "pensione per animali", veterinary: "veterinario",
  veterinary_pharmacy: "farmacia veterinaria", electronics: "elettronica", computer: "informatica", mobile_phone: "telefonia",
  telecommunication: "telefonia", mobile_phone_accessories: "accessori per telefoni", electronics_repair: "riparazioni elettroniche",
  hifi: "hi-fi", camera: "fotocamere", photo: "fotografia", photographer: "fotografo",
  photographic_laboratory: "laboratorio fotografico", copyshop: "copisteria", printer_ink: "cartucce per stampanti",
  printing: "tipografia", music: "musica", musical_instrument: "strumenti musicali", video: "videonoleggio",
  appliance: "elettrodomestici", vacuum_cleaner: "aspirapolvere", electrical: "materiale elettrico", hardware: "ferramenta",
  doityourself: "fai da te", paint: "colori e vernici", tiles: "piastrelle", flooring: "pavimenti", doors: "porte",
  window_construction: "serramenti", awning: "tende da sole", building_materials: "materiali edili", stone: "marmi",
  key_cutter: "duplicazione chiavi", locksmith: "fabbro", shoemaker: "calzolaio", shoe_repair: "calzolaio",
  bag_repair: "riparazione borse", repair: "riparazioni", laundry: "lavanderia", dry_cleaning: "tintoria",
  sports: "articoli sportivi", outdoor: "articoli outdoor", bicycle: "biciclette", fishing: "pesca", hunting: "caccia",
  weapons: "armeria", party: "articoli per feste", fireworks: "fuochi d'artificio", erotic: "articoli per adulti",
  cannabis: "canapa", hookah_lounge: "narghilè", gambling: "sala giochi", adult_gaming_centre: "sala giochi",
  bookmaker: "scommesse", lottery: "lotterie", ticket: "biglietteria", travel_agency: "agenzia di viaggi",
  estate_agent: "agenzia immobiliare", money_lender: "prestiti", pawnbroker: "banco dei pegni",
  money_transfer: "trasferimento di denaro", bureau_de_change: "cambio valuta", bank: "banca", atm: "bancomat",
  post_office: "ufficio postale", funeral_directors: "onoranze funebri", storage_rental: "self storage",
  luggage_locker: "deposito bagagli", left_luggage: "deposito bagagli", wholesale: "ingrosso", trade: "ingrosso",
  // veicoli
  car: "concessionaria", car_parts: "ricambi auto", car_repair: "officina", tyres: "gommista", car_wash: "autolavaggio",
  car_rental: "autonoleggio", car_sharing: "car sharing", charging_station: "ricarica elettrica", motorcycle: "moto",
  motorcycle_repair: "officina moto", taxi: "taxi", driving_school: "autoscuola", helipad: "elisuperficie",
  marina: "porto turistico",
  // dormire
  hotel: "albergo", motel: "motel", hostel: "ostello", guest_house: "B&B", bed_and_breakfast: "B&B",
  camp_site: "campeggio", caravan_site: "area camper", alpine_hut: "rifugio", wilderness_hut: "bivacco",
  student_accommodation: "residenza universitaria", dormitory: "dormitorio",
  // salute, scuola, servizi
  clinic: "clinica", doctors: "studio medico", dentist: "dentista", social_facility: "servizi sociali",
  chinese_medicine: "medicina cinese", baby_hatch: "culla per la vita", school: "scuola",
  kindergarten: "scuola dell'infanzia", childcare: "asilo nido", college: "istituto", university: "università",
  language_school: "scuola di lingue", music_school: "scuola di musica", dancing_school: "scuola di danza", dance: "danza",
  prep_school: "doposcuola", training: "formazione", research_institute: "istituto di ricerca", library: "biblioteca",
  public_bookcase: "scambio libri", toy_library: "ludoteca", townhall: "municipio", courthouse: "tribunale",
  fire_station: "vigili del fuoco", prison: "carcere", military: "zona militare", military_surplus: "surplus militare",
  community_centre: "centro civico", social_centre: "centro sociale", social_club: "circolo", coworking_space: "coworking",
  conference_centre: "centro congressi", exhibition_centre: "centro espositivo", events_venue: "sala eventi",
  information: "punto informazioni", lounge: "sala d'attesa", customs: "dogana", harbourmaster: "capitaneria di porto",
  // cultura, svago, natura
  museum: "museo", gallery: "galleria d'arte", arts_centre: "centro culturale", theatre: "teatro", cinema: "cinema",
  planetarium: "planetario", nightclub: "discoteca", stripclub: "locale notturno", casino: "casinò",
  attraction: "attrazione", artwork: "opera d'arte", viewpoint: "punto panoramico", aquarium: "acquario", zoo: "zoo",
  escape_game: "escape room", maze: "labirinto", carousel: "giostra", tours: "visite guidate", park: "parco",
  garden: "giardino", dog_park: "area cani", playground: "parco giochi", pitch: "campo sportivo",
  sports_centre: "centro sportivo", sports_hall: "palazzetto dello sport", stadium: "stadio", swimming_pool: "piscina",
  fitness_centre: "palestra", fitness_station: "attrezzi per allenarsi", dojo: "arti marziali", golf_course: "campo da golf",
  recreation_ground: "area ricreativa", beach: "spiaggia", peak: "cima", forest: "bosco", nature_reserve: "riserva naturale",
  national_park: "parco nazionale", protected_area: "area protetta", picnic_site: "area picnic", cemetery: "cimitero",
  farm: "azienda agricola",
  // storia e culto
  place_of_worship: "luogo di culto", church: "chiesa", monastery: "monastero", crypt: "cripta", monument: "monumento",
  memorial: "memoriale", castle: "castello", city_gate: "porta storica", ruins: "rovine",
  archaeological_site: "sito archeologico", tomb: "tomba", heritage: "bene storico", fountain: "fontana",
  wayside_shrine: "edicola votiva", wayside_cross: "croce",
  // artigiani
  craft: "artigiano", handicraft: "artigianato", pottery: "ceramiche", ceramics: "ceramiche", carpenter: "falegname",
  joiner: "falegname", woodworking: "falegnameria", upholsterer: "tappezziere", plumber: "idraulico",
  electrician: "elettricista", hvac: "impianti di climatizzazione", builder: "impresa edile", floorer: "posatore di pavimenti",
  parquet_layer: "parquettista", glaziery: "vetreria", blacksmith: "fabbro", sculptor: "scultore", printmaker: "incisore",
  knife_sharpener: "arrotino", groundskeeping: "manutenzione del verde", studio: "studio", internet_cafe: "internet point",
};

/** Il tipo di luogo in italiano, per il riquadro che si apre toccando un punto; vuoto se non lo conosciamo. */
export const tipoLuogo = (kind) => (Object.hasOwn(NOMI, kind) ? NOMI[kind] : "");

const TIPI = Object.keys(IMPORTANTI);
/** Luoghi importanti: appena i dati della mappa li contengono (un livello di zoom prima del solito). */
export const filtroImportanti = ["all", ["in", ["get", "kind"], ["literal", TIPI]], [">=", ["zoom"], ["-", ["get", "min_zoom"], 1]]];
/** Luoghi minori: solo quelli con un nome, niente elementi della strada. */
export const filtroAltri = ["all", ["has", "name"], ["!", ["in", ["get", "kind"], ["literal", [...TIPI, ...RUMORE]]]], [">=", ["zoom"], ["get", "min_zoom"]]];
/** Icona di ogni luogo importante; `prefisso` indica il foglio di icone di Protomaps («luoghi:» di giorno, nessuno di notte). */
export const iconaImportante = (prefisso = "") =>
  ["match", ["get", "kind"], ...Object.entries(IMPORTANTI).flatMap(([k, v]) => [k, v.startsWith("luogo-") ? v : prefisso + v]), "luogo-parcheggio"];
