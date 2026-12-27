// Words the general refuser (general.js) reads, as word beginnings in every language it covers: the 24 EU languages,
// Norwegian, Icelandic, Ukrainian, Turkish, Serbian, Bosnian, Albanian, Macedonian, and Catalan, Galician, Basque.
// How entries are written: general-text.js.
import { COOKIE, COOKIE_WORDS, norm, PRIVACY, re, source } from './general-text.js';

// ---- what the box is about ----
// What sites say they use cookies for. Each group counts once.
export const PURPOSES = [
  `staitist|~analy|~analit|~analis|~statist|~statiszt|statisz|statyst|estadist|estatist|~elemz|статист|анал|~αναλυ|στατιστ|tolfraed|tilasto|navstevn|navstiv|navsteven|provoz|~zugriff|besuch|audience|frequent
  obisk|posjet|poset|posec|посет|посещ|lankom|apmekl|kulasta|kavijo|forgalom|latogat|~trafic|~trafik|~traffi|ruch|ziyar|відвід|επισκεψ|vizit|staidr|bezoek|medir|misur|mesur|measur`,
  `marketin|marqueting|mercadotecn|markadss|trzenjs|trzenj|pazarlam|kummerc|margaioch|~markkin|~marknads|~markeds|rinkodar|turundus|маркет|μαρκετ|~advert|ads_|~reklam|реклам|~werb|~publici|~pubblicit|annunc|anunci|~annons|~annonc|maino|mainon|auglys|oglas|оглас|~anzeigen|~hirdet|~διαφημ
  reclam|publiku|riklam|fogra`,
  `~personal|~personnal|~personli|prizpusob|prisposob|dopasow|~prilag|прилаг|персонал|εξατομ|szemelyre|isikuparas|sersnid|pielago|pritaik|kisisel|person|спрям|ozellest|sur mesure|op maat`,
  `experien|erfahr|erlebn|esperien|ervaring|oplev|opplev|upplev|kokemu|upplifun|kogemus|pieredz|patirt|doswiadcz|zazit|zkusen|skusen|izkusnj|iskustv|искуств|изживяв|преживяв|досвід|досвид|εμπειρι|elmeny
  pervoj|pervoj|eksperienc|deneyim|esperjenz|eispeir|taithi|improve|verbesser|amelior|~mejora|melhor|miglior|verbeter|forbedr|forbattr|parann|paranda|parem|baet|uzlabo|gerin|poprawi|usprawn|ulepsz|izboljs
  pobolj|подобр|покращ|поліпш|полипш|βελτι|imbunat|javit|permires|gelistir|iyiles|~itejb|fheabh|zlepš|zlepsi|vylepš|vylepsi|unapred|унапред|optimi|ottimi`,
  `partner|partener|kumppan|socios|soci_|parceir|partenair|партн|third part|dritt|tiers|tercer|terceir|terze part|derde|tredje|treti|tretich|trzeci|kolmans|trecias|tresas|tretj|trec|трет|трећ|terte|harmadik|ucuncu|te trete|terzi|triu`,
  `~necess|~essen|esencia|notwend|erforder|noodzak|nodvend|nodvand|nezbytn|nevyhnutn|nutne|niezbedn|konieczn|valttamat|vajalik|butin|nepieciesam|nujn|neophod|неопход|необход|необхід|απαραιτητ|szukseg|gerekli|zorunlu|nevojsh|riachtan|naudsyn
  funktion|function|fonction|funcion|funkc|funzion|функц|λειτουργ|fonksiyon|feidhm`,
  `website|webov|web_|site_|sites_|~webseit|sitio|sito_|siti_|hjemmesid|nettst|nettsid|webbplats|webbsid|webbsaj|sivusto|sivuil|sivust|vefsi|vefsv|~veebi|vietn|timekla|svetain|stron|spletn|stranic|stranky|strank|страниц|~сайт|ιστοτοπ|ιστοσελ|honlap|weboldal|faqe|siteyi|sitemiz|site|suiomh|lloc web|webgun|сајт|sajt|seadme|seade`,
].map((l) => re(l));
export const USE = re(`use_|uses_|using|used_|~utilis|~utiliz|~utilitz|~verwend|nutz|benutz|setzen|einsetz|gebruik|maakt|plaats|bruker|bruger|bruk|anvand|kayta|kaytt|nota_|notar|notum|notkun|kasuta|izmanto|naudoj
uzywa|korzyst|stosuj|wykorzyst|pouziv|vyuziv|korist|uporablj|корист|използв|використ|χρησιμοπ|folos|haszn|alkalmaz|perdor|kullan|juza|nuza|tuza|usaid|emple|usa_|usamos|usiamo|usar|uso|serv|store|stock|speicher|placer|depos|erabil|fa servir|emprega
pouzi|ulozi|uklad|vyuzit|vyuzij|uzyc|uporabi|korist|brug|izmant|naudo|poser_|posons|mettre|installe|poner|pongamos|mettere|colocar|zetten|brauch|nuzaw|nuza|usaid|usáid|slouzi|sluzi|dienen_|przechow|ukladam|ukladan|uchovav|almacen|memorizz|conserv|armazen|opslaan|slaan|~lagrer|lagrar|lagra_|gemmer|tallen|salvest|saglab|saugo|shranj|pohranj|pohran|съхран|зберіг|зберига|чувам|αποθηκ|tarol|stoca|sakla|ruajm|ruajn|geyma|dostep`);
export const DEVICE = re(`device|gerat|endgerat|appareil|terminal|dispositiv|apparaat|enhed|enhet|laite|laitte|taeki|seade|ierice|ierici|irengin|urzadz|zariz|zariad|naprav|ureda|uredj|уређај|уред|устройс|пристр|συσκευ|eszkoz|cihaz|pajisj|apparat|gleas|aparell`);
// Text about the cookie policy document is not text about using cookies (terms dialogs link to it).
const POLICY = source(`polic|polit|polit|zasad|zasady|richtlin|~beleid|kaytant|stefn|poliitik|πολιτικ|szabalyz|tajekozt|nyilatk|statement|declar|erklar|charte|informativ|erklaer|hinweis|verklaring|pravid|pravil|правил|політик|gjegje|beartas|polis|noteik|nuostat|taisykl|redegor|prohlas|vyhlas|privacy|zasebn`);
const CK = `(?:${source(COOKIE_WORDS)})`;
export const COOKIE_POLICY = new RegExp(`(?:${POLICY})\\p{L}*(?: \\p{L}+){0,4}?${CK}\\p{L}*|${CK}\\p{L}*(?: \\p{L}+){0,1}(?:${POLICY})\\p{L}*`, 'gu');
export const isTracking = (t) => PURPOSES[4].test(t) && DEVICE.test(t) && PRIVACY.test(t) && PURPOSES[1].test(t) && (PURPOSES[0].test(t) || PURPOSES[2].test(t));

// ---- what a button does ----
const REJ_VERB = `reject|refus|declin|deny|denied|disagree|opt out|disallow|do not (?:accept|consent|allow|agree|enable|use_)|dont (?:accept|consent|allow|agree|enable|use_)|i do not accept|without (?:accept|agree|consent|cookie|track)|disable all|block all|turn off all
ablehn|ablehen|lehne?(?: \\p{L}+){0,3} ab_|stimme(?: \\p{L}+)? nicht|nichts akzept|verbiet|alle abwahl|ohne (?:annahm|optional)|verweiger|widersprech|nicht (?:akzept|zustimm|einverst|erlaub|zulass|einwill)|ohne (?:zu akzept|akzept|zustimm|einwill|einverst|tracking|cookie|datenerf)|keine cookies(?: \\p{L}+)?|alle deaktiv|zuruckweis
weiger|afwijz|afgewez|wijs(?: \\p{L}+)? af_|niet (?:akkoord|accept|toesta|toestem)|zonder (?:accept|aanvaard|toestem|akkoord|cookie|te accept)|geen cookies(?: \\p{L}+)?|verwerp|geen toestem
rejet|sans (?:accepter|consentir|accord|consentement|cookies)|declin|interdi|ne (?:pas|rien) (?:accept|autoris|consent)|n accept(?:e|er) (?:pas|rien|aucun)|naccepte (?:pas|rien|aucun)|desactiver tou|tout desactiver|je ne consens|bloquer les cook|continuer en refus
rechaz|deneg|no acept|sin acept|sin consent|no consient|no permit|no estoy de acuerdo|no autoriz|desactivar tod|rebutj|rebuig|no accept|sense accept|rexeit|baztertu|ukatu|ez onartu|onartu gabe
rejeit|recus|nao aceit|sem aceit|nao concord|nao permit|nao consint|nao autoriz|desativar tud
rifiut|nega_|negare|non accett|senza accett|non accons|non consent|non autoriz|disattiva tutt|senza consen
afvis|afsla_|afslar_|avvis|avboj|neka_|nekar_|nekas_|nekta_|avsla|avslå|fravaelg|fravelg|velg bort|valj bort|ikke (?:accept|aksept|godta|godk|tillad|tillat|samtyk|enig)|inte (?:accept|godk|tillat|samtyck)|accepter ikke|aksepter ikke|godta ikke|tillad ikke|tillat ikke|samtykker ikke|acceptera inte|accepterar inte|godkann inte|tillat inte|samtycker inte|(?:uden|uten|utan)(?: at_| a_| att_)? ?(?:accept|aksept|godta|godk|samtyk|samtyck|cookie)
hylk|hylja|kiella|kieltay|kiellan|ala hyvaks|en hyvaks|alä hyvaks|ala salli|en salli|~hyvaksymatta|ilman (?:hyvaks|suostum|evast)
hafna_|hafnad_|neita_|ekki samth|an samth|samthykki ekki|samthykkja ekki|ekki leyfa|leyfa ekki
keeldu|ara luba|ara noustu|ei noustu|ma ei nous|lukka(?:n|ke)?(?: koik)? tagasi|tagasi luk|ilma noust|ei luba
noraid|atteik|nepiekr|nepienem|neatlau|aizlieg|bez piekris
atmest|atmet|atsisak|nesutik|nesutink|nepriim|neleist|neleidz|be sutikim|be slapuk
odrzu|odmow|odmaw|nie (?:zgadz|wyraz|akcept|zezw|przyjm)|bez (?:akcept|wyraz|zgod|zaakcept)|rezygnuj
odmit|nesouhlas|bez svolen|zamit|zakaz|nepovol|neprij|bez (?:souhlas|prijet|prijmut|udelen|prijim|cookie)|nechci
odmiet|nesuhlas|zamiet|bez (?:suhlas|prijat|prijm|prija)|nechcem
zavrn|zavrac|ne strinj|ne soglas|ne sprejm|ne sprejem|ne dovol|brez (?:sogla|sprej|strinj|privol)|odklon|odklan
odbij|odbac|ne prihv|ne slaz|ne pristaj|ne dozvol|bez prihv|bez prista|bez privol|bez saglas|bez suglas
одбиј|отфрл|одбие|одбац|одби|не прихв|не слаж|не пристај|не дозвол|без прихв|без приста|без саглас|не прифа|не се согл|без прифа|без согл|неприфа
отхв|отказ|откаж|откажи|не прием|не съм съгл|без прием|без съгл|несъглас|не разреш|отклон|не соглас|не прин
відхил|видхил|відмов|видмов|не погодж|не прийм|не приим|не згод|не дозвол|без згод|без прийн|без приин|без погодж|заборон|відкин|видкин
απορρι|αρνησ|αρνηθ|αρνουμ|δεν? (?:το )?(?:αποδεχ|συμφων|συναιν|επιτρ|δεχ)|χωρις (?:αποδοχ|συγκατ|να αποδ|συναιν|cookie)|μη αποδοχ|μην αποδεχ
respin|refuz|nu accept|nu sunt de acord|fara(?: a)? (?:accept|consimt|acord)|nu permit|nu consimt|nu sunt acord
elutasit|megtagad|elvet|visszautas|nem fogad|nem ert|nem jarul|elfogadas nelk|hozzajarulas nelk|nem enged|letilt
reddet|reddedi|reddi_|kabul etm|kabul etmi|izin verme|izin vermi|onay vermi|onay verme|onaylami|katilmiyorum
refuzo|moho_|zanijec|yasak|renunt|verwerf|jatkaa ilman|nuk prano|mos prano|mos lejo|nuk lejo|nuk pajto|nuk jap|pa pranuar|pa pranim|pa pelqim|hidh poshte|kundersht
irrifjut|rrifjut|tirrifjut|nirrifjut|ichad|cahad|nichad|cahdet|minghajr (?:ma tacc|ma nacc|accett|kunsens)|ma naccetta|ma taccett|ma naqbilx|taccettax
diulta|diultaigh|na glac|na ceadaigh|gan glac|gan ghlac|ni ghlac|ni aontaim|gan toil`;
// "No" and "no, thanks": only a refusal in a box that is plainly about cookies.
export const NO = new RegExp(`^ (?:(?:no|non|nein|nee|nej|nei|ei|ne|nie|nu|nem|nao|не|ні|ни|οχι|hayir|jo|le|ez|nope)(?: (?:thanks|thank you|merci|danke|danke schon|bedankt|dank je|dank je wel|dank u|liever niet|tack|takk|tak|kiitos|gracias|grazie|obrigad[oa]|gracies|aitah|tanan|paldies|aciu|dziekuj?e?|dekuj[iu]|dakujem|hvala|хвала|благодар[амя]+|дякую|ευχαριστω|multumesc|koszonom|tesekkurler|faleminderit|grazzi|takk fyrir))?|no way|liever niet|ne aciu|jo faleminderit) $`, 'u');
export const ONLY = re(`only|just_|solely|nur_|ausschliess|lediglich|bloss|seulement|uniquement|que les|juste_|solo_|solament|unicament|sols_|nomes|bakarrik|so_|apenas|somente|soltanto|alleen|enkel_|slechts|uitsluit|kun_|bare_|bara_|endast|enbart|vain_|ainoast|pelkast
adeins|einungis|ainult|vaid_|uksnes|tikai|tik_|vien_|tylko|wylaczn|jedynie|jen_|jenom|pouze|vyhradn|iba_|len_|vylucn|samo_|zgolj|isklj|само|искључ|единств|тільки|тилькі|тильки|лише|виключно|только|лишь|μονο|αποκλειστ|doar|numai|exclusiv|csak|kizarolag|yalniz|sadece|vetem|biss_|amhain`);
export const NECESSARY = re(`necess|necces|necesar|essential|esential|~essenti|esencia|esenci|essenci|~essenz|~esenc|mandatory|required|requis|requerid|obrigator|obligator|obbligator|strictly|strict_|strikt|indispens|imprescind|technical|technically|~technisch|techni|~tecnic|tecnic|tekni|tehnic|tehnick|tehnicn|tehnilis|teknik|taekni|basic cook|minimum
nezbytn|nutn|nevyhnutn|potrebn|povinn|zakladni cook|zakladne cook|~notwendig|~notig|notwend|~erforder|~wesentlich|noodzak|nodzak|verplicht|vereist|minimale|nodvend|nodvand|~nodvendig|pakrav|pakraev|kravda|valttam|tarpeelli|pakolli|naudsyn|skilyrt|vajalik|hadavaj|kohustusl|nepieciesam|obligat|butin|butinu|privalom
niezbedn|konieczn|wymagan|nujn|obvezn|neophod|nuzn|obavezn|неопход|нужн|нужни|обавезн|задолжит|необход|задълж|необхід|необхид|обовязк|απαραιτ|αναγκαι|υποχρεω|τεχνικ|τεχνικα|техни|технич|szukseg|elengedh|kotelezo|muszaki|technikai|gerekli|gereken|zorunlu|mecburi|nevojsh|domosdo|thelbes|necessarj|mehtieg|obbligat|riachtan|beharrez|indispensable`);
export const FUNCTIONAL = re(`function|funktion|fonction|funcion|funkc|funzion|функц|λειτουργ|fonksiyon`);
// The consent itself, as a thing one refuses ("refuse consent"): not a word for accepting.
export const CONSENT_NOUN = new RegExp(source(`consent_|einwilligung|zustimmung|toestemming|consentement|consenso|consentimiento|consentimento|souhlas_|souhlasu|suhlas_|suhlasu|samtykke_|samtycke_|samtycken_|consents_|samthykki_|suostumu|zgody_|zgode_|zgod_|zgodami_|nousolek|piekrisan|sutikim|privolu|privole|pristan|saglasnost|soglasj|hozzajarulas|consimtaman|pelqim|onay_|onayi_|riza_|rizay|kunsens|toiliu|συγκαταθεσ|συναινεσ|согласност|сагласност|пристан|съгласие|згоду_|згоди_`) + '\\p{L}*', 'gu');
export const OPTIONAL = re(`optional|optionel|optionnel|~optional|opcional|opzional|facultat|facoltat|opcjonal|opcionaln|opcion|opsional|valgfri|valfri|valinnai|valfrjals|valikul|izveles_|neobligat|nebutin|pasirenkam|neobvezn|neobavezn|izborn|dodatn|dodatk|nepotreb|nepovinn|volitel|voliteln|nezbytne nenut|nevyhnutne nepotr|nenutn|nonessent|nonnecess|unnecess|unrequir|unessential|(?:non|not|nicht|nao|no|niet|ikke|inte|icke|ej|ei|mitte|nem|ne|nie|nu|jo|mhux|δεν ειναι|μη|не|ni)(?: strictly| strikt| strictement| unbedingt| estrictamente| strettamente| absolut| sunt| te| ειναι| technically| technisch)? (?:necess|essen|esen|esent|requir|requis|notwend|erforder|noodzak|functi|nodvend|nodvand|valttam|vajalik|szukseg|letfon|nujn|niezbedn|konieczn|nevojsh|domosd|indispens|mehtieg|neophod|obavezn|неопход|обавезн|задълж|необход|обовяз|απαραιτ|tecnic)
unødv|unodv|onodig|onnodig|unnotig|необязат|необовяз|незадълж|незадолж|ненеопх|προαιρ|πρόσθετ|nelkulozhet|valaszthato|istege bagl|gerekli olmayan|zorunlu olmayan|zusatz|~zusatzl|supplement|supplem|additional|non essent|extra_|roghnach|izbirn|izvelne|papild|lisakups|aukaleg|ek_|shtes|zejda|bhreis|ekstra_|dalsi|tovabb|επιπλεον|дополн|додатк|додатн`);
export const ACCEPT = re(`accept|pristanak|пристанак|~accept|allow|agree|i consent|consent|permit|enable|activate|opt in|okay|ok_|ок_|got it|understand|understood|sounds good|im fine|thats fine|passt_|klidne|pokojne|me va bien|with cookies|mit cookies|avec cookies|con cookies?_|con i cookie|s cookies|z cookie|met cookies|med cookies|ligar_|укључ|all of them|i lagi|yes_|gestatt|~souhlas|svolen|suhlas|prijm|prijim|prijat|prija|povol|rozum|v poradku|v poriadku|schval|akzept|annehm|zustimm|stimme|~einwillig|erlaub|einverst|~zulass|aktivier|verstanden|ja_|aktzept
acept|permetre|permet|consient|consent|acuerdo|entend|concord|aceit|autoriz|autoris|accett|accons|va bene|toesta|toestem|akkoord|aanvaard|sta_ alle|begrepen|jaccept|daccord|d accord|compris|oui_|sim_|godk|godta|godkj|aksept|tillat|tillad|samtyk|samtyck|hyvaks|salli|selva_|suostu|samthykk|leyfa|leyfi|noustu|luba|sain aru|jah_|piekrit|pienem|atlaut|atlauj|saprot|sutink|sutikt|priim|leisti|leidziu|supratau
akcept|zaakcept|zgadzam|zgoda|zezw|przyjm|wyrazam|sprejm|sprejem|strinj|soglas|dovol|prihvat|prihvac|slazem|slaz|pristaj|dozvol|dopust|прихват|слаж|пристај|прифак|прифат|согласув|дозвол|прием|съглас|разреш|разбр|приим|прийм|приин|прийн|погодж|згод|αποδοχ|αποδεχ|συμφων|συναιν|επιτρ|ενταξει|καταλαβ|de acord|am inteles|elfogad|engedely|hozzajar|egyetert|rendben|ertem|kabul|izin ver|onayl|tamam|anladim|prano|pranim|lejo|pajto|dakord|ne rregull|naqbel|accetta|taccetta|ippermet|dopust|dozvol|glac|aontaim|aontaigh|ceadaigh|onartu|ados_|d acord|enten|enig_|einig_|godtek|olen nous|annan nous|aktsept|sammala|δεχομ|συγκατατιθ|piekrist|dodu piekr|duodu sutik|stem in_|willige ein|suglasan|suglasna|saglasan|saglasna|сагласан|сагласна|дозвољ|позвол|consens_|consimt_|consinto|naccetta|halli_|privolim|privolit|beleegyez(?:em|ek)|katiliyor|toilim|pozwalaj|pozwalam|haller med|dau acord`);
export const ALL = re(`all_|everything|vse_|vsem_|vsech|vsim_|vsetk|alle_|alles_|allen_|aller_|samtliche|tout_|tous_|toutes|todo_|todos|todas|tot_|tots_|totes|tudo|tutto|tutti|tutte|allt_|alla_|allar|oll_|ollum|kaikki|kaikkien|kaiken|koik|koiki|koigi|visas|visus|visu_|visi_|viska|wszystk|sve_|svi_|svih|sva_|сві|све_|сви_|свих|сва_|сите|всички|всичко|всі|вси_|усі|уси_|все_|всіх|всих|ολα_|ολων|ολους|ολες|toate|tuturor|osszes|mind_|minden|mindet|mindent|tumunu|tumu|hepsi|butun|te gjitha|gjitha|kollox|kollha|uile|gach|guztiak|dena_|denak`);
// "I object to the processing for legitimate interests", beside a checkbox.
export const OBJECTION = re(`i object|object to|objection|widerspreche|widerspruch|m oppose|opposition|je refuse|me opongo|oponerme|m oposo|oponho|opor me|mi oppongo|oppormi|maak bezwaar|gor indsigelse|jeg protester|protesterer|motsatter|invand|vastustan|sprzeciw|vznasim namitk|namita|namiet|ugovarja|prigovor|приговор|възразя|заперечу|αντιτιθ|αντιταχθ|ma opun|opozit|tiltakoz|itiraz ed|iebilst|nesutinku su|vaidlen vastu`);
// Names that consent tools give the box of their banner. Such a box asks one thing only, in whatever words the site wrote into it.
export const TOOL_BOX = /(?:^|[\s#])(?:onetrust-(?:banner|consent|pc)-sdk|otCenterRounded|cky-(?:consent|modal|preference)[\w-]*|cookie-notice|cookie-law-info-\w+|cmplz-cookiebanner[\w-]*|cybotcookiebot\w+|didomi-(?:popup|notice|consent)[\w-]*|usercentrics-[\w-]+|qc-cmp2?-[\w-]+|iubenda-cs-banner|borlabs-?cookie\w*|cmpbox|cmpwrapper|gravitocmp[\w-]*|klaro|osano-cm-[\w-]+|tarteaucitron\w*|moove_gdpr_cookie\w*|axeptio[\w-]*|truste-[\w-]+|trustarc[\w-]*|termly[\w-]*|cookiefirst-[\w-]+|cookiescript[\w-]*|cookiehub[\w-]*|fc-consent-root|pubtech-cmp|tc-privacy-[\w-]+|hs-eu-cookie-confirmation|shopify-pc__banner[\w-]*|appconsent[\w-]*)(?=\s|$)/i;
// "We use information in files": Polish sites leave out which files.
const IN_FILES = / (?:wykorzystuj|uzywa|korzysta|stosuj)\p{L}* (?:z )?informac\p{L}* (?:\p{L}+ )?w plikach /u, SENT_IN = re(`przesl|wgra|zalacz|dolacz|dodan|zdjec|ktor`);
export const usesFiles = (t) => IN_FILES.test(t) && !SENT_IN.test(t);
// Settings, details, "let me choose".
export const SETTINGS = re(`setting|preferenc|manag|customi|~personali|options|choices|choose|configur|adjust|advanced|show details|details_|show purposes|purposes|more options|cookie center|privacy center
nastaven|nastavit|nastavte|spravovat|spravuj|sprava (?:souhlas|suhlas|cookie|soubor|subor|nastaven)|uprav|prizpus|prisposob|predvolb|volby_|moznosti|vice moznost|viac moznost|podrobn|vice_|viac_|~einstell|~anpass|~verwalt|konfigur|~auswahlen|praferenz|prafer|optionen|individuell|zwecke|details an|mehr optionen|parametr|personnalis|~gerer|gerer|reglage|choisir|choix|plus d options|plus doptions|finalites
personaliz|gestion|ajust|opcion|administr|defini|gerir|gerenc|opcoes|escolh|impostaz|gestisci|preferenz|opzioni|scegli|~instell|aanpass|pas_ aan|beheer|beheren|voorkeur|zelf|opties|indstil|tilpas|praeferenc|vaelg|vis detaljer|innstill|preferans|velg_|~installn|hantera|anpassa|preferens|valj_|valj sjalv|~asetuk|muokka|mukauta|hallit|hallinno|valinnat|lisavaihto|stillin|sersnid|stjorna|adlag|velja|seaded|seadista|halda[nm]?(?:e|a|da)? (?:eelist|kups|sead|nous|enda|oma|minu)|seadei|seadete_|kohanda|valikud|eelistus|iestatij|pielag|parvald|izveleties|izveles iesp|nustatym|tvarky|pritaik|parinkt|pasirinkti|valdyti|ustawien|ustaw_|dostosuj|zarzadz|opcje|preferencj|konfigur|spersonaliz|wybierz|zmien|zmieniam|szczegol
prilagod|upravlj|izberi|postavk|podesav|podesi|uredi|opcij|подешав|подеси|прилагод|управљ|управув|поставк|поставув|опции|опций|опција|настро|управл|персонализ|предпоч|избер|изабер|одабер|налашт|керув|керуван|параметр|персонал|вибрати|обрати|ρυθμισ|προσαρμ|διαχειρ|επιλογες|προτιμ|setari|gestionat|preferint|optiuni|modific|beallit|testresz|kezel|szemelyre|lehetoseg|opciok|reszlet|ayar|ozellestir|yonet|tercih|secenek|duzenle|cilesim|menaxh|rregullo|opsione|issettj|immanig|personalizza|socru|roghanna|bainist|saincheap|ezarpen|konfigurat|axustes|axustar`);
export const SAVE_VERB = re(`save_|zapisuj|saving|saves|confirm|apply_|submit|uloz|potvrd|potrd|speicher|sichern|bestatig|ubernehm|enregistr|sauvegard|valider|guardar|desar_|gorde|aplicar|gardar|salvar|gravar|salva_|salvare|conferm|applica_|opslaan|opsla|sla op|sla (?:\\p{L}+ ){1,3}op_|bevestig|bewaar|bewaren|gem_|gemme|bekraeft|lagre|bekreft|spara|bekraft|tallen|vahvist|vista_|stadfest|salvesta|kinnita|saglab|apstiprin|issaug|patvirt|zapisz|potwierdz|shrani|spremi|sacuva|snimi|сачува|сними|потврд|потврди|зачува|запази|запиш|потвърд|зберег|збереж|підтверд|пидтверд|αποθηκευ|επιβεβ|salvea|salvati|confirma|mentes|menti_|megerosit|kaydet|onayla_|ruaj|konfirm|issejv|ikkonferm|sabhail|deimhn`);
export const SELECTED = re(`select|selected|selection|my choice|my choices|choices|vybran|vyber|moj vyber|zvolen|~auswahl|ausgewahl|~wahl_|selecti|geselect|keuze|seleccio|selecion|selecao|selezion|scelt|mes choix|mon choix|ma selection|valgte|~valgt|udvalgt|utvalgt|valda|urval|mina val|valitut|valitse|valinta|valintan|valdar|valid|valikut|valitud|atlasit|izvelet|izveli|pasirinkt|pazymet|wybran|wybor|zaznacz|izbran|izbor|izbir|odabran|odabir|izabran|изабран|одабран|избор|избран|избрани|селек|вибран|вибір|вибир|обран|επιλεγμ|επιλογ|επιλογη|selectat|selecti|alegeri|kivalaszt|kijelolt|valaszt|secilen|secim|secili|zgjedhur|zgjedhj|perzgjedh|maghzul|ghazl|roghnaithe|hautatu`);
// "Continue with the necessary ones", also "with necessary settings": goes on with those and nothing else. "Continue to the necessary
// settings" does not. The word for "with" is an ending in Finnish, Estonian and Hungarian, and comes last in Turkish.
const GO_ON = re(`continu|proceed|go on_|weiter|fortfahr|fortsetz|poursui|seguir|siga_|sigue|prosegu|prossegu|doorgaan|verder|ga door|fortsaet|fortsett|fortsat|videre|vidare|jatka|afram|turpin|testi_|tesk_|pokrac|kontynu|przejdz dalej|dalej|nadalj|nastav|продълж|продолж|продовж|настав|συνεχ|folytat|tovabb|devam|vazhdo|lean_|kompli`);
const WITH_THE = / (?:with|mit|avec|con|com|amb|met|med|s|so|sa|z|ze|с|со|са|із|з|зі|με|cu|ar|su|me)(?: (?:the|my|your|just|only|den|dem|die|nur|les|las|los|le|i|gli|as|os|els|apenas|solo|uniquement|seulement|soltanto|alleen|de|het|kun|bare|endast|dom|pouze|jen|iba|len|tylko|samo|само|тільки|τα|μονο|doar|tikai|tik|unbedingt|absolut|absolutt|zwingend|technisch|strikt|strengt))*(?= (\p{L}+)(?: (\p{L}+))?)/gu;
const WITH_END = / \p{L}+(?:illa|ega|kkel|kkal|vel|val|lerle|larla) | ile /u;
export const goesOnWithNeeded = (t) => GO_ON.test(t) && ([...t.matchAll(WITH_THE)].some(([, a, b]) => NECESSARY.test(` ${a} `) || (COOKIE.test(` ${a} `) || SETTINGS.test(` ${a} `)) && NECESSARY.test(` ${b} `)) || WITH_END.test(t));
// "Already a subscriber? Log in": no choice for someone who is not one.
export const MEMBER = re(`log in|login|sign in|already|einlogg|anmeld|bereits|connect|deja|identifi|accedi|acced|iniciar|ya eres|gia_|entrar|inlog|logg inn|logga in|log ind|kirjaudu|prihlas|zalog|prijav|вход|увій|войти|συνδ|conect|bejelentk|giris`);
// Pay or subscribe, on a button.
export const PAY = re(`subscri|abonn|sabonn|mabonn|abonam|aboneaz|abon_|abo_|abos_|suscri|abbon|assinar|assinat|subscrev|predplat|prenumer|tilaa_|tilaajaks|askrif|abonē|abone|abonne|subskryb|narocnin|narocnik|pretplat|претплат|абон|передплат|συνδρομ|elofizet|abono|sintiu|pay_|paying|payer|payez|buy_|purchase|zaplat|platit_|koupit|bezahl|kaufen|payant|pagar_|pagare|pagamento|betaal|kopen_|betal|maksa_|maksat_|borga_|greida_|maksta_|moketi|zaplac|kup_|kupuj|placaj|placilo|plati_|platite|платит|плати_|плащан|заплат|оплат|купи_|πληρωσ|αγορα|cumpar|fizet|odeme|satin al|paguaj|bli_ (?:medlem|abon)|ad free|adfree|~werbefrei|ohne werbung|reklamfri|reklamefri|bez reklam|sans pub|senza pubbl|sin publi|sem publi|zonder advert|reklamsiz|pur_ abo|premium`);
export const PAY_TEXT = re(`subscri|abonn|sabonn|mabonn|abonam|aboneaz|predavan|abo_|suscri|abbon|assinat|assinar|predplat|prenumer|tilaaja|tilaus|askrif|abonē|abone|subskryb|telli_|tellimus|narocnin|pretplat|претплат|абонам|абонир|передплат|συνδρομ|elofizet|abono|sintius|per month|a month|mesicne|mesacne|monatlich|pro_ monat|par_ mois|al_ mes|al_ mese|per maand|miesiecznie|pur_ `);
const AD_FREE = re(`ad free|adfree|without ads|without adv|~werbefrei|ohne werb|ohne personalisierte werb|sans pub|sans la pub|senza pub|sin publi|sem publi|zonder adv|zonder rekl|reklamfri|reklamefri|uden rekl|uten rekl|utan rekl|ilman mainok|mainokseton|mainoksitta|an auglys|reklaamivaba|bez reklam|bez reklamy|be reklam|brez oglas|bez oglas|bez reklama|без реклам|без оглас|без рекл|χωρις διαφ|fara reclam|fara publi|reklammentes|reklam nelkul|reklamsiz|pa reklam|minghajr rikl|gan fogra`);
// "Reject and register", "refuse by creating an account", "log in to reject": a refusal that costs an account. Only the two in one
// label, joined: "log in" or "register" on a button of its own says nothing about the refusal.
const ACCOUNT = source(`regist|registr|regjistr|rregistr|rejestr|regisztr|rekister|inregistr|irregistr|erregistr|rexistr|zaregistr|zarejestr|registre|регистр|зарегистр|реестр|зареєстр|реєстр|зареестр|регистру|sign up|signup|log in|login|sign in|log on|join_|member|membership|account_|accounts_|akkoord_konto
anmeld|einlogg|konto_|kontos_|kundenkonto|benutzerkonto|mitglied|inscri|connecter|connectant|se connect|me connect|identifi|un compte|mon compte|votre compte|compte gratuit|cuenta_|iniciar sesion|inicia sesion|iniciando sesion|socio_|socia_|loguea
iscriv|accedi_|accedere_|accesso_|un conto|autentic|cadastr|inscrev|iniciar sessao|fazer login|conta_|uma conta|sessio_|soci_|inlogg|aanmeld|lid word|word lid|lid te word|logga in|skapa konto|bli medlem|bliv medlem|medlem|logg inn|logge ind|log ind|tilmeld|opret|opprett
kirjaudu|liity_|jasen|luo tili|luo tunn|nyskra|innskra|skra mig|skra inn|skraning|adgang_|logi sisse|sisselog|liikme|kontu_|pieslegt|pieslegs|ielogo|pieteik|biedr|paskyr|prisijung|uzsiregistr|nariu_|zaloz konto|zalog|czlonk|ucet_|ucet|prihlas|clenem|clenom|racun_|prijav|uclani|nalog_|clan_
налог_|пријав|учлани|најав|зачлен|профил_|акаунт|аккаунт|учетн|вписв|впиш|вход_|влез|членств|воити|авториз|обликов|увиити|увіити|обліков|εγγραφ|λογαριασμ|συνδεθ|συνδεσ|μελος_|fiok|bejelentk|belepes|tagga|cont_|un cont|autentif|conect|membru|kayit|kaydol|uye_|uyelik|hesap|giris yap|oturum
llogari|identifikohu|anetar|idhol_|illoggj|claraigh|cuntas|logail|kontua|saioa|bazkide`);
const JOIN = 'and|then|by|via|with|to|und|mit|durch|um|et|en|pour|avec|puis|y|e|con|para|per|com|i|amb|per a|og|for a|och|med|ja|ning|un|ir|oraz|a|in|ter|и|та|і|і|та|за|και|με|es|si|cu|ve|icin|dhe|per te|u|agus|le|eta|by way of';
const NO_ACCOUNT = / (?:without|no|not|ohne|kein\p{L}*|sans|sin|senza|sem|sense|zonder|uden|uten|utan|ilman|an|ilma|bez|be|brez|без|χωρις|nelkul|fara|pa|minghajr|gan) (?:\p{L}+ ){0,3}$/u;
const JOINED = new RegExp(` (?:${JOIN})((?: \\p{L}+){0,3}?)(?:${ACCOUNT})`, 'u'), BEFORE = new RegExp(`^(?: \\p{L}+){0,2}?(?:${ACCOUNT})\\p{L}*(?: \\p{L}+){0,3} (?:to|zum|um|pour|para|per|om|for at|for a|att|zeby|aby|zum|да|щоб|чтобы|για|pentru) `, 'u');
export const costsAccount = (raw) => {
  const t = norm(String(raw ?? '').replace(/[&+]/g, ' and '));
  if (t.length > 120 || t.replace(REJECT, '').replace(WITHOUT_CONSENT, '') === t && !NO_END.test(t) && !NO_START.test(t)) return false;
  // Past the refusal itself: "continue without accepting" has a joining word of its own.
  const m = t.match(JOINED);
  if (m) return !NO_ACCOUNT.test(`${m[1]} `) && !/^ \p{L}* (?:data|datos|dati|dados|daten|donnees|gegevens|udaj|dane)/u.test(t.slice(m.index + m[0].trimEnd().lastIndexOf(' ')).replace(/^ /, ' '));
  return BEFORE.test(t);
};
// Forms the lists above leave out: too short for them.
export const SUBSCRIBE = re(`assine_|assina_|assinante|wykup|subscreva|subskryp`);
// A sentence about the paid side.
export const isPaid = (raw, t) => PAY_TEXT.test(t) || SUBSCRIBE.test(t) || AD_FREE.test(t) || PRICE.test(raw);
// "Accept, or subscribe": the other way out of a wall.
export const OR = / (?:or|oder|ou|o|oppure|of|eller|tai|nebo|alebo|anebo|lub|albo|ali|ili|или|або|чи|ή|η|sau|vagy|veya|arba|vai|voi|otherwise|sonst|ansonsten|sinon|altrimenti|anders|ellers|annars|jinak|inak|inaczej|drugace|inace|иначе|інакше|αλλιως|altfel|kulonben|aksi) /;
export const PRICE = /\d\s?(?:€|eur\b|kč|czk|zł|pln|£|\$|kr\b|kr\.|ft\b|huf|lei\b|ron\b|лв|₺|tl\b|rsd|ден|₴|грн|chf|lek\b)|(?:€|£|\$|₺|eur|chf)\s?\d/i;
// raw: the text as shown (prices need their signs), t: norm(raw).
export const hasPrice = (raw) => PRICE.test(raw);

export const NEWSLETTER = re(`~newsletter|~nieuwsbrief|~nyhedsbrev|~nyhetsbrev|uutiskirj|frettabref|uudiskirj|jaunumu|naujienlaisk|zpravodaj|spravodaj|hirlevel|infolettre|lettre d info|boletin|bulten|buletin|bilten|бюлетин|билтен|розсилк|ενημερωτικ|nuachtlitir|podcast|push`);
// "29 kr. om måneden" is one sentence.
const SENTENCES = /(?<=[.!?])(?<!(?:^|[\s\d])(?:kr|pr|mdr|md)\.)\s|\n/i;
// Offers for a newsletter are no wall, whatever they cost.
export const withoutNews = (text) => text.split(SENTENCES).filter((s) => !NEWSLETTER.test(norm(s))).join('\n');
// "€ 3,30 pro Monat", "29 kr/måned": a price that comes again is a subscription, whatever word the site has for it.
export const PERIOD = re(`month|monat|mois_|mes_|meses_|mensu|mese_|mesi_|mensil|mensal|maand|maned|manad|kuukau|kuussa|mesic|mesac|miesiac|miesiec|mies_|mesec|mjesec|месец|місяц|месяц|μηνα|μηνια|honap|havi_|havonta|luna_|lunar|ay_|aylik|ayda_|kuus_|menes|manud|manudi|muaj|mhi_|xahar|xhar|sena_|year|jahr|annee|annuel|ano_|anual|anno_|annual|jaar|aar_|arlig|vuosi|vuode|rok_|rocne|rocznie|roku_|leto_|letno|godis|godin|годин|рік_|год_|ετος|χρονο|ev_|evente|yil|week|woche|semaine|semana|settiman|uge_|vecka|viikko|tyden|tyzden|tydzien|tygod`);
export const paidText = (text) => withoutNews(text).split(SENTENCES).some((s) => hasPrice(s) && PERIOD.test(norm(s)));
export const isWallText = (raw, t) => PAY_TEXT.test(t) && (PRICE.test(raw) || AD_FREE.test(t)) || PRICE.test(raw) && paidText(raw);
// Is an "accept or pay" box about cookies or data at all? A link to the privacy policy under a form does not make it one, nor does a
// "consent" to a newsletter.
const POLICY_NAME = new RegExp(`(?:${POLICY})\\p{L}*(?: \\p{L}+){0,3}?(?:${PRIVACY.source})\\p{L}*|(?:${PRIVACY.source})\\p{L}*(?: \\p{L}+){0,1}?(?:${POLICY})\\p{L}*| (?:datenschutz|privacy|personvern|integritets|tietosuoja|personuvernd\\p{L}*)(?:erkl|bestimm|richtl|hinw|verkl|pol|bel|state|selost|kaytan|stefn)\\p{L}*`, 'gu');
export const wallTopic = (t) => {
  const left = t.replace(COOKIE_POLICY, ' ').replace(POLICY_NAME, ' ');
  return COOKIE.test(left) || !NEWSLETTER.test(t) && (PRIVACY.test(left) || CATEGORIES.test(left) || TRACK.test(left) || PURPOSES[4].test(left) || PURPOSES[1].test(left) && NECESSARY.test(left));
};
// Buttons no refusal carries: leaving the site, selling data (US notices), deleting, legal notices.
// "Save & exit" leaves the settings, not the site.
export const AND_LEAVE = / (?:(?:and|und|et) )?(?:exit|verlassen|quitter) $/;
export const OTHER = re(`language|sprache|langue_|idioma|lingua_|taal_|sprak_|sprog_|kieli_|nyelv|jezik|jazyk|jezyk|limba_|език|јазик|језик|мову|мова|γλωσσ|kalba_|kalbą|valodu|valoda|keel_|lugha|gjuha_|teanga|exit|leave (?:the_|this|site|page|web)|verlassen|quitter|sell_|share_|opustit|log in|login|sign in|delete|remove_|smazat|vymazat|loschen|supprimer|eliminar|borrar|verwijder|slett|slet_|radera|ta bort|poista|usun|izbris|obrisi|изтри|избриш|обриш|видалит|διαγραφ|sterge|torles|fshi_|always active|immer aktiv|toujours act|siempre act|vzdy akt|vendors|partners`);
// A settings label that names a document or a list, not the settings.
export const DOCUMENT = re(`polic|zasady|richtlin|beleid|policy|imprint|impressum|legal|mentions|learn more|read more|erklarung|verklaring|statement|privacyverkl`);

// ---- boxes that are something else ----
// Any of these near the top of a box, or anywhere in a short one, and it is left alone.
export const ELSEWHERE = re(`friend|follow request|follower|connection request|wants to (?:connect|share|access|join|follow|call)|pratelst|priatelst|freundschaft|freund_|freunde|demande d ami|des amis|en ami|amistad|amizade|amico|amicizia|amici_|vriend|venneanm|vennefor|venner|vanforf|vanner|kaveri|ystavap|vinabeid|vinur|sobra|sober|znajom|prijatel|пријат|приятел|друж|друзі|φιλια|φιλος|baratk|ismeros|arkadas|miqesi|miku_|mik_|hbiberi|habib|cairde
invitation|invite_|invites_|invited|inviting|invitac|invitat|invitado|invitad|invitato|invito_|~pozvan|pozvank|pozyv|einlad|eingeladen|uitnod|uitgen|convid|convit|inviter|indbyd|inviterer|inviteret|invitert|inbjud|bodid_|bod_|bodsbref|kutse|kutsub|on kutsutud|uzaicin|ielug|kviec|pakviet|kviet|zapros|zaprasz|vabilo|vabi_|vabljen|povablj|povabil|pozivnic|poziva_|pozvao|pozvani|позива_|позивниц|позван|покан|запрош|προσκλ|προσκαλ|meghiv|davet|ftes|ftuar|ftoi|stedin|cuireadh
contract|smlouv|zmluv|~vertrag|contrat|contratt|~overeenkomst_|~kontrakt|~avtal|~sopimu|~samning|~leping|ligum|sutart|umow|pogodb|ugovor|уговор|договор|договір|договир|συμβασ|συμβολ|szerzod|sozlesm|kontrat|conradh|tenancy|lease_|nda_|podepis|podpis|unterschr|unterzeich|signature|signez|signer|firmar_|assinatura|ondertek|underskr|signera|allekirj|undirrit|allkirj|parakst|pasiras|потпиш|подпиш|підпис|пидпис|υπογρα|semnat|semnez|alair|imzala|nenshkr|iffirma|siniu|sinigh|processing agreement|agreement with|agreement between|license agreement|user agreement|tenancy agreement|recorded|the chat_|aufgezeichnet|nahravan
your order|order no|order number|purchase order|new order|orders_|objednav|bestellung|bestellen|commande|pedido|encomenda|ordine_|bestelling|bestelnum|ordre|bestilling|bestallning|tilaukse|tilauksen|tilaus_|pontun|tellimus|pasutij|uzsakym|zamowien|narocil|narudz|поруџб|нарачк|поръчк|замовлен|παραγγελ|comanda|comenzii|rendeles|megrendel|siparis|porosi|ordni|ordu
newsletter|mailing list|discount code|odber|nyhedsbrev|nyhetsbrev|uutiskirj|frettabref|uudiskir|jaunumu|naujienlais|biuletyn|novick|novicnik|bilten|билтен|бюлет|розсилк|ενημερωτικο δελτ|ενημερωτικα δελτ|hirlevel|e bulten|bulten|buletin|nuachtlit|nieuwsbrief|infolettre|boletin|bolet|butllet|rabattkod
notifications|push notif|push_|notifikac|notifikace|benachricht|meldingen|varsler|varsling|aviseringar|notiser|ilmoituksia|ilmoitukset|tilkynningar|teavitusi|teavitused|pazinojumus|pazinojumi_|pranesimus|pranesimai|powiadom|obvestila|obavijesti|obavestenj|обавештењ|известув|известия_|сповіщ|сповищ|ειδοποιησ|notificar|notificac|notificaciones|notificacoes|notifiche|notificari|notificaril|ertesites|bildirim|njoftime|notifiki|zasilat ozn|posilat ozn|posielat ozn|upozornen
age verif|age check|verify your age|your age|adults only|adult content|dospel|plnolet|zletil|erwachs|volljahr|altersv|altersp|majeur|majorite|adultes|mayor de edad|mayores de|edad_|maior de|maiores de|idade|maggiorenn|maggiore eta|dell eta_|la tua eta_|tua eta_|vostra eta_|di eta_|eta minima|eta richiest|eta legale|volwass|meerderj|leeftijd|voksen|alder_|aldersg|aldersk|vuxen|aldersgr|aldersv|aikuis|taysi ik|ikaraj|~ikais|aldur|taisealis|taiskasv|vanus|pilngad|vecum|pilnamet|amzi|pelnolet|wiek|polnolet|punoljet|punolet|пунол|пълнол|полнолет|повнол|вік_|вашу вік|ενηλικ|ηλικια|majorat|varsta|nagykor|eletkor|yetiskin|reşit|resit_|yasindan|moshe|mosha|adult|eta tieghek|aois|(?:1[5-9]|2[01]) (?:let_|rok|jahr|years|year_|ans_|anos|anni|anys|jaar|ar_|vuot|ara_|aasta|gad|metu|met_|lat_|godin|годин|рок|ετων|ετη|ani_|de ani|ev|yas|vjec|vjet|(?:il )?sena|bliain|plus)
calendar|kalend|meeting|schuzk|stretnut|besprech|reunion|reuniao|riunion|vergader|mote_|motet|kokou|fundur|fundar|koosol|sapulc|susitik|spotkan|sestan|sastan|састан|среща|зустріч|зустрич|συναντ|sedint|intalnir|megbesz|ertekezl|toplanti|mbledhj|laqgha|cruinni|appointment|rendez vous|termin_|terminein|cita_|afspraak|moedet|modet|modeind|videocall|video call|incoming call|hovor|anruf|appel_|llamada|chamada|chiamat|oproep|opkald|samtal|puhelu|simtal|kone_|zvans|skambut|polacz|klic_|poziv_|дзвін|повикув|обажд|κλησ|apel_|hivas|telefonat|sejha
payment|platb|platba|zahlung|uberweis|paiement|virement|pago_|pagos|pagament|betaling|betalning|maksun|maksua|maksut|greidsl|makse|maksaj|mokejim|platnosc|przelew|placil|placanj|uplat|плаќањ|плаћањ|плащан|платіж|платиж|πληρωμ|plata_|platii|kifizet|atutal|fizetes|odeme|pagese|hlas_|hlasijiet|iocaiocht|credit card|card ending|invoice|faktur
recipe|recept|rezept|recett|receta|receita|ricett|opskr|oppskr|resept|uppskr|retsept|рецепт|συνταγ|reteta|retete|oideas|tarifi|przepis na|flour|butter|mouk|mehl_|farine|harina|farinha|farina|bloem|hveiti|jauho|jahu_|milti|miltai|maka_|maki_|moke_|brasn|брашн|борошн|αλευρ|faina_|liszt|un_ ve|miell|dqiq|~cokolad|~schoko|chocol|cioccol|choklad|chokolad|sjokol|suklaa|sukkul|sokolaad|sokolad|czekol|шокол|чокол|σοκολ|ciocol|csokol|cikolat|cokoll|cikkul|seacl
data request|access request|deletion request|erasure|request_ (?:for|to|from)|copy of your data|right to be|zadost o|ziadost o|auskunft|loschantrag|antrag_|demande d acces|demande d effac|anmodning|begaran|begaera|foresporsel|innsynsb|pyynto|pyynno|beidni|taotlus|pieprasij|prasym|wniosek|wniosk|захтев|барање|искане|запит|αιτημ|αιτησ|cerere|cererea|kerelem|kerelm|talep|talebi|kerkes|talba_|iarratas
(?:know|access|use|share) your location|polohu|ihren standort|votre position_|tu ubicacion|su ubicacion|la tua posizione|je locatie|uw locatie|din placering|din posisjon|din plats_|sijaintiasi|stadsetningu|camera|microphone|mikrofon|kamer
survey|pruzkum|prieskum|umfrage|sondage|encuesta|inquerito|sondaggi|enquete|undersogelse|undersokelse|undersokning|kysely|konnun|kusitlus|aptauj|apklaus|ankiet|anket|анкет|опитув|ερευνα|sondaj|felmeres|sondazh|stharrig|suirbhe
workspace|the team_|zum team|teamet_|teamu_|tiimi|l equipe_|a equipa_|squadra|jobangebot|stellenang|pending|prietenie|prieteni_|draugau|draugyst|draudzib|draugu_|kutsun_|on kutsuttu|demande de (?:supp|copie|portab|rectif)|richiesta di (?:canc|acces|amic|elim|copia)|solicitud de (?:supr|acces|amis|elim|rect)|pedido de (?:apag|acess|elim|amiz|reti)|verzoek (?:tot|om)|zahtevek|zahtev_|zahtjev_|zahtjevu|tymu|arbeitsber|squadra|werkruimte|approval|job offer|offer letter|e mail|email|mejl|sahkopost|elektronsk|transfer_|download the app|install the app|nuts_|allerg|personalised icing|wants to (?!use cookies)|technician|techniker|technik_|remote session|fernzugriff|vzdalen|ingredien|icing|eat_|your child|chef_|oven_|zutat|przepis_|skladnik|ingrediens`);
// "Nous vous invitons à lire…" is not an invitation.
// "Terms of contract" is what a site calls its terms of use.
export const NOT_ELSEWHERE = / (?:altalanos )?szerzodesi feltetel\p{L}*| smluvni\p{L}* podmin\p{L}*| zmluvn\p{L}* podmienk\p{L}*| vertragsbedingung\p{L}*| condizioni contrattuali| condiciones contractuales| condicoes contratuais| conditions contractuelles| conditii\p{L}* contractuale| warunk\p{L}* umowy| uvjet\p{L}* ugovora| pogodben\p{L}* pogoj\p{L}*| avtalsvillkor\p{L}*| avtalevilkar\p{L}*| sopimusehd\p{L}*| sopimusehto\p{L}*|(?: vous| les| te| li| la| vi| ti)? (?:invitons a|invite a|invitamos a|invitiamo a|invita a|convidamos|invitam sa)|(?: unter| under) 1[36] (?:jahren?|years?)(?: alt| old| of age)?/gu;
// Terms-of-service boxes: left alone unless they also say the site uses cookies.
export const TERMS = re(`terms of|terms and|our terms|terms_ conditions|podmink|podmienk|nutzungsbed|geschaftsbed|agb_|conditions|condiciones|condicoes|termos|termini|condizioni|voorwaarden|vilkar|villkor|kayttoeh|skilmal|tingimus|lietosanas|noteikum|salyg|regulamin|warunk|pogoj|uvjet|uslov|услов|умов|οροι|ορους|termeni|feltetel|aszf|kosul|sartlar|kusht|tearmai`);

// ---- broad vocabulary: short and informal answers ----
const REJ_MORE = `block|forbid|prohibit|(?:turn|switch|keep|leave|stay)(?: \\p{L}+){0,2} off|no (?:cookies|track\\p{L}*|optional\\p{L}*|extra\\p{L}*)|not (?:accept|agree|allow|consent)|count me out|say no|that way|dont (?:track|want)|do not (?:track|want)|withhold|object to|keep(?: \\p{L}+)? (?:private|minimal|basic)|withdraw
blockier|untersag|ausschalt|abschalt|deaktivier|abwahl|nicht (?:gestatt|verfolg|setzen|nutzen|aktiv)|keine (?:optional|track|zustimm|analy|werbe|zusatz)\\p{L}*(?: cookies)?|aus lassen|ausgeschaltet lass|weglass|verzicht|widerruf
bloqu|desactiv|sans (?:cookie|trac|les cookies)|pas de (?:cookie|trac)\\p{L}*|pas d accord|ne (?:\\p{L}+ ){1,2}pas_|decliner|m oppose|opposer|non aux(?: \\p{L}+)?|supprimer tou
descart|prohib|sin (?:cookies|rastre|segu)|no (?:quiero|usar|activ|consiento)|prefiero no|oponer
blocca|bloccare|disattiv|vieta_|vietare|senza (?:cookie|tracc)|nessun cookie|preferisco (?:di )?no|non (?:voglio|attiv|traccia)|cancella tutt
desativ|proib|sem (?:cookies|rastre)|nao (?:quero|ativ|usar)|prefiro nao
blokk|blokker|uitschak|uitzett|uitgeschak|verbied|uit laten|liever geen(?: \\p{L}+)?|geen (?:optionele|track|toestem|analyt|extra)\\p{L}*(?: cookies)?|zonder (?:cookies|track)
forneka|avaktiv|stang(?:a)? av|slå av|sla (?:\\p{L}+ )?(?:av|fra)|bloker|blockera|nekt_|nekte_|nekter_|forby|deaktiver|hold (?:\\p{L}+ )?(?:fra|av)|behall (?:\\p{L}+ )?av|tillat inga|ingen (?:cook|informa|kak|spor)\\p{L}*|inga (?:cook|kak)\\p{L}*
esta (?:kaik|evas|val)|poista kaytos|pida (?:\\p{L}+ )?pois|jata pois|torju|ei evast\\p{L}*
slokkva|banna_|engar (?:kok|vafr)\\p{L}*
keela|blokeeri|lulita(?: \\p{L}+)? valja|jata(?: \\p{L}+)? valja|loobu|ilma kups\\p{L}*
izslegt|izsledz|blok(?:e|et)|neiesled|bez sikd\\p{L}*
isjungti_|isjungiu|blokuo|uzdraus|nejjung|neijung|nenaudo
zablok|wylacz_|wylaczy|wylaczam|wylaczen|zrezygn|nie (?:chce|uzyw|wlacz)|bez (?:ciast|plikow|cookie|sledz)\\p{L}*|zabron
blokovat|zablok|vypnut|vypnout|nechat vypn|bez (?:cook|susen|sledov|volitel|dals|souborov)\\p{L}*|nedovol|nepouziv|nezapin|neprej|odepr|nedavam|neudel
bez (?:sledov|volitel)\\p{L}*|nezapin|neprajem|nedavam
blokiraj|izklop|prepov|brez (?:pisk|sled)\\p{L}*|ne vklop|ne zelim
blokir|iskljuc|zabran|bez (?:kolac|prac)\\p{L}*|ne ukljuc|ne zelim|uskrat
блокир|искључи_|искључит|исклучи_|исклучет|забран|без (?:колач|прат|прасл|следен)\\p{L}*|не желим|не сакам|ускрат|оневозмож
изключи_|изключв|изключет|без (?:бискв|просл)\\p{L}*|не желая|не искам
вимкн|блокув|заблок|без (?:cook|кук|файл|ві|ви)\\p{L}*|не хочу|не бажаю|не вмик|не давати
αποκλεισ|απενεργ|μπλοκ|χωρις (?:cook|παρακολ)\\p{L}*|δεν θελω|απαγορ
blocheaz|blocare|dezactiv|interz|fara (?:cook|urmar)\\p{L}*|nu (?:vreau|doresc|activ)
kikapcs|blokkol|tiltas|tiltom|nem (?:kerek|szeretn|akar)|sutik nelkul|mellozz
engelle|devre disi|istemiyor|cerezsiz|kapali kals
blloko|caktivizo|ndalo|pa (?:cook|gjurm)\\p{L}*|nuk dua
imblokka|itfi_|minghajr (?:cook|track)\\p{L}*|ma rridx|ma \\p{L}+x_
cuir bac|blocail|much_|gan (?:fian|rian)\\p{L}*|nil uaim|ni thug
gwrthod|ofleggen|ofleen`;
// "I do not agree", "I disagree", "I give no consent", "do not allow": the word for agreeing with a "not" before it, after it
// or grown onto it. Read before anything else, as the same words without the "not" are the accept (test/general/disagree.mjs).
const YET = '(?= (?:$|zu |ein |in |det |dette |cookie|kak|kok|informa|vafra|alle |alla |allt ))'; // not "accept not-necessary ones"
const DIS = [
  '(?:not|dont|do not) (?:accept|agree|allow|consent|permit)\\p{L}*', 'disagree',
  '(?:не|нисам|не съм|немој|немои|не сам) (?:се |го |ги |ја |јас |бих )?(?:(?:давам|дам|даваите|даваи|даjем|дајем|даем|даю|надаю|надавати|давати|желим да) )?(?:съглас|приема|прием|позвол|разреш|саглас|слаж|прихва|прифа|приста|дозвол|дозвољ|одобр|согласув|згод|згідн|погодж|приим|приин|прийм|прийн)\\p{L}*',
  '(?:несъглас|несаглас|несоглас|незгод|непогодж)\\p{L}*',
  '(?:ne|nisam|nemoj|nemojte|nisem|nismo) (?:se |to |ga |bih )?(?:(?:dajem|dam|daj|dajemo|zelim|udeljujem) )?(?:suglas|saglas|slaz|slaz|prihva|prista|dopus|dopust|dozvol|privol|odobr|strinj|soglas|sprej|dovol)\\p{L}*',
  '(?:nesuglas|nesaglas|nesoglas|neakcept|nesouhlas|nesuhlas|nepovol|neprij|nesvol)\\p{L}*', '(?:nedavam|nedat|nedam|neudel\\p{L}*) (?:souhlas|suhlas)\\p{L}*',
  '(?:brak|bez|nie wyrazam|nie udzielam|nie daje) (?:zgody|zgode|zgoda)', 'nie (?:zgadz|akcept|zezw|pozw|pozwal|przyjm|wyraz)\\p{L}*',
  '(?:jeg |jag |eg )?(?:er |ar )?(?:accepter|aksepter|acceptera|godtar|godtek|godta|godkann|godkanner|godkend|samtyk|samtyck|tillad|tillat|tilat|tillater|giver|gir|ger|enig|einig|overens)\\p{L}* (?:det |dette )?(?:ikke|ikkje|inte|icke|ej)(?: (?:samtykke|samtycke|tilladelse|tillatelse))?' + YET,
  '(?:ikke|ikkje|inte|icke|ej) (?:accepter|aksepter|godta|godkann|godkend|godtek|samtyk|samtyck|tillad|tillat|enig|einig)\\p{L}*', '(?:uenig|ueinig|oenig)', 'haller inte med', 'gar inte med(?: pa det)?', 'inget samtycke', 'intet samtykke',
  '(?:samthykki|samthykkja|leyfi|leyfa|leyfid)(?: thad)? ekki' + YET, 'ekki (?:samthyk|leyf|sammala)\\p{L}*', 'osammala',
  '(?:accepteer|akkoord|aanvaard|toestaan|instemmen)(?: dit| dat)? niet' + YET, 'niet (?:akkoord|accepter|toestaan|toestem|instem|aanvaard|mee eens|eens)\\p{L}*', 'stem(?: er)? niet (?:mee )?in', 'geen toestemming', '(?:het )?(?:er )?niet mee eens', 'oneens',
  '(?:akzeptiere|erlaube|gestatte|genehmige)(?: das| dies)? nicht' + YET, '(?:willige|stimme)(?: dem)? nicht (?:ein|zu)', 'nicht (?:zustimm|einverstand|akzept|einwillig|erlaub|zulass|gestatt|zu)\\p{L}*', '(?:keine|ohne) (?:einwilligung|zustimmung|erlaubnis)',
  '(?:ei|en|ma ei|mitte|ara|ala|alka|emme|me ei) (?:ole |anna )?(?:nous|noustu|luba|lubada|aktsept|hyvaks|suost|sall|suostum)\\p{L}*', 'eri mielta',
  '(?:ne |n )?(?:suis|sommes|autorise|autorisez|autoriser|accepte|acceptez|accepter|consens|consentir|consentez|permets|permettre|donne) pas(?: (?:d accord|mon accord|mon consentement))?', 'pas (?:d accord|de consentement|accepter|autoriser|consentir)', 'ne pas (?:accepter|autoriser|consentir|permettre|donner)(?: \\p{L}+ consentement)?', '(?:en )?desaccord',
  '(?:δεν|δε|μη|μην|να μην|οχι)(?: το| τα| τους)? (?:συμφων|αποδεχ|αποδεκ|αποδοχ|συναιν|συγκατ|δεχ|επιτρ)\\p{L}*', 'διαφων\\p{L}*',
  '(?:nem|ne) (?:ert\\p{L}* egyet|fogad\\p{L}*(?: el)?|egyez\\p{L}* bele|jarul\\p{L}* hozza|enged\\p{L}*|elfogad\\p{L}*)',
  '(?:ni|na) (?:aont|chead|cead|ghlac|glac|thoil|toil)\\p{L}*(?: leis)?',
  '(?:non|nessun) (?:(?:sono |siamo )?d accordo|accett\\p{L}*|accons\\p{L}*|consen\\p{L}*|autoriz\\p{L}*|permett\\p{L}*|do (?:il )?(?:mio )?consenso)',
  '(?:nepiekr|neatlau|neatlauj|nepienem|nesutin|nesutik|neleis|neleid|nepriim)\\p{L}*', 'nedodu piekris\\p{L}*', 'neduodu sutikim\\p{L}*', 'nav piekris\\p{L}*',
  'ma (?:naqbilx|naccettax|naghtix(?: il| l)? kunsens|nhallix|nippermettix|taqbilx|taccettax)', '(?:taccettax|thallix|naqbilx|naccettax|nhallix)',
  '(?:no|nao) (?:(?:estoy|estamos|estou|esta|estic) (?:de |d )?(?:acuerdo|acordo)|concord\\p{L}*|acept\\p{L}*|aceit\\p{L}*|consient\\p{L}*|consint\\p{L}*|consent\\p{L}*|permit\\p{L}*|autoriz\\p{L}*|(?:doy|dou|dar) (?:mi |o |meu |o meu )?consent\\p{L}*)', '(?:en )?desacuerdo', '(?:discordo|discordar|discordamos|em desacordo|nao concorda)',
  'nu (?:sunt|suntem) de acord', 'nu (?:accept|consimt|permit)\\p{L}*', 'nu imi dau (?:acordul|consimtamantul)', 'dezacord',
  '(?:kabul etmi|onayla?mi|onay vermi|izin vermi|riza (?:gostermi|vermi)|katilmi)\\p{L}*', '(?:kabul etme|izin verme|onay verme|onaylama|riza verme|riza gosterme)(?= )',
].map((x) => ` (?:${x})`).join('|');
export const DISAGREE = new RegExp(`(?:${DIS})(?= )`, 'gu');
// Buying, only read in a button that also refuses: "Køb adgang og afvis" (buy access and refuse). On its own it is any shop's button.
export const BUYS = re(`buy|purchase|pay_|kob_|kobe_|kober_|kop_|kopa_|koper_|kjop|kaup|kauf|erwerb|koop|kopen|aanschaf|achet|achat|acquer|compra|comprar|adquir|acquist|cumpar|achizi|osta_|ostan_|ostaa_|osto|ostke|osti_|vasarl|megvasar|megves|vesz_|koupit|kupte|kup_|kupit|kupuj|kupic|kupi_|kupite|zakoup|zakup|wykup|nakup|купи|купу|придба|закуп|αγορ|αγορα|pirkti|pirkt_|pirk_|perk|isigy|iegad|ixtri|nixtri|ceannaigh|ceannach|satin al|blej|erosi`);
export const MARKS = re(`select|check_|tick_|mark_|markier|ankreuz|cocher|coch_|marcar|marca_|spunta|aanvink|vink_|markeer|marker_|afkryds|kryds|merk_|markera|kryssa|merkitse|valitse|margi_|atzim|pazym|zaznac|oznac|oznaci|označ|kijelol|bejelol|bifa|bifeaz|отбел|отмет|познач|означ|избер|изабер|σημειω|τσεκ|immarka|marcail|isaretle`);
export const REJECT = new RegExp(`${source(`${REJ_VERB}\n${REJ_MORE}`)}|${DISAGREE.source}`, 'gu');
// "Continue without consent", in the order each language says it. Only small words may stand between: "without ads by
// accepting" is no refusal. One stem for agreeing per language is enough; the lists above have the short forms.
const SMALL = '(?: (?:a|the|to|my|your|any|giving|granting|zu|die|meine|ihre|deine|erteilte|de|votre|mon|le|les|la|l|las|los|el|su|mi|dar|dare|il|lo|i|o|os|as|meu|seu|het|te|mijn|uw|at|give|dit|a|gi|ditt|att|ge|min|udeleni|udelenia|udzielenia|wyrazenia|wyrazania|vyjadreni|davanja|dajanja|давања|надання|να|την|τη|acord|acorda|da|да|thess|ad|ma|mo|mhux)){0,3}';
const AGREEING = `accept|agree|consent|permi|akzept|zustimm|zuzustimm|einwillig|annahm|einverst|erlaub|accord|acept|aceit|acuerdo|autoriz|autoris|accett|acconsent|aanvaard|toestem|toe te stemmen|akkoord|instemm|samtyk|samtyck|samthyk|godta|godkj|godka|godken|aksept|suostum|hyvaks|nousolek|piekris|akcept|zgod|souhlas|suhlas|prijet|prijat|prijmut|prijim|soglas|sprej|privol|prista|prihva|saglas|suglas|odobr|прихва|приста|саглас|соглас|съглас|согласи|приема|прийнят|приин|згод|прифа|одобр|αποδοχ|αποδεχ|συγκατ|συναιν|εγκρι|consim|glac|ghlac|toili|tacc|kunsens|taqbel|pranu|pranim|pelqim|mirati|sutik|leidim`;
export const WITHOUT_CONSENT = new RegExp(` (?:without|ohne|sans|sin|senza|sem|sen|zonder|uden|uten|utan|ilman|bez|brez|без|χωρις|fara|gan|minghajr|ilma|sense)${SMALL} (?:${AGREEING})\\p{L}*`
  + `| an${SMALL} samthyk\\p{L}*| pa (?:pranu|pranim|pelqim|mirati)\\p{L}*| be (?:sutik|leidim)\\p{L}*`
  // The word for "without" comes after, or is an ending.
  + `| (?:elfogad|hozzajarul|beleegyez|engedely|jovahagy)\\p{L}* nelkul| (?:onar|baimen|adostas)\\p{L}* gabe| (?:kabul|onay|izin|riza)\\p{L}* (?:olmadan|etmeden|vermeden|almadan)`
  + `| (?:ilma )?(?:onaysiz|izinsiz|rizasiz|noustumata|nousolekuta|suostumuksetta|hyvaksymatta|nesutik\\p{L}*|nepiekrit\\p{L}*)(?= )`, 'gu');
const NO_WORD = `(?:no|non|nein|nee|nej|nei|ei|ne|nie|nem|nao|nu|не|ні|ни|οχι|hayir|jo|le|ez|nope|nah|ni)`;
// "No" with anything after it that is not a yes or a way to the settings ("no problem", "no, let me choose").
export const NO_START = new RegExp(`^ ${NO_WORD} (?!problem|worri|doubt|limit|stress|проблем|πρόβλ|gorm)(?:\\p{L}+ ){1,6}$`, 'u');
export const NO_SHORT = re(`manter deslig|остави исклуч|остави искључ|mantener desactiv|laat uit|være sla|vaere sla|forbli av|please don|bitte nicht|surtout pas|por favor no|leave me alone|none_|nothing|never_|not (?:today|now|for me|interested|this time|really|on my)|rather not|pass_|skip|maybe later|im good|i m good|leave me|stay private|protect my|no way
nicht jetzt|heute nicht|jetzt nicht|lieber nicht|bitte nicht|keine_|nichts|gar nicht|niemals|auf keinen|spater|geht auch ohne
pas (?:maintenant|aujourd|question|pour moi)|plus tard|jamais|aucun_|rien_|surtout pas|sans facon
ahora no|hoy no|nunca|ninguna|ninguno|mejor no|ni hablar|mas tarde|non ora|non adesso|mai (?:e poi mai|piu)|nessuno|nessuna|niente|meglio (?:di )?no|piu tardi|anche no|agora nao|hoje nao|nenhum|mais tarde|melhor nao|nem pensar
niet nu|nu niet|vandaag niet|nooit|geen_|niets|liever niet|hoeft niet|doe maar niet|inte nu|inte idag|aldrig|aldri_|inga_|ingen_|senare|senere|helst i[kn]|ikke (?:nu|na_|i dag)|ellers tak
ei nyt|ei tanaan|myohemmin|en halua|ei mitaan|ei yhtaan|mieluummin e|en kiitos|ekki nuna|aldrei|engar_|enga_|helst ekki|mitte|hiljem|parem mitte|ei soovi
ne tagad|nekad|velak|neko_|labak ne|ne dabar|niekad|veliau|nieko|geriau ne|jokiu|nie teraz|nigdy|zadn|pozniej|lepiej nie|wole nie|nic_
ted ne|dnes ne|nikdy|zadn|pozdeji|radeji ne|radsi ne|ani nahodou|obejdu|diky ne|teraz nie|dnes nie|ziadn|neskor|radsej nie|ne zdaj|nikoli|noben|pozneje|raje ne|ne sada|nikad|nijed|nikakv|kasnije|radije ne|bolje ne|nista
никад|ниједа|никакв|касније|радије не|боље не|ништа|не сега|никога|по късно|по добре не|нищо|подоцна|подобро не|ништо|не зараз|ніколи|никол|жодн|пізніше|пизнише|краще н|нічого|ничого
οχι τωρα|ποτε_|κανενα|αργοτερα|καλυτερα οχι|τιποτα|nu acum|niciodata|niciun|mai tarziu|nimic|mai bine nu|most nem|ma nem|soha|semmi|kesobb|inkabb nem|egyik sem|egyiket sem
simdi degil|bugun degil|asla_|hicbir|daha sonra|istemem|kullanma|gerek yok|jo tani|kurre|asnje|me vone|me mire jo|mhux issa|qatt|xejn|aktar tard|ahjar le|ni anois|riamh|nios deanai|b fhearr|faic|nil_`);
// A word for "without" up front, or "only"/"just" plus something that is neither everything nor a purpose.
// "Rather not", "better no": ends in the word for no. "Why not?" is a yes.
export const WHY_NOT = re(`why not|warum nicht|pourquoi pas|por que no|porque no|perche no|porque nao|por que nao|waarom niet|varfor inte|hvorfor ikke|miksi ei|af hverju ekki|miks mitte|kapec ne|kodel ne|czemu nie|dlaczego nie|proc ne|preco nie|zakaj ne|zasto ne|зашто не|защо не|чому ні|чому б ні|γιατι οχι|de ce nu|miert ne|neden olmasin|pse jo|ghaliex le`);
export const NO_END = /^ (?:\p{L}+ ){1,3}(?:nie|ne|nicht|niet|ikke|inte|ei|no|not|nu|nem|не|ні|ни|οχι|jo|le|degil|non|nao|ekki|mitte|nelkul|ilman) $/u;
export const WITHOUT = /^ (?:\p{L}+ ){0,2}(?:without|ohne|sans|sin|senza|sem(?! s nimi| $)|zonder|uden|uten|utan|ilman|bez|brez|без|χωρις|fara|gan|minghajr|ilma|sense) /u;
export const BASIC = re(`basic|basics|bare_|minim|needed|needful|what you need|what s needed|vital|zaklad|~grund|unverzicht|du minimum|de base|basic|basis|~basis|alap_|alapv|alapok|de baza|основн|базов|βασικ|temel|baze_|bunus|perus|osnovn|podstaw|pamata_|pagrind|pohi|mandatar|requerid|co je treba|co treba|to nejnutn|najnutn|najpotreb|nejnutn`);
export const YES = re(`si_|sure|fine_|great|cool|yep|yeah|yup|why not|go ahead|go for it|continue|proceed|happy|bring|lets go|let s go|absolutely|turn on|turn (?:them|it) on|switch on|enjoy|im in|i m in|count me in|je veux bien|say yes|επετρεψ|επιτρεψ|slå pa|of course|gladly|alright|perfect|no problem|deal_|right_|love_|yes_|good_|dismiss
klar|gerne|passt|in ordnung|alles klar|weiter_|einschalt|her damit|na_|gut_|super|prima|von mir aus|ca marche|c est bon|bien sur|volontiers|pourquoi pas|continuer|parfait|activer|ca me va|avec plaisir|ouais|vale_|claro|adelante|por supuesto|continuar|activar|perfecto|me parece|seguir|bueno|dale|certo|volentieri|continua|attiva|perfetto|perche no|ci sto|prosegui|tudo bem|ativar|esta bem|pode ser|com certeza|fixe
oke_|okej|tuurlijk|natuurlijk|goed_|doe maar|graag|inschakel|aanzett|doorgaan|lekker|visst|sjalvklart|garna|fortsatt|sla pa|kor_|bra_|javisst|aktiver|fint_|selvfolg|fortsaet|fortsett|sla til|i orden|greit|helt fint|joda|kylla|joo_|toki_|sopii|jatka_|mielell|ota kaytt|ja_|jaa_|allt i lagi|endilega|halda afram|kveik|gott_|hasti|muidugi|olgu|jatka|sobib|lulita|selge|meelel|labi_|protams|turpinat|iesleg|der_$|gerai|zinoma|testi_|ijung|tinka|mielai
tak_|jasne|dobrze|dobra|oczywis|kontynuuj|wlacz|pewnie|chetnie|moze byc|w porzadku|czemu nie|ano_|jo_|jasn|dobre|klidne|pokrac|zapn|v pohode|urcite|budiz|proc ne|beru|muze byt|sem s nimi|kludne|preco nie|da_|seveda|v redu|nadaljuj|vklopi|z veselj|lahko|velja_|naravno|moze_|nastavi_|ukljuci|u redu|vazi_|svakako|rado_
да_|наравно|може|настави|укључи|вклучи|у реду|важи_|во ред|секако|добре|разбира се|продълж|включ|става_|с удоволст|чудесно|так_|звичайно|продовж|увімк|увимк|гаразд|звісно|звисно|залюбки|авжеж|ναι_|βεβαι|συνεχ|ενεργοπ|φυσικα|μια χαρα|ευχαριστως|sigur|bine_|activeaza|desigur|cu placere|igen|persze|folytat|bekapcs|johet|szivesen|oke|mehet|jo lesz|evet|peki|elbette|devam|olur|tabii|neden olmasin|po_|mire_|patjeter|vazhdo|aktivizo|sigurisht|iva_|tajjeb|kompli|ixghel|mela_|naghti|tugaim|ta_ |lean_|cinnte|cuir ar siul|ceart go|maith go|es bon|derbyn|unhuelen`);
export const CHOOSE = re(`pick|velja_|vaihtoeht|alternativ|optij|εναλλακ|parinkc|valikuid|ghazliet|see the list|more choices|plus de choix|opcoes|optiun|valkost|decide|let me|let us know|wahle|wahlen|aussuch|choisi|causir|eleg|elij|scelg|scegl|decido|escolh|kies|kiez|bepaal|valj|velg|vaelg|bestem|valitse|valita|paata|velj|vali_|valin|otsusta|izvel|pasirink|rinkt|renku|spres|wybra|wybier|zdecyd|pozwol mi|vybrat|vyberu|vyberie|vyberem|zvol|rozhodn|izber|izbir|odloc|odaber|odabr|biram|odluc|одабер|бирам|одлуч|избир|избера|реша|вибер|вибра|обер|обра|виріш|вириш|επιλεγ|επιλεξ|αποφασ|aleg_|alege|decid|valaszt|dontok|secmek|secey|sec_|karar|zgjedh|vendos|naghzel|agħzel|aghzel|roghn|socraigh|personifier|personoi|isikupar|εξατομ|addas|upass|suglainn`);
export const DONE = re(`done_|finish|update|fertig|hotovo|termin|listo|fatto|gotowe|klaar|faerdig|ferdig|valmis|tilbui|gatav|baigt|koncan|gotovo|готово|ετοιμ|gata_|kesz|bitti|u krye|lest_|anwend|appliqu|aplic|toepass|rakenda|lietot|taikyti|zastosuj|pouzit|primijeni|primeni|примени|приложи|застос|εφαρμ|alkalmaz|uygula|apliko|applika|cuir i bhf|cadw|spaicher|use these|keep these`);
export const CLOSE = re(`close|chiusur|cierre|fermeture|closing|schliess|geschloss|ferme|fermant|fermer|cerrar|cierr|tanca|chiud|fechar|fecha|sluit|stang|luk_|lukk|lukker|sulge|sulje|sulke|loka|lokar|aizver|uzdar|zamkn|zamyk|zavre|zavri|zavir|zatvor|zapre|zapri|затвор|закри|κλεισ|κλειν|inchid|bezar|kapat|mbyll|aghl|dhunadh|dun_`);

// ---- what else a box says ----
export const CONTENT = re(`content|inhalt|contenu|contenid|contenut|conteud|inhoud|indhold|innehall|innhold|sisalt|efni_|sisu|satur|turin|tresc|obsah|vsebin|sadrz|садрж|содрж|съдърж|вміст|вмист|контент|περιεχ|continut|tartal|icerik|permbajt|kontenut|abhar`);
export const TRACK = re(`prohlizen|nettleser|surfdat|surfgeg|~track|~browsing|browser|surf|navig|verfolg|sledov|sledz|sledit|sleden|slede|identif|ip addr|ip adr|technolog|просл|відстеж|видстеж|прать|следењ|pracen|~spor|volg_|volgen|pist|rastre|tracc|urmar|kovet|izle|takip|gjurm|rianu|izsek|sekim|jalgi|fylgj|seurant|παρακολ|технолог|τεχνολογ|teknolog|tehnolog|tehnoloog|teicneo|texnol`);
// Groups of things said by a consent box that never says "cookie".
export const webWords = (t) => [PURPOSES[1], DEVICE, CONTENT, PURPOSES[0], PURPOSES[3], TRACK, SERVICE, PURPOSES[4]].filter((r) => r.test(t)).length;
export const HELPS = re(`site is used|website is used|genutzt wird|sidan anvands|siden bruges|siden brukes|hasznaljak|se usa la|viene usato|jest strona|sa web pouz|se web pouz|sivustoa kaytet|використовують сайт|nasil kullanil|help us|helps us|tell us|tells us|count (?:your |the )?visit|helfen uns|hilft uns|nous aident|nous aide|nos ayuda|ci aiuta|nos ajuda|helpen ons|pomaha|pomoz|pomoh|pomaga|pomazu|pomog|hjalper|hjelper|auttav|auttaa|hjalpa|aitav|palidz|padeda|segit|ajuta|saber que|~articl|~artikl|~artikel|artykul|articulo|articol|clanek|clanky|clanok|αρθρ|стат|artigo|remember|zapamat|merken|se souvenir|recordar|ricordar|lembrar|onthoud|husk|zapomn|zapamt|запам|запомн|atcer|isimin|hatirl|megjegy|muista|meeles|помаг|помажу|помог|допомаг|допомож|βοηθ|yardim|ndihm|jghin|gcabhr|cabhr`);
const SERVICE = re(`servic|dienst|sluzb|uslug|servizi|tjenest|tjanst|palvel|teenus|pakalpoj|paslaug|szolgal|услуг|служб|послуг|υπηρεσ|hizmet|sherbim|servizz|seirbh|storit|thjonust|serveis|servici`);
export const isAdsConsent = (t) => PURPOSES[1].test(t);
export const webCore = (t) => PURPOSES[1].test(t) || CONTENT.test(t) || TRACK.test(t);
// Said near the start: a task, a suggestion, a trade, a refund or a clean-up about cookies, not a request to use them.
export const ABOUT_THEM = re(`add on_|addon|extension|erweiterung|cette extension|ce module veut|estensione|rozszerzen|rozsiren|tillagget|tilfojelsen|utvidelsen|laajennus|bovitmeny|extensie|разширен|розширен|uzanti|επεκταση|sync|e mails|bestellung|objednavk|vote_|votes_|voting|poll_|abstimm|votac|votaz|stemming_|glosow|hlasov|omrost|aanestys|szavaz|glasov|glasan|гласув|гласањ|голосув|oylama|ψηφοφ|comment by|kommentar von|commentaire de|comentario de|commento di|komentar|cleanup|clean up|aufraum|nettoy|limpi|puliz|uklid|czyszcz|editor|permissions|true or false
task|assign|~aufgabe|zugewies|ukol|priradil|pridelil|tache|vous a assign|tarea|asignad|asignat|attivita|assegnat|zadanie|przydzie|taak_|toegewez|uppgift_|uppgiften|tilldelat|tarefa|atribui|feladat|sarcin|atribuit|завдан|призначив|задача|задачата|възлож|opgave|oppgave|tildelt|tehtava|ulesan|uzdevum|uzduot|naloga|zadatak|задатак|detyr|gorev_|tasc_
trade|swap_|tausch|vymen|echang|intercambi|scambi|wymian|ruil|byta_|bytte|vaihtok|csere|schimb|обмін|обмин|размян|takas|refund|voucher|erstatt|gutschein|rembours|bon d achat|reembols|cupon|rimbors|buono|zwrot|terugbet|aterbetal|visszater|rambursa|iade_
suggested|suggestion|vorschlag|navrh|navrhuj|proposition|modification propos|propuesta|sugerencia|proposta di|propozyc|voorstel|forslag|ehdotu|javaslat|пропозиц|предлож|prijedlog|predlog|предлог|draft|preview|entwurf|brouillon|nahled|merge request|pull request|department|pekseg
~remov|delete|clears|clearing|reset|loscht|entfern|zuruckset|odstran|smaz|vymaz|obnovit|supprim|efface|reinitial|elimina|borra|restablec|cancella|ripristin|apaga_|usuwa|zresetuj|verwijder|wissen|rensa|slett|nulstil|nollaa|torol|sterge|скин|видалить|изтрив|sign in|signed in|signs you|logged in|for this profile|for these sites|angemeldet|eingeloggt|prihlasen|connecte_|sesion inic|sessao inic|connesso|aangemeld|ingelogd|wylogow|zalogow|prijavljen|пријавен|влезл|в системі|в системи|inloggad|logget ind|logget inn|kirjautun|bejelentk|conectat|oturum|συνδεδεμ|sisselog|pierakst|prisijung|delivery|parcel|import_|imports_|imported|importing|importer_|importar_|importier|importuj|export`);
export const COOKIE_BANNER = new RegExp(`${CK}\\p{L}* ?(?:banner|bannier|banier|list[auy]_?|baner|банер|sav\\p{L}*|bannern)`, 'u');
// A greeting or a remark up front is no other subject.
export const GREETING = re(`before|bevor|avant de|antes de|prima di|voordat|zanim|nez budete|nez zacn|skor nez|preden|prije nego|pre nego|пре него|пред да|преди да|перш|innan du|for du|ennen kuin|adur en|enne |pirms|pries|mielott|inainte|πριν|devam etmeden|para se|qabel|sula|inform|~servic|dienst|sluzb|uslug|serviz|tjenest|tjanst|palvel|teenus|paslaug|szolgal|услуг|служб|υπηρεσ|hizmet|tiedot|hello|hi_|hey|welcome|hallo|willkomm|gruss|moin|servus|bonjour|salut|bienven|coucou|hola|buenas|ciao|benven|buongiorno|ola_|bem vind|hoi_|welkom|hej|hei_|valkom|velkom|moi_|tervet|hae_|saell|tere_|sveik|labas|labdien|czesc|witaj|witam|dzien|ahoj|vitej|vitajte|dobry den|zdravo|pozdrav|dober|dobrodosl|bok_|здраво|добредојд|добродош|здравей|добре дош|привіт|привит|вітаєм|витаем|γεια|καλως|salut|buna|bun venit|szia|udvoz|merhaba|hos geldin|selam|pershendet|miresevini|bongu|merhba|dia dhuit|failte|one more thing|quick question|before you|heads up|your choice|your call|psst|oops|just one|one thing`);
// The names of cookie categories, as a list of switches carries them.
export const CATEGORIES = re(`marketing|маркет|μαρκετ|~statisti|~analyt|~analit|статист|аналит|στατιστ`);
export const COOKIE_POLICY_NAME = re(`polic|zasady|richtlin|beleid|privacyverkl|statement|erklarung`);
export const SITE = PURPOSES[6];
// "Your data", as a heading. And the short words that turn a button into its opposite.
export const DATA = re(`personvern|volby soukromi|your data|~daten|donnees|datos|dati_|dados|gegevens|dane_|data_|udaje|podaci|подац|данни|дані|податоц|tietosi|datele|adatai|veriler|andmed|duomen|dati_|gogn`);
export const NEGATION = /^(?:not?|dont|don|do|nicht|nein|ne|pas|n|non|nao|niet|nie|nee|ikke|ikkje|inte|nej|nei|ei|en|et|ekki|nem|nu|не|ні|ни|nuk|jo|ma|mhux|ni|na|δεν|οχι|hayir|ez|no|t)$/u;
// Measuring tools by name: as good as the word cookie.
export const TOOL = re(`google analytics|google tag|matomo|hotjar|facebook pixel|meta pixel|clarity_`);
// Buttons that name what they answer, and it is not cookies.
export const ANSWERS_OTHER = re(`request|invit|einlad|anfrag|demande|solicitud|richiest|zadost|ziadost|prosb|verzoek|zahtev|zahtjev|запит|искане|pedido|kerelm|cerere|talebi|begaran|anmodning|foresporsel|pyynto|changes|anderung|modificat|zmeny|transfer_|permission|member|mitglied|join_|order_|photo|foto|offer|angebot|nabidk|oferta|offre|contract|vertrag|smlouv|friend|freund|meeting|termin_|deal_|trade`);
// "More information", "View": on a real button (not a link to a policy) this often opens the choices.
// "View the cookies", "Преглед на бисквитките": the verb (or its noun), the cookies and nothing else but small words. "More information
// about cookies" and "view the cookie policy" are not this.
const VIEW = `view|see|show|display|review|ansehen|anzeigen|zeigen|anschauen|einsehen|sehen|voir|afficher|visualiser|ver|mostrar|visualizar|exibir|amosar|vedi|vedere|mostra|visualizza|veure|vezi|vedeti|arata|afiseaza|afisare|vizualizeaza|vizualizare|vizualizati
bekijk|bekijken|toon|tonen|weergeven|zien|inzien|vis|vise|se|visa|syna|skoda|sja|nayta|katso|vaata|naita|kuva|skatit|apskatit|paradit|perziureti|perziura|rodyti|ziureti|zobacz|pokaz|wyswietl|przejrzyj|przegladaj|przeglad
zobrazit|ukazat|prohlednout|prehled|pozriet|prezriet|prehlad|prikazi|prikaz|pogledaj|poglej|oglej|ogled|preglej|pregledaj|pregled|pokazi|vidi|прикажи|приказ|погледаj|погледни|прегледаj|преглед|прегледаи|прегледаите|прегледани|виж|вижте|види|покажи|покажете|разгледаи|разгледаите
показать|посмотреть|просмотреть|просмотр|смотреть|показати|переглянути|перегляд|подивитися|δειτε|δες|προβολη|εμφανιση|δειξε|megtekintes|megtekintese|megtekint|megnez|megnezem|mutat|mutasd|megjelenites|megjelenitese|goster|goruntule|gor|incele|shiko|shfaq|ara|uri|feach|taispean|ikusi|erakutsi`.replace(/\n/g, '|');
const ARTICLES = 'the|our|all|used|these|die|der|den|unsere|alle|verwendete|verwendeten|les|nos|tous|las|los|nuestras|todas|i|gli|nostri|tutti|os|as|nossos|todos|els|totes|les|de|la|onze|gebruikte|vores|vare|vara|alla|toate|visus|visas|musu|vse|sve|wszystkie|nasze|vsechny|nase|vsetky|на|всички|нашите|все|наши|всі|наші|τα|ολα|a|az|osszes|tum|na|si|pliki|subory|soubory|фаили|фаилы|fitxers|ficheiros|urile|l|ar';
const VIEWS = new RegExp(`(?: (?:${VIEW}))(?= )`, 'u'), SMALLS = new RegExp(` (?:${ARTICLES})(?= )`, 'gu');
export const viewsCookies = (t, cookie) => {
  if (t.length > 60 || !VIEWS.test(t)) return false;
  const left = t.replace(VIEWS, '').replace(SMALLS, '').trim().split(' ').filter(Boolean);
  return left.length > 0 && left.length < 3 && left.every((w) => cookie.test(` ${w} `));
};
// "Show purposes", "Mostra finalità": the same, about what the cookies are for. OneTrust's way to the settings.
const AIMS = /^(?:purpose|zweck|verwendungszweck|finalit|finalid|propos|scop|doel|formal|andamal|syfte|kayttotarkoitu|tarkoitu|tilgang|eesmar|merk|noluk|tiksl|cele$|celu|ucel|namen|svrh|cel(?:ok|jai|j)|цел|целей|ціл|σκοπ|amac|qellim|skopij|cuspoir|propos|helburu)/u;
export const viewsPurposes = (t) => {
  if (t.length > 60 || !VIEWS.test(t)) return false;
  const left = t.replace(VIEWS, '').replace(SMALLS, '').trim().split(' ').filter(Boolean);
  return left.length > 0 && left.length < 3 && left.some((w) => AIMS.test(w)) && left.every((w) => AIMS.test(w) || w.length < 4);
};
export const LOOK = re(`more info|learn more|more detail|details_|view_|show_|mehr info|mehr erfahr|ansehen|anzeigen|en savoir|voir_|plus d info|mas info|saber mas|ver_|maggiori|piu info|vedi_|scopri|saber mais|mais info|meer info|bekijk|wiecej|zobacz|vice info|zobraz|viac info|prikaz|vise info|pogledaj|погледај|види_|повече|виж|детальн|переглян|visa_|mer info|vis_|se dem|laes mere|les mer|nayta|lisatiet|skoda|vaata|lisainfo|skatit|vairak|perziur|daugiau|megnez|tovabbi info|vezi|mai multe|προβολη|περισσοτερ|goruntul|daha fazla|shiko|me shume|ara_|aktar|feach|tuilleadh`);
// A browser or an add-on speaking about cookies it blocks. A site asks; it does not report cookies as blocked.
export const BLOCKED = re(`blocked|blockiert|bloque[ae]d|bloquead|bloques_|bloquees|bloccat|geblokk|zablokow|blokovan|blockerad|blokeret|blokkert|blokiran|blocat|letiltv|estetty|блокиран|заблокован|αποκλεισμεν|αποκλειστ|engellen|bllokuar|uzbloket|uzblokuot|blokeerit|in this window|in diesem fenster|cette fenetre|esta ventana|questa finestra|tym oknie|tomto okne`);
// A US form about selling data: its rows say "opt out", and none of them answers a cookie banner.
export const OPT_OUT_FORM = re(`do not process my|do not sell|do not share my|opt out of the sale`);

// ---- texts that are no button ----
// "You can withdraw your consent at any time": a sentence, however short and with or without its full stop.
export const SENTENCE = re(`any time|anytime|jederzeit|tout moment|cualquier momento|qualsiasi momento|qualunque momento|qualquer momento|qualquer altura|elk moment|ieder moment|allen tijde|altijd wijzig|nar som helst|hvenaer sem er|milloin tahansa|igal ajal|jebkura laika|bet kada|bet kuriuo metu|dowolnym momencie|kazdej chwili|kdykoli|kedykolvek|kadar koli|kadarkoli|kadakoli|u bilo kojem|bilo kada|било када|у било ком|секое време|по всяко време|всеки момент|будь який час|будь коли|οποτεδηποτε|οποιαδηποτε στιγμη|ανα πασα στιγμη|orice moment|oricand|barmikor|herhangi bir zaman|istediginiz zaman|dilediginiz zaman|ne cdo kohe|ne cdo moment|kull hin|am ar bith|qualsevol moment|calquera momento|edozein unetan
you can|you may|konnen sie|sie konnen|kannst du|du kannst|vous pouvez|pouvez vous|puede_|puedes_|podra_|puoi_|puo_|voce pode|pode_|podera_|kunt u|u kunt|je kunt|kun je|du kan|kan du|ni kan|kan ni|voit_|voitte|teil on voimalus|saate_|varat_|jus galite|galite_|mozesz|mozna_|muzete|mozete|lahko_|можете|можеш|μπορειτε|puteti|poti_|mund te|muna te|tista_|is feidir|thu getur|getur thu|podeu|edebilirsiniz|visszavonhat|modosithat`);
// A line of the industry's list of purposes ("Store and/or access information on a device", "Save and communicate privacy
// choices") names what is done with data; it is the heading of a row, not the button that saves.
export const PURPOSE_NAME = re(`informat|informac|informaz|informaç|informasj|~information|информац|інформац|информаци|πληροφορ|teave|teabe|tietojen|tietoja|upplysing|bilgi|zugriff|~zugang|abruf|acced(?:er|ere) (?:a|aux|ad|ai|agli|alle) |acceso a|accesso a|acesso a|pristup|dostep|toegang|adgang|atkomst|tilgang|paasy|juurdepaas|piekluv|prieig|hozzafer|eleres|достъп|доступ|приступ|προσβαση|erisim|qasje
communicat|communicer|communiq|~kommuni|comunic|ubermittel|sdelit|sdeleni|oznam|przekaz|viesti|közl|közöl|κοινοπο|spoznaj|priopc|saopst`);
// Words for a category ("uncategorised", in Slovenian "nekategorizirane").
export const CATEGORY_WORD = / \p{L}*(?:categor|kategor|категор|κατηγορ|classif|klassif|clasific|класифик|flokkad|luokitt|luokittel)\p{L}*/gu;
// "and" and its signs, between the items of a list. The one-letter ones are words of their own only in some languages; as
// they stand between two items, that does no harm.
export const JOINER = /\s*[,;&+/|·•]+\s*|\s+(?:and|und|et|e|y|i|a|u|og|och|ja|un|ir|és|es|és|oraz|in|ter|si|şi|și|и|та|й|і|και|ve|dhe|eta|agus|en|sowie|plus|as well as|ainsi que|samt|sekä|kā arī|bei|как и|as)\s+/iu;
// Kinds of cookies nobody needs. With "necessary" in one label, they make it a yes to those as well.
export const OPTIONAL_KIND = re(`~performan|leistung|vykon|wydajnos|wydajnosc|zmogljiv|rendimient|rendement|prestazion|desempenh|prestat|ydeevn|ydelse|ytelse|prestand|suoritusk|afkast|afkost|joudlus|veiktsp|nasum|teljesitm|ucinkovit|перформанс|производител|продуктивн|αποδοσ|performant
~sozial|social|socialn|sociaal|socjaln|spolecznosc|sosial|sosiaal|kozosseg|drustven|друштв|социалн|соціальн|κοινωνικ|sotsiaal|sociala
targeting|~zielgericht|cilen|cielen|ciblage|segmentac|segmentaz|profil|~tracking|sledovac|seuranta|sporing|komfort|comfort|confort|udobj|bekvem|external media|externe medien|medias|multimed`);
// A switch that says it is off.
export const STATE = / (?:deaktiviert|ausgeschaltet|abgeschaltet|blockiert|desactivee?s?|desactivad[oa]s?|desativad[oa]s?|disattivat[oiae]|bloccat[oiae]|vypnut[oeay]|zablokovan[oeay]|wylaczon[aey]|zablokowan[aey]|uitgeschakeld|geblokkeerd|deaktiveret|deaktivert|avaktiverad|avstangd|blokeret|blockerad|blokkert|kikapcsolva|letiltva|dezactivat[ae]?|isjungt[aio]s?|izslegts?|onemoguceno|onemogoceno|iskljuceno|izklopljeno|изключено|вимкнено|искључено|исклучено|απενεργοποιημεν[οηα]|devre disi) $/u;
// "Refuse, change or withdraw": a list of what the settings can do.
export const CHANGE = re(`andern|change_|modifier|wijzig|zmenit|zmienic|modificar|modificare|alterar|andra_|aendre|endre_`);
// "Learn more", "find out more", "read more", "more information": never an answer. Told by the words a label is made of, in any
// order ("çerezler hakkında daha fazla bilgi"): a word for learning or for information together with "more", or one that says both.
const words = (list) => new RegExp(`^(?:${norm(list.replace(/\|/g, ' ')).trim().split(' ').join('|')})$`, 'u');
const MORE = words(`more mehr plus más più mais máis mai meer więcej více víc viac több többet tovább további več više више још повеќе повече больше більше больш далее дальше далі далей
περισσότερα περισσότερες περισσότερο mere mer meir meira flere fler yderligere ytterligare ytterligere nánari frekari lisää lisä rohkem lähemalt edasi vairāk vairak plašāk plašāka papildu daugiau plačiau papildoma daha més gehiago tuilleadh mwy rhagor aktar më shumë tepër
méi weitere weiter weider maggiori ulteriori altre další ďalšie dodatne додаткова дополнительная подробнее`);
const LEARN = words(`learn find read know see show discover tell get view erfahren erfahre erfahr lesen lies wissen anzeigen ansehen zeigen savoir lire lisez découvrir découvrez voir afficher apprendre apprenez saber leer lee ver conocer conoce conozca descubre descubrir descubra aprende aprender aprenda
scopri scoprire saperne sapere leggi leggere mostra vedi saiba ler leia conheça află aflați aflu afla aflam citește citiți citesc vezi vedeți arată afișează lees lezen weten ontdek ontdekken bekijk toon dowiedz dowiedzieć czytaj przeczytaj zobacz pokaż sprawdź poznaj
zjistit zjistěte zjisti číst čtěte přečíst přečtěte dozvědět vědět zobrazit zistiť zistite čítať prečítať prečítajte dozvedieť dozviete zobraziť tudjon tudj tudok tudja tudni megtudni megtudom megtudni olvass olvasson olvasom olvasás mutass izvedite izvedi izvem preberi preberite pokaži
saznaj saznajte saznati pročitaj pročitajte čitaj prikaži pogledaj сазнај сазнајте прочитај прочитајте прикажи дознај дознајте научете научи прочетете прочети виж вижте разберете разбери дізнатися дізнайтеся читати прочитати показати узнать узнайте читать прочитать показать даведацца чытаць
μάθετε μάθε διαβάστε διάβασε δείτε δες læs læse få se vis vise find läs läsa lär lära visa ta reda veta les lese finn lær lære vite lesa sjá sjáðu læra fræðast lue lukea näytä katso tutustu selvitä loe lugeda uuri saa näita teada
uzzināt uzzini uzziniet lasīt lasi lasiet skatīt sužinoti sužinokite sužinok skaityti skaitykite skaityk rodyti oku okuyun okumak öğren öğrenin öğrenmek göster edinin llegir llegeix llegiu aprèn descobreix veure jakin irakurri ikusi ikasi
léigh foghlaim faigh féach darllen dysgu dysgwch gweld tgħallem aqra ara mëso mësoni lexo lexoni shiko gewuer liesen`);
const INFO = words(`info infos infot information informations informationen informacion información informaciones informazioni informações informação informații informatii informatie informacji informacje informací informace informácií informácie információ információk informacij informacije
информација информације информации информация інформації інформація інфармацыі πληροφορίες πληροφορία oplysninger opplysninger informasjon informationer upplýsingar tietoa tietoja teave infot informācijas informācija informacijos informacija bilgi bilgiler informació informazio eolais faisnéise wybodaeth informazzjoni informacion informacione informatiounen dazu`);
const BOTH = words(`weiterlesen lisätietoja lisätietoa lisätiedot lisateave lisateavet lisainfo lisainfot bővebben подробнее подробно докладніше детальніше падрабязней`);
const TURKISH = / (?:devamini oku\p{L}*|(?:detayli|ayrintili) bilgi\p{L}*) /u;
// Small words between them, and those after which the label only names what there is to read.
const FILLER = words(`the to out me i you want click here for en di te da sa se sie hier vom de pour per d vreau să ne aan kom krijg ud ud af om at på vide mig lär dig få vet reda eg meg ut ginn si chci chcem chcę się hogy meg voglio quiero quero vull szeretnék szeretném fazla fazlasini mult multe shume edinin bilgi o a na`);
const ABOUT = words(`about on how why what in at from over hoe waarom om über wie warum in im zu zum zur sur comment dans sobre acerca cómo su sui sulle sugli sull come nel como no na despre cum în la o ob jak w v ve vo ako k u az kako za про о об в для относно за how hvordan hvorfor i hur varför hvernig um miten kohta kuidas par kā apie kaip hakkında për maidir faoi am dwar για σχετικά στο στην`);
export const learnMore = (raw) => {
  const t = norm(raw);
  if (TURKISH.test(t) && !ACTS.some((l) => l.test(t.replace(TURKISH, ' ')))) return true;
  const all = t.trim().split(' ');
  const at = all.findIndex((w) => BOTH.test(w) || MORE.test(w) || LEARN.test(w));
  if (at < 0 || all.length > 14) return false;
  let end = at, more = false, learn = false, info = false, both = false;
  for (; end < all.length; end++) {
    const w = all[end];
    if (BOTH.test(w)) both = true; else if (MORE.test(w)) more = true; else if (LEARN.test(w)) learn = true; else if (INFO.test(w)) info = true; else if (!FILLER.test(w)) break;
  }
  // "Mehr über Cookies erfahren", "více o cookies".
  if (!both && !(more && (learn || info || ABOUT.test(all[end]) || ABOUT.test(all[end - 1])))) return false;
  const before = ` ${all.slice(0, at).join(' ')} `, after = ` ${all.slice(end).join(' ')} `;
  if (ACTS.some((l) => l.test(before)) || PURPOSES[1].test(t)) return false;
  // "Learn more about rejecting cookies" is one too, "learn more and customise" or "more information / settings" is not.
  return !ACTS.some((l) => l.test(after)) || (ABOUT.test(all[end]) || ABOUT.test(all[end - 1])) && !/[&/|+,]/.test(String(raw)) && !AND.test(after) && !OR.test(after);
};
export const AND = / (?:and|und|et|og|och|ja|un|ir|ve|si|και|та|es|ter|dhe) /u;
const ACTS = [ACCEPT, new RegExp(REJECT.source, 'u'), WITHOUT_CONSENT, SAVE_VERB, SETTINGS, CHOOSE, ONLY, NECESSARY, PAY];
// "I refuse (or save) and want to know more" (www.money.pl): a first step, what refusing costs comes after it. "Refuse and read on" is not this.
const JOINS = new RegExp(`^(?:${JOIN})$`, 'u'), READ_ON = / (?:weiterles|verder lez|lees verder)/;
export const refusesToLearn = (raw) => {
  const all = norm(String(raw).replace(/[&+,;–—]/g, ' and ')).trim().split(' ');
  if (all.length > 14) return false;
  return all.some((x, i) => i > 0 && JOINS.test(x) && (ACTS[1].test(` ${all.slice(0, i).join(' ')} `) || SAVE_VERB.test(` ${all.slice(0, i).join(' ')} `)) && !READ_ON.test(` ${all.slice(i).join(' ')}`) && learnMore(all.slice(i + 1).join(' ')));
};
// "I do not want to pay, but I accept the consents": accepts.
const PAYS = re('pay_|paying|subscri|zahl|bezahl|payer|pagar|pagare|betal|platit|placic|zaplacic|maksa|fizet|plati|плат|abon|subskr|suscri|abbon|predplat|prenumer');
export const acceptsInstead = (raw) => {
  const parts = String(raw).split(/[,;–—]| - /).map(norm);
  return parts.length > 1 && PAYS.test(parts[0]) && parts[0].trim().split(' ').some((x) => NEGATION.test(x)) && ACCEPT.test(parts.slice(1).join(' ')) && !ACTS[1].test(parts.slice(1).join(' ')) && !WITHOUT_CONSENT.test(parts.slice(1).join(' '));
};
// "You can refuse … here", with the link on the last word only (dobrytextil.cz). said: the sentence up to the link.
export const HERE = words(`here hier ici aquí aqui qui zde tu tutaj tady ovdje ovde tukaj itt ide aici her här hér tästä täällä siin šeit čia εδώ тук тут здесь овде овдје buradan burada aquí hemen anseo yma hawn këtu`);
const MAY = re(`can_|may_|kann_|kannst|konnen|pouvez|peux|puedes|puede|podes|pots_|podeu|puoi|puo_|potete|pode_|podem|kunt_|kan_|kunnen|mozete|mozes|mozesz|mozna|mozno|muzete|muzes|lze_|lahko|можете|можеш|можна|можно|μπορειτε|μπορεις|puteti|poti_|lehet|saat_|voit_|voitte|voite|varat|galite|getur|getið|mund_|mundeni|ahal`);
const REFUSE_VERB = new RegExp(`(?:${source(REJ_VERB)})`, 'u');
export const refusesHere = (said) => {
  const t = norm(said);
  return t.length < 160 && MAY.test(t) && (REFUSE_VERB.test(t)) && !SETTINGS.test(t) && !CHANGE.test(t) && !learnMore(t) && !DOCUMENT.test(t) && !/ (?:how|jak|wie|comment|como|come|hoe|hvordan|hur|kako|как|як|πως|cum|hogyan|miten|kuidas|ka_|kaip|browser|prohlizec|prehliadac|navigateur|navegador|przegladar)(?=\p{L}* )/u.test(t);
};
export const REFUSE_ADDRESS = /(?:reject|refus|declin|deny|opt-?out|ablehn|verweiger|weiger|rechaz|rifiut|rejeit|recus|odmit|odmiet|odrzu|zavrn|odbij|elutas|refuz|avvis|afvis|avvisa|neka|hylka)/i;
// "… to give you a better experience".
export const EXPERIENCE = re(`experience|erlebnis|erfahrung|experiencia|esperienza|experiencia|ervaring|zazitek|zazitok|zkusenost|skusenost|doswiadcz|elmeny|experienta|iskustv|izkusnj|opplevelse|oplevelse|upplevelse|kokemu|kogemu|pieredz|patirt|εμπειρι|опыт|досвід|преживяв|deneyim`);
// "I accept and go to the site": what the other button does not do.
const GO_IN = re(`przechodz|przejdz|continu|proceed|go to|go on|enter_|enter the|visit|weiter|fortfahr|zur seite|zur website|zum angebot|acceder|poursui|entrer|entrar|ir a|seguir|prosegu|entra_|accedi|vai al|doorgaan|verder|naar de|pokrac|vstoup|vstup|prejit|prejst|prejdi|folytat|tovabb|belep|intra_|intru|nastavi|nadalj|fortsaet|fortsat|fortsett|fortsatt|ga vidare|jatka|siirry|jatkan|jatkake|turpin|testi_|tesiu|συνεχ|продолж|продовж|перейти|продълж|devam`);
export const goesIn = (raw) => GO_IN.test(norm(raw));
// "Back" to the first screen.
export const BACK = /^ (?:(?:go |zuruck |tilbage |retour |torna |volver |voltar |terug )?(?:back|zuruck|retour|precedent|indietro|volver|atras|voltar|terug|zpet|spat|wroc|powrot|wstecz|vissza|inapoi|natrag|nazaj|tilbage|tilbake|tillbaka|takaisin|tagasi|atpakal|atgal|назад|πισω|geri|enrere)) $/u;
// A sentence that says what a site does with cookies or with what it knows of its visitors, or that they are refused.
const NO_COOKIES = new RegExp(`(?:${source(REJ_VERB)})`, 'u');
export const usesCookies = (p) => TRACK.test(p) && AD_FREE.test(p) || COOKIE.test(p) && (USE.test(p) || DEVICE.test(p) || TRACK.test(p) || HELPS.test(p) || NO_COOKIES.test(p) || AD_FREE.test(p));
// labels: of the buttons that accept, refuse or pay.
export const tellsOfCookies = (text, labels) => labels.some((x) => COOKIE.test(norm(x))) || text.split(/[.!?…:\n]+(?:\s|$)/).map((p) => norm(p).replace(COOKIE_POLICY, ' ')).some(usesCookies);
// "Go on browsing without accepting": the words for browsing and going on are also ones for "view" and "set".
export const BROWSE = / (?:nastavite(?= )|pregledav|pregledat|прегледав|прегледуват|переглядат|перегляд(?= )|разглежда|разглежд|prehliadan|prohlizen|przeglad|brows|surf|weitersurf|navig|naveg|navega|sirvi|selai|selaam|selaus|περιηγ|πλοηγ|bongesz|brabhsa|parluko|narsy|bbrawz|brawz|brsk|bladr|blader|vafr|gezin|shfleto)\p{L}*/gu;
